# Crown & Shire

Crown & Shire is a mobile-first medieval idle strategy game. Six shires harvest, trade, and settle their affairs as seasons pass. The Crown rules on the disputes that reach its court, sets standing policy, and commissions local works.

The game reimagines the governing premise of *Petitions of the Realm 2* with a new shire-level simulation and a touch-first interface. [Original project](https://github.com/hamorjoshua/Petitions-of-the-Realm-2)

## Play locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

The development server prints its address. In Settings, turn on Court sounds for a seal strike on decisions and a bell when you advance a season. For the installable build, use `npm run build` and serve `dist/` over HTTPS or localhost. `npm run preview` serves the build locally. On supported phones, use the browser’s install or home-screen action. The production build works offline after its first full load. Saves live on the current browser and device.

## Three realms

A reign spends 25 years in each of three realms: the vale, the snowbound north and the besieged march. When the term is served it moves on, carrying some silver and legitimacy. A season that closes with no legitimacy deposes the Crown, and that realm begins again. A court left unattended does not fall by neglect: when nobody has touched the game all season and closing it would cost legitimacy, the calendar stops and waits. All three are open. Each reign ends with a closing chronicle of the realm, and the march's ends the campaign with a verdict on the whole reign. The north and the march are each much harder than the vale: relief costs more there and earns less standing, and the march's raids escalate. Run `npm run balance:campaign` to compare the three on carried terms. Preview them at `?realm=north` and `?realm=march`, or reach from the debug menu (**Settings → Debug menu**, or `#debug`). See [Realms](docs/design/realms.md) for the design and [Adding a realm](docs/design/adding-a-realm.md) to build one.

## A season in the realm

At 1×, a season passes every 24 seconds while the game is visible. Choose 1×, 4×, or 10×, or use the pause and advance buttons to control the calendar.

**Away work** has its own switch. While the game is closed or in the background, stewards collect 3 silver and store 1 grain per shire for each five-minute block. Each season allows up to 36 silver and 2 grain per shire, or 6 in a shire with a granary. Shires also respect their regular storage limits. Each absence counts up to eight hours, and unfinished blocks carry forward. The calendar, petitions, and commissioned works wait until live play resumes.

- **Realm.** Compare homes, remaining commons and grain on hand in the ledger below the map. Choose **Settings → Watch the realm** to follow shipments and seasonal activity together. Select a shire on the map or in the ledger to see its grain forecast and possible suppliers. Forecasts use the same rules as the simulation across plausible weather for the coming season.
- **Court.** Compare what each ruling costs, what it does this season, and what it commits the realm to later. Each ruling shows its main effect and its effect on legitimacy; choose **Full terms** above the rulings to see every effect. Buying relief preserves seed for future harvests. Taking grain from a neighbor instead can close the road between the two shires. Grain and toll-dispute hearings stay open for three live seasons. An explicit local ruling costs 1 legitimacy. If time runs out, a local settlement costs the same, while an unresolved grievance costs 4.
- **Council.** Set a policy for the next season or spend silver on a granary, market hall, or drainage works. Inspect a shire to see its trade ties, active commitments, and completed works.
- **Chronicle.** Follow the history of trade, migration, construction, and Crown rulings. When you return, a separate report shows the resources your stewards collected and the date you returned to.

Run `npm test` for simulation checks. Run `npm run balance` to compare 100 live seasons of ignoring petitions, delegating each one, or buying relief and arbitration when affordable. Each strategy starts from the same opening and weather seed. The report samples legitimacy, silver, households and the variety of petitions every 20 seasons.

## Hearing checks and handoff

Start a fresh game, pause live seasons and hear Reedmere’s petition at Court. The opening card gives the three-season deadline and the four-point cost of leaving a persistent shortage unheard. The local ruling shows its one-point cost.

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

After repeated injuries, the reeve also wants an independent hearing or another kind of redress. A second visit alone cannot settle repeated road refusals. A reconciled reeve who suffers the same kind of wrong can back the claimant again in the first season of weak authority.

Reeves notice the order of Crown remedies. One left waiting asks for more time after their own grievance is answered. Overlooking an affordable hearing makes the wait longer and the first such slight can cost legitimacy. A judgment or repayment made at another claimant supporter’s expense adds its own delay. Their record names the favored shire. A reeve with a justice grievance can refuse an offer of relief. A refused offer costs one legitimacy and up to two silver in preparation, and the hearing stays open. Each returning reeve restores up to five legitimacy.

### Matched crisis comparison

Run `npm run balance -- --reeves`. Five opening policies vary the grain and toll rulings, the first work commissioned and the treatment of later hearings. Each comparison ruler inherits the same save on each seed and plays another 40 seasons. All use the same levy rule when the treasury runs low.

The attentive ruler orders remedies around expiring hearings, low authority and the time each reeve has waited. **Cheap order** keeps the same preferences within each hearing and sorts the available remedies by cost. **Cheap first** also picks the cheapest option within a hearing, even when the reeve will refuse it.

| Ruler | First returns in the first 20 realms (119 defectors) | Mean final legitimacy |
| --- | ---: | ---: |
| Attentive | 59 | 56.5 |
| Cheap order | 46 | 46.0 |
| Cheap first | 35 | 33.9 |
| Authority only | 0 | 13.9 |
| Ignore defectors | 0 | 0.0 |

| Ruler across all 25 realms | First returns / 148 | Mean seasons to return | Loyal at finish | Realms ending at 40+ / 25 | Mean final legitimacy |
| --- | ---: | ---: | ---: | ---: | ---: |
| Attentive | 69 | 15.9 | 69 | 19 | 56.9 |
| Cheap order | 61 | 16.5 | 61 | 16 | 49.0 |
| Cheap first | 43 | 13.3 | 40 | 12 | 34.6 |
| Authority only | 0 | — | 0 | 2 | 12.2 |
| Ignore defectors | 0 | — | 0 | 0 | 0.0 |

| Ruler across all 25 realms | Competing remedies recorded | Reeve-seasons delayed by competing remedies | Refused offers |
| --- | ---: | ---: | ---: |
| Attentive | 23 | 24 | 0 |
| Cheap order | 20 | 20 | 0 |
| Cheap first | 57 | 18 | 156 |

A rivalry delay counts only seasons when the reeve had a fitting answer, authority was sufficient, and the wait would otherwise have elapsed. In seed 1, Kingsbridge’s road judgment added a wait for Highfell. Cheap first created more rivalries, while many of its reeves never reached the point where a rivalry was the only remaining delay. Its shorter mean return time covers the 43 who returned. After the first original return in each attentive realm, further returns restored 250 legitimacy in total, while short harvests cost 360 and direct rulings cost a net 204. The script prints the full end-of-run breakdown, returns by grievance and individual remaining blockers.

### The 56 unreconciled reeves in the preceding run

The prior PR revision (`0a1a880`) returned 92 out of 148. This is the diagnosis for the 56 from that run. Authority takes precedence in the table. For the remaining cases, the diagnosis uses the final grievance and the affordable options the ruler actually saw during play.

| Grievance | Authority never recovered | No affordable remedy surfaced | Wait or return queue unfinished | Attempted remedy fell short | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hunger | 25 | 1 | 1 | 1 | 28 |
| Justice | 7 | 0 | 0 | 0 | 7 |
| Land | 5 | 10 | 0 | 0 | 15 |
| Road | 3 | 0 | 1 | 0 | 4 |
| Failed work | 1 | 0 | 0 | 0 | 1 |
| Grain debt | 1 | 0 | 0 | 0 | 1 |
| **Total** | **42** | **11** | **2** | **1** | **56** |

<details>
<summary>Shires and reasons from the preceding run</summary>

Each number is a seed index in the 25-realm run.

| Grievance | Reason | Seed and shire |
| --- | --- | --- |
| Hunger | Authority never recovered | 3 Greenholt and Reedmere. 4 Highfell, Greenholt, Kingsbridge, Barleywick and Reedmere. 8 Reedmere. 15 Greenholt, Kingsbridge and Reedmere. 18 Highfell, Greenholt, Kingsbridge, Reedmere and Thorn Abbey. 19 Greenholt, Kingsbridge, Reedmere and Thorn Abbey. 24 Highfell, Greenholt, Kingsbridge, Reedmere and Thorn Abbey. |
| Hunger | No affordable remedy surfaced | 10 Barleywick. |
| Hunger | Wait or return queue unfinished | 16 Kingsbridge. |
| Hunger | Attempted remedy fell short | 23 Kingsbridge still needed an answer to its original famine. |
| Justice | Authority never recovered | 3 Kingsbridge and Thorn Abbey. 4 Thorn Abbey. 8 Kingsbridge. 15, 18 and 24 Barleywick. |
| Land | Authority never recovered | 3 Barleywick. 8 Greenholt and Thorn Abbey. 15 Highfell and Thorn Abbey. |
| Land | No affordable remedy surfaced | 1 Barleywick and Thorn Abbey. 5 Highfell and Thorn Abbey. 9 and 12 Thorn Abbey. 13 Kingsbridge. 17 Barleywick. 20 and 25 Thorn Abbey. |
| Road | Authority never recovered | 3, 8 and 19 Highfell. |
| Road | Wait or return queue unfinished | 7 Kingsbridge. |
| Failed work | Authority never recovered | 8 Barleywick. |
| Grain debt | Authority never recovered | 19 Barleywick. |

</details>

### Why the original attentive ruler finished at 58.1

Replaying the original 20 crises at `dfa6f76`, mean legitimacy was 44.7 when the third original reeve first returned and 58.1 at the finish. Across the subsequent seasons, hearing deadlines cost 313 points, short harvests cost 181, and setbacks at high standing cost 81 (46 for road failures, 22 for damaged harvests with thin stores, seven for worn works and six for serious shortages). Productive harvests and Crown rulings offset those losses. Seventeen attentive realms ended at or above 40. For the original authority-only ruler, nine of 20 ended there, although 18 had reached it during play.

| Original seed index | Season | Original reeves who defected again and their recorded reasons |
| ---: | ---: | --- |
| 3 | 70 | Highfell’s market fell out of service again. |
| 3 | 72 | Greenholt and Barleywick each left a land hearing without new plots. |
| 4 | 62 | Highfell lacked 13 of 34 grain. Greenholt’s land hearing closed without plots. |
| 14 | 65 | Highfell lost a short-shipment case to Barleywick. Greenholt and Barleywick each left a land hearing without plots. |

Those eight belonged to the original cohort. Kingsbridge, which joined later, also defected again after a famine on seed index 3.
