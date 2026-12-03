# Kräfte · XP-Konto für Klasse 7

Die GitHub-Startseiten für Physik und Chemie bieten die Anmeldung per persönlichem Code und einen Gastzugang. Nach der Anmeldung liegen beide Fachportale, die Lernhefte mit XP-Aufgaben und der gemeinsame Marktstand unter derselben Cloudflare-Adresse. D1 speichert Konten, Aufgabenfortschritt, XP, Prämien und Spenden.

## Als Lehrkraft

1. Stelle beim ersten Einrichten in Cloudflare in **Workers & Pages → frau-meyer-kraefte-xp → Settings → Variables and Secrets** das Secret **TEACHER_CODE** ein. Verwende einen zufälligen Code aus 22 Zeichen. Auf einem Mac erzeugt `openssl rand -base64 16 | tr '+/' '-_' | tr -d '=\n'; printf '\n'` einen passenden Wert. Der Code bleibt bei dir.
2. Öffne das Lernheft und melde dich mit diesem Lehrkraft-Code an. Unter **Schülerkonten** legst du einen Anzeigenamen und die Klasse an, zum Beispiel **Mia K. · 7a**. Gib den angezeigten Code ausschließlich diesem Kind.
3. Unter **Einlösungen** klickst du bei Bedarf auf **Aktualisieren**. Du kannst eine Prämie freigeben, ablehnen oder nach der Vergabe als eingelöst markieren. Bei einer Ablehnung werden die reservierten XP wieder verfügbar.

Zum Testen kannst du mit deinem Lehrkraftkonto ein Beispielkonto anlegen und es in einem privaten Browserfenster öffnen. Nutze erfundene Namen, bis für echte Schülerkonten das Hosting mit der Schule geklärt ist.

Mit einem einmaligen Einrichtungslink kann die Lehrkraft ihren Code direkt im Lernheft festlegen. Danach gilt dieser neue Code. Der bisherige Cloudflare-Code und die zugehörigen Lehrkraft-Sitzungen werden ungültig. Schülerkonten und XP bleiben erhalten.

## XP-Regeln

Ohne Tipp gibt es 100 Prozent, nach Tipp 1 noch 70 Prozent und nach Tipp 2 noch 40 Prozent. Wird vorher die Musterlösung geöffnet, gibt es für diese Aufgabe 0 XP. Nach der ersten richtigen Antwort bleiben die XP gespeichert und die Musterlösung wird zum Nachlesen angezeigt.

Die Kräfte-Aufgaben liegen unter `src/aufgaben.json`. Die weiteren Aufgaben stehen in `src/checks.js` und `src/chemie-aufgaben.js`. Das vorhandene Lernmaterial wird eingeblendet. Die vergebenen XP fließen fachübergreifend ins gleiche Guthaben. Neue Aufgaben brauchen eindeutige IDs, damit frühere Lösungen erhalten bleiben.

Im Shop kostet ein Stundenplus 200 XP, ein Hausaufgabenjoker 1.000 XP, freie Partnerwahl 100 XP, Sitzplatzwahl für eine Stunde 150 XP und „Süßigkeit für Dich“ 200 XP. Jede Klasse hat einen Kuchentopf mit Ziel 21.000 XP und einen Süßigkeitentopf mit Ziel 10.000 XP. Kinder geben einen ganzen XP-Betrag ein. Spenden dürfen das eigene Guthaben und den Restbetrag des Topfes nicht überschreiten. Die Lehrkraft sieht beide Fortschrittsbalken je Klasse.

Im Lernheft kann sich eine zweite Person aus derselben Klasse mit ihrem eigenen Code zum Partner-Modus dazuschalten. Beide behalten die gelösten Aufgaben in ihrem Konto. Neue Punkte werden exakt halbiert. Bei bereits gelösten Aufgaben erhalten beide keinen weiteren XP-Bonus. Die höchste genutzte Tippstufe und geöffnete Musterlösungen gelten für die gemeinsame Aufgabe.

## Lokal entwickeln

Voraussetzung ist Node.js 22 oder neuer. `npm ci` installiert Wrangler aus der Lockdatei. `npm test` startet eine isolierte lokale D1-Datenbank und prüft sowohl Schüler- als auch Lehrkraftabläufe. Für die manuelle Vorschau zuerst `npm run db:local` ausführen, anschließend `npm run dev`. Für die lokale Anmeldung `TEACHER_CODE` in einer lokalen `.dev.vars`-Datei festlegen.

## Cloudflare-Bereitstellung

- Für ein neues Konto mit `npx wrangler d1 create frau-meyer-kraefte-xp-eu --jurisdiction eu` eine EU-Datenbank anlegen.
- `wrangler.local.jsonc` nach `wrangler.deploy.json` kopieren. In der Kopie `name` auf `frau-meyer-kraefte-xp`, `database_name` auf `frau-meyer-kraefte-xp-eu` und `database_id` auf die UUID der Cloudflare-Datenbank setzen. Der lokale Entwicklungswert ist ein Platzhalter.
- `npx wrangler d1 migrations apply DB --remote --config wrangler.deploy.json` ausführen und danach `npm run deploy`. Bei einem Update dieselbe Datenbank-ID verwenden. Die SQL-Migrationen und Cloudflare-Secrets werden unabhängig vom Quellcode verwaltet.
