#!/usr/bin/env node
/**
 * Checks a page that uses mercury, on the real GPU. The page must expose the handle as window.metal.
 *   node check.mjs <url> [--only draws,contrast,...]      exits 1 if anything fails
 * For the fallback check, pass forceFallback: location.search.includes('fallback').
 * Pages run side by side; the timing check runs last, alone, so nothing competes for the GPU.
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
const url = process.argv[2], only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const { chromium } = createRequire(join(process.cwd(), 'x.js'))('playwright');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let failed = 0; const lines = [];
const say = (ok, name, detail) => { if (!ok) failed++; lines.push(`${ok ? 'pass' : 'FAIL'}  ${name.padEnd(15)} ${detail}`); };
const open = async (o = {}, query = '') => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...o });
  p.problems = []; p.on('pageerror', (e) => p.problems.push(e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && p.problems.push(m.text()));
  await p.goto(url + query); await p.waitForFunction(() => window.metal && (metal.active === false || metal.frames > 1), null, { timeout: 9000 }).catch(() => p.problems.push('never became ready'));
  await p.waitForTimeout(500); return p;
};
const lum = (r, g, b) => { const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const pixels = (p, png) => p.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(0, 0, c.width, c.height).data]; }, png.toString('base64'));

const checks = {
  async draws() {
    const p = await open(), s = await p.evaluate(() => { const c = [...document.querySelectorAll('.mercury-canvas')]; return { ...metal.stats(), shown: [...metal.items.values()].filter((i) => i.seen && i.w && i.live.alpha && i.live.pour && i.live.part !== 0).map((i) => { const d = i.ctx.getImageData(0, 0, i.cw, i.ch).data; for (let k = 3; k < d.length; k += 4) if (d[k] > 200) return true; return false; }) }; });
    const bare = s.shown.filter((v) => !v).length, bad = p.problems.filter((t) => !/willReadFrequently/.test(t));
    say(s.active && !bare && !bad.length, 'draws', s.active ? `${s.pieces} pieces, ${bare} blank, shared canvas ${s.canvas.join('x')}${bad.length ? '; ' + bad[0] : ''}` : 'fell back: ' + p.problems.join()); await p.close();
  },
  // Metal moves, so its brightness under a label is read at several moments, from the pixels themselves.
  async contrast() {
    const p = await open(); const texts = await p.evaluate(() => {
      const out = [], c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      for (const g of document.querySelectorAll('[data-mercury]')) { const w = document.createTreeWalker(g, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) { if (!w.currentNode.data.trim() || w.currentNode.parentElement.closest('[data-mercury]') !== g) continue; const r = document.createRange(); r.selectNodeContents(w.currentNode); const b = r.getBoundingClientRect(), el = w.currentNode.parentElement, st = getComputedStyle(el); if (b.width < 2 || b.bottom > innerHeight || st.opacity === '0') continue;
          c.clearRect(0, 0, 1, 1); c.fillStyle = st.color; c.fillRect(0, 0, 1, 1); out.push({ text: w.currentNode.data.trim().slice(0, 24), x: b.x, y: b.y, width: b.width, height: b.height, ink: [...c.getImageData(0, 0, 1, 1).data], big: parseFloat(st.fontSize) >= 24 || (parseFloat(st.fontSize) >= 18.6 && +st.fontWeight >= 700) }); } }
      return out;
    });
    await p.addStyleTag({ content: '[data-mercury], [data-mercury] * { color: transparent !important; transition: none !important }' }); const all = [];
    for (let k = 0; k < 4; k++) {
      await p.evaluate(() => { metal.time += 2.7; }); await p.waitForTimeout(120);
      for (const t of texts) { const d = await pixels(p, await p.screenshot({ clip: t })), L = []; for (let i = 0; i < d.length; i += 4) L.push(lum(d[i], d[i + 1], d[i + 2])); L.sort((a, b) => a - b);
        const ink = lum(...t.ink), bg = ink > 0.4 ? L[Math.floor(L.length * 0.95)] : L[Math.floor(L.length * 0.05)]; all.push({ text: t.text, need: t.big ? 3 : 4.5, ratio: (Math.max(ink, bg) + 0.05) / (Math.min(ink, bg) + 0.05) }); }
    }
    const low = all.sort((a, b) => a.ratio / a.need - b.ratio / b.need)[0], bad = all.filter((r) => r.ratio < r.need).length;
    say(!bad, 'contrast', low ? `lowest ${low.ratio.toFixed(2)} on "${low.text}" (needs ${low.need}), 4 moments, ${all.length} readings${bad ? `, ${bad} too low` : ''}` : 'no text on metal'); await p.close();
  },
  async rests() { const p = await open(); const r = await p.evaluate(async () => { const wait = (ms) => new Promise((f) => setTimeout(f, ms)); const a = metal.frames; await wait(1000); const idle = metal.frames - a; for (const i of metal.items.values()) i.el.style.display = 'none'; await wait(900); const b = metal.frames; await wait(800); return { idle, hidden: metal.frames - b, awake: metal.stats().awake }; }); say(r.idle <= 34 || (await p.locator('[aria-busy=true]').count()) > 0, 'idle rate', `${r.idle} redraws a second at rest`); say(!r.hidden && !r.awake, 'sleeps', `${r.hidden} redraws once nothing is visible`); await p.close(); },
  async fallback() { const p = await open({}, (url.includes('?') ? '&' : '?') + 'fallback'); const s = await p.evaluate(() => ({ a: metal.active, c: document.querySelectorAll('.mercury-canvas').length, f: [...document.querySelectorAll('[data-mercury]')].every((e) => e.dataset.mercuryState === 'css') })); say(!s.a && !s.c && s.f, 'fallback', 'painted CSS gradient, no canvas'); await p.close(); },
  async reducedMotion() { const p = await open({ reducedMotion: 'reduce' }); const r = await p.evaluate(async () => { await new Promise((f) => setTimeout(f, 900)); const a = metal.frames; await new Promise((f) => setTimeout(f, 900)); return [metal.active, metal.frames - a]; }); say(r[0] && !r[1], 'reduced motion', `metal kept, ${r[1]} redraws`); await p.close(); },
  async contextLoss() { const p = await open(); const r = await p.evaluate(async () => { const x = metal.gl.getExtension('WEBGL_lose_context'), wait = (ms) => new Promise((f) => setTimeout(f, ms)), el = document.querySelector('[data-mercury]'); x.loseContext(); await wait(150); const lost = el.dataset.mercuryState; metal.gl.getError(); x.restoreContext(); await wait(700); const f = metal.frames; await wait(300); return [lost, el.dataset.mercuryState, metal.gl.getError(), metal.frames - f]; }); say(r[0] === 'css' && r[1] === 'on' && !r[2] && r[3] > 0, 'context loss', `${r[0]} while lost, ${r[1]} after, error ${r[2]}`); await p.close(); },
  async narrow() { const p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true }); const o = await p.evaluate(() => [[...document.querySelectorAll('[data-mercury], button, a, input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth + 0.5); }).length, document.documentElement.scrollWidth > innerWidth]); say(!o[0] && !o[1], '390 px wide', o[0] || o[1] ? `${o[0]} controls run off the screen, sideways scroll: ${o[1]}` : 'everything fits'); await p.close(); },
};
const names = Object.keys(checks).filter((n) => !only || only.includes(n));
await Promise.all(names.map((n) => checks[n]().catch((e) => say(false, n, e.message.split('\n')[0]))));
if (!only || only.includes('cost')) {
  const p = await open({ deviceScaleFactor: 2 }); const c = await p.evaluate(() => metal.benchmark());
  say(c.redraw < 4, 'cost', `${c.redraw} ms a redraw at 2880x1800 (metal ${c.metal}, copying ${c.copy}), ${c.script} ms of it on the main thread`); await p.close();
}
console.log(url + '\n' + lines.sort().reverse().join('\n')); await browser.close(); process.exit(failed ? 1 : 0);
