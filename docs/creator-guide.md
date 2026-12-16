# Leitfaden zur Charaktererschaffung

Der Creator erklärt jeden Schritt in einer ein- und ausklappbaren Informationsbox unter der Schrittüberschrift und über kleine i-Symbole an Fachbegriffen. Er erklärt nur: Er wählt nichts vor, bewertet nichts und ändert weder den Entwurf noch die Regeln.

- **Anzeige (nur für dich):** Einstellung „Leitfaden zur Charaktererschaffung“ (Client-Einstellung, auch im linken Bereich des Creators): *Automatisch anzeigen* (erstmals besuchter Schritt ist offen), *Eingeklappt anzeigen*, *Ausblenden*. Was du von Hand auf- oder zuklappst, merkt sich der Creator pro Schritt (Client-Einstellung `creator-guide-open`). Die i-Symbole bleiben auch bei „Ausblenden“.
- **Texte:** `src/lang/de.json` / `en.json` unter `DH2.Creator.Guide`, erzeugt mit `scripts/creator-guide/guide-texts.py`. Lesbare Fassung: `docs/creator-guide-texts.md`.
- **Logik:** `src/module/creator/guide.mjs` (rein, ohne Foundry). Alle Zahlen (Attributsbonus, EP-Preise, Begabungszuordnungen, Ausbildungsboni, Handwerksqualität) kommen aus den bestehenden Regelmodulen, Voraussetzungen aus dem vorhandenen `talentQuote`/`evaluatePrerequisites`. Begabungsbeispiele werden zur Laufzeit aus den Zuordnungstabellen und dem Talentindex ermittelt.
- **Tooltips:** `data-guide-tip`-Elemente erhalten beim Rendern den HTML-Inhalt; Hover (Foundry-Tooltip), Klick (Umschalten), Fokus, Escape. Ein Klick wählt oder kauft nie etwas.
- **Vorschau:** `node scripts/creator-guide/render-preview.mjs <ordner>` rendert das echte Template (Screenshots in `docs/availability-audit/creator-guide-screens/`).
