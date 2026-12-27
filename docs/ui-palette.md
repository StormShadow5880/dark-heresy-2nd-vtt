# Einheitliche Oberfläche: eine Palette

Die großen Fenster (Manufactorum, Händler, Marktverwaltung, Standorte, Tactica, Tickets, Schatzbrett) nutzen **eine** Farbpalette aus `src/scss/ui/_tokens.scss`:

| Token | Zweck |
|---|---|
| `--ds-accent` | Gold für Überschriften, Auswahl, Hauptaktionen |
| `--ds-soft` | gedämpfter Text, Beschriftungen |
| `--ds-teal` / `--ds-bad` | eigen/ok bzw. Fehler |
| `--ds-hair` / `--ds-line` / `--ds-gold-line` | Linien |
| `--ds-panel` / `--ds-bg-2` / `--ds-parchment` | Flächen und Fließtext |

Regeln für neue Fenster: Klassen `dh-ui dh-dialog` (optional `dh-imperial`), Farben nur über Tokens, Styles in SCSS (`src/scss/ui/`) statt in `<style>`-Blöcken im Skript. Die früheren Inline-Stylesheets der Markt- und Tactica-Fenster stehen jetzt in `ui/_windows.scss` und werden einmal geladen, nicht bei jedem Rendern neu eingefügt.

Nicht umgestellt: der Charakterbogen (eigene Tokens) und das GM-Werkzeug `tools/rulebook-import`.

Nicht in einem echten Foundry geprüft; die Farbwerte der Markt- und Tactica-Fenster wurden von festen Grautönen auf die Tokens abgebildet und können leicht abweichen.

## Schriften

Zwei Schriften für alles, definiert in `_tokens.scss`: `--ds-font-title` (Überschriften, Palatino-Familie) und `--ds-font` (Fließtext und Bedienelemente, Signika wie in Foundry). Das gilt für Charakterbogen, Dialoge, Fenster, Chat, Tickets, Codex-Seiten (Talente, Eigenschaften, Gegenstände) und die älteren Gegenstandsbögen (Waffe, Rüstung, Psikraft). Ausnahmen: Symbolschriften und die Handschrift der Notizen im Charakterbogen. Ein Test (`test/ui-fonts.test.mjs`) verhindert neue Schriftnamen in den Stylesheets. Die Web-Schriften IM Fell DW Pica, Lusitana und Cinzel (früher bei Google nachgeladen) entfallen, das Laden vom Internet auch.

Der Charakterbogen selbst wurde nicht verändert. Die Codex-Seiten behalten ihr helles Pergament, ihre Grafiken und ihre Farben; geändert sind nur die Schriften.
