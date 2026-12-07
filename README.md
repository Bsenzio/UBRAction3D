# UBR Action 3D

A ride-hailing driving game on the **real map of Querétaro, Mexico**, in full 3D (Three.js).
Go online, accept rides, pick riders up, follow the GPS, earn $750 MXN in a 4-hour shift and mind the
traffic rules, the pedestrians and the battery of your GWM ORA 03.

**Play:** https://bsenzio.github.io/UBRAction3D/

[Explore the vehicles, people and taco stands in the 3D catalog](catalogo.html)

[Drive at Los Arcos](index.html?drive). The standalone game includes the entire regional road and building dataset, local textures, the ORA, radio tracks and terrain. Los Arcos uses a 5 m INEGI ground survey and a textured 74-arch local reconstruction on its mapped alignment. Serve this directory on localhost to play offline.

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
- [INEGI terrain and surface data](https://www.inegi.org.mx/temas/relieve/continental/) supply the 5 m terrain around Los Arcos and 336 locally fitted roof planes. The regional terrain uses a 40 m grid, with SRTM in gaps.
- The aqueduct follows its [OpenStreetMap axis](https://www.openstreetmap.org/way/1192148660) with 74 reconstructed spans based on [INAH monument records](https://lugares.inah.gob.mx/es/node/6144). Its masonry uses [Red Sandstone Wall](https://polyhaven.com/a/red_sandstone_wall). Pitched roofs use [Clay Roof Tiles 02](https://polyhaven.com/a/clay_roof_tiles_02). These CC0 materials represent surface types.
- Street trees and neighbourhood wiring context use the same OpenStreetMap extract. Pole placement and species assignments are simulated. The game reserves the mapped street and its sidewalk before placing buildings, trunks, posts or stands. Bridge elevations and underpass grades are estimates.
- Ground colour contains modified Copernicus Sentinel data 2024. Two Sentinel-2 L2A scenes from March 4 cover Querétaro at 10 m per pixel. The small texture is resampled to 40 m. The road layer combines the local satellite brightness with asphalt grain and mapped lanes.
- Sidewalks use the two-metre [Concrete Floor 01](https://polyhaven.com/a/concrete_floor_01) scan by Rob Tuytel. The sky uses [Rustig Koppie (Pure Sky)](https://polyhaven.com/a/rustig_koppie_puresky) by Greg Zaal and Jarod Guest. Both are CC0. The sky photograph illustrates the weather, and the hills follow the local elevation model.
- The first-person ORA interior is an original Blender reconstruction from [GWM México references](https://www.gwm-mx.com/es/models/ora-03-back), with the [CC0 Leather White scan](https://polyhaven.com/a/leather_white) and a two-tone wheel based on the supplied interior photograph. The driver grips use a posed [WebXR hand mesh](https://github.com/immersive-web/webxr-input-profiles/tree/c5356912d0/packages/assets/profiles/generic-hand). Its [license](assets/models/hand-model-LICENSE.txt) accompanies the GLB. The skin atlas incorporates the [CC0 Humans Hand photograph by Jkkklll m](https://commons.wikimedia.org/wiki/File:Humans_Hand.jpg). The cluster and radio share live driving data and audio controls with chase view. Use the corner-bracket button to switch between full and windowed views during a shift.
- Six generated architectural elevations supply representative local residential, historic, office, industrial, commercial and exposed-brick finishes. Their material maps control surface relief, roughness and lit windows.
- Pavement detail uses the 4 m [Asphalt 04](https://polyhaven.com/a/asphalt_04) photograph by Sergej Majboroda, processed by Jenelle van Heerden (CC0).
- Building heights: derived by UBR Action from INEGI's 5 m digital surface and terrain models. Uncovered or insufficiently sampled footprints retain their Overture height or deterministic estimate.
- The ORA 03 and 44 traffic appearances include UTEP, San José Transportes, QroBús, the Cadereyta regional service, highway freight and a LaTira QRO S.A. patrol sedan. Seventy pedestrian appearances use fifteen animated Meshy rigs. Ten of the characters have five outfits each, selectable in the catalog and worn on the streets. Two taco stalls can appear beside city streets. Model provenance is in `assets/models/README.md`.
- Character art: AI-generated, owned by the author.
- Music: the ten in-game radio tracks are packaged locally.
