# 3. Kostenloses Hosting auf drei Diensten

**Stand:** 24.12.2026, gilt

**Problem:** Das Projekt soll öffentlich laufen, ohne Kosten zu verursachen.

**Entscheidung:** Cloudflare Workers für die App, Render für die API, MongoDB Atlas für die Daten. Ein Cron Trigger im Worker ruft alle 10 Minuten die API auf, weil Render kostenlose Dienste nach 15 Minuten ohne Anfrage schlafen legt.

**Grenzen (Anbieterseiten gelesen am 24.12.2026):** Render gibt 750 Stunden im Monat je Workspace. Ein durchgehend laufender Dienst braucht höchstens 744, ein zweiter kostenloser Dienst passt also nicht daneben. Cloudflare erlaubt 100.000 Worker-Aufrufe am Tag.

**Neu entscheiden, wenn:** echte Gruppen sich auf Hobbook verlassen. Dann zuerst die API auf einen bezahlten Dienst ohne Schlafphase legen.
