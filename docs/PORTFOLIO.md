# Hobbook – Portfolio-Steckbrief

> Entwurf aus dem Repository (Stand 07.12.2026). Stellen mit **[bitte bestätigen]** konnte ich nicht aus dem Code ablesen.

## HB01 – Was ist Hobbook, für wen?
Hobbook ist eine kostenlose Community-Plattform, auf der man Hobby-Sport-Events in der Nähe auf Liste und 3D-Karte findet, mit einem Tipp mitmacht oder selbst eins startet. Sie richtet sich an 16- bis 40-Jährige, die ohne Verein und ohne Buchung spontan Sport machen wollen, und an Gruppen mit festem wöchentlichem Termin („Stammspiel“).

## HB02 – Die 3 wichtigsten Funktionen
1. **Entdecken auf Liste und Karte:** eine Abfrage für beide Ansichten, Filter nach Stadt/Kartenausschnitt, Sportart, Zeit und Niveau, „In meiner Nähe“ (25 km) und eine 3D-Karte (MapLibre GL, OpenStreetMap).
2. **Mitmachen, Erstellen und Verwalten von Events:** Die Kapazität bleibt auch bei gleichzeitigen Anmeldungen sicher (atomare Updates). Es gibt eine Warteliste mit Nachrücken, einen Ort per Suche oder Pin, Kalender-Export (.ics) und einen Aushang mit QR-Code.
3. **Stammspiel (wöchentlicher Termin):** Hobbook fragt jede Woche automatisch „Bist du dabei?“, auch per Ein-Tipp-Link in der E-Mail, und entscheidet anhand der Mindestanzahl selbst, ob das Spiel stattfindet. Dazu kommen Benachrichtigungen, Web-Push, eine tägliche Zusammenfassung und Linkvorschauen für WhatsApp.

## HB03 – Links und Screenshots
- **Repo:** https://github.com/Angelorogerson/Hobbook (öffentlich)
- **Demo:** https://hobbook.rogerstalom.workers.dev/
  - Frontend auf Cloudflare Workers, API auf Render, Datenbank auf MongoDB Atlas.
  - Hinweis: In der Live-Datenbank gibt es derzeit noch keine Events. Vor dem Teilen ein paar Demo-Events anlegen.
- **Screenshots (aktuelles Design)** in `docs/design/`:
  - `after-desktop-light.jpg`, `after-desktop-dark.jpg`
  - `after-mobile-light.jpg`, `after-map-dark.png`
  - `landing-find-light.jpg`, `landing-choose-dark.jpg`
  - Vorher-Nachher-Vergleich: `before-desktop.jpg`, `before-mobile.jpg`
- **Ältere Screenshots (Stand 31.03.2026)** in `Website_screenshot/`: `Bildschirmfoto_31-3-2026_225315_localhost.jpeg` bis `…_225611_localhost.jpeg` (8 Dateien).
- **Empfehlung:** Neue Screenshots machen von der angemeldeten Startseite („Jetzt dran“, „Als Nächstes“, Wochenstreifen), der Stammspiel-Seite und dem Handy-Layout.

## HB04 – Allein oder im Team? Wofür?
- **Allein:** Laut Git-Historie stammen alle Commits von dir. 43 von 69 Commits sind mit KI-Unterstützung entstanden (Claude Code, als Co-Autor vermerkt).
- **Zeitraum:**
  - erste Version 01–03/2026
  - Neugestaltung und Ausbau 11–12/2026 (Git-Historie ab 16.11.2026)
- **Zweck:** [bitte bestätigen: Uni-Projekt oder privat/Portfolio]

## HB05 – TypeScript? Tests?
- **TypeScript:** Ja, im Frontend: React 18, Vite 5 und React Router 6, mit 175 TS/TSX-Dateien. Das Backend ist Node.js (ESM) mit Express 4 und Mongoose 8; die Eingaben werden mit zod validiert.
- **Tests: ja, auf drei Ebenen** (Stand 04.12.2026)
  - **Backend:** 224 Tests mit Vitest, Supertest und mongodb-memory-server, darunter 50 gleichzeitige Beitritte und Zeitzonen inklusive Sommerzeitwechsel.
  - **Frontend:** 217 Unit-Tests mit Vitest und Testing Library.
  - **E2E:** 38 Playwright-Tests auf Desktop und Pixel 7, einschließlich automatischer WCAG-2.1-AA-Prüfungen mit axe.
- **CI:** GitHub Actions führt bei jedem Push die Backend-Tests sowie Lint, Tests und Build des Frontends aus. Zusätzlich prüft ein Skript die Farbkontraste (hell und dunkel).

## HB06 – Mein Beitrag (Entwurf, 3–6 Sätze)
Ich habe Hobbook allein konzipiert und umgesetzt: Produktidee, UX/UI, Frontend, Backend, Datenmodell und Deployment. Das React-/TypeScript-Frontend zeigt Liste und interaktive 3D-Karte aus einer einzigen Geo-Abfrage (MongoDB 2dsphere). Die Express-API ist mit JWT, zod-Validierung und Rate-Limits abgesichert und hält die Kapazität auch bei gleichzeitigen Anmeldungen per atomarer Updates korrekt. Für wöchentliche Gruppen habe ich den „Stammspiel“-Ablauf entworfen: Er fragt automatisch nach Zusagen, entscheidet anhand der Mindestanzahl und informiert per E-Mail, Push und Linkvorschau. Ich habe ein eigenes Designsystem (Tokens, Hell/Dunkel, Motion-System mit reduzierter Bewegung) aufgebaut und die App mit über 470 automatisierten Tests inklusive Barrierefreiheitsprüfungen abgesichert. Dabei habe ich KI-Werkzeuge (Claude Code) gezielt eingesetzt und die Ergebnisse geprüft, getestet und integriert.

## HB07 – Gelernt, nächster Schritt (Entwurf)
- **Gelernt:**
  - Geo-Abfragen und Kartenperformance
  - Nebenläufigkeit (atomare Updates statt „lesen, dann schreiben“)
  - Zeitzonen und Sommerzeit bei wiederkehrenden Terminen
  - Barrierefreiheit nach WCAG 2.1 AA
  - Teststrategie über drei Ebenen
  - Arbeiten mit KI-Agenten bei voller Qualitätskontrolle
- **Nächster Schritt:**
  - echte Nutzer in einer Stadt gewinnen
  - Live-Datenbank mit Events füllen
  - E2E-Tests in die CI aufnehmen
  - Rückmeldungen über das Feedback-Formular auswerten

[bitte anpassen: in eigenen Worten]

## Weitere Infos fürs Portfolio
- **Umfang:** etwa 29 000 Zeilen Code (ohne Tests), 8 Datenmodelle, 13 API-Bereiche, darunter Events, Gruppen, Benachrichtigungen, Alarme, Kalender und Geocoding.
- **Architektur:** SPA (Cloudflare Workers mit eigenem Worker für Open-Graph-Linkvorschauen) → REST-API auf Render → MongoDB Atlas. Dazu kommen geplante Jobs für die wöchentlichen Termine und eine automatische Backup-Workflow.
- **Datenschutz und Sicherheit:**
  - Öffentlich erscheint nur „Vorname N.“.
  - Der Standort wird nur gerundet übertragen und nie gespeichert.
  - Es gibt keine Tracking-Cookies, und die Schriften werden selbst gehostet.
  - Security-Header (CSP), Konto löschen und Datenexport sind vorhanden.
- **Barrierefreiheit:**
  - eine h1 pro Seite
  - Tastaturbedienung, z. B. Wochenstreifen mit Pfeiltasten
  - Bedienelemente mindestens 44 px groß
  - vollständige Version mit reduzierter Bewegung
  - Kontrastprüfung in beiden Farbschemata
- **PWA:** installierbar, mit Web-Push-Benachrichtigungen.
- **Tags/Skills:** React, TypeScript, Vite, Node.js, Express, MongoDB/Mongoose, GeoJSON/2dsphere, MapLibre GL, JWT, zod, Vitest, Playwright, axe, GitHub Actions, Cloudflare, Render, UX/UI-Design, Barrierefreiheit.
