'use strict';

(() => {
    const labels = {
        es: {
            drive: 'Manejar el ORA en Los Arcos', local: 'Continuar con el paisaje local', exit: 'Salir de la conducción',
            overlay: 'Paisaje de Google Maps · Vehículos y personajes de UBR Action', offline: 'Conducción con el paisaje local',
            waiting: 'Paisaje local mientras carga Google Maps',
            loading: 'Conectando con Google Maps…', tiles: 'Cargando la vista de Los Arcos…',
            error: 'Revisa la conexión, la facturación, las restricciones de la clave y que Map Tiles API esté habilitada.',
            quota: 'Google indicó que se alcanzó una cuota del proyecto.',
            render: 'El visor necesita WebGL 2 y acceso al servidor de Cesium. Revisa el navegador y vuelve a intentarlo.',
            partial: 'Algunas zonas no se pudieron cargar. Puedes desplazarte o reconectar el visor.',
        },
        en: {
            shift:'Shift time', midday:'Midday', morning:'Morning', afternoon:'Afternoon', evening:'Evening',
            drive: 'Drive the ORA at Los Arcos', local: 'Continue with local scenery', exit: 'Exit drive',
            overlay: 'Scenery by Google Maps · Vehicles and characters by UBR Action', offline: 'Driving with local scenery',
            waiting: 'Local scenery while Google Maps loads',
            back: 'Back to UBR Action', title: 'Photorealistic Querétaro',
            intro: 'Start at Bernardo Quintana and Los Arcos. Explore the city and state at the level of detail available from Google Maps.',
            key: 'Map Tiles API key', open: 'Open 3D map', setup: 'Set up a Google Cloud project',
            project: 'Create the UBR Action project', billing: 'Link billing to the project',
            api: 'Enable Map Tiles API', restrict: 'Create a key restricted to Map Tiles API and this website',
            city: 'Metro area', state: 'State of Querétaro', close: 'Disconnect', loading: 'Connecting to Google Maps…',
            tiles: 'Loading Los Arcos…', error: 'Check your connection, billing, key restrictions and that Map Tiles API is enabled.',
            quota: 'Google reported that a project quota has been reached.',
            render: 'The viewer needs WebGL 2 and access to the Cesium server. Check your browser and try again.',
            partial: 'Some areas could not load. You can move the camera or reconnect.',
        },
        ja: {
            shift:'シフトの時間帯', midday:'正午', morning:'朝', afternoon:'午後', evening:'夜',
            drive: 'ロス・アルコスでORAを運転', local: 'ローカルの風景で続ける', exit: '運転を終了',
            overlay: '風景：Google マップ · 車両と人物：UBR Action', offline: 'ローカルの風景で運転中',
            waiting: 'Google マップの読み込み中はローカルの風景を表示',
            back: 'UBR Actionに戻る', title: 'ケレタロの3D実写地図',
            intro: 'ベルナルド・キンタナ通りとロス・アルコスから出発し、Google マップで提供される解像度で市内や州内を探索できます。',
            key: 'Map Tiles API キー', open: '3D地図を開く', setup: 'Google Cloud プロジェクトの設定',
            project: 'UBR Action プロジェクトを作成', billing: 'プロジェクトに請求先をリンク',
            api: 'Map Tiles API を有効にする', restrict: 'このサイトと Map Tiles API のみに制限したキーを作成',
            city: 'ケレタロ都市圏', state: 'ケレタロ州', close: '切断', loading: 'Google マップに接続中…',
            tiles: 'ロス・アルコスを読み込み中…', error: '接続、請求設定、キーの制限、Map Tiles API の有効化を確認してください。',
            quota: 'プロジェクトの割り当てに達しました。', render: 'WebGL 2 と Cesium サーバーへの接続が必要です。ブラウザーを確認して再試行してください。',
            partial: '一部の地域を読み込めませんでした。地図を移動するか、再接続してください。',
        },
    };
    const language = navigator.language.slice(0, 2).toLowerCase();
    const lang = Object.hasOwn(labels, language) ? language : 'en';
    const strings = labels[lang];
    document.documentElement.lang = lang;
    for (const element of document.querySelectorAll('[data-label]')) {
        if (strings[element.dataset.label]) element.textContent = strings[element.dataset.label];
    }
    document.title = document.querySelector('h1').textContent + ' · UBR Action';

    const byId = (id) => document.getElementById(id);
    const footer = document.querySelector('footer');
    const status = byId('status');
    const field = byId('key');
    const open = byId('open');
    const cdn = 'https://cdn.jsdelivr.net/npm/cesium@1.134.1/Build/Cesium/';
    let viewer;
    let session = 0;
    let game, activeTiles, tileVisible = false;
    const driveRequested = new URLSearchParams(location.search).has('drive');
    const localAdmin = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
    const hosted = document.documentElement.dataset.passService === 'on';
    const passCopy = {
        es: ['Turno de 60 minutos desde que abre el mapa. USD 1.49.', 'Venta de turnos aún cerrada. Puedes jugar con el paisaje local.', 'Manejar el ORA', 'Tu pase está listo.', 'PayPal Sandbox · compra de prueba', 'No se pudo verificar el acceso. Inténtalo de nuevo.'],
        en: ['60-minute shift starting when the map opens. USD 1.49.', 'Pass sales are closed. You can play with local scenery.', 'Drive the ORA', 'Your pass is ready.', 'PayPal Sandbox · test checkout', 'Access could not be verified. Try again.'],
        ja: ['地図を開いてから60分のシフト。1.49米ドル。', '現在販売していません。ローカルの街で遊べます。', 'ORAを運転', 'パスを使用できます。', 'PayPal サンドボックス・テスト決済', 'アクセスを確認できませんでした。もう一度お試しください。'],
    }[lang];
    byId('connect').hidden = !localAdmin;
    byId('setup').querySelector('details').hidden = !localAdmin;
    byId('passes').hidden = localAdmin && !hosted;
    byId('pass-info').textContent = passCopy[1];
    let passMode = false, passTimer;
    async function api(action, data) {
        const response = await fetch('./ubr-api/' + action, data === undefined ? { cache:'no-store' } :
            { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data), cache:'no-store' });
        if (!response.ok) throw new Error('Pass service unavailable');
        return response.json();
    }
    async function loadPass() {
        if (!hosted) return;
        try {
            const query = new URLSearchParams(location.search);
            if (query.has('approved') && query.has('token')) {
                await api('capture',{order:query.get('token')});
                history.replaceState(null,'','?drive');
            }
            const pass = await api('status');
            const active = pass.admin || pass.credit > 0 || pass.expires > pass.now;
            byId('buy').hidden = active || !pass.checkout;
            byId('redeem').hidden = !active;
            byId('redeem').textContent = passCopy[2];
            byId('admin').hidden = active;
            byId('pass-info').textContent = (active ? passCopy[3] : pass.checkout ? passCopy[0] : passCopy[1]) +
                (pass.sandbox && pass.checkout ? ' · '+passCopy[4] : '');
        } catch { byId('pass-info').textContent = passCopy[5]; }
    }
    byId('buy').onclick = async () => {
        byId('buy').disabled = true;
        try { const order = await api('order',{}); location.assign(order.approval); }
        catch { byId('pass-info').textContent = passCopy[5]; byId('buy').disabled=false; }
    };
    byId('admin').onsubmit = async event => {
        event.preventDefault();
        const input=byId('admin-code'), secret=input.value; input.value='';
        try { await api('admin',{secret}); await loadPass(); }
        catch { byId('pass-info').textContent=passCopy[5]; }
    };
    byId('redeem').onclick = () => connect(true);
    loadPass();

    byId('origin').textContent = location.origin + '/*';
    open.disabled = false;
    if (driveRequested) open.textContent = strings.drive;
    async function loadRenderer() {
        if (window.Cesium) return;
        window.CESIUM_BASE_URL = cdn;
        if (!document.getElementById('widgets')) {
            const css = document.createElement('link');
            css.id = 'widgets';
            css.rel = 'stylesheet';
            css.href = cdn + 'Widgets/widgets.css';
            document.head.append(css);
        }
        await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = cdn + 'Cesium.js';
            script.onload = resolve;
            script.onerror = reject;
            document.head.append(script);
        });
    }

    function losArcos() {
        const C = window.Cesium;
        viewer.camera.cancelFlight();
        viewer.camera.lookAt(C.Cartesian3.fromDegrees(-100.3723, 20.5967, 1830),
            new C.HeadingPitchRange(C.Math.toRadians(310), C.Math.toRadians(-32), 1450));
        viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
        viewer.scene.requestRender();
    }
    byId('arcos').onclick = losArcos;
    for (const [id, bounds] of [
        ['city', [-100.58, 20.46, -100.21, 20.76]],
        ['state', [-100.62, 20.0, -99.0, 21.68]],
    ]) {
        byId(id).onclick = () => viewer.camera.flyTo({ destination: Cesium.Rectangle.fromDegrees(...bounds) });
    }

    function disconnect(message = '') {
        session++;
        clearTimeout(passTimer);
        if (viewer) viewer.destroy();
        viewer = undefined;
        activeTiles = undefined;
        byId('map').replaceChildren();
        byId('map').style.filter = '';
        byId('credits').replaceChildren();
        byId('controls').hidden = true;
        footer.hidden = true;
        byId('setup').hidden = false;
        open.disabled = false;
        field.value = '';
        status.textContent = message;
        if (game) {
            byId('drive-credit').textContent = strings.offline;
            byId('local').hidden = true;
            game.focus();
        }
        if (passMode) loadPass();
    }
    function startDrive() {
        if (!viewer || game) return;
        const C = window.Cesium;
        const position = new C.Cartesian3();
        viewer.useDefaultRenderLoop = false;
        viewer.scene.requestRenderMode = false;
        viewer.scene.screenSpaceCameraController.enableInputs = false;
        let hadTiles = null, lastBrightness = -1, lastPose, nextAnchor = 0, verticalOffset = 0, lastMinute=-1;
        const anchor=new C.Cartographic();
        const date=new Date();
        window.ubrDriveCamera = (lat, lon, height, forward, fov, aspect, daylight, paused, carLat, carLon, roadHeight, deck, hour) => {
            if (!viewer || paused) return false;
            // WGS84 ellipsoid height = orthometric height + geoid undulation.
            // Interpolate the NGA EGM96 quarter-degree cells enclosing the Los Arcos pilot.
            const u = C.Math.clamp((lon + 100.5) * 4, 0, 1), v = C.Math.clamp((lat - 20.5) * 4, 0, 1);
            const geoid = C.Math.lerp(C.Math.lerp(-9.640, -9.077, u), C.Math.lerp(-10.173, -9.762, u), v);
            // Match the display altitude to the visible street. This transient correction is
            // used only by the Google camera; simulation, offline models and collisions use their own heights.
            const now=performance.now();
            if (tileVisible && activeTiles && Math.abs(deck)<.8 && now>=nextAnchor) {
                nextAnchor=now+1000;
                C.Cartographic.fromDegrees(carLon,carLat,0,anchor);
                const surface=activeTiles.getHeight(anchor,viewer.scene);
                const delta=surface-roadHeight-geoid;
                if (Number.isFinite(delta) && Math.abs(delta)<45) verticalOffset=delta;
            }
            height+=verticalOffset;
            C.Cartesian3.fromDegrees(lon, lat, height + geoid, undefined, position);
            const minute=Math.floor(hour*60);
            if (minute!==lastMinute) {
                date.setUTCHours((Math.floor(hour)+6)%24,minute%60,0,0);
                viewer.clock.currentTime=C.JulianDate.fromDate(date);
                lastMinute=minute;
            }
            viewer.resize();
            const heading = Math.atan2(forward.x, -forward.z);
            const pitch = Math.asin(C.Math.clamp(forward.y, -1, 1));
            if (!lastPose || lastPose.lat !== lat || lastPose.lon !== lon || lastPose.height !== height ||
                lastPose.heading !== heading || lastPose.pitch !== pitch) {
                viewer.camera.setView({ destination: position, orientation: { heading, pitch, roll: 0 } });
                lastPose = { lat, lon, height, heading, pitch };
            }
            const vfov = C.Math.toRadians(fov);
            viewer.camera.frustum.fov = aspect > 1 ? 2 * Math.atan(Math.tan(vfov / 2) * aspect) : vfov;
            tileVisible = false;
            viewer.render();
            if (tileVisible !== hadTiles) {
                byId('drive-credit').textContent = tileVisible ? strings.overlay : strings.waiting;
                hadTiles = tileVisible;
            }
            const brightness = Math.round(35 + 65 * daylight);
            if (brightness !== lastBrightness) {
                byId('map').style.filter = 'brightness(' + brightness + '%)';
                lastBrightness = brightness;
            }
            return tileVisible;
        };
        game = document.createElement('iframe');
        game.id = 'game';
        game.title = strings.drive;
        const selectedShift = byId('shift').value;
        game.src = './index.html?drive' + (selectedShift ? '&shift='+encodeURIComponent(selectedShift) : '');
        game.onload = () => game.focus();
        document.body.classList.add('driving');
        document.body.append(game);
        byId('drivebar').hidden = false;
        byId('drive-credit').textContent = strings.waiting;
    }
    byId('drive').onclick = startDrive;
    byId('local').onclick = () => disconnect();
    window.addEventListener('offline', () => { if (game && viewer) disconnect(); });
    byId('close').onclick = () => { disconnect(); field.focus(); };
    window.addEventListener('pagehide', () => disconnect());
    byId('connect').onsubmit = async (event) => {
        event.preventDefault();
        if (localAdmin) await connect(false);
    };
    async function connect(usePass) {
        if (open.disabled || !usePass && !field.value.trim()) return;
        passMode = usePass;
        const token = ++session;
        let key = field.value.trim();
        field.value = '';
        open.disabled = true;
        status.textContent = strings.loading;
        let phase = 'render';
        try {
            await loadRenderer();
            if (token !== session) return;
            const C = window.Cesium;
            viewer = new C.Viewer('map', {
                globe: false, baseLayer: false, geocoder: false, homeButton: false, sceneModePicker: false,
                baseLayerPicker: false, navigationHelpButton: false, animation: false, timeline: false,
                fullscreenButton: false, infoBox: false, selectionIndicator: false, scene3DOnly: true,
                requestRenderMode: true, maximumRenderTimeChange: Infinity, showRenderLoopErrors: false,
                creditContainer: byId('credits'),
            });
            viewer.scene.renderError.addEventListener(() => {
                queueMicrotask(() => { if (session === token) disconnect(strings.render); });
            });
            losArcos();
            phase = 'error';
            const resource = new C.Resource({ url: 'https://tile.googleapis.com/v1/3dtiles/root.json',
                ...(usePass ? { proxy:{ getURL:url => new URL('./ubr-api/tiles',location.href).href+'?url='+encodeURIComponent(url) } }
                    : { queryParameters:{key} }) });
            key = '';
            const tiles = await C.Cesium3DTileset.fromUrl(resource, { showCreditsOnScreen: true,
                cullRequestsWhileMoving: false, dynamicScreenSpaceError: false, foveatedScreenSpaceError: false });
            if (token !== session) { tiles.destroy(); return; }
            if (usePass) {
                const pass = await api('status');
                if (token !== session) { tiles.destroy(); return; }
                if (!pass.admin) {
                    if (pass.expires <= pass.now) { tiles.destroy(); disconnect(passCopy[5]); return; }
                    passTimer = setTimeout(() => disconnect(),(pass.expires-pass.now)*1000);
                }
            }
            // Global overview tiles can cover an entire country. Keep the local city until
            // street-scale content is selected, including when coverage ends on a trip.
            tiles.tileVisible.addEventListener(tile => { if (tile.geometricError <= 12) tileVisible = true; });
            tiles.tileFailed.addEventListener(() => { status.textContent = strings.partial; });
            tiles.initialTilesLoaded.addEventListener(() => {
                if (status.textContent === strings.tiles) status.textContent = '';
            });
            viewer.scene.primitives.add(tiles);
            activeTiles=tiles;
            byId('setup').hidden = true;
            byId('controls').hidden = false;
            footer.hidden = false;
            status.textContent = strings.tiles;
            byId('arcos').focus();
            viewer.scene.requestRender();
            if (driveRequested || usePass) startDrive();
        } catch (error) {
            if (token === session) disconnect(error?.statusCode === 429 ? strings.quota : strings[phase]);
        }
    }
})();
