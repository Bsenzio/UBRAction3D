# UBR Action 3D

A ride-hailing driving game on the **real map of Querétaro, Mexico**, in full 3D (Three.js).
Go online, accept rides, pick riders up, follow the GPS, earn $750 MXN in a 4-hour shift and mind the
traffic rules, the pedestrians and the battery of your GWM ORA 03.

**Play:** https://bsenzio.github.io/UBRAction3D/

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
- Building heights: derived by UBR Action from INEGI's 5 m digital surface and terrain models. Uncovered or insufficiently sampled footprints retain their Overture height or deterministic estimate.
- ORA 03 taxi model created with Meshy. Model provenance and production notes are in `assets/models/README.md`.
- Character art: AI-generated, owned by the author.
- Music: streamed from the portfolio site.
