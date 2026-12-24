# Sicherheit

## Eine Lücke melden

Bitte nicht als öffentliches Issue. Schreib an die E-Mail-Adresse im [Impressum](https://hobbook.rogerstalom.workers.dev/impressum) und beschreibe, wie sich das Problem nachstellen lässt. Teste nur mit eigenen Konten und greife nicht auf Daten anderer zu.

Hobbook ist ein Projekt einer einzelnen Person. Eine feste Antwortzeit gibt es nicht.

## Was geschützt ist

- Passwörter mit bcrypt, Links aus E-Mails nur als Hash gespeichert und einmal gültig
- Eingaben mit zod geprüft, Limits je Konto oder IP-Adresse
- Content-Security-Policy ohne fremde Skripte, HSTS, keine Einbettung in andere Seiten
- Sitzungen enden bei neuem Passwort ([ADR 1](docs/adr/0001-sitzungen.md))
- Backups nur verschlüsselt

## Alte Zugangsdaten

Frühe Versionen dieses Repositorys enthielten eine Datenbankadresse mit Passwort und ein JWT-Secret. Beides steht noch in der Git-Historie, gilt als öffentlich und darf nirgends mehr verwendet werden.
