# Adding a realm

How to finish the north and the march. Read [Realms](realms.md) first: it says what the realms are and how a reign moves between them. This guide says what is built, what a realm supplies, and the order to do the work in.

## Where things stand

- **The vale** is the first realm and is open. Its data, its rules about particular shires and its reeves' voices live in `src/realms/vale/index.js`. The game plays exactly as it did before realms existed, and existing saves load.
- **The north** has its own economy, reeves, weather, crossings and petitions. It is closed pending playtesting.
- **The march** has six reeves, raids on the outer shires, two defensible crossings and petitions for guards and shelter. It is closed pending playtesting.
- Both have seasonal realm maps and [shire banners](shire-banners.jpg), selector portraits, ledger miniatures and botanical route ribbons. Each banner shows [its reeve](shire-reeves.jpg) thriving, steady or strained. The [almanac illustrations](shire-almanac.jpg) pair each landmark with its reeve at work. They were generated with OpenAI ImageGen using the approved banners and steady portraits as references.
- **Preview** either one at `?realm=north` or `?realm=march`. It plays in full, with a striped blank wherever art is missing.
- **Balance** runs for any realm: `CROWN_REALM=north npm run balance`.
- **Campaign rules** are in `src/campaign.js`: the 25-year term, carrying silver and legitimacy forward, and deposition. They are covered by `test/campaign.test.js`.

## How a realm is chosen

The page runs one realm, chosen once as it loads, in `src/current-realm.js`. In order:

1. `CROWN_REALM=<id>` in the environment (Node: tests and scripts);
2. `?realm=<id>` in the address (a preview);
3. the campaign record;
4. the vale.

Every module reads the realm from there. `src/realm.js` exports `SHIRES`, `WORKS` and the rest exactly as before, now filled from the pack. Moving to another realm saves the campaign record and reloads the page. Nothing has to cope with the realm changing under it.

Because the realm is fixed for the life of the page, **a test or script runs one realm per process**. The last tests in `test/campaign.test.js` show how: they start a child process with `CROWN_REALM` set.

## What a realm supplies

A realm is one `defineRealm({...})` call in `src/realms/<id>/index.js`, listed in `REALMS` in `src/realms/index.js`. `defineRealm` (`src/realms/define.js`) checks the pack as it loads and fails with a plain message if something is wrong, such as a one-way border, a missing voice or an unknown weather. Read it: it is the exact contract.

### Identity and opening

| Field | What it holds |
| --- | --- |
| `id` | Short id, e.g. `north`. Used in the address and saves. |
| `name` | How the realm is named in the game, e.g. "The north". Shown in the end-of-reign dialog. |
| `saveKey` | Its own save key. Never reuse another realm's. |
| `startYear` | Year of the first spring. The vale starts in 1284, the north in 1309, the march in 1334. |
| `reliefCost` | Optional. Silver for relief grain at a grain or granary hearing. Default 24 (the vale). |
| `reliefLegitimacy` | Optional. Legitimacy that relief earns when no reeve backs the claimant. Default 4 (the vale). |
| `opening` | The opening state: `silver` and `legitimacy` (used only when nothing was carried in), the first season's `weather`, the shire `selected` when the game opens, starting `tolls` by shire, and the opening `petitions` and `chronicle` entries. See the vale's for the shapes. |

### Shires

`shires` lists six shires in map order. Each has these fields:

| Field | What it holds |
| --- | --- |
| `id` | **Unique across all realms**, because art and saves are looked up by id. A test checks this. |
| `name` | The shire's name. |
| `reeve` | The reeve's first name. |
| `terrain` | One line, e.g. "Upland pastures". |
| `icon` | An icon from `src/icons.js`. |
| `x`, `y` | Landmark and route endpoint in map percentages. |
| `label` | Optional `{ x, y }` giving the centre of an offset nameplate in map percentages. |
| `yield` | Base harvest. |
| `income` | Silver. |
| `capacity` | Households the land holds. |
| `neighbors` | Its borders. Every border must be listed on both sides, with one to five per shire. |
| `start` | `{ homes, grain, contentment, friction }` at the opening. |

The simulation assumes six shires. Keep six unless that is changed on purpose.

### Works

- **Site works.** `works` places the works whose rules belong to one place: `timber` (timber yard), `court` (courthouse and circuit), `fair` (grain fair), `terraces`, `kiln`. Each needs `sites`, a list of shire ids. Use `sites: []` to disable any work. The North sets `drainage: { sites: [] }` because its fields see neither rain nor flood.
- **Renaming any work.** Any work, site or not, can also be renamed or redescribed with `name`, `icon` and `description`. Generic text otherwise comes from `BASE_WORKS` in `src/base-works.js`.
- **Custom works.** Add a new key to `pack.works` with a `name`, an `icon` key, a `description`, positive numeric `cost` and `duration`, nonnegative numeric `upkeep`, and a `sites` array of shire IDs. The picker lists these works after the base works. Set `shortName` for a compact button label and `art` to reuse a plate such as `road`. Without an override, the picker and construction list use `src/art/works/<kind>.webp` or show the missing-art tile.
- Building, upkeep, wear, repairs and the active effect description use the shared works lifecycle. Check `tools.inService(shire, kind)` before applying a realm rule. Optional `housing` adds household places while the work serves. A raid can call `tools.ageWork(state, shire, kind, 2)` to add two seasons of wear immediately. Completed repairs clear the extra wear.
- **The seat** (`seat`) is the Crown's shire. The courthouse should normally stand there.

### Council policies and Shire orders

Add a standing law to `pack.policies` under its own key. Supply `name`, `description`, `chronicle`, `art`, `effect` and `silver`. The chronicle fragment follows “From the [season] of [year]”. The Council shows the effect, silver per shire and charge plate. An optional `icon` supplies the fallback illustration. Laws take effect at the start of the next season. The optional numbers `taxDelta` and `contentmentDelta` change each shire’s seasonal accounts. `reserveExtra` increases the grain held back from ordinary exports and stacks with a grain keeper. Realm hooks can check `state.policy` for other effects.

Add an order to `pack.royalActions` with a unique key, `name`, positive `cost`, `icon`, explanatory `text`, a past-tense `deed` and an `execute(state, shire, tools)` function. Set the optional `plate` to an illustration path such as `orders/break-ice` for the Shire picker. The four signature works, two Council charges and two Shire order plates for the North and March were illustrated with OpenAI ImageGen. The Crown pays once and can next issue an order three seasons later. The reeve remembers “the Crown [deed] [shire name]”. By default the function runs immediately and can return a sentence describing the result for the reeve and chronicle. Set `delayed: true` to execute from the initiative record at the start of the next season, before harvest and trade. A delayed handler can record its outcome with the usual realm tools. Keep changes on the supplied state so saves, forecasts and undo replay the same orders.

### Weather and the year

- `weather` is the realm's own weather table. It must include `mild`, the baseline that weather losses are measured against (name it however suits the realm: the north's is "Clear cold"). Each entry has these fields:
  - `name`;
  - `factor`, which multiplies the harvest;
  - optional `roadPenalty`, the loads taken off every road that season (the vale's hard frost is 3; a blizzard of 99 closes the roads);
  - optional `icon` from `src/icons.js`.
  - optional `plea` and `trouble`, each a non-empty string. A grain petitioner speaks the capitalized first-person clause in `plea` ("The frost bit into our harvest"). Migration accounts use the lowercase clause in `trouble` ("frost cut the crop"). Both require a recorded crop loss. Omit either to use the ordinary shortage or migration wording.
- `harvest` is four multipliers, spring to winter. The vale's add up to 4.1; the north's to 3.65, with 0 in winter.
- `weatherBySeason` is four lists to draw each season's weather from. Repeat an entry to make it likelier.
- **Damp:** stores rot only after wet seasons, so a realm without `rain` or `flood` never loses grain to damp.
- `weatherLosses` holds extra grain particular shires lose in particular weather: `{ shireId: { weather: [loss, lossWithDrainage] } }`.
- A third entry can name the work that protects the crop. Rimegate's `snow: [3, 1, 'waystation']` loses three grain normally or one with a working waystation. Losses are applied before the crop is floored at zero.
- `drainageBonus` grants a separate harvest bonus for working drains in rain or flood. Westlea's drains reduce its local rain loss without this bonus. The vale's Reedmere is the example.

### Words

These are keyed by shire id:

- `voices` is how each reeve speaks in petitions and pledges. The kinds are `home`, `hearing`, `grain`, `granary`, `toll`, `compensation`, `leave` and `back`, as in the vale's. The prose rules in `STYLE.md` apply.
- `districts` names each shire's district in migration accounts, e.g. "the marsh".
- `traits` are the bullet lines under a shire's land card.
- `apart` lists pairs of shire ids whose route ribbons should never sit side by side, because both names are long.

### Rules of its own

`rules` adds behaviour the shared simulation does not have. The two seasonal hooks change the live state in place. Forecasts run the same hooks on copies of that state.

- `afterHarvest(state, tools)`: each shire's crop is in its stores and its `report` is fresh, but no grain has been traded or eaten. Use it for raids, cold losses or requisitions.
- `afterSeason(state, tools)`: trade, consumption, migration and legitimacy are settled, and the chronicle has its season entries. Use it for things like a front advancing, garrison costs or shires falling. Legitimacy is clamped to 0–100 after it runs, and a close at zero deposes.

The optional `rules.routeCapacity(state, route, tools)` hook reads the capacity of one border. An embargo closes the border before this hook runs. Otherwise the shared rules first apply paving, markets, trust, safe passage, policy, damage, tolls, weather penalties and friction. The hook receives:

| Route field | Meaning |
| --- | --- |
| `from`, `to` | Buyer ID, then seller ID. Grain travels from seller to buyer. |
| `key` | Both IDs sorted and joined with a hyphen, identical in either direction. |
| `turn`, `season`, `weather` | Turn being priced, its season index (spring = 0), and the state's weather ID. |
| `capacity`, `clearCapacity`, `paved` | Shared load limit, the pre-weather limit when a penalty reduced capacity, and whether a royal road is in service. |

Return a finite number to replace the limit. It is rounded down and bounded at zero. Zero closes the border. A missing or non-finite result keeps the shared limit. Keep this hook free of side effects.

Use `route.season` for calendar rules such as closing lake crossings every spring. The route badge prices the next turn using current weather and the ordinary pre-weather capacity. For a weather rule such as closing the pass in a blizzard, `route.weather` on the badge therefore describes conditions already observed. Forecasts use the weather of each simulated season, and live shipments use the weather drawn for that season. In all three contexts, `tools.roll(label)` uses the turn being priced.

Store anything the realm needs to remember on `state` or on a shire, under a name of its own, e.g. `state.front`. `tools` holds these:

| Tool | What it does |
| --- | --- |
| `roll(label)` | A number in [0, 1) fixed by the seed, the season and the label. Use it for every chance, so games replay identically and the weather draw is undisturbed. |
| `getShire(state, id)`, `shireInfo(id)` | A shire's live state; its pack data. |
| `addEntry(state, type, title, detail, shireId)` | Add a chronicle entry. `type` is one of `weather`, `trade`, `people`, `works`, `ruling`, `petition`. |
| `remember(state, shire, kind, detail, facts)` | Add to the reeve's record (the record view shows `detail`). |
| `needs(shire)`, `grainCapacity(shire)`, `householdCapacity(shire)`, `inService(shire, kind)` | The same figures the simulation uses. |
| `when(turn)`, `seasonOf(turn)`, `choose(turn, variants)`, `clamp(v, lo, hi)` | Dates and wording, as in `src/prose.js`. |

`raids` in `src/realms/march/index.js` is a complete example.

**A hook's effects must show where the player looks.** A chronicle entry is the minimum. If a rule changes what next season's forecast should say, the forecast in `src/observatory.js` already runs the real `advanceSeason`, hooks included. Check that the shire forecast and the court read sensibly afterwards.

### Realm-specific petitions

A pack can supply a `petitions` object keyed by kind. From `afterHarvest` or `afterSeason`, push a hearing onto `state.petitions` with a unique `id`, its registered `kind`, a valid `shire` ID, `opened: state.turn`, and a `cause` for the testimony. Additional fields can carry the evidence the handler needs.

- `details(state, petition, tools)` reads the state and returns `{ title, subject, hearing, options }`. Use `hearing` for the consequence of leaving the case unanswered. The court supplies the three-season countdown. Each option has an `id`, `name`, and effects `text`, plus optional `icon`, silver `cost` and `disabled`.
- `resolve(state, petition, optionId, tools)` applies the chosen option to a copy of the state. The court checks the option and funds, deducts its cost once, then calls the handler. Add the ruling's consequences and records here. The court removes the resolved petition and clamps legitimacy to 0–100.
- `expire(state, petition, tools)` is optional. At age three the court removes the hearing. A supplied handler owns its consequences and can file a follow-up. Without a handler, the usual four-point unheard cost goes into the season's authority account.

A hearing for access to a route can set `refusalGrievance: 'road'`. A refusal recorded with the petition kind in `request` then counts as a road grievance, including in existing saves. Other custom refusals default to `hunger`. Record `grantsPassage: true` on a ruling that secures passage so a reeve can recognize the remedy.

Handlers receive the same tools as seasonal hooks. Forecasts evaluate rulings and expiry on copies, so keep effects in the supplied state. Shared hearings continue to open normally. Their reserved kinds are `grain`, `toll`, `land`, `appeal`, `compensation`, `granary`, `migration`, `shipment`, `repayment` and `roadClaim`.

### Art

Art is looked up by shire id, so a realm's files sit beside the vale's in the same folders. Anything missing shows as a striped blank (`.art-missing`), so a realm stays playable while art is made.

| Art | Files, per shire `<id>` |
| --- | --- |
| Reeve portrait for petition previews and hearing testimony | `src/art/reeves/<id>.webp` |
| Reeve vignettes | `src/art/reeve-vignettes/<id>-steady.webp`, `-strained.webp`, `-thriving.webp` |
| Shire scene, each season | `src/art/shires/<id>-spring.webp`, `-summer`, `-autumn`, `-winter` |
| Land card | `src/art/landscapes/<id>.webp` |
| Shire Reeve card | `src/art/reeve-scenes/<id>.webp` |
| Shire strip creature | `src/art/shire-index/<id>.webp` (tune its offset in `.shire-strip-button[data-value]` in `style.css`) |
| Commission picker | `src/art/commissions/<id>.webp` |
| Shire miniature | `src/art/shire-miniatures/<id>.webp` |
| Ruling plate | `src/art/rulings/<id>.webp` |
| Crest | `src/art/shire-marks/<id>.svg` (a plain ribbon until drawn) |

The North and March petition portraits were illustrated with OpenAI ImageGen using the steady shire vignettes for likenesses and the Vale petition portraits for the oval composition.

The realm also needs these:

- **A map for each season.** Add four rules in `src/style.css` beside the vale's, e.g. `.realm-map.realm-north.season-winter { background-image: url('./art/maps/north-winter.webp'); }`. Until then a realm's map is bare parchment. The vale's summer map is `public/realm.webp`.
- **Draw maps at 2:1 (1536×768).** The game displays the whole painting on phones. Keep every settlement and key feature inside the frame and leave room for its label.
- **Shire labels.** Place the shire’s landmark point on a recognizable feature and its label in nearby open terrain. A short leader line joins them. Check the names at phone width across all four seasons.
- **Shared plates that may not suit the setting.** The season frames beside the page title (`src/art/seasons/`: the hare in spring, and so on) are the vale's. The north needs snowy ones, and the march grim ones: give them realm names and choose them in `header()` in `src/app.js`. The same goes for the policy charges and works plates if the setting calls for it.

Record sources and licences as the vale's art does.

## What is still the vale's

A few lines of copy still assume the vale. They only appear when the vale's own works do, so they are safe while other realms leave those works out (`sites: []`). Move them into the pack if a realm keeps the work:

- The fair effect in `src/realm.js` and the fair-dues entries in `src/trade.js` and `src/court.js` refer to the abbey.
- The header still reads "Crown & Shire" in every realm. Showing the realm's name is a design choice, not a fix.

## The order of work

1. **Write the naming sheet** for the realm, in `docs/`: its shires, reeves, seat and their stakes. The north's and the march's shire names, borders, positions and emblems are already set in [Realm maps](realm-maps.md), with the brief for their map art. For the march, also the invader. The order of everything else depends on it.
2. **Replace the placeholders.** Write the six shires, voices, districts, traits and opening in the realm's `index.js`, and stop importing `placeholder.js`. Run `npm test`: `defineRealm` names any gap.
3. **Design and balance the mechanics.** Use the weather, harvest and losses tables first, and hooks only for what the tables cannot express. Compare against the vale:

   ```sh
   npm run balance
   CROWN_REALM=north npm run balance
   ```

   Each realm should be harder than the one before. It must not be unwinnable for a player who answers petitions and builds. The standard seed gives these comparison points:

   | After 100 seasons | Vale | North | March |
   | --- | --- | --- | --- |
   | Petitions ignored | 0 legitimacy (first zero in season 26) | 0 (by season 40) | 0 (by season 20) |
   | Relief and arbitration only | 77 legitimacy | deposed by season 60 | deposed by season 40 |

   The standard seed starts each realm from its opening purse. In the campaign a realm starts from what the Crown carried out of the last one, often little silver. `npm run balance:campaign` plays the realms in order on carried terms for four rulers over 32 seeds (`SEEDS=` to change). With the current packs, the strongest scripted ruler is deposed in none of 32 vale reigns, about 5 of 32 in the north (2 if it builds waystations) and about 15 of 32 in the march.

   The scripts' strategies are vale-shaped (they buy relief and arbitrate; they don't build). A managed strategy for the realm's own problems, such as stockpiling before winter in the north or defending the outer shires in the march, is worth adding to `scripts/balance.js`.

   `npm test` runs every realm through a full reign (`test/campaign.test.js`). The rest of the suite tests the vale's rules with the vale's shires, so it runs only as the vale. A realm's own rules need their own tests, run with `CROWN_REALM` set in a child process, as the reign tests do.
4. **Make the art**, in the folders above, with sources recorded.
5. **Play it through.** The debug menu does the setup. Open it from **Settings → Debug menu**, by tapping the wordmark five times within two seconds, or at `#debug` in the address. It has:
   - **Go to** each realm. Each realm keeps its own save, so you can go and come back. A realm that is not open yet is visited as a preview (`campaign.preview`), which lets succession lead into it.
   - **Jump to the last season of the reign.** Advance once to serve the term and choose "Go to the north".
   - **Set legitimacy to 1.** Ignore the court and advance to be deposed.

   The same shortcuts are on `crownDebug` in the browser console in development builds (`crownDebug.lastSeason()`, `crownDebug.lowLegitimacy()`). Don't edit the save in `localStorage` by hand while the page is open: the page saves every couple of seconds and overwrites it.

   Before opening a realm, also do one real succession: set `open: true` in `src/realms/index.js`, play the vale's last season from the menu, and succeed into it.

   Check that the north opens with the carried silver and legitimacy, and that reloading stays in the north.
6. **Open it** in its own commit.

## Working in parallel

The north and the march can be built by separate agents at the same time:

- Each works only inside its own `src/realms/<id>/` folder, its own art files and its own naming sheet.
- Shared files (`src/realm.js`, `src/app.js`, `src/campaign.js`, `src/realms/define.js`, `src/style.css`) change only if a realm needs something new from them, such as a new hook, a new pack field or a new chronicle type. Land those changes first, on their own, with a test, so the other agent can merge them.
- The vale must keep playing exactly as it does. The existing tests pin its behaviour, and they must pass unchanged.

## Checklist for a finished realm

- [ ] Naming sheet written
- [ ] Six shires with ids unique across realms; borders checked by `defineRealm`
- [ ] Voices, districts, traits, opening petitions and chronicle
- [ ] Site works placed (or left out with `sites: []`); works renamed where the setting needs it
- [ ] Weather, harvest and losses balanced against the vale, with numbers recorded in the realm's comments
- [ ] Rules (hooks) tested, deterministic through `tools.roll`, and visible in the chronicle
- [ ] Map for each season; every shire's art; crests
- [ ] `npm test` passes, with the realm's own rule tests
- [ ] `CROWN_REALM=<id> npm run balance` shows a managed reign surviving and an untended one falling sooner than the vale's
- [ ] Played through from a vale succession
- [ ] `open: true`
