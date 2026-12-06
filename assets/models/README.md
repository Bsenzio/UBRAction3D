# UBR Action 3D models

The standalone build ships the GLBs in this directory. The portfolio archive excludes it. Coordinates are metres, with +X forward, +Y up and the origin at the centre of the footprint on the ground.

## 2024 GWM ORA 03

The player drives a five-door ORA 03 in Snow White with a Midnight Black roof, black mirrors and silver wheels with red inserts. The owner supplied a front three-quarter photograph. The period Mexican brochure lists this colour combination under Luxury. The exact equipment of the photographed car is unverified. The game model is scaled to 4.235 m long and 1.603 m tall, with a 1.825 m body width excluding mirrors and a nominal 2.65 m wheelbase. The procedural player car uses the same colours while the GLB loads and in the lightweight modes. [GWM México brochure, dimensions and colours](https://www.gwm-mx.com/content/dam/gwm/pages/language-masters/es/owner/support/warranty-guide/oratecnica.pdf)

Meshy generated the geometry and texture from the owner's photograph. The front and rear axles were separated for steering and rotation. The rear quarters, light bar at the base of the rear window, bumper reflectors and hatch were adapted to the original hatch. The first rear reconstruction used launch photography. The current rear follows the owner’s second reference. It includes the tinted rear glass with heater lines, split spoiler lights, spaced GWM letters, the ORA 03 GT badge, a shaped charcoal valance, four red fins, and the project’s UBR Action logo on the rear plate. The black roof and the original front lamp mesh come from the first reference. None of the press images are embedded in the GLB. [Mexican launch photography](https://www.eleconomista.com.mx/autos/GWM-lanza-su-primer-electrico-en-Mexico-20231001-0014.html)

| Asset | Meshy task | Task ID | Credits |
| --- | --- | --- | ---: |
| Current photo-based ORA 03 | Image to 3D, T2.5 geometry, target 23,000 triangles, Meshy 7 PBR texturing | 01a24ac8-0b57-77d2-b070-e41fa22ee743 | 15 |
| Superseded taxi concept | Text to 3D, T2 geometry | 01a24a81-9531-72fb-8a95-51325851c25e | 5 |
| Superseded taxi concept | Meshy 7 PBR texture | 01a24a81-ca90-734c-87b3-ee789df7fc39 | 10 |

The current task used the supplied image with this texture prompt:

> One factory 2024 GWM ORA 03 Good Cat in Snow White with glossy Midnight Black roof, dark window frames, black mirrors, white door handles. Left and right symmetrical. Red inset accents in silver five-element wheels. Large oval projector headlights with white LED rings and black surrounds. White rounded smooth hatch with rear light bar at lower edge of dark rear window, discrete red bumper reflectors, clean plain white doors. Stock street car exactly as pictured, no roof sign or taxi decals, no turquoise, no ground or background.

The delivered GLB contains 24,963 triangles, embedded 2K PBR maps, separate headlamp, taillamp and reversing-lamp materials, and named wheel pivots `wheel_FL`, `wheel_FR`, `wheel_RL` and `wheel_RR`. Model credits across both iterations total 30. Generated through the owner's Meshy account. Meshy's paid-plan ownership terms govern generated assets. GWM and ORA identify the vehicle represented. [Meshy asset ownership](https://help.meshy.ai/en/articles/10137554-what-is-the-ownership-of-the-generated-models)

## Traffic and pedestrians

Nine vehicles and three pedestrian bases were created with Meshy T2.5 geometry and Meshy 7 PBR texturing. Vehicle geometry and texture cost 15 credits per model. Each pedestrian also used a rig check, a biped rig with a walk cycle, and an idle animation, for 24 credits per base. This batch used 207 credits. The first batch shared three rigs across eight civilian and two police appearances, using seven additional local clothing textures and changes in height and build.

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

## Expanded Querétaro catalog

This batch added ten traffic vehicles and ten pedestrian appearances. Meshy generated ten T2.5 vehicle meshes and two biped bases with Meshy 7 PBR textures. The ten vehicles used 150 credits. The two rigged and animated bodies used 48 credits. Total for this batch was 198 credits. The two street stalls, patrol lettering, QroBus side graphics, ORA rear fittings, plate and eight clothing variants were authored locally.

The QroBus is an artistic representation of a 12 m rigid bus. The livery references the AMEQ route guide. The flatbed, tanker, refrigerated box, dump body and stake bed distinguish the freight vehicles. Tractor-trailers spawn and take turns on truck corridors. Taco stands represent plausible curbside vendors. Their positions are generated from road clearances, building footprints and other street furniture. [AMEQ guide](https://www.iqt.gob.mx/wp-content/uploads/2024/01/RUTERO-GUIA-QROBUS.pdf)

The food stalls include a striped canopy, counter, stools, salsa bowls, warming tortillas and individual signs. Al pastor includes a vertical spit and pineapple. Guisado includes three clay cooking pots. The fictional lettering on both sides of the patrol sedan reads **LaTira QRO S.A.** The rear plate uses the portfolio’s transparent UBR Action wordmark, embedded in the ORA GLB.

This catalog expansion brought the standalone game to 42 entries, viewable from any angle. The ten new appearances are a taco cook, baker, barista, mechanic, gardener, courier, nurse, teacher, construction worker and university student. They use the named base rigs plus individual wardrobe textures and body proportions.

| Asset | Prompt description | Geometry task | Texture task |
| --- | --- | --- | --- |
| `ped_cook` | Middle-aged Mexican male taquero in Queretaro with a stocky build, short black moustache, white paper cook cap, short sleeve off-white uniform shirt, burgundy apron ending above knees, dark pants and black shoes, standing empty handed. | `01a24b08-f549-73d4-a33e-7f7ef916ab5a` | `01a24b09-c121-768b-8714-47bdf0e5f350` |
| `ped_worker` | Mexican adult woman in Queretaro, strong build, brown skin and black braided hair, green short-sleeved work polo shirt, worn blue straight denim jeans, closed work boots. Full body and separate limbs. | `01a24b08-f45f-76c6-b308-716ccebd1ca0` | `01a24b09-a889-773c-ac3f-4a100fc9a0a4` |
| `veh_hatch` | Small Mexican city hatchback like a 2019 Nissan March, bright turquoise five-door round silhouette, stubby hood, short overhangs, intact stock glass and silver wheels. | `01a24b08-f5fb-73c0-ba96-efaee3e7b8bb` | `01a24b09-79cc-7199-9904-fb7d59e10dc4` |
| `veh_vocho` | Classic Mexican Volkswagen Beetle sedan Vocho, cream color, unmistakable arched roof and separate curved fenders, circular headlamps, narrow chrome bumpers and wheels. | `01a24b0a-46ff-7071-9755-5884ea22272d` | `01a24b0a-b4e9-7542-a836-3da980e13ee2` |
| `veh_suv` | Late-model burgundy Mexican compact crossover SUV, raised ride height, roof rails, angular lights, five doors, road tires. | `01a24b0b-8edb-77d0-87b9-84b3a3ddd146` | `01a24b0c-1519-71bb-aab7-db534146b7a5` |
| `veh_estacas` | Mexican Nissan NP300 single-cab light cargo truck with a red cab and a tall open wooden slatted stake bed, rear dual tires and white steel rims. | `01a24b0b-cd7c-776f-bac4-953c59022b90` | `01a24b0c-810f-7195-b594-d3f046ba1786` |
| `veh_taxi` | Mexican Queretaro conventional yellow city taxi sedan with four doors, small plain black and white roof taxi sign, black grille, black steel wheels. Fully yellow body. | `01a24b0b-d2ff-769d-b8ec-5f3e885d4928` | `01a24b0c-8a3a-7029-8043-00b7150491e6` |
| `veh_qrobus` | Modern Queretaro city transit bus like a Mercedes Benz low-floor 12 metre two axle Qrobus. Blue roof, black glazed window band, cream lower sides with sweeping turquoise green pink and blue ribbons. City transit doors, single rigid bus, unlettered flanks, front electronic destination display. | `01a24b0c-de30-73ce-83cf-e2379ca521b6` | `01a24b0e-03eb-77ea-b1a8-922d86314aa6` |
| `veh_tanker` | Mexican highway tanker semi truck, coupled red conventional long-nose tractor and polished cylindrical silver tank trailer, top rail, side ladder, five axles, red and white reflective strips. | `01a24b0d-7b98-70be-9810-a58191a10d65` | `01a24b0e-64ec-7791-a0e5-3c034b2cbf7f` |
| `veh_flatbed` | Mexican long haul conventional blue tractor and coupled low flatbed semi-trailer loaded with secured steel pipes, open stakes, visible tie-down straps, five axles. | `01a24b0d-8c33-7799-873e-76bbbb364d59` | `01a24b0e-5860-714e-831a-1ad6d5ecb4de` |
| `veh_tipper` | Mexican three-axle rigid construction dump truck, orange conventional cab, black and ochre steel tipper box with prominent diagonal side ribs, tandem rear axle, box lowered. | `01a24b0f-18e1-755b-829f-3b2cdcae5990` | `01a24b0f-87c4-7569-9e89-be76efba5ba6` |
| `veh_reefer` | Mexican white refrigerated freight truck, cab-over front, rigid two-axle chassis, tall ivory insulated box, prominent refrigeration unit above cab, red reflective strips. | `01a24b0f-5cc7-7488-ab81-c99198df1b9f` | `01a24b0f-b197-745f-8a94-d9325da0fc1b` |

| Character | Rig check | Rig and walk | Idle animation |
| --- | --- | --- | --- |
| `ped_worker` | `01a24b0a-8fbb-7464-ac6f-6210233a181f` | `01a24b0a-a9c5-7119-8699-5dd0a359866e` | `01a24b0b-4a03-70e0-84b7-244f73047241` |
| `ped_cook` | `01a24b0a-8d87-757f-8786-fb22575af771` | `01a24b0a-a7d0-750d-a441-690656b3a88b` | `01a24b0b-3664-723d-a9d7-b58720390ad3` |

## Ten additional characters, five outfits each

These ten new Meshy bodies bring the street and catalog to 70 pedestrian appearances on 15 rigs. Each new character has its own face, silhouette, height and wardrobe. The original texture is embedded in the GLB. Stripes, checks, two-tone panels and herringbone each have their own 512 px WebP albedo, painted from the original UV layout using garment colours, surface coordinates and skinning weights. Normal and metallic/roughness maps, skeleton and walk/idle clips are shared across the five appearances. The forty extra wardrobe textures were made locally.

Each base used Meshy T2.5 geometry with a 4,600-triangle target, Meshy 7 PBR texturing, a biped rig check, rigging with a walk cycle and an idle animation. Cost was 24 credits per new character, 240 credits in total. The subject descriptions below were combined with a neutral T-pose, separated legs, empty hands, realistic materials and natural lighting.

| Base | Height | Subject description | Geometry task | Texture task |
| --- | ---: | --- | --- | --- |
| `ped_ceramist` | 1.56 m | Ceramicist from contemporary Queretaro Mexico. Short middle-aged Mexican woman with a sturdy build, warm brown complexion, short curly dark hair, long sleeve sage cotton shirt with sleeves down to wrists and a dark waist apron over full-length ochre work trousers, closed clay-dusted brown work shoes. Handcrafted fabric seams and believable folds. | `01a24b24-2e7f-7618-98ed-4c74c5f068f1` | `01a24b24-cca8-707d-8134-9bcfa9b99f21` |
| `ped_architect` | 1.85 m | Mexican male architect, early forties, tall lean build, olive complexion, short swept-back black hair, round eyeglasses. Pale blue long sleeved oxford shirt over dark slate chinos, tucked hem, thin dark belt, leather shoes. Contemporary professional in Queretaro. | `01a24b24-2dbf-71f7-81c9-01006c20c0b6` | `01a24b24-e519-7324-8244-c1f2bc2ffe83` |
| `ped_photographer` | 1.69 m | Mexican woman documentary photographer living in Queretaro, young adult with athletic build, deep brown skin, dark curly hair in a compact high bun. Rust canvas photographers vest with pockets layered over an off-white long sleeved top, straight dark olive trousers and tan hiking boots. Empty hands, no camera or bag. | `01a24b24-2d68-72b0-bab8-ac9e39e34037` | `01a24b24-fdb6-74e5-af11-6b26b0b463c0` |
| `ped_bookseller` | 1.68 m | Mexican bookseller in Queretaro, older stocky man with silver wavy hair, neat short grey beard, reading glasses. Dark wine knitted cardigan over a cotton collared shirt, charcoal pleated full-length trousers, black loafers. Relaxed humane face. | `01a24b27-0317-7335-be32-4ea5445825f0` | `01a24b27-a3ae-70d4-bcff-a3daaf7cc509` |
| `ped_dancer` | 1.75 m | Mexican adult woman dance instructor in Queretaro, tall and slender, light brown skin, dark straight bob haircut. Plum full-length sleeve fitted zip jacket, graphite full-length joggers with cuffed ankles, low trainers. Contemporary rehearsal clothing. | `01a24b27-19b9-70f4-9028-0df926123ebc` | `01a24b27-ba72-7515-b63e-9e33e02d174d` |
| `ped_busdriver` | 1.72 m | Mexican intercity bus driver walking on a break in Queretaro, hefty adult man with short black hair and a moustache. Light grey long sleeved uniform shirt with shoulder epaulettes and two pockets, navy straight trousers, belt and black shoes. No logos, no hat. | `01a24b27-235e-7055-94ad-9ad7f6e0d4f1` | `01a24b27-bf75-7192-a96c-c1f2560786b3` |
| `ped_florist` | 1.60 m | Older Mexican woman florist from Queretaro, full figure, medium brown skin, grey-streaked dark hair arranged in a low bun. Cobalt long sleeved blouse, sand coloured long canvas apron tied at waist over ankle-length brown trousers, practical closed shoes. No flowers in hands. | `01a24b29-158d-7482-af8b-1050b55c695e` | `01a24b29-9c96-74b7-9181-297d1b613c87` |
| `ped_electrician` | 1.78 m | Mexican electrician in Queretaro, wiry adult man with brown complexion, dark trimmed goatee, short black hair below a yellow safety helmet. Navy long sleeve work jacket, faded blue cargo trousers with knee patches, dark lace up work boots. Empty hands and no tools. | `01a24b29-498f-75a9-a224-d2b45a561d43` | `01a24b29-eca4-779e-b26c-b9e64690e8e2` |
| `ped_violinist` | 1.66 m | Young adult Mexican woman violinist on the way to rehearsal in Queretaro. Medium build, brown skin, long black hair tied in a low ponytail. Bottle-green soft blazer over neutral white blouse, long black tailored trousers, flat brown shoes. Empty hands, no instrument. | `01a24b29-4b7d-761f-a9af-1c0792c4f550` | `01a24b29-ecf0-70b9-afa1-a8a52eb0c3a8` |
| `ped_runner` | 1.73 m | Mexican recreational runner from Queretaro, young adult man with athletic compact build, tan brown skin, short curly hair and plain light running headband. Teal long sleeve athletic jersey with raglan seams, charcoal full length training tights with a loose shorts layer, white running shoes. | `01a24b2b-0915-7710-a916-503361912351` | `01a24b2c-4379-75f5-ad6d-9ff782f59f62` |

| Base | Rig check | Rig and walk | Idle animation |
| --- | --- | --- | --- |
| `ped_ceramist` | `01a24b26-3121-74d3-903b-87580e10e1ea` | `01a24b26-4bfc-732e-a4a1-4f237104ba8f` | `01a24b26-d094-7444-81cb-2d6e76f2ebaf` |
| `ped_architect` | `01a24b26-4063-7181-83e1-1848afc580b8` | `01a24b26-737d-7072-9858-d18762072aca` | `01a24b26-eeeb-73d0-9daa-9dfe87a30f33` |
| `ped_photographer` | `01a24b26-58cd-703d-8947-5612cabdebcc` | `01a24b26-733c-7757-9de5-5eddcca4f1c8` | `01a24b26-ed3d-778e-8410-ceba5d6f66f4` |
| `ped_bookseller` | `01a24b28-3e71-7689-a7b4-2867d5ada4d2` | `01a24b28-5a9a-70fa-968a-fb4c053cabaf` | `01a24b28-c704-7791-8259-1bff9ec77b2e` |
| `ped_dancer` | `01a24b28-63ff-722f-850e-b39cd9cd8ca0` | `01a24b28-7f0e-758c-9d78-bfec5028a72e` | `01a24b29-0a03-71e4-b28b-3b9df8c37dbf` |
| `ped_busdriver` | `01a24b28-63ca-7421-8030-cd909af78b24` | `01a24b28-7ed8-7411-98e7-f9d4596f157c` | `01a24b29-0372-7009-83f1-6bdb3cca8be8` |
| `ped_florist` | `01a24b2a-5831-712a-9924-a8990cd7cb78` | `01a24b2a-7417-744a-8d95-1c49e9aa258c` | `01a24b2a-d940-7608-b576-5b8c89444100` |
| `ped_electrician` | `01a24b2a-8d46-7058-9fcb-161fd5fc23bb` | `01a24b2a-a89d-75f0-8887-7b5daba3852a` | `01a24b2b-332c-71cd-9127-6aabbd59333b` |
| `ped_violinist` | `01a24b2a-8b1d-709d-9774-ad2a89892b4c` | `01a24b2a-a711-7412-9fc0-ee390db9fdf0` | `01a24b2b-2dc2-715f-8406-426c5844fa37` |
| `ped_runner` | `01a24b2d-5293-75b7-b272-bf92d85fa060` | `01a24b2d-77c1-7612-8091-5115c461c7c8` | `01a24b2d-e567-75ba-bcdc-4f443174f657` |

## Additional Querétaro traffic and operator paint schemes

Twenty Meshy T2.5 meshes with Meshy 7 PBR textures, at 15 credits each (300 total). Wheels use local pivots and vehicles are scaled in metres. The UTEP yellow bus, blue UAQ1 QroBús, San José Transportes personnel van and green/white Cadereyta 337 use the owner’s four photographs as visual references. Paint schemes and decals were authored locally. The extra five catalog entries reuse the corresponding bus or van geometry. Fleet numbers 322, 4261 and 341 are illustrative.

| Model | Mesh task | Texture task |
| --- | --- | --- |
| `veh_sanjose` | `01a24b3d-6a9a-7657-a85b-9f00db67de2e` | `01a24b3d-c2f4-76ad-b152-46494d4577c8` |
| `veh_utep` | `01a24b3d-6ae9-7050-8f77-63c7395d9254` | `01a24b3d-c2da-7647-a264-3ffe5e2bcfde` |
| `veh_micro` | `01a24b3d-7025-75d5-9dd0-073e49933b52` | `01a24b3d-cb61-72e7-896e-0a94ea238024` |
| `veh_notchback` | `01a24b3e-d57f-77f9-aa29-60ad55ccdb9f` | `01a24b3f-2ddf-74ca-ac7a-7a17eb5f88a9` |
| `veh_fastback` | `01a24b3e-cc1a-719f-8d32-f2511f3d251e` | `01a24b3f-dc29-70fe-aa4e-8fd52aac7801` |
| `veh_wagon` | `01a24b3e-e268-7705-944b-b82d4a7dc1cc` | `01a24b3f-3e0e-7529-978a-97f0959ab943` |
| `veh_coupe` | `01a24b3f-f543-7000-bdf2-ac48fc9daf2d` | `01a24b40-47f7-7131-84b2-ad13a7c8e12f` |
| `veh_clasico` | `01a24b3f-f561-75c8-9f35-2d12f8e1c572` | `01a24b40-4ab2-743c-94ad-325f2284b727` |
| `veh_crossover` | `01a24b40-8668-7540-a324-05be9d997794` | `01a24b40-e18f-75fb-9957-d0958a4e187f` |
| `veh_monovolumen` | `01a24b40-f15d-736a-834a-ed1587df7ff6` | `01a24b41-56b3-702e-9d3f-9df967bafae3` |
| `veh_suvlarga` | `01a24b41-0f7d-7202-a6dc-a32a0265ce52` | `01a24b41-74fc-77ae-918a-59b389f15165` |
| `veh_reparto` | `01a24b41-a52b-7170-a60e-4043ff883138` | `01a24b41-fc8b-7451-9924-f07d6efdd8bf` |
| `veh_panelalto` | `01a24b42-9352-77cc-b8e5-691f49b893f8` | `01a24b42-eaec-76d4-b16e-e00e2bcb9366` |
| `veh_pasajera` | `01a24b42-afe2-77ca-8fa1-ca026df88e62` | `01a24b43-091c-7266-875d-6ec5a758f8be` |
| `veh_troca90` | `01a24b42-d45e-730f-af9a-68a8e9315c24` | `01a24b43-39f0-769a-af7d-ec43d23222a3` |
| `veh_cuatror` | `01a24b43-ebcd-70d2-85a4-e260bfe344b2` | `01a24b44-3fa1-73bb-abd2-86e762179a22` |
| `veh_dually` | `01a24b43-e050-7069-a1c9-c995532712ca` | `01a24b44-3b99-77e5-b0d0-c96b650f16aa` |
| `veh_pickupmini` | `01a24b44-0862-7387-a9c1-137f671a83b8` | `01a24b44-67fc-72a0-9726-611e4bed83d1` |
| `veh_cajaseca` | `01a24b45-1b4c-7076-a6bb-63c375e7c89c` | `01a24b45-71cb-7763-befa-cc9b992bd730` |
| `veh_redilas` | `01a24b45-42e1-7520-a6c4-310db73ca14d` | `01a24b46-50b3-7796-ae20-d960f3f3e148` |

## Playable UBR Action driver

`ubr_driver.glb` uses the owner's original `assets/glb/blogs_avatar.glb` mesh and texture, with a fitted patch made from `assets/images/ubr-action-logo.png`, a skeleton and idle/walk animations. The generation source is `tools/ubr3d/rig_driver.py`.
