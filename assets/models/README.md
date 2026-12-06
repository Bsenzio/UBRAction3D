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

The delivered GLB contains 23,623 triangles, embedded 2K PBR maps, separate headlamp, taillamp and reversing-lamp materials, and named wheel pivots `wheel_FL`, `wheel_FR`, `wheel_RL` and `wheel_RR`. Model credits across both iterations total 30. Generated through the owner's Meshy account. Meshy's paid-plan ownership terms govern generated assets. GWM and ORA identify the vehicle represented. [Meshy asset ownership](https://help.meshy.ai/en/articles/10137554-what-is-the-ownership-of-the-generated-models)

## Traffic and pedestrians

Nine vehicles and three pedestrian bases were created with Meshy T2.5 geometry and Meshy 7 PBR texturing. Vehicle geometry and texture cost 15 credits per model. Each pedestrian also used a rig check, a biped rig with a walk cycle, and an idle animation, for 24 credits per base. This batch used 207 credits. The game shares three rigs across eight civilian and two police appearances, using seven additional local clothing textures and changes in height and build.

The geometry prompt for each model starts with the description in the table. Vehicles use straight wheels, symmetric axles, grounded proportions and an isolated body. People use a full-body T-pose with separated legs, neutral lighting and no props. The texture prompt repeats the description and requests realistic materials, natural lighting and subtle wear.

| Asset | Description | Geometry task | Texture task |
| --- | --- | --- | --- |
| `ped_woman` | Mexican adult woman living in Queretaro, medium height, fuller figure, warm medium brown skin, dark shoulder-length hair tied back. Everyday teal cotton blouse, dark straight jeans and closed white sneakers. | `01a24af1-1fbd-723e-b6a1-349156518e39` | `01a24af2-c230-73d0-af37-1329fd55dd4e` |
| `ped_man` | Young Mexican adult man in Queretaro, slim build, tan complexion, short wavy dark hair. Muted blue button-down shirt over a light undershirt, charcoal trousers, brown sneakers. | `01a24af1-216c-745d-9a72-873ee1cc11b2` | `01a24af2-05fa-730e-8d37-104519c5f648` |
| `ped_officer` | Mexican woman municipal traffic officer in Queretaro, athletic broad-shouldered build, medium brown skin, dark hair under navy peaked cap. Navy uniform shirt and navy trousers, silver blank badge, utility belt and black shoes. No weapons. | `01a24af1-20cf-72dd-baa3-19a7609e495b` | `01a24af2-03b2-7602-b14e-e8032d0fce93` |
| `veh_police` | Modern Mexican municipal patrol four-door sedan, deep navy and white doors, simple POLICIA lettering, low flat red and blue light bar mounted on the roof. | `01a24af4-c13d-7286-b0c3-518f299cba30` | `01a24af5-1ca4-7172-978e-a0c4fa63e869` |
| `veh_sedan_a` | Compact four-door everyday Mexican silver subcompact sedan like a Nissan Versa, modern angled headlights, narrow grille, realistic clear windows, black rubber tires and silver alloy wheels. | `01a24af4-f798-7782-9cd6-7a3d37ac5ef1` | `01a24af5-6491-779f-ac8a-360ca3d81a5f` |
| `veh_sedan_b` | Midsize four-door Mexican pearl grey sedan like a Chevrolet Aveo, distinct chrome grille, angular headlamps, dark glass, realistic tires and rims. | `01a24af5-0623-7140-af12-87d1ab015947` | `01a24af5-58c5-74d9-8897-20e7a870e3b8` |
| `veh_pickup` | Mexican work pickup like a double-cab Nissan NP300, factory silver paint, open empty cargo bed, realistic rubber wheels and clear lamps. | `01a24af5-ca1b-7253-8597-79666443ad11` | `01a24af6-3b5f-73b3-ad90-68e83db827f2` |
| `veh_combi` | Mexican passenger combi minibus, white long-wheelbase high-roof passenger van with sliding side door, rows of side windows, black rubber wheels. | `01a24af6-4650-7394-bf03-7cf5b65a6935` | `01a24af6-9aa8-7690-8d16-e39498a8fdf6` |
| `veh_bus` | Contemporary urban transit bus in Queretaro Mexico, green and white two-axle low-floor city bus, large windshield, ticket entry at front, window row, destination board. Exactly one bus. | `01a24af6-64ae-72c3-9690-3a7a7268f278` | `01a24af6-b8b5-7215-b818-256e53e41e19` |
| `veh_cargo` | Two axle rigid commercial box truck in Mexico, white cab-over engine, silver corrugated closed rectangular delivery box, side mirrors, black tires, red rear tail lights. | `01a24af6-f366-77c5-b351-5d494d4bccd5` | `01a24af7-626c-7365-b4c8-6eaacc5f3ac8` |
| `veh_trailer` | Complete Mexican 5-axle tractor-trailer articulated semi truck: blue day cab tractor, fifth wheel and a single long silver box trailer coupled in a straight line. All wheels touching ground. | `01a24af7-8e4b-73c8-8212-116de6dbcee9` | `01a24af7-e348-7507-85b3-660e914026ed` |
| `veh_moto` | Mexican urban commuter motorcycle with a single seated helmeted rider wearing jeans and a navy jacket, front wheel straight, black seat, grey street bike, both tires on the ground. | `01a24af7-a158-759b-ab8a-baaeb3e7bf14` | `01a24af8-0aee-7438-aba8-9349b4b1a067` |

| Character | Rig check | Rig and walk | Idle animation |
| --- | --- | --- | --- |
| `ped_woman` | `01a24af3-b89b-71c7-9c3a-6003b75c3163` | `01a24af3-eae7-7658-befd-d3cb6164c2d1` | `01a24af4-9201-7094-a4ba-82dba49a02d6` |
| `ped_man` | `01a24af3-8c02-77ba-af39-c997c54a2ad6` | `01a24af3-a83e-74f6-96a6-7b18020ba4e3` | `01a24af4-59aa-74f4-8cb2-d8690aeeeb44` |
| `ped_officer` | `01a24af3-a61a-7669-91ec-2b9ba52616c2` | `01a24af3-d8b5-706c-a2b1-3586a97ecd8c` | `01a24af4-9c9f-75ab-b213-ef91b3f98e74` |
