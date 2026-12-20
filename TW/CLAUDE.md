# TW (Tribal Wars) Tools

A collection of browser-based tools for the game Tribal Wars (tribalwars.net).

> **Note:** Update this file whenever you learn new details about the game mechanics, coordinate system, building stats, or any other Tribal Wars domain knowledge that would be useful for future development.

## Project Structure

```
TW/
  main.html              - Main stats viewer (tribe/player statistics with Highcharts)
  script.js              - Stats viewer logic (loads data from TW/Data/ JSON files)
  styles.css             - Styles for the stats viewer (main.html)
  tw-tools.css           - Shared stylesheet for optimizer tools (light/dark mode)
  mintOptimizer.html     - Mint village optimizer tool
  churchOptimizer.html   - Church placement optimizer tool
  deliveryNetwork.html   - Map of a generated delivery route plan (data embedded in the page, not in the nav)
  massScavCopy.js        - In-game scavenging script
  tribeMembersTrend.js   - Tribe member trend analysis
  troopCountSummary.js   - Troop count summaries
  upgradeFlags.js        - Upgrade flag script
  Data/                  - Tribe/player statistics by server and world
  Scripts/               - In-game scripts (Approved/ and Unapproved/)
  ReportAnalysis/        - Public battle reports saved as data, and an HTML attack summary with a map
```

## Shared Stylesheet: tw-tools.css

Used by `mintOptimizer.html` and `churchOptimizer.html`. Provides:
- CSS custom properties for theming (dark/light mode)
- Common component classes prefixed with `tw-` (e.g. `tw-section`, `tw-btn`, `tw-stat-card`)
- Light/dark mode toggle via `data-theme="light"` attribute on `<html>`
- Theme preference persisted in `localStorage` key `tw-tools-theme`
- Dark mode: navy/dark blue palette (#1a1a2e, #16213e, #0f3460) with red accent (#e94560)
- Light mode: TW game-style tan/brown palette (#d2c09e, #f4e4c1) with brown accent (#804000), uses TW background tile

## Coordinate System

- Villages use `XXX|YYY` format (e.g. `601|483`)
- X and Y range from 0-999
- **Y increases southward** (matching the game map) - important for canvas rendering
- Coordinates are parsed with regex `\d{1,3}\|\d{1,3}` which strips messy text, allowing users to paste raw game data
- On paste/input, coordinates are automatically cleaned - any surrounding text is stripped leaving only the coordinates
- Duplicates are filtered by coordinate string
- Player-owned villages are rendered in gold (#f0c800) on all maps

## Mint Optimizer (mintOptimizer.html)

Finds optimal "mint" (resource distribution) villages.

- **Objective** (checkbox `minimiseMax`, default on): minimise the longest distance from any village to its nearest mint, with total distance as tie-break. When off: minimise total (average) distance.
- **Required mints** (optional input `requiredMints`): coordinates forced into the mint set; the search only chooses the remaining mints. Validated to be in the village list and no more than the number of mints.
- **Algorithm**: k-medoids clustering
  - Brute force if C(n,k) <= 100,000 combinations
  - Greedy + local swap improvement for larger inputs
- **Inputs**: village coordinates, number of mints, deliveries per village
- **Outputs**: selected mint villages, group assignments, distance stats, village map, dynamic group filters
- **Dynamic Filters**: finds circular distance filters for in-game group setup using sweep-line optimisation
- **Map**: HTML5 Canvas with interactive tooltips, group coloring, filter circle overlays

## Minting and Deliveries (game mechanics, as described by Will unless noted)

- **Coins**: minted in the Academy; Nth noble needs N coins. Wiki default coin cost 28,000 wood / 30,000 clay / 25,000 iron (worlds may lower it).
- **Coin flag**: reduces coin cost in the village it is set in (-10% at level 1 to -24% at level 9); a flag cannot be moved for 24h after setting.
- **Flag booster (FB)**: expensive item that doubles the coin flag for 48h. Meta: boost 1-2 (sometimes more) mint villages and funnel all resources there during the window.
- **Resource packs**: instant grant of X% of warehouse capacity in every owned village. Max warehouse = 400,000 per resource. Up to ~250% used in one FB window, so far villages fill faster than they can empty.
- **Bonus villages** ("50% more storage capacity and merchants" and similar): seen on en158 with 500k/294, 600k/353 and 700k/411 capacity/merchants instead of 400k/235. NORTH Mint is a 700k/411 village.
- **Production overview** (`overview_villages&mode=prod&group=0`): rows `#production_table .row_a/.row_b`; village id in `.quickedit-vn[data-id]`; resources in cell 3 as `span.wood/.stone/.iron` (first class is `res`, or `warn_90` when nearly full); cell 4 = warehouse capacity; `a[href*=screen=market]` = `home/total` merchants. Pages are `page=0..n`, with an "all" option.
- **Autominter**: resources arriving at a mint village are converted to whole coins instantly, so the mint only holds the remainder that does not fit the coin ratio (28:30:25 on en158).
- **Resource exchange**: for 10 premium points one resource can be converted into another in a village. Will trades iron to clay at the mint in batches, so total resources delivered is what matters, not clay; he prefers sending everything over sending in coin ratio (which strands iron in the villages).
- **Goal during an FB window**: clear villages as fast as possible so more packs can be used; deliveries keep running overnight. Merchant travel = 6 min/field / world speed (3 min/field on en158).
- **Route limits**: max 250 trading routes; a village may have several routes. Villages can also be emptied by manual pulls. Will dislikes very small chunks (2 min between firings, and he needs gaps at the mint to trade).
- **Manual pulls**: villages without a route can be emptied by hand from the mint ("pull"); only happens while Will is awake. The 250-route cap is account-wide, so with more than 250 villages some must be manual.
- **Combined overview** (`overview_villages`, combined mode, per group): rows `#combined_table .row_a/.row_b`; last cell is merchants `home/total`; no warehouse capacity on this page. Merchants by market level: 19=91, 20=110, 21=131, 22=154, 23=179, 24=206, 25=235.
- **Delivery planning finding (Nov 2026, 312 villages, mints 49 fields apart)**: 300% of packs in 24h needs ~100% of all merchant time, so every relay hop costs throughput. Forcing the far villages through middle-ring stops is much worse than direct routes; the spare merchant time is in the villages nearest the mint, so those are the useful stops, and relays should be used only for villages whose own merchants cannot keep up (far or low market level).
- **Stop placement rule (300% in 24h, market 25, warehouse 30, 3 min/field)**: a 235-merchant village keeps up direct out to about 15.5 fields, so only villages beyond that need a stop. A stop must sit within about 7.5 fields of the mint to carry one feeder, 5 fields for two, 3.6 for three (15.5 / (feeders + 1), less tick overhead); halfway stops overflow. Will plans with all villages at market 25 / warehouse 30. At the 345% the planner now plans for (300% plus 15% headroom) the direct limit is about 13.3 fields.
- **Merchants**: carry 1,000 each, not divisible; wood+clay+iron are pooled before rounding up (1,333 of each = 4 merchants). Market level 25 = 235 merchants.
- **Trading routes (Account Manager -> Market)**: created by form POST to `game.php?village=<id>&screen=am_market&trading_routes&action=new&mode=market` with body `start_x, start_y, start_input_target, target_x, target_y, target_input_target, resources[wood|stone|iron], days[1..7]=1, is_recurring=1, time, is_arrival_time, h=<game_data.csrf>`. A route only fires if the full amount and merchants are available. Routes cannot be edited, only deleted (`trading_routes[]` checkboxes, `action=delete_selected_routes`).
- Recurring `time=0.001` fires about every 2 minutes (shown as `00:01` in the list). Will uses 78-merchant chunks (3 fit in 235), in coin ratio to the mint.
- In the route-creation POST the `village=` id in the URL is the START village of the route (the captured example was made from the start village's own page), so scripts send `village=<start id>` together with matching `start_x/start_y`.
- **Route setup rules (Will)**: use all 250 routes; a village may only receive a route if it has its own route onward; villages with no route must be the ones closest to their mint that are not stops; create forwarding routes before the routes that feed them.
- `Scripts/Unapproved/createDeliveryRoutes.js` / `createDeliveryRouteTest.js`: create the planned routes in-game, one request per click (hold Enter to repeat, like the resource balancer), never less than 200 ms between requests (the game rejects faster ones), redirect not followed so one route = one request. Both are generated from the optimiser output and embed the route list.
- **Which villages get a stop (changed 30 Nov 2026 after Will reviewed the live routes)**: planning for exactly the entered pack rate gave relays that only just closed a 2% shortfall: stops 1 field from the mint (saving under 1 field), and one relay 25% off the straight line (145 North via 065 North). Will's view: a relay must save real travel and lie on the way. Rules now in `planNetwork` (constants at the top of `deliveryPlanner.js`): plan for 15% more packs than entered (`PLAN_HEADROOM`), a relay must be at least 2 fields shorter than going direct (`MIN_SAVING_FIELDS`), and the path through the stop at most 15% longer than the straight line (`MAX_DETOUR`). Simulated over 24h (awake / with 8h sleep) against the old network: 300% packs 98.4 / 99.6 vs 98.5 / 99.6 (no difference); 350% 97.0 / 94.7 vs 95.4 / 93.4; 400% 93.1 / 87.2 vs 90.9 / 86.4. The gain comes from the headroom; the two geometry rules cost about 0.4 points at 350-400% and nothing at 300%, and are there because Will wants relays that visibly make sense. A village 12-13 fields out (e.g. 010 North) still goes direct: it keeps up on its own even at 345%, and each stop only has room for 1-3 feeders.
- **Hand-pulling assumptions (inputs in `deliveryPlanner.js` since 30 Nov 2026)**: "Sleep per day (hours)", default 8, and "Pull by hand every (minutes)", default 30. Model: each pull sends all the village's merchants; a village can be pulled again once they are back, so its interval is the round trip rounded up to the next pull (30 min out to 4.8 fields, 60 min out to 9.8); nothing is pulled during sleep. These decide how far out hand pulling keeps up, and so whether stops are worth it: stops must be near the mint and push the hand-pulled villages outward. With the defaults the planner drops all stops above about 450% packs; with no sleep, or pulls every 60 min, stops stay at 500%. The simulator calls 450-500% a close call (stops better awake all day, no stops better with 8h sleep). At 300% the network barely depends on these two settings.
- **Mine production**: per mine per hour = `base_production` x 1.163118^(level - 1) x world speed (level 30 = 2,400 at speed 1; level 0 = 5). en158: speed 2, base 30 (from `interface.php?func=get_config`, tags `<speed>` and `<base_production>`), so 4,800/h per resource at level 30. Checked exactly against saved pages: levels 24, 29 and 30 in 001 South all at x1.2. Real output is higher than the formula: +20% (premium production bonus) in every village seen, more with flags (003 North x1.36) and in bonus villages (010 North, "30% more resources are produced", x1.5; the bonuses add). `game_data.village` on any game page has `wood_prod` / `stone_prod` / `iron_prod` (per second, bonuses included), `buildings` (levels) and `bonus` for the village you are in only. Bonus village titles on en158: "100% higher wood|clay|iron production", "30% more resources are produced (all resource types)", "50% more storage capacity and merchants", plus recruitment and population types. At level 30 with +36% a village makes about 19.6 loads an hour, i.e. about 39% of a 1.2M warehouse per day, so it is a real part of the load on top of packs.
- **`deliveryPlanner.js` and production (since 30 Nov 2026)**: mine levels come from the buildings overview (`overview_villages&mode=buildings&group=0&page=-1`), one request kept in localStorage for 12 hours. Layout checked against a saved copy (`Deliveries/BuildingsOverview.html`, 30 Nov 2026): table `#buildings_table`, body `tbody#villages`, rows `<tr id="v_<id>" class="row_a vrow village_<id>">` with two icon cells, then the village cell (`.quickedit-vn[data-id]`), points, and one cell per building as `<td class="upgrade_building b_wood">30</td>` (b_main, b_barracks, b_stable, b_garage, b_watchtower, b_snob, b_smith, b_place, b_statue, b_market, b_wood, b_stone, b_iron, b_farm, b_storage, b_hide, b_wall; level 0 is `<span class="hidden">0</span>`). The header has "Village (N)" and a link with `order=<building>` per column. The parser uses the cell classes, falls back to the header column, and takes any village it cannot read as level 30. The saved copy was one group of 35 villages with no paging, so whether `page=-1` returns all 314 is still unknown; if fewer rows than "Village (N)" come back and paging links exist, the pages are read one by one. Mine levels vary a lot across Will's villages (in that group: 16 at 30/30/30, several at 27, ten between 5 and 17), so assuming level 30 everywhere overstates production. The "Mine production bonus (%)" box (default 20, or what the village you are in really shows) is added on top, plus the village's own production bonus from its title. Production is added to every village's load in all modes.
- **Overnight mode in `deliveryPlanner.js` (checkbox, default off)**: for when no more packs will be used. Re-reads the production overview at Calculate for current stock, and plans to move what each village holds (whole deliveries only, in the chosen split) plus mine output within the "Sleep per day" hours. No hand pulling is assumed, villages are taken as they are (not at market 25), there is no headroom, and the villages left without a route are the ones with the least to send rather than the nearest. Night simulation from the 21:13 status page, 7h: against the routes then in the game it gave about 3% more coins (2,532 vs 2,467 in coin ratio with no top-up; 6,424 vs 6,297 after a 50% pack top-up).
- **Equal amounts vs coin ratio overnight**: each mint's warehouse holds 700,000 per resource. With equal-amount deliveries and nobody exchanging, the spare wood (840 per coin) and iron (2,100 per coin) fill the mint and the rest is lost: about 15M in a 7h night after a 50% top-up. In coin ratio nothing is lost at the mint and about 3-5% more coins are minted overnight; the spare wood and iron stay in the villages instead. While Will is awake to exchange, equal amounts is better (coin ratio leaves about 8% in the villages).
- **What the 30 Nov snapshots showed**: at about 280% of packs a day plus mine output, direct senders break even at roughly 13.5 fields, not the 15.5 the pack-only model gave. A stop has to be within about 6.7 fields of the mint to carry one extra village; all such villages were in use. Hand-pulled villages (out to 9.4 fields) sat at a median of 1% full with pulls done regularly while awake.
- **Live state (30 Nov 2026)**: Will has created the 250 routes of the old network in the game (saved as `Deliveries/Example Page.html`, the Market Manager list). Villages are now named `NNN North` / `NNN South`; the mints are `001 North` (439|377) and `001 South` (446|412). The new rules would change 102 of those 250 routes (28 villages swap between having a route and pull-by-hand).
- **Request spacing in the delivery scripts**: all three scripts send every request through `gameRequest`, which uses one queue shared across the page (`window.__dlvRequestQueue`): one request at a time, each starting at least `REQUEST_GAP_MS` (250 since 30 Nov 2026, Will found 300 too conservative; floor 200) after the previous response finished. Keep new requests on that queue; separate per-script timers let two open scripts overlap.
- **Delivery size and split in `deliveryPlanner.js`**: a delivery always uses a third of the village's merchants (78 of 235; 98 / 117 / 137 in bonus villages), so three are on the road at once. Two options for how it is split: equal amounts (26,000 each for 78 merchants) or coin ratio. Will's coin cost at the boosted mint on en158 is 11,760 wood / 12,600 clay / 10,500 iron (42% of the base 28,000 / 30,000 / 25,000), giving 26,313 / 28,192 / 23,495 for 78 merchants (`COIN_RATIO` at the top of the script). The network is the same for both options. Will chose this over a free amount box.
- **Coordinate lists in `deliveryPlanner.js`**: after calculating, three read-only boxes give coordinates separated by a space: villages that send (every route's start, stops included), villages that receive (mints and stops), and villages with no automatic route.
- **Stop on any failed request (Will's rule)**: if any request fails, the scripts must stop sending entirely, say what stopped, and tell the user to refresh and try again. No retry, no moving on to the next route, no other button that still sends. Implemented as `halt(reason)`, which sets `window.__dlvRequestQueue.halted`; `gameRequest` refuses to send once it is set, so one failure stops every delivery script on the page until refresh. Failure = network error, non-OK status, bot-check page, a page without the expected content (no `#production_table`, no `form[name="market"]`), a game `.error_box`, or a created route missing from the route list.
- **Route creation cannot be seen from its own answer**: the POST is sent with `redirect: 'manual'`, so a redirect to the route list looks the same as a redirect to a login or bot-check page. `deliveryPlanner.js` therefore reads the route list (`am_market&group=0`) to confirm: always after the first route, then every N routes (input, default 1) and after the last. `createDeliveryRoutes.js` does not confirm per route; use its "Check result".
- **Enter** only creates a route while the "Create next route" button itself has the focus (not from the page body, a dropdown or another button). Closing the planner cancels the work in hand.
- The Market Manager page (`am_market`) has the village group menu (`.group-menu-item`, links `screen=am_market&group=<id>`), so its route list is group-filtered; `group=0` asks for all. Reading any page with `group=` may change the selected group, so the planner switches back (`game_data.group_id`) as the last request of each step.
- The saved overview and Market Manager pages contain none of `bot_protect`, `bot_check`, `botprotection`, `captcha`, so the scripts treat any of those words in a game page as a bot check. The live bot-check markup has not been seen.
- `Scripts/Unapproved/deliveryPlanner.js`: single in-game script. One row per mint with two dropdowns (mint village, and the village group that sends to it); reads villages and groups from the production overview (`overview_villages&mode=prod&group=<id>&page=-1`, group list from `.group-menu-item[data-group-id]`, selected group shown as `<strong>`), plans the network in the browser (`planNetwork`, between the `PLANNER CORE` markers, pure and testable), shows a table and a canvas map, then creates routes one click at a time. The heuristic planner was checked against the offline solver on the Nov 2026 data: same simulated delivery (98.5% / 99.6%).
- `Scripts/Unapproved/mintSends.js` (Dec 2026; was preMintStaging.js before it was pushed): one-off sends for a mint, in two modes chosen in its window. BEFORE THE MINT ("stage", the evening before): moves resources from the villages far from each mint into the villages nearest it, up to a fill % Will sets (default 80), so far villages are empty (room for packs) and the stock is close to the mint when the flag booster starts. One wave per "Plan next wave": uses only merchants at home, then one request per receiving village (market "call", i.e. request resources, sent with the game's own `TribalWars.post('market', {village: <receiver>, ajaxaction: 'call', h}, {'resource[<sender id>][wood|stone|iron]': n})`, the same fields as the approved Resource Balancer). Re-plan when merchants are back; 3-5 waves empty the far villages. The mint villages receive too (distance 0, so filled first, up to the same %; never send). Will keeps the autominter OFF until the flag booster starts; the "Mints receive too (autominter off)" box (default on) turns this off. On the map screen the plan is drawn on the game map (orange arrows planned, gold into a mint, green sent, "+NNNk" rings on receivers) and the window opens as a side panel ("Side panel" / "Full window" in its header). The drawing copies the approach of Map SDK by Thomas "Sass" Ameye (MIT, https://shinko-to-kuma.com/scripts/mapSdk.js, which optiMint loads): wrap `TWMap.mapHandler.spawnSector`, add a transparent canvas to each sector (`sector.appendElement`, size `TWMap.map.scale * TWMap.map.sectorSize`, pixel of a field = `TWMap.map.pixelByCoord(x, y)` minus the sector's, plus half of `TWMap.tileSize`; minimap sectors in `TWMap.minimap._loadedSectors`, 250x250, 5 px per field). It is built into the script (nothing loaded from elsewhere), calls `TWMap.reload()` once, then only redraws its own canvases. Checked only against a stand-in map, not the real one. Receivers keep room for what is already on its way (transports overview `overview_villages&mode=trader&type=inc`, read as the Resource Balancer reads it: destination in the 5th cell; layout NOT yet checked against a saved copy) and for their mines until the mint starts; the script also keeps its own record of what it sent (`localStorage pmst_<world>_sent`) and uses the larger of the two. Shares the request queue and stop-on-failure with the delivery scripts, and the world/mine-level caches and mint rows with the planner. A send that gets no answer within 20 s counts as failed (a bot check popup would do that).
- **During-mint mode of `mintSends.js` (`planMint`, also between the `STAGING CORE` markers)**: Will enters when the flag booster ends (server time; read against `#serverTime`/`#serverDate` on the page, not the PC clock), how often he will run the script, and packs still to use. Each run plans one wave with the merchants at home: everything goes to the village's mint if it arrives before the end. A village whose load until the end (stock + on its way + mines + its share of remaining packs) is more than its merchants can take to the mint in time (merchants at home now, then all of them once per cycle; cycle = round trip rounded up to the run interval) sends that excess to a nearer village with spare capacity over the remaining time (at least 2 fields nearer, path at most 1.15x straight, relay filled to at most 80% counting what is on its way, arriving at least one run before its last useful send), which forwards it on later runs. Nothing is sent that would arrive after the end. Simulated (`sim_mint.js`, from the 30 Nov 21:13 page, every merchant home, mines 5,760/h per resource): 24h with 300% packs, run every 30 min: planMint 91.6% of everything into the mints before the end, direct sends 85.6%, optiMint2 79.2% (optiMint also sent 6,088 requests vs 2,824); run every 60 min: 81.7% vs 77.5%; with no packs (12h) it makes no difference (97.2% both). Relay setting changes moved it by under 0.5 points.
- **Staging plan (`planStaging`, between `STAGING CORE` markers)**: the value of moving a unit is (sender's distance to its mint) - (receiver's distance), so for one wave the best amounts are found by pairing the furthest senders with the nearest room, per resource (separately, merchants shared in proportion to stock), never moving anything less than "fields nearer" (default 2). Then each sender is matched to the receivers nearest to IT (most restricted senders first), so merchants come back sooner. Checked on the 30 Nov 21:13 status page with all merchants home, 80% target: wave 1 takes the average distance of the stock to its mint from 13.8 to 8.7 fields and the stock over 12 fields out from 61.9M to 31.5M; after 5 waves nothing is left over 9 fields out and villages within 6 fields are at 80%. Wave 1 is about 71 requests, 39k merchants; half the merchants are back in about 1.5 h, all in about 3 h.
- **optiMint2.js (secundum, "Opti Mint Routes"), as reviewed Dec 2026**: its pre-mint mode is the "overflow protection" %, applied to the same relay network it builds for minting (balancing res/h between villages), not a staging plan. Each run: every village sends along its own routes, in coin ratio 28:30:25 only, keeping 5% by default; most merchants stay on the direct route to the mint, which is capped at X% of the mint's warehouse (and minted at full price if the autominter is on). Overflow protection ignores transports already on their way (its in-transit sum is broken), so re-running before arrival can overfill. Run unchanged on the same data with the mints receiving and the autominter off for both: after wave 1 54.5M over 12 fields out (new script 31.5M), after 5 waves 35.8M (new script 0.1M); villages within 6 fields 30% full against 80%.
- **optiMint2 bugs found Dec 2026** (Will saw villages left behind that could have sent): (1) in `generateLaunchList` the in-transit sum adds the whole transport record (`sum + mer`) instead of `mer.merchants`, so the sum becomes a string, free merchants NaN, and any route with merchants already going there or coming back is skipped entirely (0 of 30 such villages sent in the test); (2) `go()` reads the travel time with `parseInt` (3.75 -> 3); (3) desktop warehouse capacity is read with `parseInt("400.000")` = 400, so the warehouse reserve and overflow protection barely act. Sending only in coin ratio and relaying through nearer villages are by design.
- `Scripts/Unapproved/optiMintMulti.js` (Dec 2026): Will's patched copy of optiMint2 with those three bugs fixed, a "send direct to the mint only" checkbox (skips `allocateTraders`), reserve default 0, and several mints, one row each (mint village dropdown + group that feeds it, as in the delivery planner). The panel reads `overview_villages&mode=prod&group=0&page=-1` once for the village list (`.quickedit-vn`, last coord in its text) and the groups (`.group-menu-item`), then puts the selected group back; if no villages can be read it falls back to a coords box. Picking a mint with no group chosen guesses the group by name like the planner (the group name must contain "mint" and a word of the village name). First run takes the planner's rows (`dlvp_<world>`), else optiMint2's saved mint, else villages named "mint".
  - **20 Dec 2026, Will's first live run**: villages with merchants home and plenty of all three resources (e.g. 469|349, 270k/188k/295k, 59/74 home) sent nothing; most had some merchants already away. 22 of the 32 on his screenshot were simply short of clay for coin ratio. Suspected cause for the rest: optiMint2 reads `overview_villages&mode=trader&type=all` by fixed cells (origin 4th, destination 6th, merchants 8th; the approved Resource Balancer reads `type=inc` with destination in the 5th), and if the 8th cell is not the merchant count, `toInt` turns e.g. an arrival time into a huge number and the route counts as fully busy. Now `parseTransportRow` takes origin/destination as the first two coords in the row and merchants as ceil(resources / 1000), and reads amounts across `<span class="grey">.</span>` separators. The real layout of that page is still unseen. Every run now has a "not sent (N)" button: villages that sent nothing with the reason, and a "copy debug report" (settings, transports read, each such village with its numbers and routes) for Will to paste back. A village in several chosen groups feeds the nearest of their mints; mints never send; transports are read for group 0; the selected group is put back. Still coin ratio 28:30:25 only (Will's choice). Settings in `localStorage <world>settings_optiMintMulti`; first run takes the mint coords optiMint2 saved for the current group. Tests: `optimint_multi_test.js` (logic, stubbed game, also runs optiMint2 on the in-transit case) and `optimint_multi_ui_test.js` (panel in jsdom with a small jQuery stand-in). Not yet run in the game.
- **Offline tests for the delivery scripts** live OUTSIDE the repo in `C:\Users\wshig\Documents\Will\Code\Web\TW\Deliveries\tests` (jsdom 24 installed there): `pages.js` reads the saved game pages in `..\`, `mock_game.js` is a fake game (production, buildings and transports overviews, world settings, `TribalWars.post` call), `pmst_test.js` tests mintSends.js (83 checks, including a fake `TWMap` for the map drawing and the during-mint mode), `compare_staging.js` runs optiMint2 against planStaging, `sim_mint.js [hours] [every] [packs%]` simulates a flag-booster window minute by minute with the script run every N minutes (direct / planMint / optiMint), `make_mock_page.js [map scale x0 y0]` writes a page to look at it in a browser (with a stand-in game map). The session scratchpad gets cleared between sessions, so do not keep test harnesses there. The earlier planner tests (mock with routes, halt and gap tests) were lost that way and would need rebuilding here.
- `Scripts/Unapproved/deliveries.js`: `parseTradingRoutes()` (routes table on am_market) and `fetchVillageResources()` / `parseProductionOverview()` (production overview, selectors taken from the approved Resource Balancer copy in `resBalancerWH30.js`).

## Relics (game mechanics; worlds from June 2026)

Source: https://support.innogames.com/kb/TribalWars/en_DK/6055/Relics--All-you-need-to-know-June-2026-Worlds--Onwards (read Dec 2026)

- A relic has a type (main stat), 2 random secondary stats (never the same twice), a quality and a range. Equipped in a village, it boosts that village and the player's own villages within its range.
- **Qualities** (main / secondary / range): Shoddy +5% / +1% / 2, Sturdy +6% / +2% / 2, Enhanced +7% / +3% / 3, Superior +8% / +4% / 3, Renowned +10% / +5% / 4. "Max level" = Renowned. A "Perfect" secondary (1% chance per roll) is doubled.
- **Stacking**: a village can benefit from several relics; each stat adds up, capped at 20% per stat. Two Renowned relics with the same main stat fill that stat, but relics of different types (and their secondaries) affect different stats, so more relics in range keep adding.
- **Limits**: at most 10 villages with an equipped relic (slots unlock; `#relic_slots .relic-slot` without `.locked` on `screen=relic_system&mode=overview`). Locked for 24h after equipping, and cannot be removed while the village's loyalty is below 100. Equip/move from the Treasury or the map management view.
- **Offence types**: Greataxe (Axeman), Shortspear (Light Cavalry), Shortbow (Mounted Archer), Banner (Heavy Cavalry), Morningstar (Ram, building damage), Bonfire (Catapult). Unit types give "+X% offense and defense power".
- **Getting relics**: starter choice (1 of 4), conquering villages (an equipped relic is captured; otherwise a new one by village size), up to 2 a day from battles/scavenging, upgrading 3 of the same type and quality into the next quality.
- **Range geometry**: the KB does not say. The approved Twactics Relic Planner (script 1407, `dsen.innogamescdn.com/api/script/1407/2094.js`) uses a straight-line disc, range inclusive (`dx² + dy² <= r²`: 13 / 29 / 49 fields for range 2 / 3 / 4); our scripts do the same. Not checked in game.
- Twactics Relic Planner reads villages from `overview_villages` (combined / buildings / prod, `group=0&page=-1`), inventory from the `RelicSystem.Inventory.init(...)` JSON in `screen=relic_system&mode=inventory`, and places relics greedily over the whole account (with diminishing returns), so its relics spread out rather than concentrating in one area.

### relicClusters.js (Scripts/Unapproved, Dec 2026)

- Finds the 2 areas where all relics (default 10, range 4 = Renowned) equipped together reach the most villages, for offence relics. Reads the production overview (as the delivery planner, shared request queue and stop-on-failure); optional group = the villages that count, relics may sit in any village. Settings kept in `localStorage relc2_<world>`.
- **Scoring (changed 12 Dec 2026 at Will's request)**: the first version capped each village at 2 relics (+10% each, 20% cap). Will pointed out that relics are of different types with different secondary stats, so the 20% cap is per stat and more relics in range keep adding. Now a village counts up to "Target relics per village" (default 10 = all of them), and the score is relics in range summed over villages. With target 10 each relic just counts the villages in its range.
- Second aim, "most villages in range of the target number" (villages at the target first, then the sum): with target 10 it only finds a tight blob (Nov 2026 villages: 10 villages see all 10 relics, 16 in range at all), so it is for lower targets (target 2: 67 villages at 2+).
- A cluster = up to N relics in different villages, each within "spread" fields (default 2 x range) of another relic of the cluster. Cluster 2 is searched among villages cluster 1 does not reach (none counted in both, none hold a relic of both). On the Nov 2026 villages (314), default settings: cluster 1 reaches 36 villages, 4.8 relics each on average (437|379 area); cluster 2 89 villages, 1.8 on average (a chain from 441|395 to 449|414, as nothing as dense is left). A smaller spread keeps cluster 2 tighter.
- Search (`planRelicClusters`, between the `CLUSTER CORE` markers, pure): greedy growth from every possible relic village plus "the N villages nearest to each village" as starts, then swap improvement on the best 12. Matches brute force on 80 small random cases (both aims); under 1 s for 314 villages.
- Map: villages at the target filled, fewer than the target ringed with a fill that gets stronger with more relics in range, relic villages as stars with range circles.
- Tests: `relic_test.js` in the offline tests folder (below); `node relic_test.js page` writes `relic_mock.html` (the script against the fake game) to look at in a browser.

## Report Analysis (ReportAnalysis/, Dec 2026)

- **Process when Will sends reports** (he pastes the in-game "Forwarded reports" list of `[report]<id>[/report]` lines): save the IDs to a text file, then from `TW/ReportAnalysis` run `python fetchReports.py en158 <file>` and `python buildReport.py en158`. Check the FAILED lines: each is a report layout the parser has not seen; look at the page, teach the parser, and run with `--reparse` (no `--html` cache needed, but it saves re-downloading). Then answer from the data and tell Will the summary page is rebuilt.
- **"Empty when last scouted" list (Will's request, 19 Dec 2026)**: for every attacked village, take the latest report that showed troops at home; empty = nothing at home after that attack. Group by the village's CURRENT owner (world data), largest group first, with the owner's tribe. Leave out villages the attacking tribe (Phalanx) now owns. Flag, rather than drop: villages where an attack died after the empty report (something has moved in), villages that changed owner since, and old reports. The summary page's "Target lists" give the same lists with a player filter and copy buttons; its "Empty" list moves villages with a later wiped attack to "Maybe nearly empty, or anti-fang" (under 1,000 farm space at home, `STACK_MIN`).
- `python fetchReports.py en158 list.txt` reads any text containing report IDs, downloads the ones not saved yet and adds them to `<world>_reports.json` (keyed by report ID, one report per line). `--reparse` with `--html DIR` parses kept pages again. Anything it cannot read is listed as FAILED rather than guessed.
- `python buildReport.py en158` writes `<world>_summary.html` (self-contained) from that file, `reportTemplate.html` and the world data. Edit the template, not the summary. The attacking tribe is blue and the defending tribe red; `ENEMY_ALLIES` in `buildReport.py` lists further tribes to draw in red (en158: Jim Jam Ninjaz, tag Jam).
- **Public reports**: `https://<world>.tribalwars.net/public_report/<32 hex id>`, no login needed. 779 fetched one at a time at about 3 a second without trouble.
- **Report format**: resources of 0 and buildings at level 0 are left out, so missing means 0 when there is an espionage section. Scouted building levels are the levels after that attack's damage. If no attacker returns, defender troops are hidden, unless at least 1/3 of the defenders were killed.
- "Last known troops" at home = defender quantity minus losses in the latest report that shows them; this can include support from other villages.
- Will's command names carry the attack type: NUKE, HALF NUKE, FANG (light cavalry and catapults), FAKE, SCOUT.
- **Report variants seen**: a scout attack's headline is "X scouted Y" instead of "X has won" (counted as an attacker win). A player with no tribe has no `title` on their player link (tribe saved as null). An attack on your own village (paladin test) names the same player on both sides; the winner is the attacker if anything survived, and `buildReport.py` leaves such reports out.
- **World data** (https://forum.tribalwars.us/index.php?threads/world-data.5996/), download at most once an hour; fields are comma-separated and URL-encoded: `/map/village.txt` (id, name, x, y, player id, points, rank), `/map/player.txt` (id, name, tribe id, villages, points, rank), `/map/ally.txt` (id, name, tag, members, villages, points, all points, rank), `/map/conquer.txt` (village id, unix time, new owner, old owner), `/map/kill_att.txt`, `kill_def`, `kill_all` (rank, id, score; add `_tribe` for tribes).
- **Farm space**: spear, sword, axe 1; scout 2; light cavalry 4; heavy cavalry 6; ram 5; catapult 8; paladin 10; noble 100; militia 0.

## Church Optimizer (churchOptimizer.html)

Finds minimum number of churches needed to provide religious coverage to all villages.

### Game Mechanics
- A church provides a radius of influence; villages within radius fight at full strength
- Villages outside all church radii fight at 50% strength
- No benefit to being covered by multiple churches
- **Church Level 1**: radius 4 fields
- **Church Level 2**: radius 6 fields
- **Church Level 3**: radius 8 fields
- Church image: `https://dsen.innogamescdn.com/asset/7d1f39b6/graphic/big_buildings/church3.webp`

### Algorithm
1. **Minimum set cover** (NP-hard problem):
   - Brute force: tries all subsets of increasing size k=1,2,3... until coverage found (if C(n,k) <= 200,000)
   - Greedy fallback: iteratively picks the village covering the most uncovered villages
2. **Level optimisation** (minimise total church levels):
   - For <= 12 churches: exhaustive search of all level combinations (3^n) with pruning
   - For more: greedy reduction (try reducing each church's level, check coverage maintained)
3. Priority: minimum churches first, then minimum total levels

### Outputs
- Number of churches needed and their levels
- Coverage count (X/Y villages covered)
- Per-church coverage details
- Village map with radius circles (color-coded by level: green=Lv1, blue=Lv2, red=Lv3)
- Uncovered villages highlighted with red X

## Stats Viewer (main.html)

- Uses Bootstrap 5, jQuery, Axios, Highcharts
- Two-column layout: plot selector sidebar + chart area
- Loads tribe/player data from `TW/Data/` directory (JSON files organised by server/world)
- Supports searching and grouping tribes/players for comparison charts

## External Dependencies

- InnoGames CDN (`dsen.innogamescdn.com`): game assets, building images, icons
- twstats.co.uk: background tile image used in light mode and stats viewer
- Bootstrap 5 (CDN) - stats viewer only
- jQuery, Axios, Highcharts (CDN) - stats viewer only

## Canvas Rendering Notes

- Y axis is NOT flipped (cy = offsetY + (gy - dataMinY) * scale) because game Y increases downward
- Grid lines use `niceStep()` for readable axis intervals
- Theme-aware colors read from CSS custom properties via `getComputedStyle()`
- Charts redraw on theme toggle to update canvas colors
- Tooltip follows mouse with nearest-village snapping (20px threshold)
- Maps support zoom (mouse wheel) and pan (click-drag), double-click to reset
- Zoom/pan state is stored in `zoomLevel`, `panX`, `panY` globals and reset on new calculation

## Development

- All optimizer tools are self-contained HTML files with inline JS
- No build step required - open directly in browser or serve with any HTTP server
- `styles.css` is for the stats viewer only; `tw-tools.css` is for optimizer tools
- Adding a new optimizer tool: link `tw-tools.css`, use `tw-` prefixed classes, add theme toggle JS snippet
