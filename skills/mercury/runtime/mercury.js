/**
 * Liquid metal for ordinary HTML. No dependencies.
 *
 *   <button data-mercury="chrome">↑</button>                         an outline of liquid metal
 *   <button data-mercury="midas" data-mercury-form="solid">Pay</button>   a whole piece of it
 *   <div data-mercury="onyx" data-mercury-form="pool"><i data-mercury-drop></i></div>   beads that run together
 *
 *   import { mercury } from './mercury.js';
 *   const metal = mercury();          // the whole page, or pass an element
 *
 * One WebGL context serves the whole page. Each element gets a small plain canvas of its own, so the metal
 * scrolls, stacks, clips and transforms with the element it belongs to.
 */
import { BAKE_VERT, BAKE, VERT, METAL } from './shaders.js';

/** Lengths in CSS px. See references/materials.md for what each one does to the picture. */
export const PROFILES = {
  chrome: { studio: 0, f0: [0.90, 0.905, 0.91], rough: 0.08, exposure: 1.0, width: 3.5, bezel: 9, flow: 1, sweep: 1, speed: 0.55, grain: 30, fringe: 0.07, iridescence: 0.05, shadow: 0.34, glow: 0.02 },
  midas:  { studio: 1, f0: [1.0, 0.60, 0.16], rough: 0.18, exposure: 0.98, width: 4, bezel: 14, flow: 1.1, sweep: 0.35, speed: 0.34, grain: 34, fringe: 0.6, iridescence: 0.25, shadow: 0.34, glow: 0.055 },
  onyx:   { studio: 2, f0: [0.075, 0.08, 0.092], rough: 0.09, exposure: 1.0, width: 4, bezel: 14, flow: 1, sweep: 0.25, speed: 0.42, grain: 30, fringe: 1, iridescence: 1, shadow: 0.30, glow: 0 },
};
const BLEED = 18, BALL = 512, MAX_DROPS = 12, WAVE_S = 0.9, IDLE_GAP = 1000 / 31;
const media = (q) => typeof matchMedia === 'function' && matchMedia(q).matches;
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const ease = (from, to, dt, rate) => { const n = to + (from - to) * Math.exp(-dt * rate); return Math.abs(n - to) < 0.002 ? to : n; };

export function mercury(root = document, options = {}) {
  const host = root === document ? document.documentElement : root;
  if (options.forceFallback || media('(prefers-contrast: more)') || media('(forced-colors: active)')) return fallback(host, options.forceFallback ? 'asked for' : 'high contrast');
  try { return new Metal(host, options); } catch (e) {
    if (!(e instanceof NoGpu)) console.warn(e);
    host.querySelectorAll('.mercury-canvas').forEach((c) => c.remove());
    return fallback(host, e.message);
  }
}
class NoGpu extends Error {}

/** The stylesheet's painted gradient stays on. Same methods, so callers never branch. */
function fallback(host, reason) {
  const mark = () => all(host).forEach((el) => { el.dataset.mercuryState = 'css'; if (el.dataset.mercuryWidth) el.style.setProperty('--mercury-width', el.dataset.mercuryWidth + 'px'); });
  mark(); const mo = new MutationObserver(mark); mo.observe(host, { childList: true, subtree: true });
  const no = () => {};
  return { active: false, reason, refresh: mark, invalidate: no, set: no, setLight: no, ripple: no, destroy: () => mo.disconnect(), stats: () => ({ active: false, reason }) };
}
const all = (host) => [...(host.matches('[data-mercury]') ? [host] : []), ...host.querySelectorAll('[data-mercury]')];

class Metal {
  constructor(host, options) {
    this.host = host; this.options = options; this.active = true;
    this.maxDpr = options.maxDpr ?? 2; this.turn = ((options.light?.azimuth ?? 0) * Math.PI) / 180;
    this.reduced = media('(prefers-reduced-motion: reduce)');
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 512;
    const gl = this.gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: !options.allowSoftware });
    if (!gl) throw new NoGpu('no hardware WebGL2');
    this.items = new Map(); this.balls = new Map(); this.frames = 0; this.draws = 0; this.raf = 0; this.time = 0; this.last = 0; this.cleanup = [];
    this.initGl();
    this.ro = new ResizeObserver((l) => { for (const e of l) { const i = this.items.get(e.target); if (i) i.stale = true; } this.wake(); });
    this.io = new IntersectionObserver((l) => { for (const e of l) { const i = this.items.get(e.target); if (i) { i.seen = e.isIntersecting; if (i.seen) i.dirty = true; } } this.wake(); }, { rootMargin: '40px' });
    this.refresh(); this.listen();
  }

  initGl() {
    const { gl } = this;
    this.bakeP = this.program(BAKE_VERT, BAKE); this.metalP = this.program(VERT, METAL);
    this.vao = gl.createVertexArray(); this.fbo = gl.createFramebuffer(); this.balls.clear();
  }
  program(vs, fs) {
    const { gl } = this, prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('mercury shader: ' + gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    const loc = {}, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(prog, i).name; loc[name.replace('[0]', '')] = gl.getUniformLocation(prog, name); }
    return { prog, loc };
  }

  /** Light a ball of this metal, once. Smaller copies of it keep a 3 px outline from sparkling. */
  ball(m) {
    const key = [m.studio, m.f0, m.rough, m.exposure].join();
    let t = this.balls.get(key); if (t) return t;
    const { gl, bakeP: { prog, loc } } = this; t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 10, gl.SRGB8_ALPHA8, BALL, BALL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, BALL, BALL); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.useProgram(prog); gl.bindVertexArray(this.vao);
    gl.uniform3fv(loc.uF0, m.f0); gl.uniform1f(loc.uRough, m.rough); gl.uniform1f(loc.uExposure, m.exposure); gl.uniform1i(loc.uStudio, m.studio);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.generateMipmap(gl.TEXTURE_2D);
    this.balls.set(key, t); return t;
  }

  /** Re-read the markup. Runs by itself when elements are added, removed or re-marked. */
  refresh() {
    const now = new Set(all(this.host));
    for (const [el, i] of this.items) if (!now.has(el) || !el.contains(i.canvas)) { i.canvas.remove(); this.ro.unobserve(el); this.io.unobserve(el); this.items.delete(el); }
    for (const el of now) {
      let i = this.items.get(el);
      if (!i) {
        const canvas = document.createElement('canvas'); canvas.className = 'mercury-canvas'; canvas.setAttribute('aria-hidden', 'true');
        i = { el, canvas, ctx: canvas.getContext('2d'), seen: true, seed: (this.items.size * 1.618) % 7, near: { x: 0, y: 0, v: 0, to: 0 }, wave: { x: 0, y: 0, t: WAVE_S }, busy: 0, head: 0, live: {}, trails: new Map(), over: {} };
        el.prepend(canvas); this.items.set(el, i); this.ro.observe(el); this.io.observe(el);
      }
      this.read(i);
    }
    this.wake();
  }

  read(i) {
    const d = i.el.dataset, base = PROFILES[d.mercury] ?? PROFILES.chrome;
    i.own = { ...base, ...this.options.material, ...(d.mercuryOptions ? JSON.parse(d.mercuryOptions) : {}), ...(d.mercuryWidth ? { width: +d.mercuryWidth } : {}), ...i.over };
    i.calm = i.own.calm ?? (i.el.textContent.trim() ? 1 : 0); i.form = { solid: 1, pool: 2 }[d.mercuryForm] ?? 0;
    i.drops = i.form === 2 ? [...i.el.querySelectorAll('[data-mercury-drop]')] : [];
    if (i.drops.length * 2 > MAX_DROPS) throw new Error('mercury: a pool can hold up to 6 drops.');
    i.el.dataset.mercuryState = 'on'; i.stale = true;
  }

  layout(i) {
    i.stale = false; i.dirty = true;
    const { el } = i, st = getComputedStyle(el), w = el.offsetWidth, h = el.offsetHeight, dpr = Math.min(devicePixelRatio || 1, this.maxDpr);
    const rad = st.borderTopLeftRadius, v = parseFloat(rad) || 0, pct = rad.includes('%');
    i.oval = pct && v >= 50 && Math.abs(w - h) > 1; i.r = Math.max(0.5, Math.min(pct ? (v / 100) * Math.min(w, h) : v, w / 2, h / 2));
    if (i.form === 1 && i.calm) {
      const g = document.createRange(), o = el.getBoundingClientRect(), k = o.width ? w / o.width : 1; g.setStartAfter(i.canvas); g.setEndAfter(el.lastChild);
      const b = g.getBoundingClientRect(); i.words = [(b.left + b.width / 2 - o.left) * k, (b.top + b.height / 2 - o.top) * k, (b.width / 2) * k, (b.height / 2) * k];
    }
    const bleed = this.room(el);
    if (w !== i.w || h !== i.h || dpr !== i.dpr || bleed !== i.bleed) {
      Object.assign(i, { w, h, dpr, bleed }); i.cw = Math.ceil((w + bleed * 2) * dpr); i.ch = Math.ceil((h + bleed * 2) * dpr);
      i.canvas.width = i.cw; i.canvas.height = i.ch;
    }
    Object.assign(i.canvas.style, { left: -bleed - el.clientLeft + 'px', top: -bleed - el.clientTop + 'px', width: i.cw / dpr + 'px', height: i.ch / dpr + 'px' });
    i.page = this.behind(el); const own = this.colour(el); i.face = own ?? i.page; i.hug = own ? 1 : 0; // a face of its own must never show outside the metal
  }
  /** Space round the element for swelling and shadow, less where it would make a page or a scrolling box scroll. */
  room(el) {
    const r = el.getBoundingClientRect(); let n = el.parentElement, room = BLEED;
    while (n && n !== document.documentElement && n !== document.body && getComputedStyle(n).overflowX === 'visible') n = n.parentElement;
    const page = !n || n === document.documentElement || n === document.body, b = page ? null : n.getBoundingClientRect();
    const right = page ? document.documentElement.clientWidth - r.right : b.left + n.clientLeft + n.clientWidth - r.right;
    const under = page ? Math.max(document.body.scrollHeight, innerHeight) - r.bottom - scrollY : BLEED;
    for (const gap of [right, under]) if (gap >= 0) room = Math.min(room, gap);
    return Math.max(3, Math.floor(room));
  }
  /** The nearest solid colour the metal can pick up. */
  behind(el) { for (let n = el.parentElement; n; n = n.parentElement) { const c = this.colour(n); if (c) return c; } return [1, 1, 1]; }
  colour(el) {
    if (el.dataset.mercuryReflect) return this.parse(el.dataset.mercuryReflect);
    const c = this.parse(getComputedStyle(el).backgroundColor); return c && c[3] > 0.5 ? c : null;
  }
  parse(css) {
    this.seenColours ??= new Map(); if (this.seenColours.has(css)) return this.seenColours.get(css);
    const x = (this.px ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }));
    x.clearRect(0, 0, 1, 1); x.fillStyle = css; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data, c = [toLin(d[0] / 255), toLin(d[1] / 255), toLin(d[2] / 255), d[3] / 255];
    this.seenColours.set(css, c); return c;
  }

  listen() {
    const on = (t, type, fn, o) => { t.addEventListener(type, fn, o); this.cleanup.push(() => t.removeEventListener(type, fn, o)); };
    const mo = new MutationObserver((list) => {
      let again = false;
      for (const r of list) {
        if (r.type === 'childList') { if ([...r.addedNodes, ...r.removedNodes].some((n) => n.nodeType === 1 && !n.classList.contains('mercury-canvas') && (n.matches('[data-mercury], [data-mercury-drop]') || n.querySelector('[data-mercury], [data-mercury-drop]')) || (n.classList?.contains('mercury-canvas') && r.removedNodes.length))) again = true; continue; }
        const i = this.items.get(r.target);
        if (/^data-mercury(-form|-width|-options)?$/.test(r.attributeName)) again = true;
        else if (i) i.stale = true; else if (r.target.dataset?.mercuryDrop === undefined) for (const j of this.items.values()) if (r.target.contains(j.el)) j.stale = true;
      }
      if (again) this.refresh(); else this.wake();
    });
    mo.observe(this.host, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'aria-busy', 'aria-checked', 'aria-selected', 'aria-pressed', 'hidden', 'data-theme', 'data-mercury', 'data-mercury-form', 'data-mercury-width', 'data-mercury-options', 'data-mercury-on', 'data-mercury-progress', 'data-mercury-reflect'] });
    this.cleanup.push(() => mo.disconnect(), () => this.ro.disconnect(), () => this.io.disconnect());
    const lively = () => { this.livelyUntil = performance.now() + 700; this.wake(); };
    // Colours change with hover and themes, so read them again once the change has finished.
    for (const t of ['transitionrun', 'animationstart', 'input']) on(this.host, t, lively, { passive: true });
    on(this.host, 'transitionend', (e) => { if (/color|background|radius/.test(e.propertyName)) for (const i of this.items.values()) if (e.target.contains(i.el)) i.stale = true; lively(); }, { passive: true });
    for (const t of ['focusin', 'focusout']) on(this.host, t, (e) => { for (const i of this.items.values()) if (i.el.contains(e.target) && !i.el.dataset.mercuryProgress && e.target.matches(':focus-visible') && t === 'focusin' && !this.pressing) this.ripple(i.el); lively(); });
    on(window, 'pointermove', (e) => {
      if (this.reduced || e.pointerType === 'touch') return;
      for (const i of this.items.values()) {
        if (!i.seen || i.form === 2) continue;
        const r = i.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, dx = Math.max(-x, x - r.width, 0), dy = Math.max(-y, y - r.height, 0), far = Math.hypot(dx, dy);
        i.near.to = Math.max(0, 1 - far / 46); if (i.near.to) { const k = r.width ? i.w / r.width : 1; i.near.tx = x * k; i.near.ty = y * k; if (i.near.v < 0.02) { i.near.x = i.near.tx; i.near.y = i.near.ty; } this.wake(); }
      }
    }, { passive: true });
    on(document, 'pointerleave', () => { for (const i of this.items.values()) i.near.to = 0; });
    on(this.host, 'pointerdown', (e) => {
      this.pressing = true; setTimeout(() => { this.pressing = false; }, 0); lively();
      const el = e.target.closest?.('[data-mercury]'), i = el && this.items.get(el); if (!i) return;
      const r = el.getBoundingClientRect(); i.from = [e.clientX - r.left, e.clientY - r.top];
      if (el.matches('button, a, [role], label, [data-mercury-press]') && i.form < 2) this.ripple(el, ...i.from);
    }, { passive: true });
    on(document, 'visibilitychange', () => this.wake());
    on(window, 'resize', () => { for (const i of this.items.values()) i.stale = true; this.wake(); });
    on(this.canvas, 'webglcontextlost', (e) => { e.preventDefault(); this.active = false; cancelAnimationFrame(this.raf); this.raf = 0; for (const i of this.items.values()) { i.canvas.hidden = true; i.el.dataset.mercuryState = 'css'; } });
    on(this.canvas, 'webglcontextrestored', () => { this.active = true; this.initGl(); for (const i of this.items.values()) { i.canvas.hidden = false; i.el.dataset.mercuryState = 'on'; i.stale = true; } this.wake(); });
  }

  /* ---------- public ---------- */

  invalidate() { for (const i of this.items.values()) i.stale = true; this.wake(); }
  /** Turn the studio lights, in degrees clockwise. */
  setLight({ azimuth }) { this.turn = (azimuth * Math.PI) / 180; this.invalidate(); }
  set(el, next) { const i = this.items.get(el); if (i) { Object.assign(i.over, next); this.read(i); this.wake(); } }
  /** Send a ring through the metal from a point in the element, or from its middle. */
  ripple(el, x, y) { const i = this.items.get(el); if (i && !this.reduced) { i.wave = { x: x ?? i.w / 2, y: y ?? i.h / 2, t: 0 }; this.wake(); } }
  stats() { return { active: this.active, pieces: this.items.size, frames: this.frames, draws: this.draws, awake: !!this.raf, canvas: [this.canvas.width, this.canvas.height] }; }
  /** Milliseconds per redraw of everything on screen, with the GPU at full clock: all of it, the metal alone, the copy, and the script. */
  benchmark(n = 50) {
    const { gl } = this, px = new Uint8Array(4), list = [...this.items.values()].filter((i) => i.seen && i.w), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const run = (skip) => { this.skipCopy = skip; sync(); const t = performance.now(); let js = 0; for (let j = 0; j < n; j++) { this.time += 0.016; const a = performance.now(); this.draw(list); js += performance.now() - a; gl.flush(); } sync(); return [(performance.now() - t) / n, js / n]; };
    const mid = (skip, k) => Array.from({ length: 7 }, () => run(skip)[k]).sort((a, b) => a - b)[3]; run(false); run(false);
    const redraw = mid(false, 0), metal = mid(true, 0), script = mid(false, 1); this.skipCopy = false;
    return { redraw: +redraw.toFixed(2), metal: +metal.toFixed(2), copy: +Math.max(0, redraw - metal).toFixed(2), script: +script.toFixed(2) };
  }
  destroy() {
    cancelAnimationFrame(this.raf); this.raf = 0; this.active = false; this.cleanup.forEach((f) => f());
    for (const i of this.items.values()) { i.canvas.remove(); delete i.el.dataset.mercuryState; }
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /* ---------- frame ---------- */

  wake() { if (!this.raf && this.active && !document.hidden) this.raf = requestAnimationFrame((t) => this.tick(t)); }

  tick(now) {
    this.raf = 0; if (!this.active || document.hidden) { this.last = 0; return; }
    // Slow drift looks the same at half the frame rate, so full rate is kept for things that answer a person.
    if (this.last && !this.hot && now > (this.livelyUntil ?? 0) && now - this.last < IDLE_GAP && ![...this.items.values()].some((i) => i.stale || i.near.to)) return this.wake();
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0.016; this.last = now; if (!this.reduced) this.time += dt;
    const list = []; let flowing = false; this.hot = false;
    for (const i of this.items.values()) {
      if (i.stale) this.layout(i);
      if (!i.w || !i.h) continue;
      const moved = this.move(i, dt); if (moved) this.hot = true;
      const flows = !this.reduced && i.own.flow > 0 && i.own.speed > 0 && i.live.alpha > 0;
      if (!i.seen) continue;
      flowing ||= flows; if (moved || flows || i.dirty) { i.dirty = false; list.push(i); }
    }
    if (list.length) { this.draw(list); this.frames++; }
    if (this.hot || flowing || now < (this.livelyUntil ?? 0)) this.wake(); else this.last = 0;
  }

  /** Everything that eases: the pull towards a pointer, pours, progress, beads. Returns whether anything is still moving. */
  move(i, dt) {
    const { near: n, wave: w, live: s, el } = i, d = el.dataset; let on = false;
    const go = (key, to, rate) => { const from = s[key] ?? to; s[key] = this.reduced ? to : ease(from, to, dt, rate); if (s[key] !== from) on = true; return s[key]; };
    if (n.v !== n.to || (n.v && Math.hypot(n.x - n.tx, n.y - n.ty) > 0.1)) { n.v = ease(n.v, n.to, dt, 9); n.x = ease(n.x, n.tx, dt, 16); n.y = ease(n.y, n.ty, dt, 16); on = true; }
    if (w.t < WAVE_S) { w.t += dt; on = true; }
    const busy = el.getAttribute('aria-busy') === 'true'; go('busy', busy ? 1 : 0, 6);
    if (s.busy > 0 && !this.reduced) { i.head = (i.head + dt * 0.62) % 1; on = true; }
    // Shown or poured away. A pour starts where the person touched and runs both ways round until it meets itself.
    const when = d.mercuryOn, shown = when === undefined ? true : when === 'focus' ? el.matches(':focus-within') : when === 'hover' ? el.matches(':hover, :focus-within') : when !== 'false';
    if (shown !== i.shown) { if (shown && i.shown !== undefined) i.start = i.from ?? null; i.shown = shown; i.from = null; }
    const bar = d.mercuryProgress !== undefined;
    if (bar) { s.pour = 1; go('part', Math.max(0, Math.min(1, +d.mercuryProgress || 0)), 5); s.alpha = 1; }
    else if (i.form === 0) { go('pour', shown ? 1 : 0, shown ? 5.5 : 9); s.alpha = 1; } else { go('alpha', shown ? 1 : 0, 10); s.pour = 1; }
    if (i.form === 2) on = this.beads(i, dt) || on;
    return on;
  }

  /** Each drop drags a second, slower one behind it. The two are fused, so a moving drop stretches and snaps back. */
  beads(i, dt) {
    const o = i.el.getBoundingClientRect(), k = o.width ? i.w / o.width : 1; let on = false; i.shapes = [];
    for (const el of i.drops) {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const w = r.width * k, h = r.height * k, x = (r.left - o.left) * k + w / 2, y = (r.top - o.top) * k + h / 2, rad = getComputedStyle(el).borderTopLeftRadius, v = parseFloat(rad) || 0;
      const t = i.trails.get(el) ?? { x, y, vx: 0, vy: 0, px: x, py: y, pw: w, ph: h }; i.trails.set(el, t);
      if (Math.abs(x - t.px) + Math.abs(y - t.py) + Math.abs(w - t.pw) + Math.abs(h - t.ph) > 0.02) on = true;
      Object.assign(t, { px: x, py: y, pw: w, ph: h });
      if (this.reduced) Object.assign(t, { x, y, vx: 0, vy: 0 });
      else for (let n = 0, q = dt / 4; n < 4; n++) { t.vx += ((x - t.x) * 420 - t.vx * 27) * q; t.x += t.vx * q; t.vy += ((y - t.y) * 420 - t.vy * 27) * q; t.y += t.vy * q; }
      const far = Math.hypot(t.x - x, t.y - y), r0 = Math.min(rad.includes('%') ? (v / 100) * Math.min(w, h) : v * k, w / 2, h / 2);
      if (far > 0.05 || Math.abs(t.vx) + Math.abs(t.vy) > 1) on = true; else Object.assign(t, { x, y, vx: 0, vy: 0 });
      const thin = 1 - Math.min(0.2, far / 320), side = Math.abs(t.x - x) > Math.abs(t.y - y);
      i.shapes.push([x, y, (w / 2) * (side ? 1 : thin), (h / 2) * (side ? thin : 1), r0 * thin]);
      if (far > 0.4) { const z = Math.max(0.45, 0.86 - far / 260); i.shapes.push([t.x, t.y, (w / 2) * z, (h / 2) * z, r0 * z]); }
    }
    return on;
  }

  draw(list) {
    const { gl } = this, max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), rows = Math.min(max, Math.max(1024, ...list.map((i) => i.cw)));
    // Pack this frame's pieces into rows on the shared canvas, draw them together, then hand each its own part.
    let page = [], x = 0, y = 0, row = 0; const flush = () => { if (page.length) this.paint(page, y + row); page = []; x = y = row = 0; };
    for (const i of [...list].sort((a, b) => b.ch - a.ch)) {
      const w = Math.min(i.cw, max), h = Math.min(i.ch, max);
      if (x + w > rows) { y += row; x = row = 0; } if (y + h > max) flush();
      page.push({ i, x, y, w, h }); x += w; row = Math.max(row, h);
    }
    flush();
  }

  paint(page, tall) {
    const { gl, canvas } = this, wide = Math.max(...page.map((p) => p.x + p.w));
    for (const p of page) this.ball(p.i.own);
    // Copying out of the shared canvas costs its whole size, so give back room that has gone unused for a while.
    this.idle = wide * tall < canvas.width * canvas.height * 0.5 ? (this.idle ?? 0) + 1 : 0;
    if (this.idle > 90) { canvas.width = wide; canvas.height = tall; this.idle = 0; }
    if (canvas.width < wide || canvas.height < tall) { canvas.width = Math.max(canvas.width, wide); canvas.height = Math.max(canvas.height, tall); }
    const W = canvas.width, H = canvas.height, { prog, loc } = this.metalP;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog); gl.bindVertexArray(this.vao); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(loc.uBall, 0); gl.uniform2f(loc.uCanvas, W, H); gl.uniform1f(loc.uTurn, this.turn);
    for (const { i, x, y, w, h } of page) {
      const m = i.own, s = i.live; gl.bindTexture(gl.TEXTURE_2D, this.ball(m)); this.draws++;
      gl.uniform4f(loc.uTile, x, H - y - h, w, h); gl.uniform2f(loc.uSize, i.w, i.h); gl.uniform1f(loc.uBleed, i.bleed); gl.uniform1f(loc.uPx, i.dpr); gl.uniform1f(loc.uTime, this.time * m.speed * (1 + s.busy)); gl.uniform1f(loc.uSeed, i.seed);
      gl.uniform1i(loc.uForm, i.form); gl.uniform1f(loc.uRadius, i.r); gl.uniform1f(loc.uWidth, m.width); gl.uniform1i(loc.uOval, i.oval ? 1 : 0); gl.uniform1f(loc.uHug, i.hug);
      let tight = Math.min(i.w, i.h) / 2;
      if (i.form === 2) {
        const n = Math.min(i.shapes.length, MAX_DROPS), a = new Float32Array(MAX_DROPS * 4), r = new Float32Array(MAX_DROPS);
        for (let j = 0; j < n; j++) { a.set(i.shapes[j].slice(0, 4), j * 4); r[j] = i.shapes[j][4]; tight = Math.min(tight, i.shapes[j][2], i.shapes[j][3]); }
        if (!n) a.set([-999, -999, 1, 1]); gl.uniform1i(loc.uCount, Math.max(1, n)); gl.uniform4fv(loc.uDrop, a); gl.uniform1fv(loc.uDropR, r); gl.uniform1f(loc.uFuse, +(i.el.dataset.mercuryFuse ?? 14));
        tight = Math.max(4, i.shapes[0]?.[3] ?? 8);
      }
      gl.uniform1f(loc.uBezel, Math.min(m.bezel, tight)); gl.uniform3fv(loc.uF0, m.f0); gl.uniform3fv(loc.uPage, i.page.slice(0, 3)); gl.uniform3fv(loc.uFace, i.face.slice(0, 3));
      gl.uniform1f(loc.uFlow, m.flow); gl.uniform1f(loc.uGrain, m.grain * (i.form ? 1 : Math.min(2.2, Math.max(1, Math.min(i.w, i.h) / 64)))); gl.uniform1f(loc.uFringe, m.fringe); gl.uniform1f(loc.uFilm, m.iridescence); gl.uniform1f(loc.uShadow, m.shadow); gl.uniform1f(loc.uGlow, m.glow); gl.uniform1f(loc.uAlpha, s.alpha); gl.uniform1f(loc.uCalm, i.calm); gl.uniform1f(loc.uSweep, m.sweep); gl.uniform4fv(loc.uLabel, this.label(i));
      this.arc(i, loc);
      gl.uniform2f(loc.uBusy, s.busy, i.head); gl.uniform4f(loc.uPointer, i.near.x, i.near.y, i.near.v, Math.max(26, Math.min(i.w, i.h) * 0.6));
      const k = Math.max(0, 1 - i.wave.t / WAVE_S); gl.uniform4f(loc.uWave, i.wave.x, i.wave.y, i.wave.t, k * k);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (this.skipCopy) return;
    for (const { i, x, y, w, h } of page) { i.ctx.globalCompositeOperation = 'copy'; i.ctx.drawImage(canvas, x, y, w, h, 0, 0, i.cw, i.ch); }
  }

  /** Where the words are, so that only the metal under them has to hold still. */
  label(i) {
    if (i.form === 2) { const d = i.shapes[0]; return d ? [d[0], d[1], Math.max(0, d[2] - 26), Math.max(0, d[3] - 8)] : [0, 0, 0, 0]; }
    return i.words ?? [i.w / 2, i.h / 2, 0, 0];
  }

  arc(i, loc) {
    const { gl } = this, s = i.live, m = i.own, a = i.w / 2 - m.width / 2, b = i.h / 2 - m.width / 2, r = Math.max(0.5, i.r - m.width / 2);
    const P = i.oval ? Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) : 4 * (a - r + b - r + (Math.PI / 2) * r);
    if (s.part !== undefined) { const L = s.part * P; gl.uniform4f(loc.uArc, 0, L, s.part > 0.985 ? (s.part - 0.985) / 0.015 : 0, L > 4 ? 0.55 : 0); return; }
    const L = Math.min(1, s.pour * 1.02) * P, at = i.start ? this.whereOn(i, i.start, P, a, b, r) : P / 2;
    gl.uniform4f(loc.uArc, (((at - L / 2) % P) + P) % P, L, Math.max(0, Math.min(1, (s.pour - 0.94) / 0.06)), 0);
  }
  /** Distance round the outline to the point nearest where the person touched. Mirrors along() in the shader. */
  whereOn(i, [px, py], P, a, b, r) {
    const x = px - i.w / 2, y = py - i.h / 2; if (i.oval) return ((Math.atan2(x / a, -y / b) / (2 * Math.PI) + 1) % 1) * P;
    const ex = a - r, ey = b - r, ax = Math.abs(x), ay = Math.abs(y), q = (Math.PI / 2) * r;
    const t = ax > ex && ay > ey ? ex + r * Math.atan2(ax - ex, ay - ey) : b - ay < a - ax ? Math.min(ax, ex) : ex + q + ey - Math.min(ay, ey);
    return x >= 0 ? (y <= 0 ? t : P / 2 - t) : y > 0 ? P / 2 + t : P - t;
  }
}
