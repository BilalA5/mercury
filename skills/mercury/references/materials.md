# Materials

Lengths are CSS pixels. Set per element with `data-mercury-options`, for all with `mercury(document, { material })`, or live with `metal.set(el, {…})`.

| setting | chrome | midas | onyx | what it does |
|---|---|---|---|---|
| `width` | 3.5 | 4 | 4 | outline thickness. Same as `data-mercury-width` |
| `bezel` | 9 | 14 | 14 | solid and pool: how wide the rounded edge is before the top goes flat. Large values make a dome |
| `flow` | 1 | 1.1 | 1 | how much the surface moves and the outline varies. 0 is polished pipe, above 1.5 gets lumpy |
| `speed` | 0.55 | 0.34 | 0.42 | 0 holds still and stops redrawing |
| `grain` | 30 | 34 | 30 | size of the waves in px. Raise it on large pieces |
| `calm` | auto | auto | auto | 1 keeps the metal under a label still and bright, and lets the rest move. On when the element holds text |
| `sweep` | 1 | 0.35 | 0.25 | broad zones of black and white that travel across a polished face, creased by folds. 0 keeps the light in place |
| `iridescence` | 0.05 | 0.25 | 1 | the rainbow sheen, like oil on the surface. 0 is plain metal, 1 is full colour. It pales by itself behind a label |
| `fringe` | 0.07 | 0.6 | 1 | splits the light where bright meets dark: orange on one side, blue on the other. 0 turns it off, above 1.6 the bands separate |
| `shadow` | 0.34 | 0.34 | 0.30 | shadow the metal drops on the interface |
| `glow` | 0.02 | 0.055 | 0 | light it throws back. Keep it low; more reads as neon |

These four describe the metal itself. A new value is lit again, about a millisecond:

| setting | what it does |
|---|---|
| `f0` | colour of a head-on reflection, linear RGB. Copper is about `[0.93, 0.45, 0.28]`, rose gold `[0.95, 0.56, 0.42]` |
| `rough` | 0.05 mirror, 0.2 soft, 0.35 brushed |
| `exposure` | brightness of the room |
| `studio` | lighting: 0 a black room with one white wall, 1 warm room, 2 dark room with thin lamps |

**Rainbow chrome**: `data-mercury="chrome"` with `{"iridescence":0.75,"fringe":1}`.

**Plain metal**, with no rainbow: `{"iridescence":0,"fringe":0}`. For the whole page, pass it as `material`.

A metal of your own: `data-mercury="midas"` with `{"f0":[0.93,0.45,0.28]}` is copper.

`metal.setLight({ azimuth: 40 })` turns the lamps for the whole page. `metal.ripple(el)` sends a ring through a piece, for a confirmation.
