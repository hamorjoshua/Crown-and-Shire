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

The last table in `npm run balance:sweep` covers 16 seeded 100-season reigns that uphold local tolls and delegate grain requests. Each time an appeal opens, both rulings are replayed from the same state through the original expiry, with identical weather and no further intervention during the comparison. The main timeline confirms the appeal and continues. The shorter `npm run balance` includes the same experiment for the opening seed.

Of 597 charters whose entire term fit the sweep, 344 drew an appeal. Buying out the toll reduced cumulative realm-wide grain shortfalls in 96 hearings, increased them in 7 and left them equal in 241. Across those paired windows, buyouts avoided a net 368 grain of shortfall and left the treasury with a net 6,185 less silver. Grain can still be limited by available stock, other tolls or closed roads. Compare the petition’s forecast with the compensation and remaining revenue before ruling.

## Winning the reeves back

Open **Council**, choose a shire, and expand its reeve’s record. A reeve who backs the claimant recalls a particular injury. Their words beneath the record heading explain what they are waiting for. Once legitimacy recovers, the Crown can receive one returning reeve each season. The local record and Chronicle name both the injury and the act that answered it.

| What the reeve remembers | What the Crown can do |
| --- | --- |
| A lost or unheard case between shires | Find for that shire in a later dispute, or settle at a working Kingsbridge bench. A reeve seeking justice will attend once authority recovers. |
| Denied grain or a famine | Buy relief, requisition grain from a neighbor or enforce a shipment. For a single slight, a sound new granary or productive fields can also suffice. After famine or repeated refusals, the shire needs both grain on the table and provision for another harvest. A completed or repaired granary, fields that close a shortfall, or a storage inquiry that actually salvages grain can supply the latter. |
| A failed work | Repair it in the local works slot. Alternatively, hear the reeve in person and finish another useful work in that shire. A visit costs silver and raises mediation costs for the neighbors passed over. |
| Requisitioned grain or unpaid fair dues | Pay the shire’s compensation claim or enforce repayment. A partial delivery reduces the debt by the grain received. Once authority recovers, a royal visit can bring an old unpaid claim back to court. |
| A denied land hearing | Survey plots, grant a town charter with retained dues when available, or visit to recognize plots the reeve actually opened under local terms. |
| A toll grievance or an objection to supplying road crews | Arbitrate safe passage, buy out the charter or visit the aggrieved shire. |

After repeated injuries, the reeve also wants an independent hearing or another kind of redress. A second visit alone cannot settle repeated road refusals. Further wrongs while a reeve is considering a return delay it, and fresh takings and broken works need their own remedies. An order to repay one shire draws grain from the other and can leave the losing reeve with another adverse judgment. A reconciled reeve who suffers the same kind of wrong can back the claimant again in the first season of weak authority.

### Matched crisis comparison

Run `npm run balance -- --reeves`. Five opening policies vary the grain and toll rulings, the first work commissioned, and the treatment of later hearings. Across 25 deterministic weather seeds, play starts in the ordinary realm and runs until at least two reeves defect. Each comparison ruler inherits that exact save and plays another 40 seasons. All use the same levy rule when the treasury runs low.

The attentive ruler weighs relief against the donor’s reserves, the works queue, the cost of mediation, the losing reeve’s history and the deadlines before the next harvest. **Cheap order** keeps the attentive preference for each hearing but moves cheap remedies to the front. **Cheap first** also chooses the least expensive remedy available. Each policy must pay its costs and live with the resulting docket.

| Ruler | First returns / 148 | Mean seasons to return | Loyal at finish | Re-defections | Realms ending at 40+ / 25 | Mean final legitimacy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Attentive | 92 | 13.2 | 92 | 0 | 18 | 50.3 |
| Cheap order | 91 | 14.1 | 86 | 5 | 17 | 48.0 |
| Cheap first | 87 | 14.1 | 81 | 6 | 16 | 45.4 |
| Authority only | 0 | — | 0 | 0 | 7 | 21.4 |
| Ignore defectors | 0 | — | 0 | 0 | 0 | 0.0 |

| Recorded grievance | Original defectors | Attentive returns | Cheap order returns | Cheap first returns |
| --- | ---: | ---: | ---: | ---: |
| Hunger | 73 | 45 | 44 | 39 |
| Justice | 31 | 24 | 24 | 23 |
| Land | 30 | 15 | 15 | 17 |
| Road | 10 | 6 | 7 | 7 |
| Failed work | 2 | 1 | 1 | 1 |
| Grain debt | 2 | 1 | 0 | 0 |
| Of the above, famine | 31 | 24 | 22 | 19 |
| Of the above, repeated injuries | 78 | 49 | 48 | 43 |

Time runs from the individual defection to its first return. The last two rows overlap the six causes. Debt and failed works each occurred only twice, so their counts give little evidence about typical recovery times. The console also reports return times and final loyalty by kind for every ruler.

The attentive ruler made 33 judgments that answered one defector’s grievance and entered an adverse judgment in another’s record. On seed index 1 in season 51, Kingsbridge won its road case while Barleywick took another loss. Across seasons following the first original return in each realm, short harvests cost the attentive ruler 417 legitimacy in total, rulings cost a net 89, and high-standing setbacks cost 34. Helpful rulings earned 966 and harvests earned another 45. These are pooled points over the post-return windows. Seven realms still finished below 40.

Every re-defection is printed with its seed index, season, shire and quoted cause. Both cheap policies lost five reeves on seed index 7. Highfell had asked for safe passage and received another toll charter. Greenholt and Thorn Abbey had grain pleas refused, Reedmere suffered famine, and Barleywick’s granary request was delegated. Cheap first also lost Highfell to famine on seed index 19. The attentive ruler held every reeve it won back, while 56 of the original defectors never returned.

### Why the original attentive ruler finished at 58.1

Replaying the original 20 crises at `dfa6f76`, mean legitimacy was 44.7 when the third original reeve first returned and 58.1 at the finish. Across the subsequent seasons, hearing deadlines cost 313 points, short harvests cost 181, and setbacks at high standing cost 81 (46 for road failures, 22 for damaged harvests with thin stores, seven for worn works and six for serious shortages). Productive harvests and Crown rulings offset those losses. Seventeen attentive realms ended at or above 40. For the original authority-only ruler, nine of 20 ended there, although 18 had reached it during play.

| Original seed index | Season | Original reeves who defected again and their recorded reasons |
| ---: | ---: | --- |
| 3 | 70 | Highfell’s market fell out of service again. |
| 3 | 72 | Greenholt and Barleywick each left a land hearing without new plots. |
| 4 | 62 | Highfell lacked 13 of 34 grain. Greenholt’s land hearing closed without plots. |
| 14 | 65 | Highfell lost a short-shipment case to Barleywick. Greenholt and Barleywick each left a land hearing without plots. |

Those eight belonged to the original cohort. Kingsbridge, which joined later, also defected again after a famine on seed index 3.
