# UBR Action 3D models

The standalone build ships the GLBs in this directory. The portfolio archive excludes this directory. Coordinates are metres, with +X forward, +Y up and the origin on the ground.

## ORA 03 taxi

`ora03.glb` is a game interpretation of the GWM ORA 03, generated from text for this project. The body is scaled to 4.235 m by 1.825 m, with a nominal roof height of 1.603 m before the taxi sign. [GWM México specifications, p. 7](https://www.gwm-mx.com/content/dam/gwm/pages/mx/es/pdf/fichas/gwm-ora03-ficha-tecnica-2026.pdf)

| Stage | Model | Task ID | Credits |
| --- | --- | --- | ---: |
| Geometry | Meshy T2, target 15,000 triangles | `01a24a81-9531-72fb-8a95-51325851c25e` | 5 |
| Texture | Meshy 7, 2K PBR | `01a24a81-ca90-734c-87b3-ee789df7fc39` | 10 |

Geometry prompt:

> One game-ready Mexican taxi based on a GWM ORA 03 Good Cat, five-door compact electric retro hatchback, accurate 4.235 m long 1.825 m wide 1.603 m high. Upright oval headlamps on raised fenders, short closed rounded nose, contrasting dark roof, small illuminated TAXI roof sign, thin full-width tail lamp high below rear glass. Four individual round wheels with realistic tires, isolated wheel assemblies around wheel hubs, straight wheels, visible panel gaps. Body faces +X, Y up, symmetrical wheelbase 2.65 m, centred on ground. Cream body with turquoise accents. Single vehicle alone, no people, road, ground plane or scenery.

Texture prompt:

> Cream pearl paint, turquoise taxi accents, dark glass roof, black rubber tires, silver rims and oval clear LED headlamps. TAXI roof sign.

Meshy produced 14,092 triangles. The delivered mesh has 15,244 after fitting rolled metal rim trim. The four wheel nodes are named `wheel_FL`, `wheel_FR`, `wheel_RL` and `wheel_RR`, with local pivots on their axles. The headlamps, taillamps and taxi sign have separate emissive materials. The embedded 2K maps are JPEG-compressed. The game keeps its procedural taxi visible until the GLB has loaded.

Created through the owner's Meshy account with text-only inputs. Meshy's paid-plan terms assign privately generated assets to the subscriber. GWM and ORA identify the vehicle represented. [Meshy asset ownership](https://help.meshy.ai/en/articles/10137554-what-is-the-ownership-of-the-generated-models)
