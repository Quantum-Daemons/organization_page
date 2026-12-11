// Quantum Daemons: the views, the tiles of "What you can check today", and the chart tooltips.
// Without this file every view shows in order and every tile is open; index.html's head has already set
// data-view from the address, so the first view is drawn before this runs.
(() => {
  'use strict';
  const root = document.documentElement;
  const VIEWS = ['overview', 'work', 'search', 'upstream', 'updates', 'labels', 'not', 'next', 'about', 'contact'];
  // Anchors that links from before the views may carry (#check …) open the same view.
  const LEGACY = { top: 'overview', overview: 'overview', check: 'work', search: 'search', upstream: 'upstream', updates: 'updates',
    labels: 'labels', not: 'not', next: 'next', about: 'about', contact: 'contact' };
  const sections = new Map([...document.querySelectorAll('main > section[data-view-id]')].map((s) => [s.dataset.viewId, s]));
  const navList = document.querySelector('.views-nav ul');
  const navLinks = [...document.querySelectorAll('.views-nav a')];
  const NAME = 'Quantum Daemons';

  // In-page links name sections and items by id, so that they work without this file; with it, they name views.
  for (const a of document.querySelectorAll('a[href^="#"]')) {
    const id = a.getAttribute('href').slice(1);
    if (!id || id.startsWith('/')) continue;
    if (LEGACY[id]) a.setAttribute('href', `#/${LEGACY[id]}`);
    else if (/^w-/.test(id) && document.getElementById(id)) a.setAttribute('href', `#/work/${id}`);
  }

  // ---------- Tiles: each opens from its title; a filter by area; open or close all ----------
  const register = document.querySelector('#check .register');
  const tiles = register ? [...register.children] : [];
  const AREAS = [['', 'All'], ['testbed', 'Testbed'], ['upstream', 'Upstream'], ['pki', 'PKI, TLS and OpenPGP'],
    ['qsh', 'QSH'], ['qc', 'Quantum computing']];
  const toggles = new Map();
  const setOpen = (tile, open) => {
    const b = toggles.get(tile);
    if (!b) return;
    b.setAttribute('aria-expanded', String(open));
    tile.classList.toggle('open', open);
    if (open) for (const v of tile.querySelectorAll('video[preload="none"]')) v.preload = 'metadata';
    syncAll();
  };
  for (const tile of tiles) {
    const h3 = tile.querySelector('.tile-head h3');
    const body = tile.querySelector('.tile-body');
    if (!h3 || !body) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile-toggle';
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', body.id);
    b.append(...h3.childNodes);
    h3.append(b);
    toggles.set(tile, b);
    b.addEventListener('click', () => setOpen(tile, b.getAttribute('aria-expanded') !== 'true'));
  }

  if (toggles.size) root.classList.add('tiles-ready');
  let allButton = null;
  const shown = document.createElement('p');
  shown.className = 'shown';
  shown.setAttribute('aria-live', 'polite');
  const visible = () => tiles.filter((t) => !t.hidden);
  function syncAll() {
    if (!allButton) return;
    const open = visible().length > 0 && visible().every((t) => t.classList.contains('open'));
    allButton.textContent = open ? 'Close all' : 'Open all';
  }
  if (register && tiles.length) {
    const tools = document.createElement('div');
    tools.className = 'tools';
    tools.setAttribute('role', 'group');
    tools.setAttribute('aria-label', 'Show items by area');
    const buttons = [];
    const filter = (area) => {
      for (const t of tiles) t.hidden = area !== '' && !(t.dataset.areas || '').split(' ').includes(area);
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.area === area));
      const n = visible().length;
      const label = AREAS.find(([a]) => a === area)[1];
      shown.textContent = area === '' ? `Showing all ${n} items.` : `Showing ${n} of ${tiles.length} items: ${label}.`;
      syncAll();
    };
    for (const [area, label] of AREAS) {
      const count = area === '' ? tiles.length : tiles.filter((t) => (t.dataset.areas || '').split(' ').includes(area)).length;
      if (!count) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.area = area;
      b.setAttribute('aria-pressed', 'false');
      const n = document.createElement('span');
      n.className = 'n';
      n.textContent = ` ${count}`;
      b.append(label, n);
      b.addEventListener('click', () => filter(area));
      buttons.push(b);
      tools.append(b);
    }
    allButton = document.createElement('button');
    allButton.type = 'button';
    allButton.className = 'allc';
    allButton.addEventListener('click', () => {
      const open = allButton.textContent === 'Open all';
      for (const t of visible()) setOpen(t, open);
    });
    tools.append(allButton);
    register.before(tools, shown);
    filter('');
  }

  // ---------- Previous and next view at the end of each view ----------
  const titleOf = (view) => {
    const a = navLinks.find((l) => l.getAttribute('href') === `#/${view}`);
    return a ? a.textContent.trim() : view;
  };
  VIEWS.forEach((view, i) => {
    const s = sections.get(view);
    const wrap = s && s.querySelector(':scope > .wrap');
    if (!wrap) return;
    const nav = document.createElement('nav');
    nav.className = 'pager';
    nav.setAttribute('aria-label', 'Previous and next');
    if (i > 0) {
      const a = document.createElement('a');
      a.href = `#/${VIEWS[i - 1]}`;
      a.textContent = `← ${titleOf(VIEWS[i - 1])}`;
      nav.append(a);
    }
    if (i < VIEWS.length - 1) {
      const a = document.createElement('a');
      a.href = `#/${VIEWS[i + 1]}`;
      a.className = 'next-v';
      a.textContent = `${titleOf(VIEWS[i + 1])} →`;
      nav.append(a);
    }
    wrap.append(nav);
  });

  // ---------- Views ----------
  function parse(hash) {
    let h = (hash || '').replace(/^#/, '');
    try { h = decodeURIComponent(h); } catch { /* keep it as it is */ }
    if (!h) return { view: 'overview' };
    if (h.startsWith('/')) {
      const [view, item] = h.slice(1).split('/');
      return VIEWS.includes(view) ? { view, item } : { view: 'overview' };
    }
    if (LEGACY[h]) return { view: LEGACY[h], legacy: true };
    const el = document.getElementById(h);
    const s = el && el.closest('main > section[data-view-id]');
    return s ? { view: s.dataset.viewId, target: el } : { view: 'overview' };
  }

  // Scroll the bar's row of views just enough to show the current one (on a narrow screen the row scrolls sideways).
  function revealInBar(link) {
    if (!navList || !link || !navList.clientWidth) return;
    const pad = 28;
    const r = link.getBoundingClientRect();
    const u = navList.getBoundingClientRect();
    if (r.left < u.left + pad) navList.scrollLeft += r.left - u.left - pad;
    else if (r.right > u.right - pad) navList.scrollLeft += r.right - u.right + pad;
  }

  function show(state, moved) {
    root.dataset.view = state.view;
    if (state.legacy) history.replaceState(null, '', `#/${state.view}`);
    let current = null;
    for (const a of navLinks) {
      if (a.getAttribute('href') === `#/${state.view}`) { a.setAttribute('aria-current', 'page'); current = a; }
      else a.removeAttribute('aria-current');
    }
    revealInBar(current);
    const s = sections.get(state.view);
    const heading = s && s.querySelector('h1, h2');
    document.title = state.view === 'overview' || !heading ? NAME : `${heading.textContent.trim()} · ${NAME}`;
    if (state.view === 'work' && state.item) {
      const tile = document.getElementById(state.item);
      if (tile && tiles.includes(tile)) {
        if (tile.hidden) document.querySelector('.tools button[data-area=""]')?.click();
        setOpen(tile, true);
        tile.scrollIntoView();
        toggles.get(tile)?.focus({ preventScroll: true });
        return;
      }
    }
    if (state.target) {
      const tile = state.target.closest('#check .register > li');
      if (tile) setOpen(tile, true);
      state.target.scrollIntoView();
      return;
    }
    if (moved) {
      window.scrollTo(0, 0);
      heading?.focus({ preventScroll: true });
    }
  }

  root.classList.add('spa');
  addEventListener('hashchange', () => show(parse(location.hash), true));
  addEventListener('resize', () => revealInBar(navLinks.find((a) => a.hasAttribute('aria-current'))), { passive: true });
  show(parse(location.hash), false);
})();

// Details for the evidence charts on hover (mouse, pen) and keyboard focus. Every value is also printed and in the table views.
(() => {
  const tip = document.createElement('div');
  tip.className = 'viz-tip';
  tip.id = 'viz-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);
  const place = (x, y) => {
    const r = tip.getBoundingClientRect();
    let left = x + 14, top = y + 16;
    if (left + r.width > innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > innerHeight - 8) top = y - r.height - 12;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = Math.max(8, top) + 'px';
  };
  let focused = null;
  const placeAt = (el) => { const r = el.getBoundingClientRect(); place(r.left + Math.min(r.width / 2, 160), r.bottom - 10); };
  for (const el of document.querySelectorAll('[data-tip]')) {
    el.tabIndex = 0;
    el.addEventListener('focus', () => {
      if (!el.matches(':focus-visible')) return; // a mouse click: the hover tooltip already covers it
      focused = el;
      tip.textContent = el.dataset.tip;
      tip.hidden = false;
      placeAt(el);
      el.setAttribute('aria-describedby', 'viz-tip');
    });
    el.addEventListener('blur', () => { focused = null; tip.hidden = true; el.removeAttribute('aria-describedby'); });
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      tip.textContent = el.dataset.tip;
      tip.hidden = false;
      place(e.clientX, e.clientY);
    });
    el.addEventListener('pointermove', (e) => { if (!tip.hidden) place(e.clientX, e.clientY); });
    el.addEventListener('pointerleave', () => { if (focused) { tip.textContent = focused.dataset.tip; placeAt(focused); } else tip.hidden = true; });
  }
  // Keep a keyboard-focused tooltip with its row while the page scrolls; hide a hover tooltip.
  addEventListener('scroll', () => { if (focused) placeAt(focused); else tip.hidden = true; }, { passive: true });
})();
