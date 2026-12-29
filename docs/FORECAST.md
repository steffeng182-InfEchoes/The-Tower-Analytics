# Prognose und Tests (Alpha 0.23.2)

Der Bereich „Prognose“ hat drei Seiten: **Run**, **Tests** und [**Szenarien**](SCENARIOS.md). Alles ist Hochrechnung mit Spanne, keine Vorhersage.

## Run

- **Vor dem Start:** Tier, Run-Typ, Startzeit. Angezeigt werden die Spanne, die Uhrzeiten für Bestwert und W5000, das Ende und ob es vor den Nachtrun passt.
- **Im Run:** Ein Zwischenstand (Uhrzeit, Wave) aktualisiert die Uhrzeiten. Mit Gegner-Attack und Health Regen wird bei Attack und UW auch die Spanne neu gerechnet, genauer mit den aktuellen HP von Wall und Tower.
- **Nach dem Report:** Prognose und Ergebnis stehen nebeneinander. Prognosen vor dem Start werden getrennt von der Rückrechnung gezählt.

### Rechnung (`scenarios/forecast.js`)

| Fall | Grundlage |
| --- | --- |
| Farm, Defense, Utility | letzter vergleichbarer Run vor dem Start, bei anderem Tier mit den Gegner-Kurven umgerechnet, Spanne je Run-Art |
| Attack, UW vor dem Start | letzter Run dieser Art mit Zwischenständen, Gegner um den Tier-Abstand verschoben |
| Attack, UW im Run | eigener Zwischenstand |

Attack- und UW-Runs enden, wenn Wall-Regeneration und HP-Vorrat die Treffer nicht mehr decken: `(Regen + HP-Vorrat ÷ Sekunden) ÷ (Gegner-Attack × 2 %)` fällt unter 14, 10 oder 7 Treffer je Sekunde (unten, Mitte, oben). Der HP-Vorrat (Wall und Tower zusammen) wird dabei über 120, 60 oder 30 Sekunden verbraucht; ohne HP-Angabe zählt nur der Regen. Regen wächst etwa im gleichen Verhältnis wie die Wave, die HP bei Attack etwa quadratisch, bei UW ohne Death Wave langsamer, Gegner-Attack nach der Kurve aus `model.js`. Enemy Damage zählt als Faktor 0,45, The Dome lässt bei Attack rund 60 % der Treffer durch; als zufälliger Perk zählt er vor dem Start nur für das obere Ende. Regen x8 als 8,8 beim Regen und 0,4 bei den HP. Fehlt einer der Perks noch, wird die Spanne nach unten weiter. Angenommen ist Defense am 98-%-Deckel.

Uhrzeiten: mittleres Tempo der letzten fünf ähnlichen Runs, 20 Minuten Anlauf, dazu ein Abzug für Pausen.

### Grenzen

- Die Spannen sind an denselben Runs eingestellt, an denen die Rückrechnung prüft. Aussagekräftig sind erst Prognosen, die vor dem Start gespeichert wurden.
- Die Bruchgrenze von 7 bis 14 Treffern je Sekunde ist an einem einzigen beobachteten Wall-Bruch eingestellt. Unsicher ist auch die Dauer, über die der HP-Vorrat trägt. Runs, die ohne Bruch beendet wurden, zeigen nur eine Untergrenze.
- Turniere, Sondergegner und Perk-Reihenfolge fehlen. Umrechnung zwischen Tiers nur T7 bis T12.

## Tests

Eine Änderung mit Datum, Tier und Run-Typ. Verglichen werden bis zu drei Runs davor (höchstens zehn Tage alt) und danach, bei Dissonance je einer. Von Hand beendete Runs zählen nicht. „Kein messbarer Unterschied“ heißt: kleiner als die übliche Schwankung (Waves 5 %, Cells/h 8 %, Coins/h 20 %, bei wenigen Runs mehr).

## Daten

Eigene Eingaben liegen nur auf dem Gerät (`localStorage` `tower-forecast`, `tower-tests`). Zwischenstände und Tests aus dem Chat kommen als Dokument `kind: "forecast"` aus dem [verschlüsselten Stand](CHAT_STAND.md):

```json
{"title":"Prognose","kind":"forecast","updatedAt":"2026-01-02","sections":[{"title":"Info","text":"…"}],
 "model":{"wall":1,"night":"20:30",
  "tracks":[{"id":"beispiel","area":"attack","tier":9,"start":"2026-01-02T08:00+01:00","said":{"low":3000,"mid":4000,"high":5000},
   "points":[{"time":"2026-01-02T10:00+01:00","wave":1000,"attack":5000000000,"regen":1000000000000,"eased":true,"boosted":false}]}],
  "tests":[{"id":"beispiel-test","title":"Neue Card","since":"2026-01-01T20:00+01:00","area":"farm","tier":8}]}}
```

`wall` ist die Wall-Regeneration als Faktor (1,1 = 110 %). `attack` und `regen` sind Zahlen ohne Einheit, `pool` = aktuelle HP von Wall und Tower zusammen (optional), `dome` = The Dome aktiv (optional), `eased` = Enemy Damage genommen, `boosted` = Regen x8 genommen. `said` hält die Prognose fest, die zu diesem Zeitpunkt galt. Ein Test kann mit `until` enden.
