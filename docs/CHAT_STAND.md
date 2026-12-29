# Stand aus dem Chat: Pläne, Dissonance, Account, Loadouts, Recherchen (Alpha 0.19.0)

`stand/index.json` enthält je Dokument (`plaene`, `dissonance`, `account`, `loadouts`, `recherchen`) einen verschlüsselten Eintrag. Verschlüsselung, Schlüssel und Einschalten sind dieselben wie bei den [Reports](CHAT_FEED.md). Wer die Reports schon eingeschaltet hat, muss nichts tun.

## In der App

- Der Bereich „Stand“ zeigt die Dokumente mit einem Knopf je Dokument. Neue Dokumente erscheinen ohne Codeänderung.
- Jeder Wert hat ein eigenes Datum oder das seines Abschnitts. Zeilendaten, die älter als 14 Tage sind, werden orange. „Gerechnet“ und „offen“ stehen dabei, alles andere ist bestätigt.
- Der Bereich ist nur lesend. Er landet weder in der IndexedDB noch in Backups und wird nicht mit den eigenen Werten unter „Mehr“ vermischt.
- **Pläne:** Jede Zeile ist als „beschlossen“ oder „Vorschlag“ markiert. Zeilen mit Termin (`on`) erscheinen auch unter „Heute“ in „Als Nächstes“, höchstens drei, vergangene nicht mehr.
- **Dissonance:** Boost und beste Wave je Tier und Typ. Ein Report mit höherer Wave ersetzt den eingetragenen Wert automatisch, der Boost wird dann gerechnet: `1 + (Maximum − 1) × (Wave ÷ 5000)^1,75`, dazu 0,5 % Echo je anderem Tier ([Quelle](https://towerstats.org/guide/dissonance/)). „Lohnt sich der Run?“ zeigt Boost, Dauer und Uhrzeit bis zu einer Wave.
- **Loadouts:** „Umrüsten“ vergleicht zwei Loadouts und macht daraus eine Liste zum Abhaken. Die Haken liegen nur in `localStorage` (`tower-chat-check`).
- **Account-Stand:** „Veraltet oder offen“ sammelt alle Werte, die älter als 14 Tage oder ungeklärt sind.
- Abgerufen wird zusammen mit den Reports. Die zuletzt geladene, weiterhin verschlüsselte Fassung liegt in `localStorage` (`tower-chat-stand`) und wird offline angezeigt.
- Ein Fehler beim Stand betrifft die Reports nicht und umgekehrt.

## Run-Vergleich unter „Heute“

Nur Normalruns, gruppiert nach Tier und Strategie, gewichtet nach echter Laufzeit. Coins/h ist das Produkt aus Coins pro Gegner, Gegnern pro Wave und Waves pro Stunde. Weil die Gegnerdichte stark schwankt, steht zusätzlich dabei, was jede Gruppe bei der mittleren Dichte des Zeitraums gebracht hätte. Der letzte Farm-Run wird mit bis zu fünf Runs davor (gleiches Tier, gleiche Strategie) verglichen.

## Aktualisieren

```sh
npm run publish-stand -- account=/pfad/account.json loadouts=/pfad/loadouts.json
npm run publish-stand -- --remove alte-kennung
```

Nur die genannten Kennungen werden ersetzt. Bei einem Fehler wird nichts geschrieben. Das Skript kann den veröffentlichten Stand nicht lesen, deshalb müssen die Klartext-Quellen außerhalb des Repos aufbewahrt werden. Klartext und private Schlüssel nie committen, auch nicht in Commit- oder PR-Texten. Öffentlich sichtbar bleiben Kennung, Größe und Commit-Zeit.

## Format der Quelle

```json
{"title":"Beispiel","kind":"account","updatedAt":"2026-01-31","sections":[
 {"title":"Abschnitt","asOf":"2026-01-31","status":"freier Hinweis","text":"optional","cards":["optional"],
  "links":[{"title":"Quelle","url":"https://example.org"}],
  "rows":[{"name":"Name","value":"Wert","next":"Kosten","asOf":"2026-01-30","status":"gerechnet","on":"2026-02-01","note":"optional"}]}
],"tiers":[{"tier":9,"attack":{"wave":5000,"value":5.1,"asOf":"2026-01-31"},"ultimate":{"wave":1200,"approx":true,"asOf":"2026-01-31"},"defense":{"wave":0},"utility":{"wave":0}}]}
```

Pflicht sind `title`, `updatedAt` und je Abschnitt ein eindeutiger `title` mit mindestens einem von `rows`, `cards` oder `text`. Jede Zeile braucht `name`, `value` und ein Datum, eigenes oder das des Abschnitts. `status` einer Zeile ist `bestätigt`, `gerechnet`, `offen`, `beschlossen` oder `Vorschlag`. `on` ist ein optionaler Termin.

`kind` bestimmt Reihenfolge und Zusatzfunktionen: `plan`, `dissonance`, `account`, `loadout`, `research`, `scenario`, `forecast`. Ein Dokument `scenario` erscheint nicht unter „Stand“, sondern füllt den Bereich [Szenarien](SCENARIOS.md) und braucht zusätzlich `model`. Ebenso `forecast` für [Prognose und Tests](FORECAST.md). `tiers` gibt es nur bei `dissonance`: je Typ die beste Wave (0 = nie gespielt), optional der im Spiel angezeigte Boost (`value`) und `approx` für zurückgerechnete Waves. Loadouts vergleichen Zeilen über den Namen, gleiche Dinge müssen also gleich heißen.
