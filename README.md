# Crown & Shire

Crown & Shire is a mobile-first medieval idle strategy game. Six shires harvest, trade, and settle their affairs as seasons pass. The Crown rules on the disputes that reach its court, sets standing policy, and commissions local works.

The game reimagines the governing premise of *Petitions of the Realm 2* with a new shire-level simulation and a touch-first interface. [Original project](https://github.com/hamorjoshua/Petitions-of-the-Realm-2)

## Play locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

The development server prints its address. For the installable build, use `npm run build` and serve `dist/` over HTTPS or localhost. `npm run preview` serves the build locally. On supported phones, use the browser’s install or home-screen action. The production build works offline after its first full load. Saves live on the current browser and device.

## A season in the realm

At 1×, a season passes every 24 seconds while the game is visible. Choose 1×, 4×, or 10×, or use the pause and advance buttons to control the calendar.

**Away work** has its own switch. While the game is closed or in the background, stewards collect 3 silver and store 1 grain per shire for each five-minute block. Each season allows up to 36 silver and 2 grain per shire, or 6 in a shire with a granary. Shires also respect their regular storage limits. Each absence counts up to eight hours, and unfinished blocks carry forward. The calendar, petitions, and commissioned works wait until live play resumes.

- **Realm.** See grain shipments cross the map, or choose **Watch** to follow the board and seasonal activity together. Select a shire to see its grain forecast and possible suppliers. Forecasts use the same rules as the simulation across plausible weather for the coming season.
- **Petitions.** Compare what each ruling costs, what it does this season, and what it commits the realm to later. Buying relief preserves seed for future harvests. Taking grain from a neighbor instead can close the road between the two shires. Grain and toll-dispute hearings stay open for three live seasons. An explicit local ruling costs 1 legitimacy. If time runs out, a local settlement costs the same, while an unresolved grievance costs 4.
- **Council.** Set a policy for the next season or spend silver on a granary, market hall, or drainage works. Inspect a shire to see its trade ties, active commitments, and completed works.
- **Chronicle.** Follow the history of trade, migration, construction, and Crown rulings. When you return, a separate report shows the resources your stewards collected and the date you returned to.

Run `npm test` for simulation checks. Run `npm run balance` to compare 100 live seasons of ignoring petitions, delegating each one, or buying relief and arbitration when affordable. Each strategy starts from the same opening and weather seed. The report samples legitimacy, silver, households and the variety of petitions every 20 seasons.

## Hearing checks and handoff

Start a fresh game, pause live seasons and select Reedmere in Petitions. The opening card gives the three-season deadline and the four-point cost of leaving a persistent shortage unheard. The local ruling shows its one-point cost.

| Opening choice | Advance three seasons with all other petitions untouched | Chronicle entry |
| --- | --- | --- |
| Leave Reedmere waiting | 71 legitimacy | Reedmere leaves court unheard, costing 4 legitimacy |
| Choose “Leave it to the shire” | 74 legitimacy | The grain ruling records the local decision and its 1 legitimacy cost |

The two browser paths passed at 390px and 1280px. The card showed the cost before the ruling, and the chronicle recorded it afterward.

Run `npm run balance:sweep` to replay four court policies across 16 deterministic weather seeds. The sweep starts from the normal opening realm. At season 60, delegating every petition matched or beat silence on all 16 seeds. At season 100 it still matched or beat silence on all 16. On three seeds, paying for every intervention and then waiting when funds ran out ended at 0–5 legitimacy. Switching to requisition or toll revenue when necessary, delegating if neither was available, and confirming any later charter appeals ended those same runs at 67–81. The adaptive strategy finished above both blanket delegation and silence on all 16 seeds.

**Decision.** Keep the three-season deadline and the existing alternatives. The charter experiment below adds a follow-up to a toll ruling.

## When traders appeal a charter

Upholding a local toll grants a six-season charter. Halfway through, traders can petition if the charter holder or a neighboring shire finished the harvest short of grain. The petition names the shire and its measured shortfall. Buy out the charter for 12 silver to lift its road restrictions immediately, or confirm it to keep the toll and its remaining payments. Each charter gets one midterm review. Unanswered appeals close at the original expiry for one legitimacy.

The charter tables in `npm run balance:sweep` cover 16 seeded 100-season reigns that uphold local tolls and delegate grain requests. Each time an appeal opens, both rulings are replayed from the same state through the original expiry, with identical weather and no further intervention during the comparison. The main timeline confirms the appeal and continues. The shorter `npm run balance` includes the same experiment for the opening seed.

Of 597 charters whose entire term fit the sweep, 344 drew an appeal. Buying out the toll reduced cumulative realm-wide grain shortfalls in 96 hearings, increased them in 7 and left them equal in 241. Across those paired windows, buyouts avoided a net 368 grain of shortfall and left the treasury with a net 6,185 less silver. Grain can still be limited by available stock, other tolls or closed roads. Compare the petition’s forecast with the compensation and remaining revenue before ruling.

## Reading the next harvest

An affordable appeal now shows next season’s grain shortfall across all six shires under each ruling. The forecast pairs the rulings under each distinct plausible weather condition and reports how much the buyout changes the shortfall. The counts describe weather scenarios, and the ranges give the smallest and largest total. Two equal ranges can still contain different outcomes under the same weather.

The final sweep table tests a conservative rule. Buy out only if the forecast reduces next season’s shortfall in at least one scenario and raises it in none. The measures below sum the 344 paired hearing windows from the same 16 seeds. All later hearings still come from the confirmation timeline. Each window measures actual grain and silver through the charter’s original expiry.

| Decision at each hearing | Buyouts | Less shortfall | More shortfall | Equal shortfall | Net grain shortfall avoided | Net silver forgone |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Confirm every term | 0 | 0 | 0 | 344 | 0 | 0 |
| Buy out when affordable | 344 | 96 | 7 | 241 | 368 | 6,185 |
| Buy out on a favorable forecast | 83 | 50 | 2 | 292 | 209 | 1,483 |

**Decision.** Keep the one-season forecast alongside the player’s choice. The conservative rule achieved 57% of the blanket buyout’s net shortage reduction at 24% of its silver cost. It passed up 46 buyouts that would have helped by expiry, and two it chose made cumulative shortfall worse. The next playtest should check whether players can read an unchanged or mixed forecast and explain the trade-off before they rule.
