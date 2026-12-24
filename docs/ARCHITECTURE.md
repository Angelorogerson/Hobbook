# Architektur

## Überblick

| Teil | Läuft auf | Aufgabe |
|---|---|---|
| `frontend/` | Browser | React-App; spricht nur mit der API |
| `worker/` | Cloudflare Workers | liefert die App aus, antwortet auf unbekannte Adressen mit 404, setzt Linkvorschauen, weckt alle 10 Minuten die API |
| `backend/` | Render | REST-API und wöchentliche Jobs |
| Datenbank | MongoDB Atlas | alle Daten, Geo-Index für Umkreis und Kartenausschnitt |

## Backend

```
routes/       Adresse → Schutz (Anmeldung, Limits) → Eingabeprüfung → Controller
middleware/   Anmeldung, Demo-Trennung, bestätigte E-Mail, Limits, Request-Log
validation/   zod-Schemas für jede Eingabe
controllers/  lesen die Anfrage, rufen Services auf, antworten
services/     Fachlogik; hier liegen alle Regeln, die mehrere Stellen brauchen
models/       Mongoose-Schemas und Indizes
```

Controller importieren einander nicht; ESLint prüft das.

### Beitreten ohne Überbuchung

Lesen und dann Schreiben würde bei zwei gleichzeitigen Anmeldungen einen Platz doppelt vergeben. Deshalb steht die Bedingung („noch Platz, noch nicht dabei, noch nicht begonnen“) im Filter desselben Updates, das den Platz vergibt. MongoDB führt es am Dokument unteilbar aus. Ein Test lässt 50 Leute gleichzeitig beitreten.

### Wöchentlicher Ablauf

`runJobs` öffnet Termine, lädt ein, erinnert, entscheidet bei Fristende und räumt auf. Jeder Schritt merkt sich in der Datenbank, dass er erledigt ist. Er darf also doppelt oder verspätet laufen. Auslöser sind ein Zeitgeber in der API, der Worker und ein stündlicher GitHub-Workflow.

### Demo

Jeder Besucher bekommt ein eigenes Konto mit eigenen Kopien zweier Stammspiele. Nach 24 Stunden löscht ein Job alles. Öffentliche Beispiele tragen `isDemo` und das Label „Beispiel“. `middleware/demo.js` arbeitet mit einer Liste erlaubter Aktionen: Neue Endpunkte sind für Demo-Konten gesperrt, bis sie dort eingetragen sind.

## Frontend

```
pages/        eine Datei je Seite, große Seiten in Abschnitte geteilt
components/   wiederverwendete Bausteine
api/          alle API-Aufrufe mit Typen
store/        Anmeldung, Farbschema
styles/       Design-Tokens, Grundstile, Bewegung (siehe DESIGN.md)
```

Karte und selten genutzte Seiten werden erst bei Bedarf geladen.

## Betrieb

- **Protokoll:** eine JSON-Zeile je Anfrage mit ID, Routenmuster, Status und Dauer. Keine E-Mail, IP, Token oder Einladungscodes. Dieselbe ID steht im Antwort-Header `X-Request-Id`.
- **Fehler:** Abstürze der App und Serverfehler landen gruppiert unter Moderation → „Fehler“.
- **Beenden:** Bei `SIGTERM` laufen offene Anfragen zu Ende, dann schließt die Datenbankverbindung.
- **Backup:** wöchentlich, verschlüsselt mit einem öffentlichen Schlüssel. Nur wer den privaten hat, kann es öffnen.
