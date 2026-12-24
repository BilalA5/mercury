# Materials

Lengths are CSS pixels. Set per element with `data-mercury-options`, for all with `mercury(document, { material })`, or live with `metal.set(el, {…})`.

| setting | chrome | midas | onyx | what it does |
|---|---|---|---|---|
| `width` | 3.5 | 4 | 4 | outline thickness. Same as `data-mercury-width` |
| `bezel` | 16 | 18 | 16 | solid and pool: how wide the rounded edge is before the top goes flat. Large values make a dome |
| `flow` | 1 | 1.1 | 1 | how much the surface moves and the outline varies. 0 is polished pipe, above 1.5 gets lumpy |
| `speed` | 0.55 | 0.34 | 0.42 | 0 holds still and stops redrawing |
| `grain` | 26 | 34 | 30 | size of the waves in px. Raise it on large pieces |
| `calm` | auto | auto | auto | 1 keeps the middle still and bright for a label. On when the element holds text |
| `fringe` | 0.4 | 0 | 0.3 | colour where bright meets dark. Above 1 looks like a toy |
| `shadow` | 0.34 | 0.34 | 0.30 | shadow the metal drops on the interface |
| `glow` | 0.02 | 0.055 | 0 | light it throws back. Keep it low; more reads as neon |

These four describe the metal itself. A new value is lit again, about a millisecond:

| setting | what it does |
|---|---|
| `f0` | colour of a head-on reflection, linear RGB. Copper is about `[0.93, 0.45, 0.28]`, rose gold `[0.95, 0.56, 0.42]` |
| `rough` | 0.05 mirror, 0.2 soft, 0.35 brushed |
| `exposure` | brightness of the room |
| `studio` | lighting: 0 white lamps and black flags, 1 warm room, 2 dark room with thin lamps |

A metal of your own: `data-mercury="midas"` with `{"f0":[0.93,0.45,0.28]}` is copper.

`metal.setLight({ azimuth: 40 })` turns the lamps for the whole page. `metal.ripple(el)` sends a ring through a piece, for a confirmation.
