# Kräfte · XP-Konto für Klasse 7

Diese Fassung stellt das Lernheft und die XP-Schnittstelle unter derselben Cloudflare-Adresse bereit. D1 speichert die Konten, gelöste Aufgaben, geöffnete Tipps, XP und Einlösungen. Die Physik-Startseite kann mit einem normalen Link auf das Lernheft verweisen.

## Als Lehrkraft

1. Stelle beim ersten Einrichten in Cloudflare in **Workers & Pages → frau-meyer-kraefte-xp → Settings → Variables and Secrets** das Secret **TEACHER_CODE** ein. Verwende einen zufälligen Code aus 22 Zeichen. Auf einem Mac erzeugt `openssl rand -base64 16 | tr '+/' '-_' | tr -d '=\n'; printf '\n'` einen passenden Wert. Der Code bleibt bei dir.
2. Öffne das Lernheft und melde dich mit diesem Lehrkraft-Code an. Unter **Schülerkonten** legst du einen Anzeigenamen und die Klasse an, zum Beispiel **Mia K. · 7a**. Gib den angezeigten Code ausschließlich diesem Kind.
3. Unter **Einlösungen** klickst du bei Bedarf auf **Aktualisieren**. Du kannst eine Prämie freigeben, ablehnen oder nach der Vergabe als eingelöst markieren. Bei einer Ablehnung werden die reservierten XP wieder verfügbar.

Zum Testen kannst du mit deinem Lehrkraftkonto ein Beispielkonto anlegen und es in einem privaten Browserfenster öffnen. Nutze erfundene Namen, bis für echte Schülerkonten das Hosting mit der Schule geklärt ist.

Mit einem einmaligen Einrichtungslink kann die Lehrkraft ihren Code direkt im Lernheft festlegen. Danach gilt dieser neue Code. Der bisherige Cloudflare-Code und die zugehörigen Lehrkraft-Sitzungen werden ungültig. Schülerkonten und XP bleiben erhalten.

## XP-Regeln

Ohne Tipp gibt es 100 Prozent, nach Tipp 1 noch 70 Prozent und nach Tipp 2 noch 40 Prozent. Wird vorher die Musterlösung geöffnet, gibt es für diese Aufgabe 0 XP. Nach der ersten richtigen Antwort bleiben die XP gespeichert und die Musterlösung wird zum Nachlesen angezeigt. Ein Stundenplus kostet im Pilot 40 XP, der Hausaufgabenjoker 65 XP.

Die vier Beispielaufgaben liegen im Worker unter `src/aufgaben.json`. Die Antworten werden dort geprüft. Neue Aufgaben brauchen eindeutige IDs. Alte lokal gespeicherte Konten aus dem Python-Starter werden durch die Cloudflare-Bereitstellung nicht importiert.

## Lokal entwickeln

Voraussetzung ist Node.js 22 oder neuer. `npm ci` installiert Wrangler aus der Lockdatei. `npm test` startet eine isolierte lokale D1-Datenbank und prüft sowohl Schüler- als auch Lehrkraftabläufe. Für die manuelle Vorschau zuerst `npm run db:local` ausführen, anschließend `npm run dev`. Für die lokale Anmeldung `TEACHER_CODE` in einer lokalen `.dev.vars`-Datei festlegen.

## Cloudflare-Bereitstellung

- Für ein neues Konto mit `npx wrangler d1 create frau-meyer-kraefte-xp-eu --jurisdiction eu` eine EU-Datenbank anlegen.
- `wrangler.local.jsonc` nach `wrangler.deploy.json` kopieren. In der Kopie `name` auf `frau-meyer-kraefte-xp`, `database_name` auf `frau-meyer-kraefte-xp-eu` und `database_id` auf die UUID der Cloudflare-Datenbank setzen. Der lokale Entwicklungswert ist ein Platzhalter.
- `npx wrangler d1 migrations apply DB --remote --config wrangler.deploy.json` ausführen und danach `npm run deploy`. Bei einem Update dieselbe Datenbank-ID verwenden. Die SQL-Migrationen und Cloudflare-Secrets werden unabhängig vom Quellcode verwaltet.
