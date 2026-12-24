# 2. Plätze mit atomaren Updates vergeben

**Stand:** 24.12.2026, gilt

**Problem:** Wer erst prüft und dann schreibt, vergibt bei gleichzeitigen Anmeldungen denselben Platz doppelt.

**Entscheidung:** Teilnehmende und Warteliste stehen im Event-Dokument. Beitreten, Austreten und Nachrücken sind jeweils ein einziges Update, dessen Filter alle Bedingungen enthält.

**Verworfen:** Transaktionen (langsamer, brauchen Wiederholungen) und eine eigene Sammlung für Anmeldungen (braucht für die Obergrenze trotzdem einen Zähler).

**Folge:** Die Zahl der Teilnehmenden ist durch die Dokumentgröße begrenzt. Bei höchstens einigen hundert Leuten je Event ist das unkritisch.
