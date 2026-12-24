# Visual design

Ratios are WCAG 2 contrast, computed. Values without a source are choices for QueueUp.

## Themes

The tokens live in `apps/frontend/src/app/colors.scss` (`--new-*`) and `apps/frontend/tailwind.config.cjs`. Change tokens, not single components. The deprecated `--color-custom*` are not used in new code.

- **Light:** white cards on light grey.
- **Dark:** near black, raised layers a little lighter.
- **Mix:** near-black navigation (`.mix-dark`) around light content. Reading and data work are easier with dark text on light, above all at small sizes ([NN/g](https://www.nngroup.com/articles/dark-mode/)), so this is a good default for long work.

### Dark tokens

| Role | Value | On `#0a0a0f` |
|---|---|---|
| Base: strip, top bar, page | `#0a0a0f` | |
| Raised: card, input | `#12121a` | |
| Floating: menu, dialog | `#1a1a24` | |
| Text | `#ededf2` | 16.9 |
| Second text, menu at rest | `#a6a6b4` | 8.2 |
| Faintest text allowed | `#9a9aa8` | 7.1 |
| Outline of a field that must be seen | `#6b6b78` | 3.8 |
| Selected | `#1b2350` with `#ffffff` | |
| Links, active word | `#9fbdff` | 10.5 |
| Icons, focus ring, chart line | `#7099ff` | 7.2 |
| Filled button | `#2f4bea` with white | 3.1, its label 6.3 |
| Success, warning, error | `#4ade80`, `#fbbf24`, `#f87171` | 11.3, 11.8, 7.1 |

- Keep the greys nearly neutral. The blue comes from the corner light and the accents, not from navy surfaces.
- On dark, depth is a lighter surface and a thin line. Shadows only under floating layers. Three levels at most.
- A line of white at 8 to 14% is decoration. It cannot be the only sign that a field exists.

### Corner light

One radial gradient of brand blue at the top left of the navigation, on the element that holds both strip and top bar, so there is one source and no seam:

```css
background-color:#0a0a0f;
background-image:radial-gradient(ellipse 640px 420px at 0 0,rgb(16 30 197/.42),rgb(16 30 197/.23) 30%,rgb(16 30 197/.07) 62%,rgb(16 30 197/0));
background-repeat:no-repeat;
```

In the app: `nav-dark` (the black) and `nav-light` (the light) in `global.scss`; `--light-x` and `--light-y` say where the corner is for an element that does not start there.

- 20% is barely visible, 35 to 42% reads as brand blue while the rest stays black, 55% is a blue panel.
- Still, no `filter: blur`, no second colour, not behind tables, forms or long text, never a sign of state. Smaller on phones (about 320 by 240). Off with `prefers-contrast: more`.
- Measure text contrast at the brightest point.

## Colour

- `#101ec5`: 10.4 on white, 1.9 on near black. Fine as text, link and button on light. On dark only as a fill with white text.
- `#f5d708`: 13.7 on near black, 1.4 on white. Black text on yellow, never white. Not for warnings: those are amber with an icon.
- Status on light: success `#15803d`, warning `#b45309`, error `#b91c1c`.
- A colour has one meaning. Blue on something that cannot be clicked misleads.
- Client colours and network logos already bring many colours, so everything around them stays neutral.
- 60-30-10 is a rule of thumb. In a dense tool use much less accent.

States: rest, hover (one step), pressed (two steps), selected (tint and weight or a marker), focus (2 px ring, 3:1), disabled (dimmed, with a reason).

## Type

| Use | Size / line |
|---|---|
| Small detail, one line only | 12 / 16 |
| Dense tables, help text | 13 / 18 |
| Default | 14 / 20 |
| Reading, inputs on phones | 16 / 24 |
| Section heading | 18 / 24 |
| Page title | 22 / 28 |

- At most 4 sizes on a screen. Weights 400, 500, 600.
- Inter Tight from 18 px up, weight 600, letter spacing 0 or slightly positive, never negative: the font is tight already.
- Light text on dark: 13 px or more for menu words with weight 500. No thin weights.
- `tabular-nums` for times, counts and tables; numbers aligned right.
- Text blocks up to about 70 characters wide. Not tables.

## Space and shape

- 4, 8, 12, 16, 24, 32, 48. Inside a group about 8, between groups 24, between sections 32. The outer gap is always larger than the inner one.
- Controls 36 to 40 px high, 44 on touch. Rows 40 to 48.
- Corners: 6 small, 8 to 10 buttons and fields, 12 cards, 16 dialogs. An inner corner is rounder by less than its parent.
- Everything lines up on shared left edges.

## Containers

- Plain section with a heading first. List or table for posts, channels, clients, people. Grid for media. A card only for a separate object or one number that matters.
- One separator per edge: space, or background, or line. If everything has a box, boxes mean nothing.
- Cards in one row are equally high, or masonry.

## Icons

One set, one line width, 20 px in menus, 16 px beside text, with a word. Few icons are understood alone ([NN/g](https://www.nngroup.com/articles/icon-usability/)).

## Motion

- 100 ms for hover and press, 150 for menus, 200 to 250 for dialogs, leaving faster than coming. Nothing over 400 in daily work ([NN/g](https://www.nngroup.com/articles/animation-duration/)).
- Only to show where something came from or went, or that work goes on. Respect `prefers-reduced-motion`.

## Polished or generic?

Polish is alignment, consistent spacing, complete states and restraint. These make a product look generic: purple gradients, several glowing blobs, a rounded box around everything, emoji as icons, badges for normal states, filler text. This is opinion, not research, but every one of them also adds noise.

Squint at a screenshot: does the most important thing still stand out?
