# Kräfte · XP-Konto und Prämien für Klasse 7

Der Starter enthält vier Beispielaufgaben zu Kraftwirkungen, Newtonmeter, Gewichtskraft und Trägheit. Er zeigt den vollständigen Ablauf vom ersten Login bis zur eingelösten Prämie.

## Auf dem Mac ausprobieren

1. ZIP entpacken und im Terminal in den entpackten Ordner wechseln. Tipp für den Ordnerpfad: `cd ` tippen und den Ordner aus dem Finder ins Terminal ziehen.
2. `python3 start.py` ausführen. Die Anwendung benötigt Python 3.10 oder neuer und verwendet dessen Standardbibliothek.
3. In Safari `http://127.0.0.1:8000` öffnen und mit dem Lehrkraft-Code aus dem Terminal anmelden. Der Code wird beim ersten Start einmal angezeigt.
4. Zum Testen ein Konto wie **Mia K. · 7a** anlegen. Den ausgegebenen Code kopieren und in einem privaten Browserfenster als Mia anmelden. So kannst du deine Lehrkraftansicht parallel offen behalten.
5. Als Mia die ersten beiden Aufgaben ohne Hilfe lösen. Das ergibt **15 + 25 = 40 XP**. Ein **Stundenplus** anfragen. In der Lehrkraftansicht auf **Aktualisieren** klicken und die Anfrage freigeben. Sobald du das Plus tatsächlich vergeben hast, auf **Als eingelöst markieren** klicken. In Mias Fenster kannst du den Status über **Aktualisieren** prüfen.

Die Daten stehen in `fortschritt.sqlite3` neben dem Programm. Sie bleiben beim Schließen des Browsers und nach einem Neustart erhalten. Den Server stoppst du im Terminal mit Strg+C. Wenn du deinen Lehrkraft-Code verloren hast, starte mit `python3 start.py --reset-teacher-code`. Für Schülerkonten gibt es **Neuer Code** in der Übersicht. Bei einem Codewechsel bleiben Aufgabenfortschritt, XP und Einlösungen erhalten. Die bisherigen Sitzungen des betroffenen Kontos enden.

## Wie die Personalisierung funktioniert

Du legst pro Kind einen Anzeigenamen und die Klasse fest. Ein Vorname mit Nachnamensinitial oder ein von dir zugeordnetes Kürzel genügt. Die Anmeldung erfolgt über den zugehörigen zufälligen Code. Dadurch teilen Kinder mit gleichem Vornamen kein Konto. Die Lehrkraft sieht Namen, Klassen, Gesamt-XP, verfügbares Guthaben und Einlösungen. Jedes Kind sieht sein eigenes Konto und seinen eigenen Verlauf.

## XP-Regeln für alle weiteren Lernhefte

| Vor der ersten richtigen Antwort | Anteil der Aufgaben-XP | Beispiel mit 30 XP |
| --- | ---: | ---: |
| Ohne Tipp | 100 % | 30 XP |
| Tipp 1 geöffnet | 70 % | 21 XP |
| Tipp 2 geöffnet | 40 % | 12 XP |
| Musterlösung geöffnet | 0 % | 0 XP |

Tipp 1 gibt einen Denkimpuls. Tipp 2 zeigt einen konkreteren Rechenschritt oder den entscheidenden Zusammenhang. Ein falscher Versuch bringt 0 XP. Ein weiterer Versuch ist möglich. Jede Aufgabe kann nur einmal XP gutschreiben. Nach einer richtigen Antwort ist die Musterlösung zum Nachlesen sichtbar und die Gutschrift bleibt erhalten. Teilpunkte werden auf ganze XP abgerundet. Beim Neustart bleibt auch gespeichert, welche Hilfe und ob die Musterlösung bereits geöffnet wurde.

## XP einlösen

Verdiente XP bleiben als Lernfortschritt sichtbar. **1 verdienter XP erhöht das verfügbare Guthaben um 1 XP.** Eine Anfrage zieht den angezeigten Preis vorläufig vom verfügbaren Guthaben ab. Bei Ablehnung wird er zurückgebucht. Bei Freigabe bleibt er abgezogen. So sieht ein Kind beispielsweise **70 XP verdient, 30 XP verfügbar**, nachdem es ein Stundenplus für 40 XP angefragt hat. Ein zweites offenes Gesuch für dieselbe Prämie ist gesperrt, bis das erste abgelehnt oder eingelöst ist.

| Prämie im Test | Preis | Ablauf |
| --- | ---: | --- |
| Stundenplus | 40 XP | Freigeben und nach der tatsächlichen Vergabe als eingelöst markieren |
| Hausaufgabenjoker | 65 XP | Freigeben, betroffene Hausaufgabe mit dem Kind vereinbaren und bei Einsatz als eingelöst markieren |

Die Beispielpreise passen zu den maximal 100 XP im Starter und stehen zusammen mit den Prämien im Abschnitt `REWARDS` in `start.py`. Eine Freigabe in der Anwendung erfasst den Beleg. Das Plus oder den Hausaufgabenjoker setzt du im Unterricht um.

## Kräfte-Lernheft und spätere Hefte anschließen

- Jede Aufgabe in `aufgaben.json` hat eine stabile, heftübergreifend eindeutige ID, z. B. `kraefte-newtonmeter-v1`, einen XP-Wert, zwei Tipps und eine Musterlösung. Werden weitere Aufgaben ergänzt, bleiben die bestehenden IDs erhalten. Für ein neues Heft kommen weitere Aufgaben mit eigenen IDs hinzu. Für unterschiedliche Heftansichten lässt sich diese gemeinsame Aufgabenliste später nach Heft filtern.
- Die Oberfläche ruft für Tipp, Musterlösung und Antwort jeweils `POST /api/task` auf. Die Musterlösung wird erst nach dem entsprechenden Klick oder der richtigen Antwort geliefert. Bei neuen Formaten wie Simulationen bekommt der Server die eigentliche Antwort oder die Messwerte und prüft sie. Ein vom Browser gesendeter XP-Wert oder ein „richtig“-Flag wäre dafür ungeeignet.
- Alte Browser-XP werden im Pilot nicht übernommen. Für mehrere Hefte stammen künftige Gutschriften aus derselben Kontodatenbank. Die Summe der Gutschriften ergibt die verdienten XP. Offene, freigegebene und eingelöste Prämien reduzieren das verfügbare Guthaben.
- Dieser Starter ist für einen lokalen Test mit Beispielnamen eingerichtet. Für den Einsatz auf Schul-iPads und zu Hause braucht es einen gemeinsamen, von der Schule freigegebenen Server mit HTTPS, dauerhafter Datenbank und geregeltem Zugang. Die bisherige Physik-Startseite auf GitHub Pages kann zu diesem Lernheft verlinken. Die Anmeldung, Datenbank und Aufgabenprüfung laufen dann auf dem gemeinsamen Server. Keine Kontodatenbank in ein öffentliches Git-Repository legen.
