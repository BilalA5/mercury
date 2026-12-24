# Mercury

A skill that puts liquid metal on real interface controls.

```bash
npx skills add BilalA5/mercury
```

Then ask your agent: `/mercury give the send button a chrome outline`

![Controls in chrome, midas and onyx](images/controls.png)

| Metal | What it is |
|---|---|
| `chrome` | classic liquid metal with a rainbow sheen |
| `midas` | molten gold |
| `onyx` | black liquid metal, like an oil slick |

![Message composer with a chrome send button](images/composer.png)

![Money transfer with a molten gold slider](images/transfer.png)

![Heating control in onyx](images/heating.png)

## Performance

Each metal is lit once, then looked up. One WebGL context serves the whole page, and metal that is out of sight draws nothing.

| Page | Metal pieces | Time per redraw |
|---|---|---|
| Message composer | 2 | 1.2 ms |
| Money transfer | 5 | 1.3 ms |
| Heating control | 7 | 1.3 ms |
| Every control, three metals | 27 | 2.7 ms |

Measured on Apple M2 in Chrome at 2880x1800. Metal at rest redraws 30 times a second.

Everything else is in [SKILL.md](skills/mercury/SKILL.md).
