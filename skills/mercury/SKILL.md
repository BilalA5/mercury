---
name: mercury
description: Put liquid metal on real interface controls - buttons, inputs, toggles, sliders, tabs, progress rings and loaders whose outline or body is flowing mercury. Three metals, chrome (classic liquid metal), midas (molten gold) and onyx (black liquid metal). Ships a tested zero-dependency WebGL2 runtime that lights each metal once and looks it up, with one context for the whole page. Outlines pour in from where you click, gather into a running bead while loading, swell towards the pointer and reflect the colours of the interface around them. Use for /mercury, "liquid metal", "chrome button", "metallic border", "molten gold UI", "liquid chrome outline", "mercury outline", "iridescent metal", "holographic chrome", "gold ring button", or when a gradient border looks fake and should look like metal.
---

# Mercury

Turns ordinary HTML controls into liquid metal. The elements stay HTML: selectable, focusable, clickable. A small canvas inside each one draws the metal behind its content.

**Do not write a metal shader from scratch, and do not fake it with a conic gradient and a spinning border.** Use `runtime/`. It is tuned and tested; a fresh one will look worse and cost more.

## 1. Decide what is metal

Metal is jewellery. It marks the one thing to press, or the part that moves.

- **Outline first.** A dark or light button face with a 4 to 6 px metal outline is the strongest use. Its label stays plain text on a plain face.
- One or two metal controls in view, plus moving parts such as a toggle knob or a slider. If every button is metal, none of them is the main one.
- One metal per product. The controls demo shows three side by side only to compare them.
- Solid metal suits one main action, tab indicators and knobs. Never put paragraphs, tables or cards on it.
- Unlike glass it is opaque, so it needs no backdrop. It works on flat white, black or a colour, and picks that colour up at its edges.

| metal | reads as | best on |
|---|---|---|
| `chrome` | classic liquid metal: ink black and clean white zones sweeping along it, almost no colour | dark or mid-tone faces. On white, give it a dark button face or 5 px and up |
| `midas` | molten gold, slower and heavier, with a trace of rainbow | deep green, oxblood, near-black, cream |
| `onyx` | black liquid metal with an oil-slick sheen | light and coloured pages. It disappears on black |

## 2. Add it

Copy `runtime/` into the project: `mercury.js`, `shaders.js`, `mercury.css` (for React also `useMercury.tsx` and `mercury.d.ts`).

```html
<link rel="stylesheet" href="mercury.css">
<button class="send" data-mercury="chrome" data-mercury-width="5.5" aria-label="Send">↑</button>
<style>.send { width: 84px; height: 54px; border-radius: 50%; background: #0b0c0d; color: #fff }</style>
<script type="module">
  import { mercury } from './mercury.js';
  window.metal = mercury();   // once per page. New elements are picked up by themselves
</script>
```

React: call `useMercury()` once, high in the app, then use the attributes anywhere.

| attribute | meaning |
|---|---|
| `data-mercury` | `chrome`, `midas` or `onyx` |
| `data-mercury-form` | leave out for an outline, `solid` for a whole piece, `pool` for beads that move |
| `data-mercury-width` | outline thickness in px |
| `data-mercury-on` | `true`, `false`, `focus` or `hover`. The outline pours round from where it was clicked, and drains away |
| `aria-busy="true"` | the outline thins to a thread and a bead of metal runs round it |
| `data-mercury-progress` | 0 to 1. The outline fills clockwise from the top, with a heavy head |
| `data-mercury-drop` | inside a `pool`: an element to draw as a bead. Up to 6. `data-mercury-fuse` is how far they reach for each other, in px |
| `data-mercury-reflect` | a colour to pick up, for elements over a picture or a gradient |
| `data-mercury-options='{…}'` | per-element changes, see [references/materials.md](references/materials.md) |

The runtime sets `position: relative` and `isolation: isolate`. If the element must be `absolute` or `fixed`, wrap it, or add `data-mercury-absolute`. Remove its own border and box-shadow; keep size, padding, background and `border-radius`. `border-radius: 50%` on a wide element gives a true ellipse.

## 3. Recipes

- **Send button**: ellipse 84x54, face near-black, `chrome`, width 5.5. Set `aria-busy` while sending.
- **Text field**: `data-mercury-on="focus"` on the wrapper, width 2.5 to 3. Hide the input's own outline only because the metal replaces it.
- **Toggle**: the track is a `pool`, the knob a round `drop` inside it. Move the knob with a CSS transform; it stretches by itself.
- **Tabs**: the track is a `pool`, one `drop` slides under the labels. Put `position: relative` on the labels.
- **Slider**: two drops, a thin bar and a round knob, `data-mercury-fuse="10"`. They join like a thermometer.
- **Slide to confirm**: one drop dragged with a transform, then widened to fill the track.
- **Loader**: an empty circle with `aria-busy="true"`, `role="status"` and a label.

Working versions of all of these are in `examples/`.

Rainbow is a setting on every metal. Chrome is nearly neutral by default: add `{"iridescence":0.75,"fringe":1}` for rainbow chrome. `{"iridescence":0,"fringe":0}` turns it off.

## 4. Keep it readable and quick

- Labels on solid metal: the surface goes calm by itself behind text. Use 16 px or larger, weight 600, and the ink the stylesheet sets (dark on chrome and midas, white on onyx). A pool whose labels sit outside the drop needs `{"calm":1}`.
- Never rely on metal alone to show state. Keep `aria-checked`, weight or position changes too, and a visible focus ring.
- Animate the element with CSS as usual. The metal follows.
- At rest it drifts at 30 frames a second. Set `{"speed":0}` for metal that holds still and costs nothing until touched; do that for metal in long lists.
- Cost follows area. Outline a button or a field, not a full-page panel.

## 5. Check it

`SKILL` is the folder holding this file. Run from a folder where the `playwright` package resolves; Google Chrome must be installed.

```bash
node $SKILL/scripts/serve.mjs <folder> 4178
node $SKILL/scripts/check.mjs http://127.0.0.1:4178/page.html
node $SKILL/scripts/shot.mjs http://127.0.0.1:4178/page.html out.png --size 1440x900
```

It covers drawing, sleeping when out of sight, contrast measured from rendered pixels at eight moments, the CSS fallback, reduced motion, a lost GPU context, 390 px, and time per redraw. For the fallback check, pass `forceFallback: location.search.includes('fallback')`.

**Then look at the screenshot, zoomed in.** You should see near-black and near-white side by side in chrome, a dark hairline at its edge, brown shadows and pale highlights in gold, an outline that is thicker in some places than others, and a soft shadow under it. If it looks like a flat grey or yellow line, it is too thin or the face behind it is too close in tone.

## Limits, to state plainly

- It reflects a built-in studio and the nearest solid background colours. It does not mirror the rest of the page.
- All corners share one radius. The canvas is a child of the element, so `overflow: hidden` clips the shadow and `<input>`, `<img>` and `<textarea>` need a wrapper.
- The flow is a noise field and springs, not a fluid simulation.
- Without hardware WebGL2, or with high contrast or forced colours on, people get a painted CSS gradient.

## References

- [references/materials.md](references/materials.md): every setting and what it does to the picture.
- [references/how-it-works.md](references/how-it-works.md): the method, frame rules and measurements. Read before changing the runtime.
- `examples/`: `composer.html` (chrome), `transfer.html` (midas), `heating.html` (onyx), `controls.html` (all three).
