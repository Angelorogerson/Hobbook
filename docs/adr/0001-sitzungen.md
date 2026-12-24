# 1. Sitzungen als JWT im localStorage

**Stand:** 24.12.2026, gilt

**Problem:** App (`workers.dev`) und API (`onrender.com`) liegen auf verschiedenen Domains. Ein Sitzungs-Cookie wäre dort ein Drittanbieter-Cookie, das Safari und andere Browser blockieren.

**Entscheidung:** Die API gibt ein JWT aus (7 Tage), das Frontend speichert es im `localStorage` und sendet es im Header `Authorization`.

**Risiko:** Schadcode auf der Seite (XSS) könnte das Token lesen. Dagegen wirken: React maskiert Ausgaben, die Content-Security-Policy erlaubt nur eigene Skripte, es gibt keine Skripte von Dritten.

**Widerruf:** Jedes Konto hat eine `sessionVersion`, die auch im Token steht. Ein neues Passwort oder die erste Bestätigung der E-Mail-Adresse beendet alle früheren Sitzungen.

**Neu entscheiden, wenn:** App und API unter einer gemeinsamen Domain laufen. Dann auf ein `HttpOnly`-Cookie wechseln.
