# Alpha 0.16.0 · Reports aus dem Chat

Battle Reports, die im Projekt-Chat gepostet werden, landen als Dateien in `reports/`. Die App lädt sie beim Öffnen und bei der Rückkehr in den Tab (höchstens alle 5 Minuten) und speichert neue Runs lokal. Es gibt keinen Server, keinen Login und keinen Upload aus der App.

## Einschalten

Der Abruf ist je Gerät ausgeschaltet, bis er auf dem Dashboard oder unter „Backup“ eingeschaltet wird. Grund: Die App ist öffentlich, und fremde Nutzer sollen keine Runs eines anderen Accounts bekommen. Die Wahl liegt in `localStorage` unter `tower-chat-feed` und gilt für das dabei aktive Profil.

## Was die App mit den Daten macht

- Bereits vorhandene Reports werden über dieselbe Dublettenprüfung erkannt wie beim normalen Import.
- Ist bei einem vorhandenen Run Modus oder Strategie unbekannt, wird die Angabe aus dem Chat ergänzt. Manuell bestätigte Angaben, Notizen, Datum und Erträge bleiben unverändert.
- Wird ein Eintrag in `reports/` später korrigiert, übernimmt die App den neuen Modus, solange er nicht manuell geändert wurde.
- Schlägt der Abruf fehl (offline, Datei defekt), bleiben alle gespeicherten Runs erhalten. Einzelne unlesbare Einträge werden übersprungen und gezählt.
- Während ein Import oder eine Prüfung offen ist, wird die Ansicht nicht neu gezeichnet.

IndexedDB bleibt `tower-analytics-alpha`, Version 2. Backups enthalten auch die Runs aus dem Chat.

## Format

`reports/index.json` nennt die Monatsdateien. Jede enthält `reports` mit `id`, `playedAt`, `mode` (`standard`, `tournament`, `dissonance`), `strategy` (`day`, `overnight-afk`, `active`, `unknown`), optional `dissonanceType` und `notes` sowie den Originaltext als `rawText`. Fehlt im Report das Battle Date, ist `playedAt` der Zeitpunkt der Chat-Nachricht, und eine Notiz weist darauf hin.

Alle Dateien in `reports/` sind öffentlich. Keine Namen oder Chat-Inhalte eintragen, nur den Report.

## Neuen Report eintragen

```sh
npm run add-report -- --mode standard --strategy overnight-afk report.txt
npm run add-report -- --mode dissonance --dissonance utility --strategy day --played-at 2026-12-25T14:24:54Z report.txt
```

Das Skript prüft den Text mit dem Parser der App, erkennt Dubletten und schreibt bei einem Fehler nichts. `--played-at` ist nur ohne Battle Date nötig.
