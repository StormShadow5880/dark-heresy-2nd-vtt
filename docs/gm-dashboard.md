# SL-Dashboard

Szenenwerkzeug „GM dashboard“ (Token-Leiste, nur SL). Ersetzt den einzelnen Knopf der Spielerübersicht.

**Offene Sachen** (alles, was auf eine Entscheidung der SL wartet; die Entscheidung fällt direkt in der Zeile):

| Quelle | Entscheidung im Dashboard |
|---|---|
| EP-Anfragen (Chatkarte) | Freigeben mit änderbarer Menge / Ablehnen (derselbe Weg wie die Karte, `decideXpRequest`) |
| Elite-Fortschritte (Anfrage am Charakter) | Freigeben / Ablehnen mit Grund / Bogen öffnen |
| Marktbestellungen mit Status Freigabe, Konflikt, Requisition, Preisänderung | Freigabe: Freigeben / Ablehnen mit Grund; sonst Marktverwaltung öffnen |
| Unklare Buchungen (Executor) | „Wurde gebucht“ / „Wurde nicht gebucht“ |
| Tickets | Fenster öffnen (offen / mit Neuigkeiten) |

Sortierung: Konflikte zuerst, dann nach Wartezeit (älteste oben), Tickets zuletzt. Das Fenster folgt Änderungen live. Beim Start der SL erscheint ein Hinweis mit der Zahl der offenen Sachen.

**Spieler:** die Spielerübersicht (EP, Solar, Ausrüstung), siehe `docs/player-overview.md`. Dazu Schnellzugriffe auf Gruppenübersicht, Marktverwaltung, Tickets und Manufactorum.

Logik: `src/module/rules/inbox.mjs` (getestet); Quellen werden in `ui/gm-dashboard.mjs` einzeln gelesen (fällt eine aus, fehlen nur ihre Zeilen). Neue Freigabe-Arten: eine Quelle in `collectInbox` und einen Fall in `#decide` ergänzen.
