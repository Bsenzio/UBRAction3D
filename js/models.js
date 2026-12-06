// Only the standalone page loads this file. The build lists the GLBs actually packaged.
window.UBR_WARDROBE = {
    characters: {
        ceramist: 'Ceramista|Ceramicist|陶芸家',
        architect: 'Arquitecto|Architect|建築士',
        photographer: 'Fotógrafa|Photographer|写真家',
        bookseller: 'Librero|Bookseller|書店員',
        dancer: 'Instructora de danza|Dance instructor|ダンス講師',
        busdriver: 'Chofer de autobús|Bus driver|バス運転手',
        florist: 'Florista|Florist|花屋',
        electrician: 'Electricista|Electrician|電気工事士',
        violinist: 'Violinista|Violinist|バイオリニスト',
        runner: 'Corredor|Runner|ランナー',
    },
    styles: {
        original: 'Original|Original|オリジナル',
        stripes: 'Rayas|Stripes|ストライプ',
        check: 'Cuadros|Checks|チェック',
        panels: 'Bicolor|Two-tone|ツートーン',
        twill: 'Espiga|Herringbone|ヘリンボーン',
    },
    key(character, style) {
        return style === 'original' ? character : character + '_' + style;
    },
};
window.UBR_ROAD_FLEET = [
    ['micro', 'car', 3.5, 1.6, 'Microauto urbano|City microcar|シティカー'],
    ['notchback', 'car', 4.4, 1.69, 'Sedán noventero|1990s sedan|90年代セダン'],
    ['fastback', 'car', 4.65, 1.84, 'Fastback'],
    ['wagon', 'car', 4.55, 1.77, 'Vagoneta familiar|Station wagon|ステーションワゴン'],
    ['coupe', 'car', 4.25, 1.78, 'Cupé deportivo|Sports coupe|スポーツクーペ'],
    ['clasico', 'car', 4.68, 1.79, 'Sedán clásico|Classic sedan|クラシックセダン'],
    ['crossover', 'car', 4.12, 1.77, 'Crossover compacto|Compact crossover|小型クロスオーバー'],
    ['suvlarga', 'pickup', 5.36, 2.04, 'SUV de tres filas|Three-row SUV|3列SUV'],
    ['monovolumen', 'combi', 4.92, 1.93, 'Miniván familiar|Family minivan|乗用ミニバン'],
    ['reparto', 'combi', 4.36, 1.84, 'Furgoneta de reparto|Delivery van|配送バン'],
    ['panelalto', 'combi', 6.05, 2.04, 'Panel de techo alto|High-roof panel van|ハイルーフバン'],
    ['pasajera', 'combi', 5.48, 1.91, 'Van de pasajeros|Passenger van|乗合バン'],
    ['troca90', 'pickup', 5.05, 1.94, 'Troca noventera|1990s pickup|90年代ピックアップ'],
    ['cuatror', 'pickup', 5.38, 2.0, 'Pickup doble cabina 4×4|Crew cab 4×4|ダブルキャブ4WD'],
    ['dually', 'pickup', 6.2, 2.36, 'Troca doble rodada|Dual-rear-wheel pickup|後輪ダブルピックアップ'],
    ['pickupmini', 'pickup', 4.47, 1.72, 'Pickup compacta|Compact pickup|小型ピックアップ'],
    ['cajaseca', 'cargo', 5.8, 2.06, 'Rabón de caja seca|Short box truck|小型箱トラック'],
    ['redilas', 'cargo', 6.82, 2.31, 'Camión de redilas|Slatted cargo truck|格子荷台トラック'],
    ['sanjose', 'bus', 11.7, 2.5, 'San José Transportes · 322'],
    ['utep', 'bus', 10.2, 2.45, 'UTEP · 4259'],
    ['sanjosevan', 'combi', 5.48, 1.91, 'San José Transportes · van'],
    ['qrouaq', 'bus', 12, 2.55, 'QroBús · UAQ1'],
    ['cadereyta', 'bus', 11.7, 2.5, 'Cadereyta · 337'],
    ['utep4261', 'bus', 10.2, 2.45, 'UTEP · 4261'],
    ['villaprogreso', 'bus', 11.7, 2.5, 'Villa Progreso · 341'],
];
window.createQroModels = function (THREE, loadScript) {
    const files = new Map(Object.entries(window.UBR_MODEL_FILES));
    const cache = new Map();
    const outfits = new Map();
    const people = {
        student: ['ped_man', null, 0.96, 0.95],
        vendor: ['ped_man', 'vendor', 1.13, 0.96],
        elder: ['ped_man', 'elder', 1.02, 0.93],
        driver: ['ped_man', 'driver', 1.18, 1.02],
        neighbour: ['ped_woman', null, 1, 1],
        office: ['ped_woman', 'office', 0.86, 1.06],
        market: ['ped_woman', 'market', 1.08, 0.95],
        commuter: ['ped_woman', 'commuter', 0.93, 1.02],
        officer: ['ped_officer', null, 1, 1],
        traffic_officer: ['ped_man', 'traffic_officer', 1.10, 1.03],
        taquero: ['ped_cook', null, 1, 1],
        baker: ['ped_cook', 'baker', 0.93, 1.05],
        barista: ['ped_cook', 'barista', 0.88, 0.97],
        mechanic: ['ped_worker', null, 1.04, 1.02],
        gardener: ['ped_worker', 'gardener', 1.13, 0.97],
        courier: ['ped_worker', 'courier', 0.91, 1.04],
        nurse: ['ped_woman', 'nurse', 0.98, 1.08],
        teacher: ['ped_woman', 'teacher', 1.07, 1.01],
        builder: ['ped_man', 'builder', 1.17, 1.05],
        graduate: ['ped_man', 'graduate', 0.92, 1.01],
    };
    const wardrobe = window.UBR_WARDROBE;
    const characters = Object.keys(wardrobe.characters);
    const styles = Object.keys(wardrobe.styles);
    const originalCivilians = Object.keys(people).filter((name) => name !== 'officer' && name !== 'traffic_officer');
    const streetPeople = [];
    // Spread silhouettes and outfits across the cycle, including on short trips.
    for (let round = 0; round < styles.length; round++) {
        characters.forEach((character, index) => {
            const style = styles[(round + index) % styles.length];
            const key = wardrobe.key(character, style);
            people[key] = ['ped_' + character, style === 'original' ? null : key, 1, 1];
            streetPeople.push(key);
            if ((round * characters.length + index) % 3 === 0 && originalCivilians.length) {
                streetPeople.push(originalCivilians.shift());
            }
        });
    }
    streetPeople.push(...originalCivilians);
    const base = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/';
    let loader;
    let skeletonUtils;
    function source(name) {
        if (!cache.has(name)) {
            loader ||= loadScript(base + 'loaders/GLTFLoader.js').then(() => new THREE.GLTFLoader());
            cache.set(name, loader.then((reader) => reader.loadAsync('assets/models/' + files.get(name))));
        }
        return cache.get(name);
    }
    function queue(group, name, color) {
        group.userData.pendingModel = { name, color };
    }
    function activate(group) {
        const request = group.userData.pendingModel;
        if (request) {
            delete group.userData.pendingModel;
            attach(group, request.name, request.color);
        }
    }
    async function attach(group, key, color) {
        const person = people[key];
        const name = person ? person[0] : key;
        if (!files.has(name)) return;
        // Snapshot only the original meshes. The taxi's point light stays on its parent.
        const original = group.children.filter((o) => !o.isLight);
        try {
            const gltf = await source(name);
            let outfit;
            if (person) {
                skeletonUtils ||= loadScript(base + 'utils/SkeletonUtils.js');
                await skeletonUtils;
                if (person[1]) {
                    if (!outfits.has(key)) {
                        outfits.set(key, new THREE.TextureLoader().loadAsync('assets/models/' + files.get('look_' + person[1])).then((tex) => {
                            tex.flipY = false;
                            tex.encoding = THREE.sRGBEncoding;
                            return tex;
                        }));
                    }
                    outfit = await outfits.get(key);
                }
            }
            if (!group.parent) return;
            const model = person ? THREE.SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);
            if (person) {
                model.rotation.y = Math.PI / 2;
                model.scale.set(person[2], person[3], person[2]);
            }
            const state = { wheels: [], lamps: {} };
            const materials = new Map();
            function instanceMaterial(m) {
                if (materials.has(m)) return materials.get(m);
                let used = m;
                if (outfit && m.map) {
                    used = m.clone();
                    used.map = outfit;
                } else if (m.name === 'body' && color) {
                    used = m.clone();
                    used.color.set(color);
                } else if (['lightbar_red', 'lightbar_blue', 'taillamps', 'reverselamps'].includes(m.name)) {
                    used = m.clone();
                    state.lamps[m.name] = used;
                }
                materials.set(m, used);
                return used;
            }
            model.traverse((node) => {
                if (/^wheel_(F|R|M\d+)[LRC]$/.test(node.name)) state.wheels.push(node);
                if (node.isMesh) {
                    node.castShadow = node.receiveShadow = true;
                    node.material = Array.isArray(node.material)
                        ? node.material.map(instanceMaterial) : instanceMaterial(node.material);
                }
            });
            if (person && gltf.animations.length) {
                const mixer = new THREE.AnimationMixer(model);
                state.clips = {};
                for (const clip of gltf.animations) state.clips[clip.name.toLowerCase()] = mixer.clipAction(clip);
                state.mixer = mixer;
                group.addEventListener('removed', function release() {
                    group.removeEventListener('removed', release);
                    mixer.stopAllAction();
                    mixer.uncacheRoot(model);
                    model.traverse((node) => { if (node.isSkinnedMesh) node.skeleton.dispose(); });
                });
            }
            group.addEventListener('removed', function releaseMaterials() {
                group.removeEventListener('removed', releaseMaterials);
                materials.forEach((used, original) => { if (used !== original) used.dispose(); });
            });
            original.forEach((o) => group.remove(o));
            group.add(model);
            group.userData.modelState = state;
        } catch (error) {
            console.warn('UBR could not load ' + name, error.message);
        }
    }
    function poseVehicle(group, spin, steer, pulse) {
        activate(group);
        const state = group.userData.modelState;
        if (!state) return;
        for (const wheel of state.wheels) {
            wheel.rotation.order = 'YXZ';
            wheel.rotation.z = -spin;
            if (wheel.name.startsWith('wheel_F')) wheel.rotation.y = steer;
        }
        if (state.lamps.lightbar_red) state.lamps.lightbar_red.emissiveIntensity = pulse ? 2 : 0.2;
        if (state.lamps.lightbar_blue) state.lamps.lightbar_blue.emissiveIntensity = pulse ? 0.2 : 2;
    }
    function posePerson(group, walking, time) {
        activate(group);
        const state = group.userData.modelState;
        if (!state?.mixer) return;
        const next = walking ? state.clips.walk : state.clips.idle;
        if (next !== state.active) {
            state.active?.stop();
            next?.play();
            state.active = next;
        }
        state.mixer.setTime(time);
    }
    // Slot numbers are local to each traffic class, so even the rare silhouettes get a slot.
    const fleet = {
        car: [['sedan_a', 4.2, 1.85], ['vocho', 4.08, 1.55], ['suv', 4.58, 1.86], ['taxi', 4.4, 1.73], ['sedan_b', 4.55, 1.85], ['hatch', 3.83, 1.67]],
        pickup: [['pickup', 5.2, 2], ['estacas', 5.55, 1.92]],
        bus: [['qrobus', 12, 2.55], ['bus', 10.5, 2.55]],
        cargo: [['tipper', 8.2, 2.5], ['reefer', 9.0, 2.52], ['cargo', 8.6, 2.5]],
        trailer: [['flatbed', 17.8, 2.55], ['tanker', 16.6, 2.55], ['trailer', 17, 2.6]],
    };
    fleet.combi = [['combi', 4.9, 1.95]];
    for (const [id, type, length, width] of window.UBR_ROAD_FLEET) fleet[type].push([id, length, width]);
    const variantCount = (type) => fleet[type]?.length || 1;
    function vehicleVariant(type, index) {
        const choices = fleet[type];
        return choices && choices[index % choices.length];
    }
    function placeStand(group, name, x, y, z, angle) {
        source(name).then((gltf) => {
            if (!group.parent) return;
            const stand = gltf.scene.clone(true);
            stand.name = name;
            stand.position.set(x, y, z);
            stand.rotation.y = angle;
            stand.traverse((node) => {
                if (!node.isMesh) return;
                node.userData.sharedStreetAsset = true;
                node.castShadow = node.receiveShadow = true;
            });
            group.add(stand);
        }).catch((error) => console.warn('UBR could not load ' + name, error.message));
    }
    return { attach, queue, poseVehicle, posePerson, vehicleVariant, variantCount, placeStand, streetPeople };
};
