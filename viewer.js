// 3D model viewer for the Work cards: drag to spin, scroll to zoom, Textured / Wireframe buttons.
// Loads three.js only when a viewer scrolls into view.

document.querySelectorAll('.viewer[data-model]').forEach(box => {
  const io = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) { io.disconnect(); start(box); }
  }, { rootMargin: '200px' });
  io.observe(box);
});

async function start(box) {
  const THREE = await import('three');
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');

  const dir = box.dataset.textures;
  const canvas = box.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 3, 4);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.001, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  // Textures (Substance export: base colour, metal, roughness, normal)
  const tl = new THREE.TextureLoader();
  const tex = (name, srgb) => {
    const t = tl.load(`${dir}/${name}.webp`);
    t.flipY = false;                       // glTF UV convention
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const textured = new THREE.MeshStandardMaterial({
    map: tex('color', true),
    metalnessMap: tex('metal'), metalness: 1,
    roughnessMap: tex('rough'), roughness: 1,
    normalMap: tex('normal'),
    side: THREE.DoubleSide,
  });
  const clay = new THREE.MeshStandardMaterial({
    color: 0x2a2a2e, roughness: 0.8, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  const wireMat = new THREE.LineBasicMaterial({ color: 0xc4303a, transparent: true, opacity: 0.9 });

  const gltf = await new GLTFLoader().loadAsync(box.dataset.model);
  const model = gltf.scene;
  const meshes = [], wires = [];
  let tris = 0;
  model.traverse(o => {
    if (!o.isMesh) return;
    meshes.push(o);
    o.material = textured;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    const w = new THREE.LineSegments(new THREE.WireframeGeometry(g), wireMat);
    w.visible = false;
    o.add(w);
    wires.push(w);
  });
  scene.add(model);

  // Frame the model
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.sub(center);
  const radius = size.length() / 2;
  const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.68;
  camera.position.set(0, size.y * 0.1, dist);
  camera.near = dist / 100; camera.far = dist * 10; camera.updateProjectionMatrix();
  controls.minDistance = dist * 0.3;
  controls.maxDistance = dist * 2;
  controls.update();

  const stat = box.querySelector('.viewer-tris');
  if (stat) stat.textContent = Math.round(tris).toLocaleString() + ' tris';

  // Textured / Wireframe buttons
  box.querySelectorAll('.viewer-modes button').forEach(btn => btn.addEventListener('click', () => {
    const wire = btn.dataset.mode === 'wire';
    meshes.forEach(m => { m.material = wire ? clay : textured; });
    wires.forEach(w => { w.visible = wire; });
    box.querySelectorAll('.viewer-modes button').forEach(b => b.setAttribute('aria-pressed', b === btn));
  }));

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // Only draw while the card is on screen
  let visible = true;
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(box);
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    controls.update();
    renderer.render(scene, camera);
  });
  box.classList.add('ready');
}
