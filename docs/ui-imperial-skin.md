# Imperial window skin (look of the treasure board)

The art style of the treasure board — bordeaux header band with eagle and gold sweep, dark panels with gold hairlines, serif headings, small-caps gold labels, rows with a coloured left edge, gold primary buttons — is shared by the other big windows.

| Window | How |
| --- | --- |
| Manufactorum (buy, sell, history, services, requests) | class `dh-imperial` + hero band (`ui/imperial.mjs`) in the market header |
| Manufactorum locations (GM) | same, hero above the two-column form |
| Tactica Imperialis | same, hero replaces the old top line |
| Psychic disciplines (window) | `dh-imperial` + hero band in the template; the night-sky stage of the discipline stays, tabs, list and buttons follow the new look |
| Party overview (GM) | `dh-imperial` + hero band; table, bars, pills, group test panel restyled |
| World clock (HUD capsule) | not a window: palette of the treasure board (bordeaux field, gold `#d9b677`, cream text), squarer capsule, slow gold sweep (off with reduced motion), menus as dark gold-framed panels with the gold hover plate |
| All dialogs (`dh-dialog`) | window frame, header gradient and title font; the primary button is gold |
| Treasure board, tickets | already in this style |

**Where:** `src/scss/ui/_imperial.scss` (mixins `imp-btn`, `imp-field`, `imp-row`, `imp-panel`, `imp-h` and the rules, all scoped to `.application.dh-imperial`), `src/module/ui/imperial.mjs` (hero markup). The windows keep their inline stylesheets and their markup; the skin only overrides colours, borders, fonts and spacing, so no behaviour changed.
**New window?** Add `dh-imperial` to its classes and put `heroHtml({ title })` on top.
**Reduced motion:** the gold sweep of the hero stops with `prefers-reduced-motion`.

The previews in `img/ui-skin-preview-*.png` (market, locations, tactica, party, psytree, clock) are rendered from the real compiled CSS and the inline stylesheets of the windows with small fixture markup in an isolated browser page — **not from a running Foundry** (no live data). Not restyled: the relationship windows, the character sheet, the creator and the chat cards (own design, only the dialog frame and primary button follow the new look).

## Star chart behind the psychic disciplines

Each discipline tree sits on a drawn star chart (all generated from code, no image assets; `rules/psychic-sky.mjs`):

- a **zodiac figure** per discipline as constellation: Biomancy the serpent and staff (*Anguis Medicus*), Divination the eye (*Oculus Fati*), Pyromancy the flame (*Flamma Ardens*), Telekinesis the scales (*Libra Vis*), Telepathy the twins (*Gemini Mentis*). Stars joined by fine lines, a dotted ghost outline, a Latin cartouche.
- an **astrolabe grid**: dashed rings, twelve spokes, a degree ring with ticks every 5 degrees.
- a **milky way** band of dust, background stars in magnitude classes with tints; the bright ones have four-point spikes that glint; some twinkle; two shooting stars cross rarely.
- **parallax**: the sky follows panning at 0.35 and zoom at a quarter of the tree.
- every animation is off under `prefers-reduced-motion`.

Previews (isolated render with the compiled CSS, not the real Foundry; the theme colours of Foundry are missing, so some text is dark): `docs/img/psy-sky-divination.png`, `docs/img/psy-sky-telepathy.png`.

Optional with graphic assets (not needed): illustrated zodiac figures per discipline as faint backdrops, a nebula texture per discipline.
