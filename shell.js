// Shared by the main page and /addons/: light / dark button, phone menu, top bar line, vines, steel buttons.
(function () {
  const root = document.documentElement, body = document.body;

  // Vines burn in as you scroll. --grow sits on the two vines only, so the page itself never restyles.
  const bar = document.querySelector('.topbar'), vines = document.querySelectorAll('.vine');
  let queued = false;
  function onScroll() {
    queued = false;
    const max = root.scrollHeight - innerHeight, g = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 1;
    window.vyrGrow = g;
    vines.forEach(v => v.style.setProperty('--grow', g.toFixed(4)));
    bar.classList.toggle('scrolled', scrollY > 24);
    body.classList.toggle('deep', scrollY > innerHeight * 0.5);
  }
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  addEventListener('load', ask);
  onScroll();

  // Decorations off screen hold still, so only what you can see costs anything
  const restIo = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('resting', !e.isIntersecting)), { rootMargin: '80px' });
  document.querySelectorAll('.frame, .chrome, .band').forEach(el => restIo.observe(el));

  // Sun / moon button, remembered per visitor
  const themeBtn = document.getElementById('theme-btn');
  const label = () => themeBtn.setAttribute('aria-label', root.dataset.theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode');
  themeBtn.addEventListener('click', () => {
    const light = root.dataset.theme !== 'light';
    if (light) root.dataset.theme = 'light'; else delete root.dataset.theme;
    try { localStorage.setItem('vyrzou-theme', light ? 'light' : 'dark'); } catch (e) {}
    label();
  });
  label();

  // Phones and tablets: the menu fills the screen
  const menuBtn = document.getElementById('menu-btn'), nav = document.getElementById('menu'), main = document.querySelector('main');
  function menu(open) {
    body.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', open);
    menuBtn.firstChild.textContent = open ? 'Close' : 'Menu';
    main.inert = open;
  }
  menuBtn.addEventListener('click', () => menu(!body.classList.contains('menu-open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) menu(false); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && body.classList.contains('menu-open')) { menu(false); menuBtn.focus(); } });
  matchMedia('(min-width: 961px)').addEventListener('change', () => menu(false));

  // The moving light on a steel button: a clipped layer for the glint, and a star at the tip
  window.vyrBlade = node => {
    node.classList.add('blade');
    node.insertAdjacentHTML('afterbegin', '<i class="glint"></i>');
    node.insertAdjacentHTML('beforeend', '<svg class="flare" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0c.5 8.2 3.8 11.5 12 12-8.2.5-11.5 3.800-12 12-.5-8.200-3.800-11.500-12-12C8.200 11.500 11.500 8.200 12 0z"/></svg>');
    return node;
  };
  document.querySelectorAll('.btn.steel').forEach(window.vyrBlade);
})();
