(() => {
    'use strict';
    const lang = (navigator.language || 'en').slice(0, 2);
    const index = lang === 'es' ? 0 : lang === 'ja' ? 2 : 1;
    const local = (options) => options.split('|')[index];
    document.documentElement.lang = ['es', 'en', 'ja'][index];
    const title = local('Catálogo 3D|3D catalog|3Dカタログ');
    document.title = title + ' · UBR Action';
    document.querySelector('h1').textContent = title + ' · UBR Action';
    document.querySelector('a').textContent = local('Volver al juego|Back to the game|ゲームに戻る');
    document.querySelector('#controls').textContent = local('Arrastra para girar. Usa la rueda o dos dedos para acercarte.|Drag to rotate. Scroll or pinch to zoom.|ドラッグで回転、ホイールまたはピンチで拡大。');
    const selector = document.querySelector('#model');
    selector.setAttribute('aria-label', local('Modelo|Model|モデル'));
    const outfit = document.querySelector('#outfit');
    outfit.setAttribute('aria-label', local('Vestuario|Outfit|衣装'));
    const wardrobe = window.UBR_WARDROBE;
    const variations = new Map();
    for (const [style, label] of Object.entries(wardrobe.styles)) {
        outfit.append(new Option(local(label), style));
        for (const character of Object.keys(wardrobe.characters)) {
            variations.set(wardrobe.key(character, style), { character, style });
        }
    }
    const groups = [
        ['Vehículos|Vehicles|車両', {
            ...Object.fromEntries(window.UBR_ROAD_FLEET.map(([id, , , , label]) => ['veh_' + id, label])),
            ora03: 'GWM ORA 03', veh_hatch: 'Hatchback', veh_vocho: 'Vocho', veh_suv: 'SUV', veh_taxi: 'Taxi',
            veh_estacas: 'Camioneta de estacas|Stake-bed truck|平ボディトラック', veh_qrobus: 'QroBús',
            veh_flatbed: 'Tractocamión de plataforma|Flatbed semi|平床トレーラー', veh_tanker: 'Pipa|Tanker|タンクローリー',
            veh_tipper: 'Volteo|Dump truck|ダンプカー', veh_reefer: 'Camión refrigerado|Refrigerated truck|冷蔵車',
            veh_sedan_a: 'Sedán compacto|Compact sedan|小型セダン', veh_sedan_b: 'Sedán mediano|Midsize sedan|中型セダン',
            veh_pickup: 'Pickup', veh_combi: 'Combi', veh_bus: 'Autobús urbano|City bus|市内バス', veh_cargo: 'Camión de reparto|Box truck|箱型トラック',
            veh_trailer: 'Tráiler de caja|Box trailer|箱型トレーラー', veh_moto: 'Motocicleta|Motorcycle|バイク', veh_police: 'LaTira QRO S.A.',
        }],
        ['Personas|People|人物', {
            ubraction: 'UBR Action',
            taquero: 'Taquero|Taco cook|タコス職人', baker: 'Panadero|Baker|パン職人', barista: 'Barista|Barista|バリスタ',
            mechanic: 'Mecánica|Mechanic|整備士', gardener: 'Jardinera|Gardener|庭師', courier: 'Repartidora|Courier|配達員',
            nurse: 'Enfermera|Nurse|看護師', teacher: 'Maestra|Teacher|教師', builder: 'Albañil|Builder|建設作業員', graduate: 'Universitario|College student|大学生',
            student: 'Estudiante|Student|学生', office: 'Oficinista|Office worker|会社員', vendor: 'Vendedor|Vendor|販売員', neighbour: 'Vecina|Neighbour|近所の人',
            elder: 'Adulto mayor|Older resident|年配の住民', market: 'Comerciante|Market trader|市場の店主', driver: 'Conductor|Driver|運転手', commuter: 'Pasajera|Commuter|通勤客',
            officer: 'Agente municipal|Municipal officer|市警職員', traffic_officer: 'Agente de tránsito|Traffic officer|交通警察官',
        }],
        ['Personas con cinco vestuarios|People with five outfits|衣装を選べる人物', wardrobe.characters],
        ['Puestos|Food stalls|屋台', { puesto_pastor: 'Tacos al pastor', puesto_guisado: 'Tacos de guisado' }],
    ];
    for (const [name, entries] of groups) {
        const group = document.createElement('optgroup');
        group.label = local(name);
        for (const [id, label] of Object.entries(entries)) group.append(new Option(label.includes('|') ? local(label) : label, id));
        selector.append(group);
    }
    const status = document.querySelector('output');
    const canvas = document.querySelector('canvas');
    const errorText = local('No se pudo mostrar el modelo.|The model could not be displayed.|モデルを表示できませんでした。');
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
        status.textContent = errorText;
        return;
    }
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#c9d4d3');
    const camera = new THREE.PerspectiveCamera(32, 1, .015, 300);
    const orbit = new THREE.OrbitControls(camera, canvas);
    orbit.maxPolarAngle = Math.PI * .53;
    const sky = new THREE.HemisphereLight(0xffffff, 0x677075, 1.10);
    const sun = new THREE.DirectionalLight(0xfff0da, 1.65);
    sun.position.set(-4, 7, 5);
    scene.add(sky, sun);
    const models = window.createQroModels(THREE, (url) => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url;
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
    }));
    function draw() { renderer.render(scene, camera); }
    orbit.addEventListener('change', draw);
    new ResizeObserver(() => {
        renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
        camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
        camera.updateProjectionMatrix();
        draw();
    }).observe(canvas);
    let current;
    let framedCharacter;
    async function select(id) {
        const variation = variations.get(id);
        if (!variation && !Array.from(selector.options).some((option) => option.value === id)) id = 'ora03';
        selector.value = variation?.character || id;
        outfit.hidden = !variation;
        if (variation) outfit.value = variation.style;
        if (current) scene.remove(current);
        const group = new THREE.Group();
        current = group;
        scene.add(group);
        status.textContent = local('Cargando…|Loading…|読み込み中…');
        draw();
        await models.attach(group, id);
        if (current !== group) {
            group.dispatchEvent({ type: 'removed' });
            return;
        }
        if (!group.userData.modelState) {
            status.textContent = errorText;
            return;
        }
        models.posePerson(group, false, .5);
        if (!variation || framedCharacter !== variation.character) frameModel(group, id);
        framedCharacter = variation?.character;
        draw();
        status.textContent = selector.selectedOptions[0].text + (variation ? ' · ' + outfit.selectedOptions[0].text : '');
    }
    function frameModel(group, id) {
        const bounds = new THREE.Box3().setFromObject(group);
        const height = bounds.max.y - bounds.min.y;
        const target = bounds.getCenter(new THREE.Vector3());
        const human = !!group.userData.modelState.mixer;
        orbit.target.copy(target);
        const angle = id === 'ora03' ? 2.73 : human ? .36 : 1.04;
        const back = new THREE.Vector3(Math.cos(angle), .24, Math.sin(angle)).normalize();
        const right = new THREE.Vector3().crossVectors(camera.up, back).normalize();
        const up = new THREE.Vector3().crossVectors(back, right);
        const tanHalf = Math.tan(camera.fov * Math.PI / 360);
        const half = bounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
        if (human) half.set(.29, height / 2, .46);
        let radius = 0;
        for (const x of [-half.x, half.x]) for (const y of [-half.y, half.y]) for (const z of [-half.z, half.z]) {
            const corner = new THREE.Vector3(x, y, z);
            const projected = Math.max(Math.abs(corner.dot(right)) / camera.aspect, Math.abs(corner.dot(up)));
            radius = Math.max(radius, corner.dot(back) + projected / tanHalf);
        }
        radius *= 1.12;
        camera.position.copy(target).addScaledVector(back, radius);
        orbit.minDistance = human ? .55 : .7;
        orbit.maxDistance = radius * 3;
        orbit.update();
    }
    selector.addEventListener('change', () => { location.hash = selector.value; });
    outfit.addEventListener('change', () => { location.hash = wardrobe.key(selector.value, outfit.value); });
    window.addEventListener('hashchange', () => select(location.hash.slice(1)));
    select(location.hash.slice(1));
})();
