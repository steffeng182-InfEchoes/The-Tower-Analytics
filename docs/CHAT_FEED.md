# Alpha 0.17.0 · Reports aus dem Chat

Battle Reports, die im Projekt-Chat gepostet werden, landen als Dateien in `reports/`. Die App lädt sie beim Öffnen und bei der Rückkehr in den Tab (höchstens alle 5 Minuten) und speichert neue Runs lokal. Es gibt keinen Server, keinen Login und keinen Upload aus der App.

## Verschlüsselung und Einschalten

Die Dateien in `reports/` sind öffentlich abrufbar, ihr Inhalt ist verschlüsselt. `reports/index.json` enthält nur den öffentlichen Schlüssel. Damit lassen sich Reports hinzufügen, aber nicht lesen. Den privaten Schlüssel bekommt der Besitzer als Link `…/#schluessel=…`. Einmal antippen genügt: Die App speichert ihn in `localStorage` (`tower-chat-key`), entfernt ihn aus der Adresszeile und schaltet den Abruf ein. Der Teil hinter `#` wird nicht an den Server gesendet. Alternativ lässt sich der Link unter „Backup“ einfügen. Ohne Schlüssel ruft die App nichts ab.

Je Report: ECDH P-256 mit einmaligem Schlüsselpaar, HKDF-SHA-256, AES-256-GCM, vorher gzip. Sichtbar bleiben Anzahl, Größe, Monat, Reihenfolge und Commit-Zeit. Die Kennung ist ein gekürzter SHA-256 des ganzen Reporttexts.

Ist der private Schlüssel verloren, legt `--init` in einem leeren Ordner einen neuen an. Danach alle Reports aus dem Chat neu eintragen.

## Was die App mit den Daten macht

- Bereits vorhandene Reports werden über dieselbe Dublettenprüfung erkannt wie beim normalen Import.
- Ist bei einem vorhandenen Run Modus oder Strategie unbekannt, wird die Angabe aus dem Chat ergänzt. Manuell bestätigte Angaben, Notizen, Datum und Erträge bleiben unverändert.
- Wird ein Eintrag in `reports/` später korrigiert, übernimmt die App den neuen Modus, solange er nicht manuell geändert wurde.
- Schlägt der Abruf fehl (offline, Datei defekt), bleiben alle gespeicherten Runs erhalten. Einzelne unlesbare Einträge werden übersprungen und gezählt.
- Während ein Import oder eine Prüfung offen ist, wird die Ansicht nicht neu gezeichnet.

IndexedDB bleibt `tower-analytics-alpha`, Version 2. Backups enthalten auch die Runs aus dem Chat.

## Format

`reports/index.json` nennt den öffentlichen Schlüssel und die Monatsdateien. Deren Einträge bestehen aus `id`, `key`, `iv` und `data`. Entschlüsselt enthält ein Eintrag `playedAt`, `mode` (`standard`, `tournament`, `dissonance`), `strategy` (`day`, `overnight-afk`, `active`, `unknown`), optional `dissonanceType` und `notes` sowie `rawText`. Fehlt im Report das Battle Date, ist `playedAt` der Zeitpunkt der Chat-Nachricht, und eine Notiz weist darauf hin.

Private Schlüssel und Klartext-Reports nie committen, auch nicht in Commit- oder PR-Texten.

## Neuen Report eintragen

```sh
npm run add-report -- --mode standard --strategy overnight-afk report.txt
npm run add-report -- --mode dissonance --dissonance utility --strategy day --played-at 2026-12-25T14:24:54Z report.txt
```

Das Skript prüft den Text mit dem Parser der App, erkennt Dubletten und schreibt bei einem Fehler nichts. `--played-at` ist nur ohne Battle Date nötig, `--replace` korrigiert einen vorhandenen Eintrag.
