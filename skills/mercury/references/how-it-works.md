# How it works

## The idea: light it once, look it up forever

Someone reading a page looks straight at it, so what a mirror shows depends only on which way its surface faces. `BAKE` in `shaders.js` paints a 512 px picture of a ball of the metal, one pixel per direction: a room of lamps and black flags, the metal's own reflectance with Schlick's Fresnel term, and 64 rays per pixel spread by its roughness. That runs once per metal. After that a pixel of metal is one texture lookup, or six where `fringe` is on: red to violet, each looking slightly further along, so every edge between bright and dark opens into a spectrum.

The picture has smaller copies of itself (mipmaps). A 4 px outline squeezes the whole room into 4 px, and without them it would sparkle.

Its alpha channel holds how much of each direction looks back at the page. The shader fills that in with the nearest solid background colours: the page outside an outline, the button's face inside it. That is why the same chrome looks at home on oxblood and on white.

The rainbow sheen is a thin film, like oil on water. Its colour comes from the interference formula for a film whose thickness drifts over the surface and changes with the slant. On outlines under 14 px the colours run along the length rather than across, or they would average out to grey.

## Shape

- **Outline**: a tube along a rounded box or an ellipse. The distance travelled round it decides its thickness, which gives pours, progress and the running bead. The ends are true round caps.
- **Solid**: a rounded edge up to a nearly flat top. The runtime measures where the words are. Under them the top turns to face the white wall and nearly stops moving; away from them it is free to sweep from black to white.
- **Pool**: up to six rounded boxes joined with a smooth minimum. Each drags a slower copy on a spring, so a moving bead stretches and snaps back.

Polished faces are tilted by a slow wave that travels along them, so whole areas pass from the white wall to the black room and back, with long folds creasing the change. Chrome keeps a black hairline at its rim. The surface is also bent by a folded sine field, and by rings and a swell from the pointer.

## What is physical and what is styled

Physical: mirror directions, the metal's reflectance rising at grazing angles, roughness. Styled: the lamps, the spectrum at the edges and the film (bare metal has neither), the flow, the shadow and the thrown light. Onyx is not a real metal; it is a black mirror.

## Why each element has its own canvas

One full-page canvas would be cheaper to fill, but it could sit only above or only below everything. Metal belongs between a button's face and its label. So one WebGL context draws every visible piece into a shared canvas, and each element's plain 2D canvas copies its part. The metal then scrolls, clips, stacks and transforms with its element, and the browser's limit on WebGL contexts never matters.

Copying is most of the cost. Alternatives measured with 27 small pieces in one page, milliseconds per redraw:

| way of handing over the picture | 2 large | 27 small |
|---|---|---|
| `drawImage` from the shared canvas (used) | 0.75 | 1.82 |
| one `ImageBitmap`, then `drawImage` | 1.43 | 1.38 |
| one `bitmaprenderer` canvas each | 2.79 | 34.56 |

## Measurements

Apple M2, Chrome, 1440x900 at double density, every piece on the page redrawn, GPU at full clock (`metal.benchmark()`):

| page | pieces | per redraw | metal alone | main thread |
|---|---|---|---|---|
| composer | 2 | 1.15 ms | 0.32 ms | 0.02 ms |
| transfer | 5 | 1.25 ms | 0.20 ms | 0.03 ms |
| heating | 7 | 1.27 ms | 0.40 ms | 0.04 ms |
| controls | 27 | 2.71 ms | 0.89 ms | 0.14 ms |

## Frame rules

- At rest, 30 redraws a second. Full rate only while something answers a person: a pointer nearby, a press, a pour, a moving drop, a loader.
- Nothing is drawn for pieces that are off screen, in a hidden tab, or poured away. With `speed: 0` or reduced motion, nothing is drawn until something changes.
- The empty middle of an outline leaves the shader after one distance calculation.
- The shared canvas shrinks again when the space has been unused for 90 redraws, since copying costs more from a larger canvas.
- The space round an element for swelling and shadow is cut down where it would make the page scroll.
