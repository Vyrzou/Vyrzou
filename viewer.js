// 3D model viewer for the Work cards: drag to spin, scroll to zoom, Textured / Wireframe buttons.
// Loads three.js a screen or so before the viewer comes into view, so nothing stalls when it does.

document.querySelectorAll('.viewer[data-model]').forEach(box => {
  const io = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) { io.disconnect(); start(box); }
  }, { rootMargin: '1400px' });
  io.observe(box);
});

async function start(box) {
  const [THREE, { OrbitControls }, { GLTFLoader }, { RoomEnvironment }] = await Promise.all([
    import('three'), import('three/addons/controls/OrbitControls.js'),
    import('three/addons/loaders/GLTFLoader.js'), import('three/addons/environments/RoomEnvironment.js')]);
  const pause = () => new Promise(r => setTimeout(r, 30));   // give the page a few frames between heavy steps

  const dir = box.dataset.textures;
  const canvas = box.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const ratio = big => Math.min(devicePixelRatio, big ? 1.5 : 2);   // the big view has 4x the pixels
  renderer.setPixelRatio(ratio(false));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;    // for the split line between Textured and Wireframe
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  await pause();
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  await pause();
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 3, 4);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.001, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;              // on in the big view only (right-drag, or two fingers)
  controls.screenSpacePanning = true;
  controls.enableZoom = false;             // the page scrolls over the small card; zoom in the big view
  controls.autoRotate = !calm;
  controls.autoRotateSpeed = 1.2;
  controls.addEventListener('start', () => { controls.autoRotate = false; });

  // Textures (Substance export: base colour, metal, roughness, normal)
  const tl = new THREE.TextureLoader(), loads = [];
  const tex = (name, srgb) => {
    let done; loads.push(new Promise(r => { done = r; }));
    const t = tl.load(`${dir}/${name}.webp`, async x => { try { await x.image.decode(); } catch (e) {} done(x); }, undefined, () => done());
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
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xff4a55, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  // A vertical split line on screen: wireframe on one side, textured on the other, a red glow on the line.
  const texPlane = new THREE.Plane(), wirePlane = new THREE.Plane();
  const bandLo = new THREE.Plane(), bandHi = new THREE.Plane();
  textured.clippingPlanes = [texPlane];
  clay.clippingPlanes = wireMat.clippingPlanes = [wirePlane];
  glowMat.clippingPlanes = [bandLo, bandHi];

  const gltf = await new GLTFLoader().loadAsync(box.dataset.model);
  const model = gltf.scene;
  const meshes = [];
  let tris = 0;
  model.traverse(o => { if (o.isMesh) meshes.push(o); });
  meshes.forEach(o => {
    o.material = textured;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    const alt = new THREE.Mesh(g, clay);                 // wireframe copy: dark clay + red edges
    alt.add(new THREE.LineSegments(new THREE.WireframeGeometry(g), wireMat));
    o.add(alt);
    o.add(new THREE.Mesh(g, glowMat));                   // the glow on the split line
  });
  await pause();
  const pivot = new THREE.Group();                       // spins and scales the model for the intro
  pivot.add(model);
  scene.add(pivot);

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

  // Little tween helper, run from the render loop
  const tweens = [];
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function tween(ms, fn, ease = easeOut, delay = 0) {
    return new Promise(done => tweens.push({ t0: performance.now() + delay, ms, fn, ease, done }));
  }
  function runTweens(now) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i], t = (now - tw.t0) / tw.ms;
      if (t < 0) continue;
      tw.fn(tw.ease(Math.min(t, 1)));
      if (t >= 1) { tweens.splice(i, 1); tw.done(); }
    }
  }

  // split = where the line is across the view (-1 left edge .. 1 right edge).
  // wireLeft: wireframe is left of the line (else textured is), so both directions sweep left to right.
  const OFF = 1.25, BAND = 0.012;
  let split = -OFF, splitGoal = -OFF, wireLeft = true, wireMode = false, sweeping = false;
  const _dir = new THREE.Vector3(), _up = new THREE.Vector3(), _n = new THREE.Vector3();
  function planeAt(x, keepRight, out) {                 // plane through the camera and screen x
    _dir.set(x, 0, 0.5).unproject(camera).sub(camera.position).normalize();
    _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _n.crossVectors(_up, _dir).normalize();      // points to the right on screen
    if (!keepRight) _n.negate();
    return out.setFromNormalAndCoplanarPoint(_n, camera.position);
  }
  function updateSplit() {
    if (!sweeping) split += (splitGoal - split) * (calm ? 1 : 0.22);   // ease after the mouse
    planeAt(split, !wireLeft, texPlane);
    planeAt(split, wireLeft, wirePlane);
    planeAt(split - BAND, true, bandLo);
    planeAt(split + BAND, false, bandHi);
    glowMat.opacity = Math.abs(split) < 1.05 ? 0.9 : 0;
  }
  // Big view buttons: sweep the line from the left edge to the right edge
  function sweepTo(wire) {
    if (wire === wireMode) return;
    wireMode = wire;
    wireLeft = wire;                                      // the new look grows in from the left
    split = splitGoal = -OFF;
    if (calm) { split = splitGoal = OFF; return; }
    sweeping = true;
    tween(900, k => { split = -OFF + 2 * OFF * k; }, easeInOut).then(() => { splitGoal = split; sweeping = false; });
  }
  function resetLook() {
    wireMode = false; wireLeft = true; sweeping = false; split = splitGoal = -OFF;
    box.querySelectorAll('.viewer-modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === 'tex'));
  }

  // Small card: hover with the mouse and the line follows it (wireframe on the left)
  canvas.addEventListener('pointermove', e => {
    if (open || e.pointerType !== 'mouse') return;
    const r = canvas.getBoundingClientRect();
    splitGoal = ((e.clientX - r.left) / r.width) * 2 - 1;
  });
  canvas.addEventListener('pointerleave', () => { if (!open) splitGoal = -OFF; });

  const stat = box.querySelector('.viewer-tris');
  if (stat) stat.textContent = Math.round(tris).toLocaleString() + ' tris';

  // Textured / Wireframe buttons (big view)
  box.querySelectorAll('.viewer-modes button').forEach(btn => btn.addEventListener('click', () => {
    sweepTo(btn.dataset.mode === 'wire');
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
  // The card grows from its spot on the page into the big view, and shrinks back on close.
  let moving = false;
  function flip(from, to, ms) {
    const sx = from.width / to.width, sy = from.height / to.height;
    return box.animate([
      { transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${sx}, ${sy})` },
      { transformOrigin: '0 0', transform: 'none' },
    ], { duration: calm ? 0 : ms, easing: 'cubic-bezier(.2, .8, .2, 1)' }).finished;
  }
  async function setOpen(on) {
    if (on === open || moving) return;
    moving = true;
    open = on;
    if (on) {
      const from = box.getBoundingClientRect();
      spot.style.cssText = `width:100%;aspect-ratio:${box.offsetWidth}/${box.offsetHeight}`;
      box.replaceWith(spot);
      overlay.prepend(box);
      overlay.hidden = false;
      requestAnimationFrame(() => overlay.classList.add('open'));
      document.documentElement.style.overflow = 'hidden';
      resetLook();
      settle(true);
      const to = box.getBoundingClientRect();
      const d = camera.position.distanceTo(controls.target);   // camera glides in as it opens
      if (!calm) tween(700, k => zoom((d * (1.35 - 0.35 * k)) / camera.position.distanceTo(controls.target)));
      await flip(from, to, 480);
    } else {
      overlay.classList.remove('open');
      const from = box.getBoundingClientRect(), to = spot.getBoundingClientRect();
      await box.animate([
        { transformOrigin: '0 0', transform: 'none' },
        { transformOrigin: '0 0', transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})` },
      ], { duration: calm ? 0 : 380, easing: 'cubic-bezier(.4, 0, .2, 1)' }).finished;
      overlay.hidden = true;
      spot.replaceWith(box);
      document.documentElement.style.overflow = '';
      resetView();
      resetLook();
      settle(false);
    }
    moving = false;
  }
  function settle(on) {
    box.classList.toggle('big', on);
    controls.enableZoom = on;
    controls.enablePan = on;
    document.documentElement.classList.toggle('viewer-open', on);
    renderer.setPixelRatio(ratio(on));
    if (hint) hint.textContent = on ? (matchMedia('(hover: none)').matches ? 'Drag to spin · Pinch to zoom' : 'Drag to spin · Right-drag to pan · Scroll to zoom') : (matchMedia('(hover: none)').matches ? 'Tap to expand' : 'Click to expand');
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

  // Send the textures over one at a time and build the shaders in the background before the first picture
  for (const t of await Promise.all(loads)) if (t) { renderer.initTexture(t); await pause(); }
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera).catch(() => {});

  // Only draw while the card is on screen
  let visible = true;
  new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; }).observe(box);
  renderer.setAnimationLoop(now => {
    if (!visible && !open) return;
    runTweens(performance.now());
    controls.update();
    camera.updateMatrixWorld();
    updateSplit();
    const t = controls.target, lim = radius * 0.6;   // pan only a little way off the model
    if (t.length() > lim) { const back = t.clone().setLength(t.length() - lim); t.sub(back); camera.position.sub(back); }
    renderer.render(scene, camera);
  });
  box.classList.add('ready');

  // Intro: the model spins in
  if (!calm) {
    pivot.scale.setScalar(0.6);
    pivot.rotation.y = -Math.PI * 1.2;
    await new Promise(go => {                             // wait until the card is properly on screen
      const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { io.disconnect(); go(); } }, { threshold: 0.35 });
      io.observe(box);
    });
    tween(1300, k => { pivot.scale.setScalar(0.6 + 0.4 * k); pivot.rotation.y = -Math.PI * 1.2 * (1 - k); });
  }
}
