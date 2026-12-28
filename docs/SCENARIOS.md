# Szenarien (Alpha 0.21.0)

Der Bereich „Szenarien“ rechnet hoch, wie sich Labs, Stones, Coins oder ein anderes Tier auf Cells/h, Coins/h, Turnier, Defense- und Utility-Dissonance auswirken. Es ist eine Hochrechnung mit Spannen, keine Vorhersage.

## Woher die Werte kommen

| Was | Quelle |
| --- | --- |
| Heutige Level, Stones, Lab-Speed | Dokument `account` im [verschlüsselten Stand](CHAT_STAND.md) |
| Hebel, Kosten, Szenarien | Dokument `szenarien` (`kind: "scenario"`), ebenfalls verschlüsselt |
| Vergleichswerte | letzte bis zu drei Nächte auf dem aktuellen Tier, letztes Turnier, letzter Defense- und Utility-Run |
| Eigene Szenarien | nur auf dem Gerät, `localStorage` `tower-scenarios` |

Im Repo steht nur die allgemeine Rechnung (`scenarios/model.js`) und die Ansicht (`scenarios/view.js`). Neue Szenarien brauchen keine Codeänderung.

## Rechnung

Ein Run endet, wo gilt: `Angriff(Wave) × (HP(Wave) ÷ Schaden)^β = Überleben`. Gesucht wird die neue Wave, wenn sich Schaden oder Überleben um einen Faktor ändern.

- **Gegner:** Waves je Verdopplung von Angriff und HP nach Gegner-Level (T7 bis T12), dazu Faktoren je Tier. Turnier: flache Näherung für W900 bis W2000.
- **Schaden:** Projektile, Chain Lightning und Death Wave, gewichtet nach Kills im Report. Projektile zählen in der oberen Spanne bis vierfach, weil zähe Gegner stärker an ihnen hängen, als die Kill-Zahl zeigt.
- **Überleben:** Mischung aus Wall-Regeneration und HP-Vorrat.
- **β** (wie viel Schaden zum Überleben beiträgt) ist je Run-Art eine Spanne: Farm klein, Turnier unsicher, Utility groß. In Defense zählt nur Schaden.
- **Coins/h und Cells/h** wachsen mit einer Potenz der Wave, dazu direkte Boni.
- **Workshop-Level** zählen in Utility voll, im Turnier teilweise, im Farm nicht, weil die Werte dort früh am Maximum sind.
- **Rend Armor** wirkt nur auf Projektile. Der Faktor ist der Mittelwert über die Treffer auf einen Gegner, gerechnet für 15, 50 und 300 Treffer.

Jede unsichere Zahl hat einen unteren, mittleren und oberen Wert. Die Anzeige ist die Spanne über alle Kombinationen. „Kaum messbar“: Selbst der beste Fall liegt unter dem normalen Unterschied zwischen zwei Runs.

## Grenzen

Nicht modelliert sind Perks, Loadout-Wechsel (außer als eigener Hebel), Attack- und UW-Dissonance, Tiers unter 7 und über 12 sowie Gegner mit Sonderregeln (z. B. Vampire).

## Format von `model`

```json
{"speed":2.5,"lanes":2,"stonesPerWeek":100,
 "levers":[{"id":"beispiel","group":"Labs","name":"Beispiel","row":["Abschnitt","Zeile"],"max":50,"goal":20,"basis":"gerechnet",
  "days":[[0,0],[50,30]],"coins":[[0,0],[50,1000000]],"effects":[{"on":["P","C","W"],"add":0.02}]}],
 "pairs":[{"levers":["a","b"],"on":"coins","both":0.02,"alone":0.003}],
 "scenarios":[{"id":"beispiel","title":"Beispiel","text":"Kurz","set":{"beispiel":20},"check":"Woran man es merkt"}],
 "brackets":[{"rank":4,"wave":2000,"stones":100}]}
```

- `row` nennt Abschnitt und Zeile im Account-Stand. `read`: ohne = `L12` oder Zahl, `plus` = `x1,24`, `price` = Level über den nächsten Preis (`prices`), `rend` = `gesperrt` oder `L12`. `kind`: `toggle` oder `tier` brauchen keine Zeile.
- `days`, `coins`, `stones` sind aufsummierte Kosten je Level. `days` gilt bei x3-Boost und Lab-Speed `speed`. `log: true` interpoliert auf einer Potenzkurve.
- Wirkung auf `P` Projektile, `C` Chain Lightning, `W` Death Wave, `hp`, `wall`, `regen`, `coins`, `cells`, `skipAttack`, `skipHealth`: `add` (additiv je Level), `curve` (Tabelle), `factor` (je Level oder je `per`), `skip` (Prozentpunkte), `rend`. Drei Werte in einer Liste sind unten, Mitte, oben. `arenas` begrenzt auf Run-Arten, `workshop` markiert Workshop-Level, `part` den wirksamen Anteil.
- `basis` ist `belegt`, `gerechnet` oder `angenommen` und bestimmt, wie weit die Spanne ohne eigene Angabe wird.
