# Hobbook

**Finde Sport in deiner Nähe, mach mit oder starte dein eigenes Spiel. Kostenlos, ohne Verein, ohne Buchung.**

[![CI](https://github.com/Angelorogerson/Hobbook/actions/workflows/ci.yml/badge.svg)](https://github.com/Angelorogerson/Hobbook/actions/workflows/ci.yml)

**Live: [hobbook.rogerstalom.workers.dev](https://hobbook.rogerstalom.workers.dev/)** · „Demo ansehen“ öffnet ein Beispielkonto, ganz ohne Anmeldung.

![Hobbook auf dem Desktop](docs/design/after-desktop-light.jpg)

## Was Hobbook kann

- **Entdecken:** Liste und Karte zeigen dieselben Events. Filter nach Ort, Sportart, Zeit und Niveau stehen in der URL.
- **Mitmachen:** ein Tipp, fester Platz. Volle Events haben eine Warteliste, die von selbst nachrückt.
- **Stammspiel:** der wöchentliche Termin einer Gruppe. Hobbook fragt jede Woche „Bist du dabei?“, erinnert nur, wer noch nicht geantwortet hat, und entscheidet anhand der Mindestzahl, ob das Spiel stattfindet.
- **Organisieren:** Ort per Suche oder Pin, Absagen mit Nachricht an alle, Co-Hosts, Aushang mit QR-Code, Kalender-Export.
- **Datenschutz:** Öffentlich erscheint nur „Vorname N.“. Der Standort wird nur gerundet gesendet und nicht gespeichert. Keine Tracking-Cookies.

## Technik

```mermaid
flowchart LR
  B[Browser<br>React, TypeScript, MapLibre] --> W[Cloudflare Worker<br>statische Dateien, Linkvorschau, Cron]
  B --> A[REST-API auf Render<br>Express, zod, JWT]
  W -- alle 10 Minuten --> A
  A --> D[(MongoDB Atlas)]
  A --> M[E-Mail und Web-Push]
```

| Bereich | Eingesetzt |
|---|---|
| Frontend | React 18, TypeScript (strict), Vite 8, React Router 7, MapLibre GL 5 |
| Backend | Node.js 22, Express 4, Mongoose 9, zod 4 |
| Tests | Vitest, Supertest mit In-Memory-MongoDB, Testing Library, Playwright mit axe |
| Betrieb | Cloudflare Workers, Render, MongoDB Atlas, GitHub Actions |

Interessante Stellen im Code:

- **Kein Platz wird doppelt vergeben**, auch bei 50 gleichzeitigen Anmeldungen: [`backend/services/attendance.js`](backend/services/attendance.js)
- **Wöchentlicher Ablauf** aus wiederholbaren Jobs, zeitzonensicher: [`backend/services/stammspiel.js`](backend/services/stammspiel.js)
- **Demo pro Besucher**, getrennt von echten Konten: [`backend/middleware/demo.js`](backend/middleware/demo.js)

Mehr dazu: [Architektur](docs/ARCHITECTURE.md) · [Entscheidungen](docs/adr/README.md) · [Design](docs/DESIGN.md) · [Sicherheit](SECURITY.md)

## Lokal starten

Du brauchst Node.js 22.13 oder neuer, aber keine Datenbank: Dieser Weg startet eine MongoDB im Arbeitsspeicher mit Beispieldaten. Beim ersten Mal lädt er MongoDB herunter, das kann einige Minuten dauern.

```bash
cd backend
npm ci
npm run e2e:server -- --port 5000
```

In einem zweiten Terminal:

```bash
cd frontend
npm ci
npm run dev
```

Die App läuft auf <http://localhost:5173>. Testkonten stehen in [`backend/scripts/seed.js`](backend/scripts/seed.js). Mit eigener MongoDB: `backend/.env.example` nach `backend/.env` kopieren, ausfüllen und `npm run dev` im Backend starten.

## Tests

```bash
cd backend && npm run lint && npm test
cd frontend && npm run lint && npm test && npm run build
cd frontend && npm run e2e
```

Dieselben Prüfungen laufen bei jedem Push in GitHub Actions, dazu Abdeckung, Farbkontraste und bekannte Schwachstellen. Startet das mitgelieferte Chromium nicht, geht ein installierter Browser: `PW_CHANNEL=msedge npm run e2e`.

## Grenzen

- **Kostenloses Hosting:** Ein Cron-Aufruf hält die API wach. Direkt nach einem Deploy oder wenn die Gratis-Stunden verbraucht sind, dauert der erste Aufruf bis zu einer Minute.
- **Ortssuche:** Der öffentliche Nominatim-Dienst erlaubt nur wenig Last. Bei Wachstum `GEOCODER_URL` umstellen.
- **Sitzungen** liegen im `localStorage`. Warum und mit welchem Risiko, steht in [ADR 1](docs/adr/0001-sitzungen.md).

Eigenes Hosting: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

## Lizenz

[MIT](LICENSE)
