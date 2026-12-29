## Alpha 0.23.0 · Run-Prognose und Tests

Neuer Bereich „Prognose“: erwartete Wave als Spanne, Uhrzeiten und Platz bis zum Nachtrun, Nachschärfen mit einem Zwischenstand und Vergleich nach dem Report. „Tests“ zeigt, was eine Änderung gebracht hat. Die Szenarien sind jetzt eine Seite darin und sagen in einem Satz, was Defense und Utility gewinnen. [Rechnung, Grenzen, Format](docs/FORECAST.md).

## Alpha 0.22.0 · Szenarien für Attack- und UW-Dissonance

Zwei weitere Ziele im Bereich „Szenarien“. Wurde der letzte Run bei voller Wave beendet, rechnet die App ihn auf das nächste Tier hoch. [Rechnung und Grenzen](docs/SCENARIOS.md).

## Alpha 0.21.0 · Szenarien

Neuer Bereich „Szenarien“: Hochrechnung, was Labs, Stones, Coins oder ein anderes Tier für Cells/h, Coins/h, Turnier und Dissonance bringen, als Spanne und mit Kosten. Hebel lassen sich ändern und als eigenes Szenario speichern. [Rechnung, Grenzen, Format](docs/SCENARIOS.md).

## Alpha 0.20.0 · Aufgeräumt für den Alltag

Vier Bereiche statt sechs: Heute (nächste Termine, Umrüsten, Run-Rechner, Farm-Vergleich mit voraussichtlichem Ende), Stand (Inhalte aus dem Projekt-Chat), Runs (kompakte Liste mit Filtern) und Mehr (Abruf, Sicherung, selbst eintragen). Report-Text, History-Abgleich und eigene Werte liegen jetzt unter Mehr. Entfernt: ChatGPT-Verknüpfung und -Export, Diagnose, Workshop-OCR, Wissenskatalog-Ansicht und die alten Account-Analysen. Datenbank und gespeicherte Daten sind unverändert. Eine Sicherung enthält jetzt auch die eigenen Werte; ältere Sicherungen lassen sich weiter einspielen.

## Alpha 0.19.0 · Pläne, Dissonance-Übersicht und Run-Vergleich

Dashboard: nächste Termine aus dem Projekt-Chat und Farm-Runs je Tier im Vergleich (Coins/h, Cells/h, Coins pro Gegner, auch bei gleicher Gegnerdichte). Account-Tab: Pläne, Recherchen, Dissonance-Boosts je Tier mit Run-Rechner, Umrüstliste zwischen Loadouts und eine Liste veralteter Werte. [Funktionsweise und Format](docs/CHAT_STAND.md).

## Alpha 0.18.0 · Account-Stand und Loadouts aus dem Chat

Der Account-Tab zeigt oben den im Projekt-Chat gepflegten Stand und die Loadouts, jeder Wert mit Datum. Verschlüsselt wie die Reports, nur lesend. [Funktionsweise, Format, Aktualisieren](docs/CHAT_STAND.md).

## Alpha 0.17.0 · Reports aus dem Chat

Die App lädt auf Wunsch verschlüsselte Battle Reports aus `reports/`, die aus dem Projekt-Chat eingetragen werden. [Funktionsweise, Format, Eintragen](docs/CHAT_FEED.md).

## Alpha 0.15.1 · stabile Farming-Auswahl

Tournament/Dissonanz direkt am Tier, zentrale Normalrun-Auswahl für alle Farming-Auswertungen, transparente unbekannte Modi und schreibfreie Altdaten-Kompatibilität. Workshop-OCR zurückgestellt. [Regeln, Tests und Abnahme](docs/FARMING_MODE_STABILITY.md).

## Alpha 0.15.0 · Import-Finalisierung

Ein-Klick-Reportimport, geprüfte History vor/nach Report, getrennte Strategie/Modi und echte Account-OCR. [Änderungen, Tests, Grenzen und Android-Abnahme](docs/IMPORT_FINALIZATION.md).

# Tower Analytics · Alpha 0.14.0

Single-file, mobile-first Account Intelligence for The Tower. `index.html` is the deployable app, with no build step. Existing data stays in IndexedDB `tower-analytics-alpha`, version 2. No Supabase, login or data upload is introduced. The optional chat feed only reads encrypted static files from `reports/` and `stand/`.

- Battle Reports: actual dates, real durations, day/night shares, 100-report batch limit, per-profile transactional duplicate prevention, including concurrent imports.
- History images: real browser OCR, light-text preprocessing, two recognition passes, visual tournament/Dissonance proposals and editable per-row review. Ambiguity never approves itself.
- Account: six catalogued systems plus free structured entries for bots/guardian/enhancements/others; append-only history with evidence types, optional system metadata and effective dates.
- Knowledge: 711 version-pinned community reference records for suggestions and level limits. No inverse inference of Workshop levels.
- Analysis: farm runs per tier and strategy, split into coins per enemy, enemies per wave and waves per hour.

## Verification

```sh
npm ci
npm test
npx playwright install --with-deps chromium
npm run test:browser
npm run test:ocr
npm run test:ocr-browser
```

`test` covers parser/date/identity/history/transaction/database compatibility/analysis and DOM interactions. `test:browser` exercises imports, reload persistence, edits and review/save in Chromium at three split-screen sizes. It stubs OCR only to isolate UI behavior. **Both OCR suites separately use actual Tesseract recognition**, with locally served engine/language assets, public game screenshots, and production preprocessing/parsing. `test:ocr-browser` runs actual browser Web Workers and WASM, not a mocked recognizer.

An existing browser can be supplied with `TOWER_CHROMIUM_EXECUTABLE`. An optional private test image can be supplied with `TOWER_PRIVATE_HISTORY_IMAGE`; it is never published or uploaded. The user's private image was also checked locally for six complete rows and both special-mode proposals. It is excluded from this repository.

[Milestone acceptance, known limits and phone checks](docs/ACCOUNT_INTELLIGENCE.md) · [Reference data licence/provenance](docs/THIRD_PARTY_LICENSES.md) · [OCR fixture sources](tests/fixtures/SOURCES.md)
