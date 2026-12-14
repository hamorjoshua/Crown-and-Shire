# Realm maps

How the north's and the march's maps should be laid out, and what the art needs to fix. The rough layouts below are diagrams, not art: they fix where each shire sits, which shires border which, and what each shire's emblem is. The borders and positions are already in `src/realms/north/index.js` and `src/realms/march/index.js`.

The original March diagram calls its market Bellmarket. Its in-game name is Gatewick.

## Seasonal paintings

![Seasonal map comparison](maps/seasonal-realms.jpg)

Columns run from the Vale to the Alderwater to the Rook March. Rows run from spring through winter. Each painting is available separately at 1536 × 768.

**The Vale** · [Spring](../../src/art/maps/realm-spring.webp) · [Summer](../../public/realm.webp) · [Autumn](../../src/art/maps/realm-autumn.webp) · [Winter](../../src/art/maps/realm-winter.webp)

## The north: the Alderwater

![The north's layout](maps/north.png)

[Spring](../../src/art/maps/north-spring.webp) · [Summer](../../src/art/maps/north-summer.webp) · [Autumn](../../src/art/maps/north-autumn.webp) · [Winter](../../src/art/maps/north-winter.webp)

A lake that the seasons open and close. From the southern shore, the player looks down across the roofs and landings to Bellness and the far uplands.

- **Bellness**, the seat, stands on a peninsula in the middle. It borders four shires, all across the lake: Tarnfoot, Larchbank, Sillwick and Birchfold. The crossings are ice roads in a deep freeze and boats in summer, and impassable in the thaw.
- The other shires are linked by a road around the shore, the long way round.
- **Rimegate** stands above the falls, at the head of the pass. Its only road goes down to Tarnfoot, and it is the first to close in a blizzard.

| Shire | Borders | Emblem |
|---|---|---|
| Rimegate | 1: Tarnfoot (the pass) | ermine · purple saxifrage |
| Tarnfoot | 3: Rimegate, Larchbank, Bellness | otter · hart's-tongue fern |
| Larchbank | 3: Tarnfoot, Bellness, Sillwick | crossbill · larch cones |
| Bellness (seat) | 4: Tarnfoot, Larchbank, Birchfold, Sillwick, all across the lake | great northern diver · bogbean |
| Birchfold | 2: Bellness, Sillwick | elk · silver birch |
| Sillwick | 3: Larchbank, Bellness, Birchfold | salmon · cloudberry |

The Alderwater rules use `LAKE_CROSSINGS` and `PASS` for route badges, forecasts and shipments. A thaw closes the crossings. A skiff grant buys one thaw trading season, and a sled escort clears the pass for two seasons. An embargo still stops either crew.

**Open question.** As drawn, Bellness has no road of its own, so in the thaw the seat is cut off entirely. That is dramatic, but it may be too harsh. A track around the north shore from Bellness to Birchfold would fix it.

## The march: the Rook March

![The march's layout](maps/march.png)

[Spring](../../src/art/maps/march-spring.webp) · [Summer](../../src/art/maps/march-summer.webp) · [Autumn](../../src/art/maps/march-autumn.webp) · [Winter](../../src/art/maps/march-winter.webp)

A walled keep and the shires outside it. The overhead view shows the upstream ford at Gatewick and the ferry from Kilnfield to the postern at Peargarth.

- **Rook Keep**, **Gatewick** and **Peargarth** stand inside the walls and all border each other.
- **Chalkford**, **Westlea** and **Kilnfield** lie outside, across the River Rook, linked to each other by road. Raiders come from the west, and these fields are burned.
- **Two crossings** join the halves: the ford (Chalkford to Gatewick) and a ferry to a postern gate (Kilnfield to Peargarth). Raiders can cut either one.

Together these make a ring broken by the river, with the keep inside. With two crossings the player chooses which to defend. If both are lost, the outer shires are on their own. The concept art has only the ford. With one crossing, Kilnfield would be three steps from the keep with no other way in.

| Shire | Borders | Emblem |
|---|---|---|
| Chalkford | 2: Westlea, Gatewick (the ford) | badger · old man's beard |
| Westlea | 2: Chalkford, Kilnfield | curlew · meadowsweet |
| Kilnfield | 2: Westlea, Peargarth (the ferry) | toad · coltsfoot |
| Gatewick | 3: Chalkford, Rook Keep, Peargarth | tabby cat · catmint (the mousers guarding the siege grain) |
| Peargarth | 3: Kilnfield, Gatewick, Rook Keep | bullfinch · pear blossom |
| Rook Keep (seat) | 2: Gatewick, Peargarth | rook · ivy |

The crossings are listed in the realm's file (`CROSSINGS`) for the rules to use. No rule reads them yet. The outer shires are `OUTER`, which the example raid rule reads.

## Emblems

![The twelve shires’ selector portraits, ledger miniatures and plant ribbons](shire-emblems.webp)

The selector pairs each animal with its plant. The ledger miniature follows the outline of the selector animal, preserving its facing direction, pose and tail while simplifying interior details and thickening the ink. Route ribbons carry the plant in a single light ink on a coloured field. The animal drawings were generated with OpenAI ImageGen using the Vale portraits and miniatures as style references. The botanical charges are drawn in SVG.

A shire's flora and fauna come to define it: they appear on its crest, in the shire index and in its art. No realm may reuse another's, or the season plates'. Already taken:

- **The vale:** harvest mouse and wheat (Barleywick), red squirrel and oak (Greenholt), ram and heather (Highfell), kingfisher and willow (Kingsbridge), heron and bulrush (Reedmere), bee and dog-rose (Thorn Abbey).
- **The season plates:** hare and hawthorn blossom, swallow and poppy, fox and oak leaves, robin and holly.

The march concept gives Westlea pollarded willows, which repeat Kingsbridge's willow. Westlea should be a wet meadow with meadowsweet instead.

## Art brief

Critiques of the concept art, for the final maps.

### Both maps

1. **Match the vale's style.** The vale map is bright, saturated storybook colour with no frame. These are sepia engraving on parchment, so switching realms would feel like a different game. Keep the same pen-and-wash look and the same saturation, and let the colours change with the land rather than with the paper.
2. **Use 2:1 (1536×768).** Compose for the full map window. Keep the hills, sheep and shire landmarks inside the frame at phone size. Paint scenery to the edges and omit the compass.
3. **Draw settlements bigger.** On a phone the map is about 390 pixels wide. Rimegate, Tarnfoot and Larchbank are a few cottages each and will disappear at that size. Each shire needs one clear landmark that can be read at a glance, like the vale's windmill, castle and abbey.
4. **Leave room for each crest.** The game puts a crest and name over each shire. The settlement should sit just above or beside an empty patch, not fill the spot where the crest goes.
5. **Make a version for each season:** spring, summer, autumn and winter, as the vale has.

### The Rook March

6. **It's too peaceful.** This is a march under invasion and should feel close to apocalyptic. The concept shows orchards in blossom, carts at the ford and tidy fields. It needs burned fields and blackened farmsteads outside the walls, smoke on the horizon, a siege camp or warband on the far bank, refugees on the road to the gate, earthworks or a broken bridge at the ford, and a darker sky.
7. **The outer shires should look exposed and the inner ones protected.** Chalkford, Westlea and Kilnfield should show damage, abandoned buildings and palisades thrown up in a hurry. Bellmarket and Peargarth should look crowded and under strain, but intact.
8. **Move the keep away from the corner.** The trees around it are cut off at the frame. Bring the walled town in a little so the whole circuit of the walls shows.
9. **Make both crossings obvious.** The ford, and the ferry from Kilnfield to a postern in the wall by Peargarth. The realm's trade depends on them.

### The Alderwater

10. **It isn't northern enough.** This realm should feel like Alaska, with snow in every season. The concept looks like the English Lake District in late spring. Snow should be the main feature: snowfields to the waterline, dark spruce instead of birch and larch in gold, frozen margins on the lake, smoke from every chimney.
11. **The difference between seasons should be how much ice.** Spring is thaw, with grey slush and broken ice. Summer is short, with open water, and still snowy above the treeline. Autumn brings the first ice at the edges. Winter freezes the lake solid, with sledge tracks across it. This shows on the map when the lake crossings are open.
12. **Make Rimegate clearly a pass settlement.** Show a gate, a watchtower or a hut at the top of the falls, with the path down to Tarnfoot visible. In the concept it is a few buildings on a cliff.
13. **Give Bellness a stronger landmark,** such as a jetty and boathouses, or a chapel with a bell tower, so it reads as the centre of the lake trade.

All twelve compositions were laid out together in OpenAI ImageGen using the high oblique Rook March reference. Each panel then served as the guide for its full-resolution painting.
