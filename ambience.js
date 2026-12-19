// Ash dust, grey and charcoal not white (like "dust particles and ashes floating" stock footage): lots of tiny grey specks at
// three depths, a few big soft out-of-focus flakes close to the eye, lumpy flakes that tumble, all
// drifting on a slow wind that gusts and changes direction. Far specks move least, near ones most,
// and scrolling shifts them by depth. Off for visitors who ask for reduced motion.
(function () {
  var cv = document.querySelector('.embers');
  if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) { if (cv) cv.remove(); return; }
  var ctx = cv.getContext('2d'), root = document.documentElement, rnd = Math.random;
  // soft out-of-focus blob for the near flakes, one per theme
  function blob(c) {
    var b = document.createElement('canvas'); b.width = b.height = 48;
    var g = b.getContext('2d'), r = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    r.addColorStop(0, 'rgba(' + c + ',0.9)'); r.addColorStop(0.45, 'rgba(' + c + ',0.45)'); r.addColorStop(1, 'rgba(' + c + ',0)');
    g.fillStyle = r; g.fillRect(0, 0, 48, 48); return b;
  }
  var blobDark = blob('150,146,141'), blobLight = blob('40,36,34');
  var LAYERS = [
    { w: 0.58, size: [0.9, 1.6],  alpha: [0.35, 0.7], speed: 0.35, depth: 0.08 },  // far: pinpricks
    { w: 0.34, size: [1.5, 3],    alpha: [0.6, 0.95],  speed: 0.7,  depth: 0.22, flake: true },  // mid: ash flakes
    { w: 0.08, size: [5, 12],     alpha: [0.25, 0.45], speed: 1.4,  depth: 0.5,  soft: true }    // near: out of focus
  ];
  var W, H, dpr = 1, parts = [], last = 0, lastY = scrollY;
  function resize() {
    W = innerWidth; H = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 1.25, Math.max(0.6, Math.sqrt(2.4e6 / (W * H))));   // at most ~2.4 million pixels, also on 4K
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var want = Math.round(Math.max(40, Math.min(90, W * H / 14000)));
    while (parts.length < want) parts.push(spawn({}, true));
    parts.length = want;
  }
  function layer() { var r = rnd(); for (var i = 0; i < LAYERS.length; i++) if ((r -= LAYERS[i].w) <= 0) return LAYERS[i]; return LAYERS[0]; }
  function spawn(p, anywhere) {
    var L = layer(); p.L = L;
    p.size = L.size[0] + rnd() * (L.size[1] - L.size[0]);
    p.alpha = L.alpha[0] + rnd() * (L.alpha[1] - L.alpha[0]);
    p.pts = []; for (var i = 0, n = 5 + (rnd() * 3 | 0); i < n; i++) p.pts.push(0.5 + rnd() * 0.65);
    p.long = L.flake && rnd() < 0.35 ? 1.8 + rnd() * 1.2 : 1;   // some flakes are slivers
    p.x = rnd() * W; p.y = rnd() * H;
    if (!anywhere) { p.age = 0; } else p.age = rnd() * 12;
    p.life = 12 + rnd() * 18;
    p.vx = 0; p.vy = 0; p.ph = rnd() * 6.283;
    p.rot = rnd() * 6.283; p.spin = (rnd() - 0.5) * 2.2; p.tumble = 0.5 + rnd() * 2;
    p.g = 105 + rnd() * 70; p.dark = 70 + rnd() * 40; // ash greys: a lighter and a darker side
    return p;
  }
  function wind(s) { // slow wind that gusts and swings around
    return [Math.sin(s * 0.11) * 10 + Math.sin(s * 0.37 + 1.3) * 7 + Math.max(0, Math.sin(s * 0.06)) * 14,
            Math.sin(s * 0.09 + 2.1) * 5 + 3];
  }
  function frame(t) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    var dy = scrollY - lastY; lastY = scrollY;
    if (document.hidden || root.classList.contains('viewer-open')) return;
    var light = root.dataset.theme === 'light', s = t * 0.001, wv = wind(s), b = light ? blobLight : blobDark;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], L = p.L;
      p.age += dt;
      // each speck eases toward the wind (scaled by depth) plus its own little wander
      var tx = wv[0] * L.speed + Math.sin(s * 0.5 + p.ph) * 4, ty = wv[1] * L.speed + Math.cos(s * 0.4 + p.ph * 1.7) * 3;
      p.vx += (tx - p.vx) * Math.min(1, dt * 0.8); p.vy += (ty - p.vy) * Math.min(1, dt * 0.8);
      p.x += p.vx * dt; p.y += p.vy * dt - dy * L.depth;
      p.rot += p.spin * dt;
      if (p.x < -30) p.x += W + 60; else if (p.x > W + 30) p.x -= W + 60;
      if (p.y < -30) p.y += H + 60; else if (p.y > H + 30) p.y -= H + 60;
      if (p.age > p.life) { spawn(p, false); continue; }
      var fade = Math.min(1, p.age / 3, (p.life - p.age) / 3);
      ctx.globalAlpha = Math.max(0, p.alpha * fade * (light ? 0.75 : 1));
      var r = p.size;
      if (L.soft) {
        var fl = 0.5 + 0.5 * Math.abs(Math.cos(s * p.tumble * 0.5 + p.ph));
        ctx.drawImage(b, p.x - r * 1.6, p.y - r * 1.6 * fl, r * 3.2, r * 3.2 * fl);
      } else if (!L.flake) {
        var gg = light ? 255 - p.g : p.g;
        ctx.fillStyle = 'rgb(' + (gg | 0) + ',' + (gg | 0) + ',' + (gg * 0.97 | 0) + ')';
        ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r);
      } else {
        var fc = Math.cos(s * p.tumble + p.ph), side = fc > 0 ? p.g + 40 : p.dark;   // flipping flake shows its other side
        var gg2 = light ? 255 - side : side, flat = 0.2 + 0.8 * Math.abs(fc);
        var cs = Math.cos(p.rot), sn = Math.sin(p.rot);
        ctx.setTransform(dpr * cs * p.long, dpr * sn * p.long, -dpr * sn * flat, dpr * cs * flat, dpr * p.x, dpr * p.y);
        ctx.fillStyle = 'rgb(' + (gg2 | 0) + ',' + (gg2 * 0.98 | 0) + ',' + (gg2 * 0.95 | 0) + ')';
        ctx.beginPath();
        for (var k = 0; k < p.pts.length; k++) {
          var a = k / p.pts.length * 6.283, d = p.pts[k] * r;
          k ? ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d) : ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
        }
        ctx.fill(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
    ctx.globalAlpha = 1;
  }
  addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();

// God rays (like the "black and white goth" wallpaper's godrays effect): the chrome sigils, the frame
// corner flourishes and the side vines cast soft light streaks away from a light that sways slowly above
// the screen. Each frame those shapes are drawn into a small mask, softened, then zoom-blurred about the
// light in two passes (10 x 10 samples, so the streaks are smooth instead of stacked copies).
// Dark mode only; off for reduced motion, while the 3D viewer is open and when the tab is hidden.
(function () {
  var cv = document.querySelector('.rays');
  if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) { if (cv) cv.remove(); return; }
  var ctx = cv.getContext('2d'), root = document.documentElement;
  function buf() { var c = document.createElement('canvas'); return { c: c, x: c.getContext('2d') }; }
  var M = buf(), P = buf();
  var SCALE = 0.22, STEPS = 8, STRETCH = 0.005, DECAY = 0.85, FPS_MS = 42;   // small + ~24 fps: it is soft light, it doesn't need more
  var imgs = {};
  function img(src) { if (!imgs[src]) { imgs[src] = new Image(); imgs[src].src = src; } return imgs[src]; }
  var vineImg = img('/vine-white.webp'), cornerImg = img('/ui/corner.webp');
  var W, H, last = 0;
  var vines = [].slice.call(document.querySelectorAll('.vine')), chromes = [].slice.call(document.querySelectorAll('.chrome')),
      corners = [].slice.call(document.querySelectorAll('.frame .fc'));
  chromes.forEach(function (el) { var m = /url\(([^)]+)\)/.exec(el.getAttribute('style') || ''); el._src = m ? m[1].replace(/["']/g, '') : ''; });
  function resize() {
    W = Math.max(1, Math.round(innerWidth * SCALE)); H = Math.max(1, Math.round(innerHeight * SCALE));
    cv.width = M.c.width = P.c.width = W; cv.height = M.c.height = P.c.height = H;
  }
  function onScreen(r) { return r.bottom > -50 && r.top < innerHeight + 50 && r.width > 0; }
  function contain(g, im, x, y, w, h, alignTop) {   // like background-size: contain
    if (!im.complete || !im.naturalWidth) return;
    var k = Math.min(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
    g.drawImage(im, x + (w - dw) / 2, alignTop ? y : y + (h - dh) / 2, dw, dh);
  }
  function drawMask() {
    var g = M.x;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    var grow = window.vyrGrow || 0;
    // side vines: faint, and only the burned-in part, with a soft fade instead of a hard cut
    vines.forEach(function (v) {
      var r = v.getBoundingClientRect(), right = v.classList.contains('vine-right');
      var reveal = Math.min(1.1, right ? 0.3 + grow * 0.9 : 0.4 + grow * 0.8), cut = r.top + r.height * reveal;
      g.save(); g.globalAlpha = 0.28;
      if (right) { g.translate(r.left + r.width / 2, 0); g.scale(-1, 1); g.translate(-(r.left + r.width / 2), 0); }
      contain(g, vineImg, r.left, r.top, r.width, r.height, true);
      g.restore();
      g.save(); g.globalCompositeOperation = 'destination-out';
      var fade = g.createLinearGradient(0, cut - r.height * 0.18, 0, cut);
      fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = fade; g.fillRect(r.left - 2, cut - r.height * 0.18, r.width + 4, r.height * 0.18);
      g.fillStyle = '#000'; g.fillRect(r.left - 2, cut, r.width + 4, r.height * 1.2);
      g.restore();
    });
    // chrome sigils: the main light catchers
    chromes.forEach(function (el) {
      var r = el.getBoundingClientRect(); if (!onScreen(r)) return;
      if (!el._src) return;
      g.globalAlpha = 0.85; contain(g, img(el._src), r.left, r.top, r.width, r.height);
    });
    // frame corner flourishes (the long straight lines are left out: they only made flat sheets)
    g.globalAlpha = 0.75;
    corners.forEach(function (c) {
      var cr = c.getBoundingClientRect(); if (!onScreen(cr)) return;
      var fx = c.classList.contains('tr') || c.classList.contains('br'), fy = c.classList.contains('bl') || c.classList.contains('br');
      g.save(); g.translate(cr.left + cr.width / 2, cr.top + cr.height / 2); g.scale(fx ? -1 : 1, fy ? -1 : 1);
      contain(g, cornerImg, -cr.width / 2, -cr.height / 2, cr.width, cr.height); g.restore();
    });
    g.globalAlpha = 1;
  }
  // one zoom-blur pass: STEPS copies scaled about (lx, ly), weights fading out and summing to 1
  var weights = []; (function () { var s = 0; for (var i = 0; i < STEPS; i++) { weights.push(Math.pow(DECAY, i)); s += weights[i]; } weights = weights.map(function (w) { return w / s; }); })();
  function pass(src, dst, stretch, lx, ly) {
    dst.setTransform(1, 0, 0, 1, 0, 0); dst.globalAlpha = 1; dst.globalCompositeOperation = 'source-over'; dst.clearRect(0, 0, W, H);
    dst.globalCompositeOperation = 'lighter';
    for (var i = 0; i < STEPS; i++) {
      var k = 1 + i * stretch;
      dst.globalAlpha = weights[i];
      dst.setTransform(k, 0, 0, k, lx * (1 - k), ly * (1 - k));
      dst.drawImage(src, 0, 0);
    }
    dst.setTransform(1, 0, 0, 1, 0, 0); dst.globalAlpha = 1; dst.globalCompositeOperation = 'source-over';
  }
  function frame(t) {
    requestAnimationFrame(frame);
    if (t - last < FPS_MS) return; last = t;
    if (document.hidden || root.classList.contains('viewer-open') || root.dataset.theme === 'light') { ctx.clearRect(0, 0, W, H); return; }
    drawMask();
    var s = t * 0.001;
    // the light sits above the screen and sways slowly, so rays fall down and lean side to side
    var lx = W * (0.5 + 0.45 * Math.sin(s * 0.09)), ly = H * (-0.35 + 0.12 * Math.sin(s * 0.13 + 1.1));
    pass(M.c, P.x, STRETCH, lx, ly);                // short, fine smear
    pass(P.c, ctx, STRETCH * STEPS, lx, ly);        // long smear of the smear: smooth streaks
  }
  addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
