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
