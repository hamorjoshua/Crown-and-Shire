# Realms: the campaign

Crown & Shire becomes a campaign of three realms, played in a fixed order. A reign spends 25 years in each realm, then moves on to the next. It never goes back. Each realm is self-contained: its own six shires, reeves, map, works, weather and art. Nothing is shared between realms except what the Crown carries forward. Each realm is harder than the last, and its setting explains why.

The model is Counterintel's city postings (`hamorjoshua/counter-intel`, `docs/design/city-postings.md`): you don't switch between realms; you are moved on. Trucks and Stuff's regions, which stay open side by side, are the pattern this deliberately avoids.

For how to build a realm, see [Adding a realm](adding-a-realm.md).

## The realms

1. **The vale** (`src/realms/vale/`). The game as it stands: six shires around the seat at Kingsbridge, green and temperate. Open.
2. **The north** (`src/realms/north/`). Another ring of villages, snowbound like Alaska. It has a recognisable spring, summer, autumn and winter, but every one of them is snowy. Scarcity is the theme:
   - a short growing year, almost all of it in summer and none in winter;
   - roads that snow narrows, and that blizzards close outright;
   - less to trade, and less of it able to move.

   One thing gets easier: with no rain, damp never rots the stores, so storing grain is the north's strength. Bellness depends on four lake crossings and Rimegate has one pass. Reeve petitions can fund skiffs in the thaw or sled crews on the pass. Closed pending playtesting. See [Realm maps](realm-maps.md).
3. **The march** (`src/realms/march/`). Westlea grows the largest crop and faces the most raids. Its carters reach the walls by the Chalkford ford or the Kilnfield ferry. A raid on either bank can cut that crossing for the season. A Crown garrison protects the bank and keeps carts moving through smoke for three seasons. Gatewick and Peargarth can also ask the Crown to feed and billet families from the outer shires. Rook Keep depends on both gates for grain. Closed pending playtesting. See [Realm maps](realm-maps.md).

The calendar runs on from one realm to the next (the vale from 1284, the north from 1309, the march from 1334). A reign changing realms every 25 years also explains why reeves never visibly age.

## How a reign ends

`reignEnding(state)` in `src/campaign.js` decides. There are two endings.

### The term is served

After 100 seasons (25 years, `REIGN.seasons`), the reign is complete.

- Seasons stop, and the end-of-reign dialog opens over the page.
- If the next realm is open, its button moves the Crown there:
  1. the campaign record is updated;
  2. the page reloads into the new realm, which starts from its own opening with the carried terms.
- If the next realm is not open yet, the reign carries on where it is (`state.extended`), and the dialog says so. All three realms are open, so this happens only with a realm still in development.
- When the last realm's term is served, the campaign is over. For now the reign also carries on there. A proper ending is still to design (see below).

### The Crown is deposed

A season that **closes** with no legitimacy deposes the Crown.

- `advanceSeason` marks it as `state.deposed`.
- Legitimacy can touch zero during a season, through a costly ruling, and recover by the close. Only the close counts.
- A save that loads already at zero gets a warning and one more season, rather than an instant fall.

Deposition restarts the current realm from its opening, on the same terms the Crown first brought into it. The fall is recorded in the campaign (`depositions`). It does not send the player back to the first realm.

The page warns when legitimacy is below 15 (`REIGN.warnBelow`).

## What carries forward

Silver and legitimacy, scaled so that neither a hoard nor a collapse decides the next realm before it begins:

- **Silver** carries in full, up to 150 (`REIGN.silverCap`).
- **Legitimacy** starts halfway between the closing figure and 65 (`legitimacyAnchor`, `legitimacyShare`). A reign that closes at 95 opens the next realm at 80; one that limps in at 5 opens at 35.

Everything else stays behind: shires, works, the chronicle, the reeves' memories.

## The closing chronicle

When a reign ends, served or deposed, the closing chronicle opens over the page. It shows:

- the span of the reign and how it ended;
- legitimacy, silver, households and grain, from where the reign began to where it ended;
- each shire as it was left: households, grain, its state, the royal works built there, and whether its reeve kept faith or backs the rival claimant;
- the three hardest seasons, ranked by grain shortfall plus four for each point of legitimacy lost, each with its weather and the season's headline;
- what the Crown carries on, or that the realm begins again.

The page reads the same closing report the campaign keeps in `campaign.closed` and `campaign.depositions`. So the campaign's ending can retell each realm from the record alone. The chronicle keeps only its latest 48 entries, so the simulation also writes a line per season to `state.annals`, and `newRealm` records where the reign began in `state.begun`. Both are read by `closingFacts` in `src/realm.js`. A save from before annals existed starts them when it loads, and a report kept without them shows only the totals.

## The end of the campaign

The march has no successor, so when its term is served, the closing chronicle's button reads **The end of the reign**. It finishes the campaign (`finish` in `src/campaign.js`): the march's report joins `campaign.closed`, and `campaign.finished` is set. The campaign's ending then shows:

- a verdict on the whole reign from `campaignVerdict`: whether the Crown was ever deposed, and whether it ended at 60 legitimacy or more;
- one entry per realm, with its crests and years, its households and closing legitimacy, its royal works, how many reeves stayed loyal, its hardest season, and how often the Crown fell there.

From there the player can **Rule on** in the march as an extended reign, or **Begin a new campaign**. A new campaign clears every realm's save and starts again in the vale. The ending shows again after a reload until the player rules on. After that, **Settings** offers a new campaign.

## An unattended court

Left untended at live speed, a realm's petitions go unheard and its legitimacy drains. On the standard seed the vale would close a season at zero in season 26, about 12 minutes at 1×; the north in season 22 and the march around season 15. In the worst untended season, legitimacy fell by as much as 26. In the background the calendar already stops (away work collects income but closes no seasons), so the risk is only a visible screen nobody is touching.

So the calendar holds itself. When nobody has done anything since a season began and closing it would cost legitimacy, for whatever reason (unheard petitions, a raid, a defection), the season does not close. The calendar pauses at the season's end, and a notice names the season and what closing it would cost. Any tap counts as attending, and resuming lets the season close. A player who has done anything that season is never held, so a petition ignored on purpose still costs what it costs. See `unattendedLoss` in `src/campaign.js`.

## Saves

- **The campaign record:** stored under `crown-and-shire-campaign-v1`. It holds:
  - the current realm;
  - what was carried into it;
  - each realm left behind, as its closing report (`closed`);
  - each deposition (`depositions`).
- **Each realm's save:** kept under its pack's `saveKey`. The vale keeps the original `crown-and-shire-v1`, so existing games carry on untouched. A save records its realm (`state.realm`), and a save from a different realm is refused as it loads. Saves from before realms existed count as the vale's.
- **Previews:** a preview (`?realm=north`) saves under its own key, with a `-preview` suffix. It never writes the campaign record.

## Open questions

- **Balance.** Each later realm is much harder than the vale. The north makes relief dear: 26 silver instead of 24, and it earns 1 legitimacy instead of 4. The march charges 28 for relief, also earning 1. In the north a pass waystation pays for itself: it needs no upkeep, spares the court a sled-team plea in a blizzard, and its barns add 3 grain to each Rimegate harvest outside winter. The march's raids grow 0.5% likelier each year, up to 10% more, and a raid on an outer shire without a palisade costs 1 legitimacy. `npm run balance:campaign` plays the campaign in order on carried terms. Across 32 seeds the strongest scripted rulers are deposed in none of the vale's reigns, about a quarter of the north's and nearly half of the march's. Before the north and march opened, six full reigns were played through the interface by a scripted player that read each petition's options on screen, two styles in each realm. No page errors, broken text, failed loads or petitions without a usable answer turned up. In the north, the reigns that built the waystation were served and the one that did not was deposed in season 91. In the march, one of three was served, and the others fell late, after season 80, as the raids escalated. In the north's thaw, carriers around the shore now cost 6 silver, so waiting for open water is a real choice and not simply worse.
- **The march's war.** Whether raids should escalate or an outer shire can be lost permanently remains open for playtesting.
