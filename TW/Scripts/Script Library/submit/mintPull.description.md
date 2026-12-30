# Mint Pull: text for the submission

**Name:** Mint Pull
**Author:** higamy
**Needs:** Premium Account (Premium overviews, and the market's "request resources")
**Runs on:** any game page, desktop version. On the map screen it also draws the plan on the map.

## Description
Mint Pull plans and sends resource requests for players who mint coins. You choose your mint villages and the village group that sends to each one. Then it works in one of two ways:

- **Minting now:** every village sends straight to its mint village, and nothing is sent that would arrive after your flag booster ends. If you allow it, villages that cannot keep up also send to a village on the way that has merchants to spare. You enter how often you run the script and how full those villages may get, and none is filled above that.
- **Pre-mint:** before you start minting, it moves resources from the villages far away into the villages nearest your mint, up to a warehouse limit you set. Nothing is filled above that limit, counting resources already on their way and mine production.

Every send is in coin ratio (28 : 30 : 25).

You see the whole plan as a list and on a map before anything is sent. Point at a village on the map to see what it sends, or why it sends nothing. The same reasons are listed on the Villages tab. Each press of "Send next request" sends one request to the market. A Help tab explains every step and setting.

## Notes for the reviewer
- **Actions:** one press is one "request resources" call (`TribalWars.post('market', { ajaxaction: 'call' })`). There is no timer and no automatic sending.
- **Enter key:** Enter works only while the send button is selected. If it is held down, the browser repeats the key and each repeat counts as a press, always one request after the other. This is how the approved Resource Balancer works. If you do not want this, it is one small function (`onPress`) and can be removed.
- **When everything is sent,** the send button says "Recalculate sends", and a new press makes the next plan. Holding Enter stops at the last request: the key has to be released and pressed again.
- **Requests:** running the script reads the village and group list, so the player can choose their mints: 3 read-only requests the first time, 2 after that. It changes nothing in the game. A plan makes about 3 to 5 more for two mint villages. Requests go out one at a time with at least 250 ms between them.
- **World settings** are read once per world and kept in `localStorage`. Mine levels are kept for 12 hours.
- **Failures:** after any failed request, a request that gets no answer, or any page other than the expected one, everything stops. Nothing is tried again by itself. The send button then says "Recalculate sends": when the player presses it, the script reads the villages again and makes a new plan. A key that was held down when the request failed does not count as that press.
- **Bot check:** the code looks for words like "captcha" in the pages it reads, only to stop the way it does for any other unexpected page. It does not react to a bot check in any other way.
- **Outside requests:** none. The logo is a small image inside the code.
- **Not used:** cookies, Premium Exchange, troops, rally point, Loot Assistant.
- **The game map:** on the map screen, the script adds one function after the game's own `TWMap.mapHandler.spawnSector` and calls `TWMap.reload()` once. This puts a see-through canvas on each piece of the map to draw the plan on. Clicks go through it, and closing the window clears it.
- **Credit:** the way those canvases are placed follows Map SDK by Thomas "Sass" Ameye (MIT License). The licence text is in the code.
