# UBR Action 3D models

The standalone build ships the GLBs in this directory. The portfolio archive excludes it. Coordinates are metres, with +X forward, +Y up and the origin at the centre of the footprint on the ground.

## 2024 GWM ORA 03

The player drives a five-door ORA 03 in Snow White with a Midnight Black roof, black mirrors and silver wheels with red inserts. The owner supplied a front three-quarter photograph. The period Mexican brochure lists this colour combination under Luxury. The exact equipment of the photographed car is unverified. The game model is scaled to 4.235 m long and 1.603 m tall, with a 1.825 m body width excluding mirrors and a nominal 2.65 m wheelbase. The procedural player car uses the same colours while the GLB loads and in the lightweight modes. [GWM México brochure, dimensions and colours](https://www.gwm-mx.com/content/dam/gwm/pages/language-masters/es/owner/support/warranty-guide/oratecnica.pdf)

Meshy generated the geometry and texture from the owner's photograph. The front and rear axles were separated for steering and rotation. The rear quarters, light bar at the base of the rear window, bumper reflectors and spaced ORA lettering were adapted to the original hatch. The rear was reconstructed using launch photography for visual reference. None of the press images are embedded in the GLB. [Mexican launch photography](https://www.eleconomista.com.mx/autos/GWM-lanza-su-primer-electrico-en-Mexico-20231001-0014.html)

| Asset | Meshy task | Task ID | Credits |
| --- | --- | --- | ---: |
| Current photo-based ORA 03 | Image to 3D, T2.5 geometry, target 23,000 triangles, Meshy 7 PBR texturing | 01a24ac8-0b57-77d2-b070-e41fa22ee743 | 15 |
| Superseded taxi concept | Text to 3D, T2 geometry | 01a24a81-9531-72fb-8a95-51325851c25e | 5 |
| Superseded taxi concept | Meshy 7 PBR texture | 01a24a81-ca90-734c-87b3-ee789df7fc39 | 10 |

The current task used the supplied image with this texture prompt:

> One factory 2024 GWM ORA 03 Good Cat in Snow White with glossy Midnight Black roof, dark window frames, black mirrors, white door handles. Left and right symmetrical. Red inset accents in silver five-element wheels. Large oval projector headlights with white LED rings and black surrounds. White rounded smooth hatch with rear light bar at lower edge of dark rear window, discrete red bumper reflectors, clean plain white doors. Stock street car exactly as pictured, no roof sign or taxi decals, no turquoise, no ground or background.

The delivered GLB contains 23,575 triangles, embedded 2K PBR maps, headlamp and taillamp materials, and named wheel pivots `wheel_FL`, `wheel_FR`, `wheel_RL` and `wheel_RR`. Model credits across both iterations total 30. Generated through the owner's Meshy account. Meshy's paid-plan ownership terms govern generated assets. GWM and ORA identify the vehicle represented. [Meshy asset ownership](https://help.meshy.ai/en/articles/10137554-what-is-the-ownership-of-the-generated-models)
