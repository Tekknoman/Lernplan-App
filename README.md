# Lernplan

Im Ordner lernplan-app mit **npm run dev** starten. Bei einer frischen Installation zuerst **npm ci** ausführen. Die App ist unter http://127.0.0.1:5173 erreichbar. Für lokale Moodle-Links den Ordner materialien neben lernplan-app belassen. Für eigene Notizen unter Daten einen Ordner zuordnen. In Brave gilt die Ordnerauswahl bis zum Neuladen der Seite. Die Ordnerfreigabe ist geräteabhängig.

Die App speichert Änderungen in IndexedDB für diese Browseradresse. Unter Daten lässt sich eine vollständige Sicherung exportieren und in einem anderen Profil wiederherstellen. Der Import zeigt vor dem Ersetzen eine Vorschau. Der Export enthält relative Pfade. Dateien beim Gerätewechsel separat kopieren oder neu zuordnen.

## Tagesplan

Im Kalender einen Tag auswählen, Einheiten abhaken und unter Ergebnis & Notiz die effektive Zeit, das Ergebnis in Prozent und Fehler eintragen. Unter Themen kannst du den Lernbedarf markieren. Neu planen erstellt ab dem ausgewählten Tag einen Vorschlag. Fixierte und erledigte Einheiten bleiben erhalten. Eine fehlende Mindestabdeckung wird vor der Übernahme angezeigt. Über Verschieben kannst du jeden Block auf den Folgetag oder ein beliebiges Datum innerhalb der Phase vor der jeweiligen Prüfung legen. Auch Samstag und Sonntag sind möglich. Verschobene Blöcke bleiben bei der Neuplanung fixiert. Unter Ergebnis & Notiz kannst du die Fixierung aufheben. Die automatische Planung nutzt die Werktage. Nur am heutigen Tag kannst du unter Nachholen offene Blöcke früherer Tage einzeln oder gemeinsam auswählen und auf einen Zieltag verschieben. Die früheste Prüfung der Auswahl begrenzt den Zeitraum. Das Symbol ↺ kennzeichnet offene, später eingeplante Blöcke. Sie stehen vor den übrigen Tagesaufgaben. ↔ kennzeichnet andere Verschiebungen. Der Tooltip zeigt den ursprünglichen Termin, die Reihenfolge im Modul und die angrenzenden Blöcke. Historische Termine aus dem Startplan sind als solche markiert. Die Fusszeile zeigt die kurze Commit-ID der geladenen Veröffentlichung.

Prüfungszeiten sind persönliche Zeitfenster. Die App rundet Simulationsblöcke auf Viertelstunden auf. Die HS26-Planung beginnt mit 7 Stunden verfügbarer Lernzeit an Werktagen, davon etwa 85 % verplant. Individuelle Ausnahmen sind unter Lernzeit einstellbar. Planung und Zeitbudget gelten für die gewählte Phase.

## Lernzeit erfassen

Mit Start beginnt die Zeitmessung am Block. Stopp pausiert sie. Beim nächsten Start zählt die App ab der gespeicherten Zeit weiter. Ein neuer Timer stoppt den bisherigen, auch über mehrere Prüfungsphasen hinweg. Beim Abhaken stoppt der Timer ebenfalls. Während die App geschlossen ist, läuft ein gestarteter Timer weiter. Zeit korrigieren addiert oder subtrahiert ganze Minuten, beispielsweise +15 oder −5. Der Gesamtwert bleibt mindestens null.

Die Zeit wird in actual als Minutenwert gespeichert. Bei laufenden Timern enthält startedAt den Startzeitpunkt in Millisekunden seit der Unix-Epoche. Die App berechnet die verstrichene Zeit beim Anzeigen und speichert nur bei Änderungen. Tages- und Wochenwerte berücksichtigen auch offene Blöcke. Für abgehakte Blöcke ohne erfasste Zeit gilt weiterhin die geplante Dauer.

## JSON

Unter Daten eine Phase oder ein Modul als Vorlage exportieren. Eine lokale Phase kann für den Entwicklungsserver in src/semester.json abgelegt werden. Diese Datei ist privat und wird von Git ignoriert. Die drei Importformen sind

- Phase mit version 1, id, name, start und modules
- Einzelmodul mit version 1 und module
- Sicherung mit version 2, active, phases, theme und metadata. Sicherungen mit version 1 werden beim Import automatisch migriert.

Datumswerte verwenden YYYY-MM-DD, Zeiten HH:MM. IDs bestehen aus Buchstaben, Zahlen, Unterstrich und Bindestrich. Eine Phase umfasst höchstens 365 Tage. Modul- und Themen-IDs bei Aktualisierungen beibehalten. Für eine zusätzliche Phase eine neue ID verwenden. Die Felder refs, ref, exercise und solution verweisen auf Ressourcen-IDs des jeweiligen Moduls. Bei fehlender Quelle ref als leere Zeichenkette setzen. Ressourcenpfade sind relativ zum Ordner root, z. B. Moodle oder Notizen. Für neue Module ohne Prüfungsdaten papers als leeres Array anlegen.

In papers bezeichnet group das Prüfungsformat. Die Planung nutzt Vergleichbar, ansonsten die erste verfügbare Gruppe. Bei einer Aufgabe steht topic für die Themen-ID oder - für sonstige Aufgaben. Die Summe der Aufgaben darf unter total liegen. Die App berechnet den durchschnittlichen Anteil aus den ausgewiesenen Punkten geteilt durch die Gesamtpunkte je Prüfung.

Der Vite-Entwicklungsserver stellt die Moodle-Dateien bereit. **npm run build** prüft TypeScript und baut die Oberfläche. Für die lokale Nutzung mit den Materialien den Entwicklungsserver verwenden.

## Einstellungen und Updates

Im Kopfbereich zwischen Nord Hell, Dunkel und System wechseln. Unter Daten kannst du eine eigene Phase erstellen und Module als JSON importieren. Die App speichert die Einstellungen und den Lernstand lokal.

Die veröffentlichte App prüft beim Öffnen, bei erneutem Fensterfokus und alle fünf Minuten die Versionskennung in release.json. Die Kennung entspricht dem GitHub-Commit des Builds. Bevor du ein Update bestätigst, kannst du eine Sicherung herunterladen. Nach der Bestätigung migriert die App die Daten automatisch. Die vorherige Fassung bleibt als lokale Sicherung unter Daten verfügbar. Das Update ersetzt diese Rückfallkopie erst beim nächsten bestätigten Update.

Bei einer offenen Update-Meldung kannst du mit Später weiterlernen. Nach einem Neuladen bietet GitHub Pages die unmittelbar vorherige Veröffentlichung an, sofern sie zur gespeicherten Version passt. Die letzte App für Datenformat 1 steht ebenfalls zur Verfügung. Die frühere Version verwendet denselben lokalen Lernstand. Über Zur Update-Auswahl gelangst du zurück zur aktuellen Veröffentlichung. Bei übersprungenen Veröffentlichungen mit Datenformat 2 kannst du vorerst mit der aktuellen Oberfläche weiterlernen. Nach der Installation bleibt die frühere Sicherung als Export verfügbar.

Unter Daten → App-Dateien → App-Dateien neu laden holt der Browser die Skripte und Stylesheets neu und lädt die Seite mit einer frischen URL. Dabei werden weder IndexedDB noch Browsereinstellungen gelöscht. Das Neuladen bestätigt kein Update. Bei einer nur für diesen Tab gültigen Ordnerauswahl muss der Ordner erneut ausgewählt werden.

Die Sicherung enthält die Schemaversion und in metadata die Zeitstempel createdAt und updatedAt, die zuletzt bestätigte Veröffentlichung release und gegebenenfalls die Ausgangsversion migratedFrom. Bei der Migration von Version 1 markiert createdAt den Zeitpunkt der Migration. Die Modul- und Phasenvorlagen verwenden weiterhin Version 1.

## GitHub Pages

Unter Settings → Pages → Source einmalig GitHub Actions auswählen. Jeder Push auf prod und jeder manuelle Start des Workflows baut und veröffentlicht dist. Die öffentliche App startet mit dem Lernplan aus src/default-plan.json. Bereits gespeicherte Phasen mit Modulen bleiben erhalten. Nur die frühere leere HS26-Phase wird beim Laden ersetzt. Die öffentliche Vorlage enthält Kurslinks und keine privaten Abgaben oder Feedbackdateien. Unter Daten kannst du ein einzelnes Modul, eine Phase oder eine Sicherung importieren. Eine Phase oder Sicherung aus der lokalen App importieren und unter Daten den Moodle-Ordner materialien auswählen. Die lokale und die veröffentlichte App haben getrennte Browserspeicher.

## PDFs direkt in Edge bearbeiten

Unter Windows mit WSL im Ordner lernplan-app `npm run edge-pdf` starten und das Terminal offen lassen. In der App unter Daten → Lokale Ordner die Option «Moodle-PDFs als Original in Edge öffnen» aktivieren. Falls Edge fragt, den Zugriff auf das lokale Netzwerk zulassen. Ein Klick auf eine PDF der Kursliste öffnet das Original aus materialien in Edge. Strg+S speichert in der Datei. Die Einstellung gilt für den jeweiligen Browser und die jeweilige App-Adresse.

Der Dienst lauscht auf 127.0.0.1:4174. Er akzeptiert nur Anfragen von der GitHub-Pages-Adresse und der lokalen App. Die zulässigen PDF-Pfade stammen aus src/default-plan.json. Der Dienst liefert keine Dateien aus und schreibt nichts in die PDFs. Mit Strg+C beenden. Bei deaktivierter Option öffnet die App die normale Vorschau.
