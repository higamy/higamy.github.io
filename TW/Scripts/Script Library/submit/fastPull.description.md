# Fast Pull: text for the submission

**Name:** Fast Pull
**Author:** higamy
**Needs:** Premium Account (Premium overviews, and the market's "request resources")
**Runs on:** any game page, desktop version. On the map screen it also draws the plan on the map.

## Description
Fast Pull plans and sends resource requests for players who mint coins. You choose your mint villages and the village group that sends to each one. Then it works in one of two ways:

- **Pre-mint:** before you start minting, it moves resources from the villages far away into the villages nearest your mint, up to a warehouse limit you set. Nothing is filled above that limit, counting resources already on their way and mine production.
- **Minting now:** every village sends straight to its mint village. Each load is mixed to match what the mint is short of, and nothing is sent that would arrive after your flag booster ends.

You see the whole plan as a list and on a map before anything is sent. Each press of "Send next request" sends one request to the market. A Help tab explains every step and setting.

## Notes for the reviewer
- **Actions:** one press is one "request resources" call (`TribalWars.post('market', { ajaxaction: 'call' })`). There is no timer and no automatic sending.
- **Enter key:** Enter works only while the send button is selected. If it is held down, the browser repeats the key and each repeat counts as a press, always one request after the other. This is how the approved Resource Balancer works. If you do not want this, it is one small function (`onPress`) and can be removed.
- **Requests:** opening the script requests nothing. "Read my villages" makes 3 requests the first time. A plan makes about 3 to 5 for two mint villages. Requests go out one at a time with at least 250 ms between them.
- **World settings** are read once per world and kept in `localStorage`. Mine levels are kept for 12 hours.
- **Failures:** after any failed request, or any page other than the expected one, everything stops until the page is refreshed. Nothing is tried again.
- **Outside requests:** none. The logo is a small image inside the code.
- **Not used:** cookies, Premium Exchange, troops, rally point, Loot Assistant.
- **Credit:** drawing on the game map follows the idea of Map SDK by Thomas "Sass" Ameye (MIT licence).
