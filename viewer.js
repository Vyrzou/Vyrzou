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
  const ratio = big => Math.min(devicePixelRatio, big ? 1.5 : 2);   // the big view has 4x the pixels
  renderer.setPixelRatio(ratio(false));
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
  controls.enablePan = false;              // on in the big view only (right-drag, or two fingers)
  controls.screenSpacePanning = true;
  controls.enableZoom = false;             // the page scrolls over the small card; zoom in the big view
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
  controls.minDistance = dist * 0.12;
  controls.maxDistance = dist * 2;
  const fitDist = aspect => dist * Math.max(1, 1.1 / aspect);   // tall views back off so the wide necklace fits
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

  // Click the card (without dragging) to open it big, where you can zoom in and out.
  let homeDist = dist;
  const spot = document.createElement('div');           // keeps the card's place while it is open
  const overlay = document.createElement('div');
  overlay.className = 'viewer-overlay';
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="viewer-zoom" role="group" aria-label="Zoom">
      <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
      <button type="button" data-zoom="out" aria-label="Zoom out">&minus;</button>
      <button type="button" data-zoom="reset" aria-label="Reset view">&#8634;</button>
    </div>
    <button type="button" class="viewer-close" aria-label="Close">&times;</button>`;
  document.body.appendChild(overlay);
  const hint = box.querySelector('.viewer-hint');
  let down = null, open = false;

  function resetView() {
    camera.position.sub(controls.target);
    controls.target.set(0, 0, 0);
    zoom(homeDist / camera.position.length());
  }
  function zoom(f) {
    const off = camera.position.clone().sub(controls.target);
    const d = THREE.MathUtils.clamp(off.length() * f, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).add(off.setLength(d));
  }
  function setOpen(on) {
    if (on === open) return;
    open = on;
    if (on) {
      spot.style.cssText = `width:100%;aspect-ratio:${box.offsetWidth}/${box.offsetHeight}`;
      box.replaceWith(spot);
      overlay.prepend(box);
      overlay.hidden = false;
      requestAnimationFrame(() => overlay.classList.add('open'));
      document.documentElement.style.overflow = 'hidden';
    } else {
      overlay.classList.remove('open');
      overlay.hidden = true;
      spot.replaceWith(box);
      document.documentElement.style.overflow = '';
      resetView();
    }
    box.classList.toggle('big', on);
    controls.enableZoom = on;
    controls.enablePan = on;
    document.documentElement.classList.toggle('viewer-open', on);
    renderer.setPixelRatio(ratio(on));
    if (hint) hint.textContent = on ? 'Drag to spin · Right-drag to pan · Scroll to zoom' : 'Click to expand';
    resize();
  }

  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('click', e => {
    if (!open && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) setOpen(true);
  });
  overlay.addEventListener('click', e => { if (e.target === overlay) setOpen(false); });
  overlay.querySelector('.viewer-close').addEventListener('click', () => setOpen(false));
  overlay.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => {
    const z = b.dataset.zoom;
    if (z === 'reset') resetView(); else zoom(z === 'in' ? 0.8 : 1.25);
  }));
  addEventListener('keydown', e => {
    if (!open) return;
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === '+' || e.key === '=') zoom(0.8);
    else if (e.key === '-') zoom(1.25);
  });
  if (hint) hint.textContent = 'Click to expand';

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const fit = fitDist(camera.aspect);
    if (Math.abs(fit - homeDist) > 1e-9) {     // keep the same zoom level relative to the new framing
      const off = camera.position.clone().sub(controls.target);
      camera.position.copy(controls.target).add(off.multiplyScalar(fit / homeDist));
      homeDist = fit;
      controls.minDistance = fit * 0.12; controls.maxDistance = fit * 2;
      camera.far = fit * 10;
    }
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // Only draw while the card is on screen
  let visible = true;
  new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; }).observe(box);
  renderer.setAnimationLoop(() => {
    if (!visible && !open) return;
    controls.update();
    const t = controls.target, lim = radius * 0.6;   // pan only a little way off the model
    if (t.length() > lim) { const back = t.clone().setLength(t.length() - lim); t.sub(back); camera.position.sub(back); }
    renderer.render(scene, camera);
  });
  box.classList.add('ready');
}
