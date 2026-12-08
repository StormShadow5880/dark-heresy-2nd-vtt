# Inserate-Verwaltung

Kleine Web-App zur Verwaltung privater Inserate (Willhaben, Vinted, eBay Kleinanzeigen u. a.).
Python-Standardbibliothek + SQLite, keine externen Abhängigkeiten.

## Funktionen
- Inserate mit Titel, Beschreibung, Kategorie, Preis/VB, Zustand, Standort, Fotos, internen Notizen, Einkaufspreis
- Pro Inserat mehrere Plattformen mit Link, Status (online/entfernt), Veröffentlichungs- und Ablaufdatum
- Status: Entwurf, Aktiv, Reserviert, Verkauft, Archiviert; bei Verkauf Preis und Datum
- Übersicht: Kennzahlen, bald ablaufende Inserate, "verkauft, aber noch online", Umsatz/Gewinn
- Filter und Suche, eigene Kategorien, "Text kopieren" zum Einfügen in Willhaben/Vinted
- Export als JSON und CSV

Hinweis: Willhaben und Vinted bieten keine öffentliche Schnittstelle für Privatnutzer. Die App
veröffentlicht daher nicht automatisch, sondern verwaltet deine Inserate und hilft beim Kopieren.

## Start auf der QNAP (Container Station)
1. Ordner `inserate-verwaltung` auf die NAS kopieren (z. B. `/share/Container/inserate`).
2. In `docker-compose.yml` das Passwort `APP_PASSWORD` ändern.
3. Container Station → Anwendungen → Erstellen → `docker-compose.yml` einfügen/auswählen → Starten.
   (Alternativ per SSH im Ordner: `docker compose up -d --build`.)
4. Aufruf: `http://<NAS-IP>:8080`

Backup: den Ordner `data` sichern (Datenbank `inserate.db` und `photos/`).
Von unterwegs nur über VPN zugreifen, nicht per Portfreigabe ins Internet.

## Lokal ohne Docker
```bash
python3 server.py     # http://localhost:8080, Daten in ./data
```
