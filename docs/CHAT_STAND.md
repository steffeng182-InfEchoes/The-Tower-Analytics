# Alpha 0.18.0 · Account-Stand und Loadouts aus dem Chat

`stand/index.json` enthält je Dokument (`account`, `loadouts`, später zum Beispiel Pläne oder Recherchen) einen verschlüsselten Eintrag. Verschlüsselung, Schlüssel und Einschalten sind dieselben wie bei den [Reports](CHAT_FEED.md). Wer die Reports schon eingeschaltet hat, muss nichts tun.

## In der App

- Der Account-Tab zeigt die Dokumente ganz oben, mit einem Knopf je Dokument. Neue Dokumente erscheinen ohne Codeänderung.
- Jeder Wert hat ein eigenes Datum oder das seines Abschnitts. Zeilendaten, die älter als 14 Tage sind, werden orange. „Gerechnet“ und „offen“ stehen dabei, alles andere ist bestätigt.
- Der Bereich ist nur lesend. Er landet weder in der IndexedDB noch in Backups und wird nicht mit den eigenen Einträgen darunter vermischt.
- Abgerufen wird zusammen mit den Reports. Die zuletzt geladene, weiterhin verschlüsselte Fassung liegt in `localStorage` (`tower-chat-stand`) und wird offline angezeigt.
- Ein Fehler beim Stand betrifft die Reports nicht und umgekehrt.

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
  "rows":[{"name":"Name","value":"Wert","next":"Kosten","asOf":"2026-01-30","status":"gerechnet","note":"optional"}]}
]}
```

Pflicht sind `title`, `updatedAt` und je Abschnitt ein eindeutiger `title` mit mindestens einem von `rows`, `cards` oder `text`. Jede Zeile braucht `name`, `value` und ein Datum, eigenes oder das des Abschnitts. `status` einer Zeile ist `bestätigt`, `gerechnet` oder `offen`.
