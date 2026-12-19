/**
 * Movable panels. On wide screens every panel sits in a dock (left, right or below
 * the toy) or floats over it; its header drags it to another place, and the docks' inner edges
 * resize them. The layout is remembered on the device. On phones and portrait tablets the panels
 * are bottom sheets, one at a time, opened from the menu at the bottom.
 * @module ui/dock
 */
import { escapeHtml as esc } from './dom.js';
import { STRINGS } from './strings.js';

/** @typedef {'left'|'right'|'bottom'} DockSide */
/** @typedef {DockSide|'float'} Place */
/**
 * @typedef {object} PanelPlace
 * @property {Place} dock
 * @property {number} order position in its dock
 * @property {boolean} open shown
 * @property {boolean} folded only the header shows
 * @property {number} x floating: left edge (px in the work area)
 * @property {number} y floating: top edge
 * @property {number} w floating: width
 * @property {number} h floating: height
 */
/** @typedef {{panels: Record<string, PanelPlace>, size: Record<DockSide, number>}} Layout */

/** localStorage key of the layout. */
const LAYOUT_KEY = 'amigurumi-designer/dock';
/** The panels in their first places. */
const DEFAULTS = Object.freeze({
  tools: { dock: 'left', order: 0, open: true },
  parts: { dock: 'left', order: 1, open: true },
  card: { dock: 'right', order: 0, open: true },
  pattern: { dock: 'right', order: 1, open: false },
  shapes: { dock: 'bottom', order: 0, open: true },
});
/** Width of the side docks and height of the bottom dock (px): first value and limits. */
export const SIZES = Object.freeze({
  left: { first: 260, min: 180, max: 520 },
  right: { first: 330, min: 180, max: 520 },
  bottom: { first: 176, min: 90, max: 320 },
});
const FLOAT = Object.freeze({ w: 320, h: 380, min: 160 });
const PLACES = ['left', 'right', 'bottom', 'float'];
/** A pointer within this distance (px) of an edge of the work area drops a panel into that dock. */
export const EDGE_PX = 90;
/** A header must move this far (px) before it drags. */
const DRAG_PX = 6;

/** Where the panels sit beside the toy (same rule as layout.css). */
export const WIDE = '(min-width: 900px) and (orientation: landscape)';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** @param {string[]} [ids] @returns {Layout} */
export function defaultLayout(ids = Object.keys(DEFAULTS)) {
  const panels = {};
  ids.forEach((id, i) => {
    const d = DEFAULTS[id] ?? { dock: 'right', order: 10 + i, open: true };
    panels[id] = { ...d, folded: false, x: 80 + 24 * i, y: 60 + 24 * i, w: FLOAT.w, h: FLOAT.h };
  });
  return {
    panels,
    size: { left: SIZES.left.first, right: SIZES.right.first, bottom: SIZES.bottom.first },
  };
}

/**
 * The layout from storage, checked: broken values fall back to the first ones, unknown panels
 * are dropped and missing ones added.
 * @param {unknown} raw parsed storage value
 * @param {string[]} ids the panels that exist
 * @returns {Layout}
 */
export function readLayout(raw, ids) {
  const base = defaultLayout(ids);
  if (!raw || typeof raw !== 'object') return base;
  const r = /** @type {any} */ (raw);
  for (const id of ids) {
    const p = r.panels?.[id];
    if (!p || typeof p !== 'object') continue;
    const b = base.panels[id];
    base.panels[id] = {
      dock: PLACES.includes(p.dock) ? p.dock : b.dock,
      order: isNum(p.order) ? p.order : b.order,
      open: typeof p.open === 'boolean' ? p.open : b.open,
      folded: p.folded === true,
      x: isNum(p.x) ? p.x : b.x,
      y: isNum(p.y) ? p.y : b.y,
      w: isNum(p.w) ? Math.max(FLOAT.min, p.w) : b.w,
      h: isNum(p.h) ? Math.max(FLOAT.min, p.h) : b.h,
    };
  }
  for (const side of /** @type {DockSide[]} */ (['left', 'right', 'bottom'])) {
    const v = r.size?.[side];
    if (isNum(v)) base.size[side] = clamp(v, SIZES[side].min, SIZES[side].max);
  }
  return base;
}

/**
 * The open panels of a dock, in order.
 * @param {Layout} layout
 * @param {Place} dock
 * @returns {string[]}
 */
export function panelsIn(layout, dock) {
  return Object.entries(layout.panels)
    .filter(([, p]) => p.dock === dock && p.open)
    .sort((a, b) => a[1].order - b[1].order)
    .map(([id]) => id);
}

/**
 * The layout with one panel changed.
 * @param {Layout} layout
 * @param {string} id
 * @param {Partial<PanelPlace>} patch
 * @returns {Layout}
 */
export function setPanel(layout, id, patch) {
  if (!layout.panels[id]) return layout;
  return { ...layout, panels: { ...layout.panels, [id]: { ...layout.panels[id], ...patch } } };
}

/**
 * Put a panel into a dock (before another panel there, or at its end), or let it float at a place.
 * It is opened and unfolded. The orders of the dock are renumbered 0, 1, 2 …
 * @param {Layout} layout
 * @param {string} id
 * @param {{dock: DockSide, before?: string|null} | {float: {x: number, y: number}}} place
 * @returns {Layout}
 */
export function placePanel(layout, id, place) {
  if (!layout.panels[id]) return layout;
  if ('float' in place) {
    return setPanel(layout, id, { dock: 'float', open: true, x: place.float.x, y: place.float.y });
  }
  const others = Object.entries(layout.panels)
    .filter(([pid, p]) => pid !== id && p.dock === place.dock)
    .sort((a, b) => a[1].order - b[1].order)
    .map(([pid]) => pid);
  const at = place.before ? others.indexOf(place.before) : -1;
  others.splice(at < 0 ? others.length : at, 0, id);
  let next = setPanel(layout, id, { dock: place.dock, open: true, folded: false });
  others.forEach((pid, order) => (next = setPanel(next, pid, { order })));
  return next;
}

/**
 * Which dock a pointer is over: near the left, right or bottom edge of the work area.
 * @param {{x: number, y: number}} point
 * @param {{left: number, top: number, right: number, bottom: number}} box the work area
 * @param {number} [edge]
 * @returns {DockSide|null}
 */
export function zoneAt(point, box, edge = EDGE_PX) {
  if (point.x < box.left || point.x > box.right || point.y < box.top || point.y > box.bottom) {
    return null;
  }
  if (point.y > box.bottom - edge) return 'bottom';
  if (point.x < box.left + edge) return 'left';
  if (point.x > box.right - edge) return 'right';
  return null;
}

/**
 * A floating panel kept inside the work area (at least its header stays reachable).
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @param {{w: number, h: number}} area
 */
export function clampFloat(rect, area) {
  const w = clamp(rect.w, FLOAT.min, Math.max(FLOAT.min, area.w));
  const h = clamp(rect.h, FLOAT.min, Math.max(FLOAT.min, area.h));
  return {
    x: clamp(rect.x, 0, Math.max(0, area.w - w)),
    y: clamp(rect.y, 0, Math.max(0, area.h - 48)),
    w,
    h,
  };
}

function loadLayout(ids) {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    return readLayout(raw ? JSON.parse(raw) : null, ids);
  } catch {
    return defaultLayout(ids); // storage blocked or damaged
  }
}

function saveLayout(layout) {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // storage blocked: the layout still works, just not remembered
  }
}

/**
 * @typedef {object} PanelDef
 * @property {string} id
 * @property {string} title
 * @property {string} [icon] for the phone menu
 */

/**
 * @param {{work: HTMLElement, docks: Record<DockSide, HTMLElement>, layer: HTMLElement,
 *   menu: HTMLElement, panels: PanelDef[], onChange?: () => void}} o
 */
export function createDock(o) {
  const wide = matchMedia(WIDE);
  const t = STRINGS.dock;
  const ids = o.panels.map((p) => p.id);
  let layout = loadLayout(ids);
  /** onChange is heard only after the dock is made. */
  let ready = false;
  /** Phones: the panel shown as a sheet, or null. */
  let sheet = /** @type {string|null} */ (null);

  /** @type {Record<string, HTMLElement>} */
  const els = {};
  for (const p of o.panels) {
    const el = document.createElement('section');
    el.className = 'dpanel';
    el.dataset.dpanel = p.id;
    el.innerHTML = `<header class="dpanel-head">
        <span class="dpanel-grip" aria-hidden="true">⠿</span>
        <span class="dpanel-name">${esc(p.title)}</span><span class="dpanel-sub"></span>
        <span class="dpanel-extra"></span>
        <button type="button" class="dpanel-btn" data-dock-act="fold" aria-label="${esc(t.fold)}" title="${esc(t.fold)}">▾</button>
        <button type="button" class="dpanel-btn" data-dock-act="close" aria-label="${esc(t.close)}" title="${esc(t.close)}">✕</button>
      </header>
      <div class="dpanel-body"></div>
      <span class="dpanel-resize" aria-hidden="true"></span>`;
    els[p.id] = el;
  }
  o.menu.innerHTML = o.panels
    .map(
      (p) =>
        `<button type="button" data-sheet="${p.id}" aria-pressed="false"><span aria-hidden="true">${p.icon ?? '•'}</span><span>${esc(p.title)}</span></button>`,
    )
    .join('');
  for (const side of /** @type {DockSide[]} */ (['left', 'right'])) {
    const grip = document.createElement('span');
    grip.className = 'dock-resizer';
    grip.dataset.resize = side;
    if (side === 'left') o.docks.left.after(grip);
    else o.docks.right.before(grip);
  }
  const bottomGrip = document.createElement('span');
  bottomGrip.className = 'dock-resizer bottom';
  bottomGrip.dataset.resize = 'bottom';
  o.docks.bottom.before(bottomGrip);

  function apply() {
    const isWide = wide.matches;
    document.body.classList.toggle('docked', isWide);
    for (const side of /** @type {DockSide[]} */ (['left', 'right', 'bottom'])) {
      const list = isWide ? panelsIn(layout, side) : [];
      for (const id of list) o.docks[side].append(els[id]);
      o.docks[side].hidden = !list.length;
      const grip = document.querySelector(`[data-resize=${side}]`);
      if (grip) grip.hidden = !list.length;
      o.docks[side].style.setProperty('--size', `${layout.size[side]}px`);
    }
    for (const id of ids) {
      const p = layout.panels[id];
      const el = els[id];
      el.classList.toggle('folded', isWide && p.folded);
      el.classList.toggle('floating', isWide && p.dock === 'float');
      el.classList.toggle('sheet', !isWide);
      if (!isWide) {
        o.layer.append(el);
        el.hidden = sheet !== id;
        el.style.cssText = '';
      } else if (p.dock === 'float') {
        o.layer.append(el);
        el.hidden = !p.open;
        const area = o.work.getBoundingClientRect();
        const r = clampFloat(p, { w: area.width, h: area.height });
        Object.assign(el.style, {
          left: `${r.x}px`,
          top: `${r.y}px`,
          width: `${r.w}px`,
          height: `${r.h}px`,
        });
      } else {
        // A closed panel stays in the page (hidden), so what it holds can still be found.
        if (!p.open) o.layer.append(el);
        el.hidden = !p.open;
        el.style.cssText = '';
      }
      el.querySelector('[data-dock-act=fold]').textContent = p.folded ? '▸' : '▾';
    }
    for (const b of o.menu.querySelectorAll('[data-sheet]')) {
      b.setAttribute('aria-pressed', String(sheet === b.dataset.sheet));
    }
    document.body.classList.toggle('sheet-open', !isWide && !!sheet);
    if (ready) o.onChange?.();
  }

  function change(next) {
    layout = next;
    saveLayout(layout);
    apply();
  }

  // ---------- header buttons, phone menu ----------
  document.addEventListener('click', (e) => {
    const act = /** @type {HTMLElement} */ (e.target).closest('.dpanel-head [data-dock-act]');
    if (act) {
      const id = act.closest('[data-dpanel]').dataset.dpanel;
      if (act.dataset.dockAct === 'close') return show(id, false);
      return change(setPanel(layout, id, { folded: !layout.panels[id].folded }));
    }
  });
  o.menu.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-sheet]');
    if (!b) return;
    sheet = sheet === b.dataset.sheet ? null : b.dataset.sheet;
    apply();
  });

  // ---------- dragging a panel by its header (wide screens) ----------
  const hint = document.createElement('div');
  hint.className = 'dock-hint';
  hint.hidden = true;
  o.work.append(hint);
  for (const id of ids) {
    const head = els[id].querySelector('.dpanel-head');
    head.addEventListener('pointerdown', (down) => {
      if (!wide.matches || down.button > 0) return;
      if (/** @type {HTMLElement} */ (down.target).closest('button, input, select, a')) return;
      const el = els[id];
      const start = el.getBoundingClientRect();
      let moving = false;
      let target = /** @type {any} */ (null);
      const move = (e) => {
        const dx = e.clientX - down.clientX;
        const dy = e.clientY - down.clientY;
        if (!moving && Math.hypot(dx, dy) < DRAG_PX) return;
        if (!moving) {
          moving = true;
          el.classList.add('dragging');
          Object.assign(el.style, {
            width: `${start.width}px`,
            height: `${Math.min(start.height, 360)}px`,
          });
          document.body.append(el);
          el.classList.add('floating');
        }
        Object.assign(el.style, { left: `${start.left + dx}px`, top: `${start.top + dy}px` });
        const area = o.work.getBoundingClientRect();
        const zone = zoneAt({ x: e.clientX, y: e.clientY }, area);
        target = zone ? { dock: zone, before: panelUnder(zone, e.clientX, e.clientY, id) } : null;
        showHint(zone, area);
      };
      const up = (e) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        hint.hidden = true;
        el.classList.remove('dragging');
        if (!moving) return;
        const area = o.work.getBoundingClientRect();
        if (e.type === 'pointerup' && target) change(placePanel(layout, id, target));
        else {
          const r = el.getBoundingClientRect();
          const placed = placePanel(layout, id, {
            float: { x: r.left - area.left, y: r.top - area.top },
          });
          const keep = layout.panels[id].dock === 'float';
          change(
            setPanel(placed, id, {
              w: keep
                ? layout.panels[id].w
                : Math.max(FLOAT.min, Math.min(start.width, FLOAT.w + 80)),
              h: keep ? layout.panels[id].h : Math.max(FLOAT.min, Math.min(start.height, FLOAT.h)),
            }),
          );
        }
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    // A floating panel's corner resizes it.
    els[id].querySelector('.dpanel-resize').addEventListener('pointerdown', (down) => {
      if (layout.panels[id].dock !== 'float') return;
      down.preventDefault();
      const p = layout.panels[id];
      const move = (e) => {
        Object.assign(els[id].style, {
          width: `${Math.max(FLOAT.min, p.w + e.clientX - down.clientX)}px`,
          height: `${Math.max(FLOAT.min, p.h + e.clientY - down.clientY)}px`,
        });
      };
      const up = (e) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        change(
          setPanel(layout, id, {
            w: Math.max(FLOAT.min, p.w + e.clientX - down.clientX),
            h: Math.max(FLOAT.min, p.h + e.clientY - down.clientY),
          }),
        );
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  }

  /** The panel of a dock under the pointer (the dragged one is dropped before it). */
  function panelUnder(side, x, y, self) {
    for (const pid of panelsIn(layout, side)) {
      if (pid === self) continue;
      const r = els[pid].getBoundingClientRect();
      const before = side === 'bottom' ? x < r.left + r.width / 2 : y < r.top + r.height / 2;
      if (side === 'bottom' ? x < r.right : y < r.bottom)
        return before ? pid : nextOf(side, pid, self);
    }
    return null;
  }
  const nextOf = (side, pid, self) => {
    const list = panelsIn(layout, side).filter((p) => p !== self);
    return list[list.indexOf(pid) + 1] ?? null;
  };

  function showHint(zone, area) {
    hint.hidden = !zone;
    if (!zone) return;
    const size = zone === 'bottom' ? 110 : 220;
    Object.assign(hint.style, {
      left: zone === 'right' ? `${area.width - size}px` : '0px',
      top: zone === 'bottom' ? `${area.height - size}px` : '0px',
      width: zone === 'bottom' ? '100%' : `${size}px`,
      height: zone === 'bottom' ? `${size}px` : '100%',
    });
    hint.textContent = t.dropHere;
  }

  // ---------- resizing the docks ----------
  document.addEventListener('pointerdown', (down) => {
    const grip = /** @type {HTMLElement} */ (down.target).closest('[data-resize]');
    if (!grip || !wide.matches) return;
    down.preventDefault();
    const side = /** @type {DockSide} */ (grip.dataset.resize);
    const first = layout.size[side];
    const sizeAt = (e) => {
      const d =
        side === 'left'
          ? e.clientX - down.clientX
          : side === 'right'
            ? down.clientX - e.clientX
            : down.clientY - e.clientY;
      return clamp(first + d, SIZES[side].min, SIZES[side].max);
    };
    const move = (e) => o.docks[side].style.setProperty('--size', `${sizeAt(e)}px`);
    const up = (e) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      change({ ...layout, size: { ...layout.size, [side]: sizeAt(e) } });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });

  wide.addEventListener('change', () => {
    sheet = null;
    apply();
  });
  window.addEventListener('resize', () => {
    if (wide.matches && ids.some((id) => layout.panels[id].dock === 'float')) apply();
  });

  /** Show or close a panel (phones: its sheet). */
  function show(id, on) {
    if (!wide.matches) {
      sheet = on ? id : sheet === id ? null : sheet;
      return apply();
    }
    change(setPanel(layout, id, on ? { open: true, folded: false } : { open: false }));
  }

  apply();
  ready = true;
  return {
    /** @param {string} id @returns {HTMLElement} */
    body: (id) => /** @type {HTMLElement} */ (els[id].querySelector('.dpanel-body')),
    /** @param {string} id @returns {HTMLElement} room for buttons in the header */
    extra: (id) => /** @type {HTMLElement} */ (els[id].querySelector('.dpanel-extra')),
    /** @param {string} id @returns {HTMLElement} the whole panel */
    section: (id) => els[id],
    /** @param {string} id @param {string} text shown after the panel's name */
    setSub(id, text) {
      const sub = els[id].querySelector('.dpanel-sub');
      if (sub.textContent !== text) sub.textContent = text;
    },
    show,
    /** @param {string} id @returns {boolean} the panel is on screen */
    shown: (id) => (wide.matches ? layout.panels[id].open : sheet === id),
    /** @param {string} id */
    toggle(id) {
      show(id, !(wide.matches ? layout.panels[id].open : sheet === id));
    },
    /** Phones: close the open sheet (no change on wide screens). */
    closeSheet() {
      if (sheet) {
        sheet = null;
        apply();
      }
    },
    /** @returns {boolean} the panels sit beside the toy */
    wide: () => wide.matches,
    /** Put every panel back in its first place. */
    reset() {
      change(defaultLayout(ids));
    },
  };
}
