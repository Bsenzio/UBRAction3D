# UBR Action 3D

A ride-hailing driving game on the **real map of Querétaro, Mexico**, in full 3D (Three.js).
Go online, accept rides, pick riders up, follow the GPS, earn $750 MXN in a 4-hour shift and mind the
traffic rules, the pedestrians and the battery of your GWM ORA 03.

**Play:** https://bsenzio.github.io/UBRAction3D/

[Explore the vehicles, people and taco stands in the 3D catalog](catalogo.html)

[Explore Querétaro with Google Photorealistic 3D Tiles](fotorealista.html). The viewer opens at Los Arcos and streams the area you visit. Use a browser key restricted to the Map Tiles API and the viewer's origin. The key is held in memory for the current visit.

[Drive the ORA at Los Arcos with Google scenery](fotorealista.html?drive) or [start a free local shift](index.html?drive). Google streams the streets and surrounding buildings when detailed coverage loads. The game draws the ORA, traffic, pedestrians and interactive stalls. Switching to local scenery continues the shift in place. The default local game includes its Three.js runtime, models, road network, terrain and scanned plaster. Radio streams require internet.

V switches between cockpit and exterior views. Stop and press F to leave the ORA or return at the driver's door. Walk with WASD and use E to find food stalls and the practice card game at Plaza Constituyentes. Completed passenger and parcel jobs fund an in-game MXN wallet. The player's profile and recent reviews stay in this browser. The [playable UBR Action avatar](catalogo.html#ubraction) has the original blog mesh and cap logo. [Plastered Wall 04, CC0](https://polyhaven.com/a/plastered_wall_04)

This is the full-3D build of the game that also runs as an ASCII / Doom-style background on the
[portfolio](https://bsenzio-savinob.com/blog.html). Both share the same engine (`js/game.js`).

## Controls
Keyboard: `W` gas · `S` brake / reverse · `A` `D` steer · `Space` handbrake · `O` online · `Enter` accept ·
`X` decline · `M` city map (pauses the game; wheel / `+` `-` to zoom) · `T` radio · `N` next song · `[` `]` rider cards.
Gamepad: stick steers · `RT` gas · `LT` brake · `A` accept · `B` decline · `Y` online · `Start` map.
Touch: on-screen buttons. The interface follows your browser language (EN / ES / JA).

## Data and credits
- Roads and street names: © OpenStreetMap contributors (ODbL). Building footprints: © Overture Maps Foundation (merging OpenStreetMap, Microsoft ML Buildings and Google Open Buildings). Both are processed into `assets/map/`.
- Lane counts, driveway geometry, traffic islands and tagged building uses: © OpenStreetMap contributors, Geofabrik Mexico extract of 5 December 2026. Building palettes outside the tagged coverage are inferred from the footprint and location.
- Terrain: INEGI 5 m digital terrain models averaged onto a 40 m grid. SRTM fills gaps.
- Street trees and neighbourhood wiring context use the same OpenStreetMap extract. Pole placement and species assignments are simulated. The game reserves the mapped street and its sidewalk before placing buildings, trunks, posts or stands. Bridge elevations and underpass grades are estimates.
- Ground colour contains modified Copernicus Sentinel data 2024. Two Sentinel-2 L2A scenes from March 4 cover Querétaro at 10 m per pixel. The small texture is resampled to 40 m. The road layer combines the local satellite brightness with asphalt grain and mapped lanes.
- Sidewalks use the two-metre [Concrete Floor 01](https://polyhaven.com/a/concrete_floor_01) scan by Rob Tuytel. The sky uses [Rustig Koppie (Pure Sky)](https://polyhaven.com/a/rustig_koppie_puresky) by Greg Zaal and Jarod Guest. Both are CC0. The sky photograph illustrates the weather, and the hills follow the local elevation model.
- Pavement detail uses the 4 m [Asphalt 04](https://polyhaven.com/a/asphalt_04) photograph by Sergej Majboroda, processed by Jenelle van Heerden (CC0).
- Building heights: derived by UBR Action from INEGI's 5 m digital surface and terrain models. Uncovered or insufficiently sampled footprints retain their Overture height or deterministic estimate.
- The ORA 03 and 44 traffic appearances include UTEP, San José Transportes, QroBús, the Cadereyta regional service, highway freight and a LaTira QRO S.A. patrol sedan. Seventy pedestrian appearances use fifteen animated Meshy rigs. Ten of the characters have five outfits each, selectable in the catalog and worn on the streets. Two taco stalls can appear beside city streets. Model provenance is in `assets/models/README.md`.
- Character art: AI-generated, owned by the author.
- Music: streamed from the portfolio site.
