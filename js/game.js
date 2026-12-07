/* ASCII Querétaro 3D taxi: a text-only 3D city for the blog page.
   A real 3D night city (Three.js) is rendered at a tiny resolution and every pixel is turned into a
   coloured character on one <canvas>. In the page background an ORA taxi drives itself around
   Querétaro landmarks, picking up and dropping off riders. Expand it (bottom-right button) and
   press SPACE to play it yourself, Crazy Taxi style, with a mini GPS.
   Three.js is only downloaded when the visitor is not on data-saver / low-memory, the loop pauses
   when the tab is hidden, and reduced-motion visitors get a single still frame. */
(() => {
    'use strict';
    const STANDALONE = !!window.UBR_STANDALONE; // UBR Action 3D: the same game without the ASCII layer
    if (!document.body || document.querySelector('canvas.ascii-city')) return;

    const net = navigator.connection || {};
    if (!STANDALONE && (
        net.saveData ||
        /(^|-)2g$/.test(net.effectiveType || '') ||
        (navigator.deviceMemory && navigator.deviceMemory <= 2)
    ))
        return;

    const canvas = document.createElement('canvas');
    canvas.className = 'ascii-city';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);

    const THREE_URL = './js/vendor/three-r128/three.min.js';
    const load = (src) =>
        window.portfolioPerformance && window.portfolioPerformance.loadScript
            ? window.portfolioPerformance.loadScript(src)
            : new Promise((resolve, reject) => {
                  const s = document.createElement('script');
                  s.src = src;
                  s.onload = resolve;
                  s.onerror = reject;
                  document.head.append(s);
              });
    // Nothing is downloaded (Three.js, ~1.5 MB of map data) until the visitor scrolls near the story collection.
    const startScene = () =>
        load(THREE_URL)
            .then(() => init(window.THREE))
            .catch(() => canvas.remove());
    const nearScene = () => {
        const h = document.querySelector('.carousel-heading');
        const el = h && h.offsetParent !== null ? h : document.getElementById('storyReader');
        return !el || el.getBoundingClientRect().top < innerHeight * 0.9;
    };
    if (nearScene()) startScene();
    else {
        const onScroll = () => {
            if (!nearScene()) return;
            removeEventListener('scroll', onScroll);
            startScene();
        };
        addEventListener('scroll', onScroll, { passive: true });
    }

    function init(THREE) {
        const floorMesh = window.createQroFloor?.();
        const chaseClearance = window.createQroChaseClearance?.(THREE);
        const models = window.createQroModels?.(THREE, load);
        let driverView;
        const simulationRandom = mulberry32(20261206);
        const effectsRandom = mulberry32(3103);
        const ctx = canvas.getContext('2d');
        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: STANDALONE, powerPreference: STANDALONE ? 'high-performance' : 'low-power' });
        } catch (e) {
            canvas.remove();
            return;
        }
        if (!ctx) {
            canvas.remove();
            return;
        }
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        renderer.outputEncoding = THREE.sRGBEncoding;
        const glCanvas = renderer.domElement;
        if (STANDALONE) {
            glCanvas.className = 'ubr3d-gl';
            document.body.prepend(glCanvas);
            canvas.style.display = 'none';
        }
        const small = document.createElement('canvas');
        const sctx = small.getContext('2d', { willReadFrequently: true });
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';

        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const isTouch = () => matchMedia('(pointer: coarse)').matches;
        // playable with keyboard (desktop), gamepad, or the on-screen controls (phones and tablets)
        const canPlay = () => !reduced.matches;
        const FONT =
            'ui-monospace, "Cascadia Mono", Consolas, "DejaVu Sans Mono", Menlo, monospace';
        const RAMP = ' .:-=+*#%@';
        const mod = (a, n) => ((a % n) + n) % n;
        const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
        const angDiff = (a, b) => mod(a - b + Math.PI, Math.PI * 2) - Math.PI;
        function mulberry32(seed) {
            let a = seed;
            return () => {
                a = (a + 0x6d2b79f5) | 0;
                let t = Math.imul(a ^ (a >>> 15), 1 | a);
                t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            };
        }

        /* ---------- scene basics ---------- */
        const SKY = '#050a14';
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(SKY);
        scene.fog = new THREE.Fog(SKY, STANDALONE ? 270 : 60, STANDALONE ? 1040 : 175);
        const camera = new THREE.PerspectiveCamera(44, 1.8, 0.5, 900);
        const hemi = new THREE.HemisphereLight('#6f8bc0', '#12121c', 0.35);
        scene.add(hemi);
        const facadeFronts = []; // window materials, brightened at night and dimmed by day
        const moonLight = new THREE.DirectionalLight('#bcd0ff', 0.6);
        moonLight.position.set(25, 40, 45);
        scene.add(moonLight);
        const followSun = window.createQroLighting?.(THREE, renderer, scene, moonLight);

        const matCache = new Map();
        function mat(color, o) {
            const key = color + (o ? JSON.stringify(o) : '');
            let m = matCache.get(key);
            if (!m) {
                m = new THREE.MeshStandardMaterial(
                    Object.assign({ color, roughness: 0.9, metalness: 0 }, o || {}),
                );
                matCache.set(key, m);
            }
            return m;
        }
        const glow = (color, k) => mat(color, { emissive: color, emissiveIntensity: k || 1 });
        function add(parent, geo, material, x, y, z) {
            const m = new THREE.Mesh(geo, material);
            m.position.set(x, y, z);
            parent.add(m);
            return m;
        }
        // box sitting on y (its base), centred on x / z
        const box = (p, w, h, d, m, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
        const cyl = (p, rt, rb, h, seg, m, x, y, z) =>
            add(p, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y + h / 2, z);

        /* ---------- facades with window textures ---------- */
        function facadeMats(w, h, wall, litP, rng) {
            if (window.UBR_STANDALONE) return mat(wall);
            const nx = Math.max(2, Math.round(w / 3));
            const nf = Math.max(1, Math.round(h / 3.4));
            const cw = 18;
            const chh = 22;
            const make = () => {
                const c = document.createElement('canvas');
                c.width = nx * cw;
                c.height = nf * chh;
                return c;
            };
            const a = make();
            const b = make();
            const ca = a.getContext('2d');
            const cb = b.getContext('2d');
            ca.fillStyle = wall;
            ca.fillRect(0, 0, a.width, a.height);
            cb.fillStyle = '#000';
            cb.fillRect(0, 0, b.width, b.height);
            for (let f = 0; f < nf; f++) {
                for (let x = 0; x < nx; x++) {
                    const lit = rng() < litP;
                    ca.fillStyle = lit ? '#ffd98a' : '#16233a';
                    ca.fillRect(x * cw + 5, f * chh + 5, 8, 12);
                    if (lit) {
                        cb.fillStyle = '#ffcf7a';
                        cb.fillRect(x * cw + 5, f * chh + 5, 8, 12);
                    }
                }
            }
            const tex = new THREE.CanvasTexture(a);
            const em = new THREE.CanvasTexture(b);
            [tex, em].forEach((t) => {
                t.generateMipmaps = false;
                t.minFilter = THREE.LinearFilter;
                t.encoding = THREE.sRGBEncoding;
            });
            const side = mat(wall);
            const roof = mat('#262c3c');
            const front = new THREE.MeshStandardMaterial({
                map: tex,
                emissiveMap: em,
                emissive: '#ffffff',
                emissiveIntensity: 0.75,
                roughness: 0.9,
            });
            facadeFronts.push(front);
            return [side, side, roof, roof, front, side];
        }

        /* ---------- landmarks (local origin = the landmark's centre on the road's centre line,
                       building front toward +z, body behind it at z < -9.5) ---------- */
        function tree(p, x, z, s, color) {
            cyl(p, 0.2 * s, 0.28 * s, 2.4 * s, 6, mat('#5a3d2b'), x, 0, z);
            add(p, new THREE.IcosahedronGeometry(1.7 * s, 1), mat(color), x, 3.4 * s, z);
        }
        function palm(p, x, z) {
            cyl(p, 0.15, 0.25, 5, 6, mat('#6b5238'), x, 0, z);
            const crown = add(p, new THREE.SphereGeometry(1, 8, 6), mat('#2f8a52'), x, 5.3, z);
            crown.scale.set(2.3, 0.55, 2.3);
        }
        const blinkers = []; // beacon materials that pulse
        function buildAqueduct() {
            const g = new THREE.Group();
            const n = 8;
            const mw = 6;
            const H = 11;
            const hh = 6.2;
            const r = 2.2;
            const half = (n * mw) / 2;
            const s = new THREE.Shape();
            s.moveTo(-half, 0);
            s.lineTo(-half, H);
            s.lineTo(half, H);
            s.lineTo(half, 0);
            for (let i = n - 1; i >= 0; i--) {
                const cx = -half + mw / 2 + i * mw;
                s.lineTo(cx + r, 0);
                s.lineTo(cx + r, hh);
                s.absarc(cx, hh, r, 0, Math.PI, false);
                s.lineTo(cx - r, 0);
            }
            s.lineTo(-half, 0);
            const geo = new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false, curveSegments: 10 });
            add(g, geo, mat('#cba98a'), 0, 0, -13.5);
            box(g, n * mw + 0.6, 0.5, 3.6, mat('#a98466'), 0, H, -12);
            return g;
        }
        function buildKiosk() {
            const g = new THREE.Group();
            cyl(g, 6.2, 6.6, 0.6, 18, mat('#8d8f99'), 0, 0, -14);
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2;
                cyl(g, 0.22, 0.22, 4, 6, mat('#e8dcc2'), Math.cos(a) * 4.2, 0.6, -14 + Math.sin(a) * 4.2);
            }
            cyl(g, 4.6, 4.6, 0.4, 8, mat('#d6c7a4'), 0, 4.6, -14);
            cyl(g, 0.2, 5.4, 3.2, 8, mat('#b9503c'), 0, 5, -14);
            add(g, new THREE.SphereGeometry(0.45, 8, 6), glow('#ffd98a', 0.9), 0, 8.5, -14);
            tree(g, -10, -13, 1.2, '#2f7a4f');
            tree(g, 10, -13, 1.2, '#2f7a4f');
            tree(g, -8, -10.5, 0.9, '#b58ae0');
            tree(g, 8.5, -10.5, 0.9, '#2f7a4f');
            return g;
        }
        function buildChurch(rng) {
            const g = new THREE.Group();
            const stone = '#d6a98a';
            box(g, 14, 10, 16, mat(stone), 0, 0, -18);
            box(g, 17, 13, 2.5, facadeMats(17, 13, stone, 0.3, rng), 0, 0, -11.25);
            box(g, 3.4, 5.2, 0.5, mat('#4a3328'), 0, 0, -9.85);
            box(g, 1.6, 1.6, 0.4, glow('#ffd98a', 0.9), 0, 8, -9.9);
            box(g, 5, 17, 5, mat(stone), -6.5, 0, -13);
            cyl(g, 2.4, 2.4, 3, 8, mat('#c39577'), -6.5, 17, -13);
            cyl(g, 0.15, 3, 4.6, 8, mat('#8a5a46'), -6.5, 20, -13);
            box(g, 0.25, 1.8, 0.25, mat('#ead9b0'), -6.5, 24.6, -13);
            box(g, 1.1, 0.25, 0.25, mat('#ead9b0'), -6.5, 25.8, -13);
            add(g, new THREE.SphereGeometry(4.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#9c6a54'), 2.5, 10, -18);
            return g;
        }
        function buildCasa(rng) {
            const g = new THREE.Group();
            box(g, 36, 9, 7, facadeMats(36, 9, '#e1cfa6', 0.45, rng), 0, 0, -13);
            for (let i = 0; i < 10; i++) {
                cyl(g, 0.35, 0.35, 3.8, 8, mat('#f0e4c8'), -16 + i * 3.55, 0, -9);
            }
            box(g, 36, 0.6, 1.8, mat('#f0e4c8'), 0, 3.8, -9.2);
            box(g, 36.6, 0.5, 7.6, mat('#a98466'), 0, 9, -13);
            cyl(g, 0.09, 0.09, 6, 6, mat('#cfd3da'), 0, 9, -12);
            const flag = (cx, color) => {
                const m = add(g, new THREE.PlaneGeometry(1.1, 1.8), glow(color, 0.55), cx, 13.2, -12);
                m.material = new THREE.MeshStandardMaterial({
                    color,
                    emissive: color,
                    emissiveIntensity: 0.55,
                    side: THREE.DoubleSide,
                });
            };
            flag(0.55, '#0b8a44');
            flag(1.65, '#f4f4f4');
            flag(2.75, '#d12a2a');
            return g;
        }
        function buildCerro() {
            const g = new THREE.Group();
            const hill = add(g, new THREE.CylinderGeometry(4, 19, 15, 10), mat('#34553f'), 0, 7.5, -31);
            hill.scale.x = 1.7;
            const hill2 = add(g, new THREE.CylinderGeometry(2, 11, 9, 9), mat('#2c4837'), -24, 4.5, -29);
            hill2.scale.x = 1.4;
            box(g, 3.8, 3, 3.8, mat('#ece3d2'), 0, 15, -31);
            cyl(g, 0.05, 2.9, 2.2, 4, mat('#a2523c'), 0, 18, -31).rotation.y = Math.PI / 4;
            box(g, 0.2, 1.4, 0.2, mat('#ead9b0'), 0, 20.2, -31);
            box(g, 0.9, 0.2, 0.2, mat('#ead9b0'), 0, 21, -31);
            box(g, 0.9, 1.3, 0.3, glow('#ffd98a', 0.9), 0, 15.6, -29);
            return g;
        }
        function buildEstadio() {
            const g = new THREE.Group();
            add(
                g,
                new THREE.CylinderGeometry(15, 12, 8, 32, 1, true),
                new THREE.MeshStandardMaterial({ color: '#cdd5e0', roughness: 0.8, side: THREE.DoubleSide }),
                0,
                4,
                -26,
            );
            const rim = add(g, new THREE.TorusGeometry(15, 0.5, 6, 36), glow('#ffe9a8', 0.9), 0, 8, -26);
            rim.rotation.x = Math.PI / 2;
            const pitch = add(g, new THREE.CircleGeometry(11.5, 28), glow('#1f6a3f', 0.55), 0, 0.15, -26);
            pitch.rotation.x = -Math.PI / 2;
            for (let i = 0; i < 6; i++) {
                const a = (i / 6) * Math.PI * 2 + 0.3;
                const x = Math.cos(a) * 18;
                const z = -26 + Math.sin(a) * 18;
                cyl(g, 0.3, 0.4, 16, 6, mat('#9aa3b0'), x, 0, z);
                box(g, 2.2, 1.2, 0.5, glow('#fff3c4', 1), x, 16, z);
            }
            return g;
        }
        function buildAntea(rng) {
            const g = new THREE.Group();
            box(g, 50, 11, 18, facadeMats(50, 11, '#6f7f93', 0.7, rng), 0, 0, -19);
            box(g, 51, 0.6, 18.6, mat('#e8edf3'), 0, 11, -19);
            box(g, 50, 0.5, 4, mat('#f2f4f8'), 0, 5.2, -8.2);
            for (let i = 0; i < 8; i++) cyl(g, 0.16, 0.16, 5.2, 6, mat('#dfe4ea'), -21 + i * 6, 0, -6.6);
            const glass = new THREE.MeshStandardMaterial({
                color: '#bfe3ff',
                emissive: '#9fd4ff',
                emissiveIntensity: 0.55,
                roughness: 0.3,
            });
            cyl(g, 6, 6, 9, 20, glass, -14, 0, -17);
            box(g, 1.6, 20, 1.6, mat('#cfd6df'), 18, 0, -9.2);
            add(g, new THREE.TorusGeometry(2.2, 0.35, 8, 20), glow('#ffd98a', 1.1), 18, 20.5, -9.2);
            return g;
        }
        function buildPrivalia() {
            const g = new THREE.Group();
            [
                [-12, 9, 7],
                [0, 12, 8],
                [12, 8, 7],
            ].forEach(([x, h, d]) => {
                box(g, 11, h, d, mat('#d9d4c8'), x, 0, -15);
                box(g, 12.4, 0.5, d + 1.4, mat('#b8b2a4'), x, h, -15);
                box(g, 7, h * 0.6, 0.3, glow('#ffd49a', 0.8), x, 1.2, -15 + d / 2 + 0.1);
            });
            const pool = add(g, new THREE.PlaneGeometry(10, 4), glow('#2a90d8', 0.9), 0, 0.12, -10.2);
            pool.rotation.x = -Math.PI / 2;
            [-17, -6, 6, 17].forEach((x) => palm(g, x, -10.4));
            [-3.4, 3.4].forEach((x) => {
                box(g, 1, 4, 1, mat('#b8b2a4'), x, 0, -9.6);
                add(g, new THREE.SphereGeometry(0.3, 8, 6), glow('#ffd98a', 1), x, 4.4, -9.6);
            });
            return g;
        }
        function buildRefugio(rng) {
            const g = new THREE.Group();
            [-5, 5].forEach((x) => box(g, 1.6, 6, 1.6, mat('#b9a58a'), x, 0, -9.7));
            box(g, 12.4, 1.2, 1.8, mat('#b9a58a'), 0, 5.8, -9.7);
            box(g, 10, 0.25, 0.3, glow('#ffd98a', 1), 0, 5.4, -9.5);
            [-13, -4, 5, 14].forEach((x, i) => {
                const wall = ['#d8b890', '#c98f6a', '#e3d3ad', '#bfa58a'][i];
                box(g, 7, 5, 6, facadeMats(7, 5, wall, 0.75, rng), x, 0, -17);
                const roof = add(g, new THREE.ConeGeometry(5.6, 3, 4), mat('#8f4a36'), x, 6.5, -17);
                roof.rotation.y = Math.PI / 4;
            });
            cyl(g, 1.8, 2, 0.6, 12, mat('#9aa3ad'), 0, 0, -12.5);
            add(g, new THREE.SphereGeometry(0.5, 8, 6), glow('#6cc8ff', 0.9), 0, 1.3, -12.5);
            tree(g, -9, -11.5, 0.9, '#2f7a4f');
            tree(g, 9, -11.5, 0.9, '#b58ae0');
            return g;
        }
        function buildPaseo(rng) {
            const g = new THREE.Group();
            const awn = ['#c9503c', '#e0a23a', '#3d8f7c', '#8a5fb0', '#d9708c', '#4a7fc0'];
            for (let i = 0; i < 6; i++) {
                const x = -18 + i * 7.2;
                box(g, 6, 4.6, 6, facadeMats(6, 4.6, '#cdbba0', 0.95, rng), x, 0, -14);
                box(g, 6.4, 0.3, 2.2, mat(awn[i]), x, 3.5, -10.7);
            }
            [-22, 0, 22].forEach((x) => cyl(g, 0.1, 0.1, 6, 6, mat('#3a4150'), x, 0, -9.2));
            for (let i = 0; i <= 14; i++) {
                const x = -22 + (i * 44) / 14;
                add(
                    g,
                    new THREE.SphereGeometry(0.16, 6, 5),
                    glow('#ffe0a0', 1.2),
                    x,
                    5.9 - 0.7 * Math.sin((Math.PI * i) / 14),
                    -9.2,
                );
            }
            palm(g, -3.6, -9.6);
            palm(g, 10.8, -9.6);
            palm(g, -17.6, -9.6);
            return g;
        }
        function buildAirport(rng) {
            const g = new THREE.Group();
            box(g, 50, 7, 13, facadeMats(50, 7, '#7d8a9b', 0.8, rng), -8, 0, -17);
            box(g, 52, 0.8, 15, mat('#e9eef4'), -8, 7, -17);
            [-20, -8, 4].forEach((x) => box(g, 6, 0.5, 5, glow('#cfe9ff', 0.8), x, 7.8, -17));
            cyl(g, 1.5, 1.9, 20, 10, mat('#c8cfd8'), -29, 0, -19);
            cyl(g, 3.2, 2.4, 3, 10, glow('#ffd98a', 0.8), -29, 20, -19);
            cyl(g, 0.1, 3.4, 1.6, 10, mat('#8a93a0'), -29, 23, -19);
            const beacon = new THREE.MeshStandardMaterial({ color: '#ff4d57', emissive: '#ff4d57', emissiveIntensity: 1 });
            blinkers.push(beacon);
            add(g, new THREE.SphereGeometry(0.4, 8, 6), beacon, -29, 25.2, -19);
            const body = add(g, new THREE.CylinderGeometry(0.95, 0.95, 11, 12), mat('#eef2f7'), 26, 1.7, -17);
            body.rotation.z = Math.PI / 2;
            add(g, new THREE.SphereGeometry(0.95, 10, 8), mat('#eef2f7'), 31.5, 1.7, -17);
            box(g, 2.8, 0.18, 15, mat('#cfd6df'), 26.5, 1.3, -17);
            box(g, 1.6, 3.2, 0.2, mat('#6f8fc4'), 21.2, 2.6, -17);
            box(g, 1.4, 0.15, 4.6, mat('#cfd6df'), 21.4, 2.2, -17);
            for (let i = 0; i < 14; i++) {
                add(g, new THREE.SphereGeometry(0.18, 6, 5), glow('#6cc8ff', 1.2), -32 + i * 5, 0.25, -10.2);
            }
            return g;
        }
        function buildToros() {
            const g = new THREE.Group();
            add(
                g,
                new THREE.CylinderGeometry(13, 13, 7, 28, 1, true),
                new THREE.MeshStandardMaterial({ color: '#c48a54', roughness: 0.9, side: THREE.DoubleSide }),
                0,
                3.5,
                -22,
            );
            for (let i = 0; i < 14; i++) {
                const a = (i / 14) * Math.PI * 2;
                const door = box(g, 1.6, 3, 0.3, mat('#2a1d14'), Math.cos(a) * 13.05, 0.2, -22 + Math.sin(a) * 13.05);
                door.rotation.y = Math.PI / 2 - a;
            }
            const rim = add(g, new THREE.TorusGeometry(13, 0.45, 6, 30), glow('#ffd98a', 0.8), 0, 7, -22);
            rim.rotation.x = Math.PI / 2;
            const sand = add(g, new THREE.CircleGeometry(10, 24), glow('#b8975c', 0.5), 0, 0.12, -22);
            sand.rotation.x = -Math.PI / 2;
            return g;
        }

        /* ---------- generic landmark builders for the other places ---------- */
        function buildMall(rng, w, color) {
            const g = new THREE.Group();
            box(g, w, 9, 16, facadeMats(w, 9, color, 0.75, rng), 0, 0, -18);
            box(g, w + 1, 0.6, 16.6, mat('#e8edf3'), 0, 9, -18);
            box(g, w, 0.5, 3.6, mat('#f2f4f8'), 0, 4.8, -8.4);
            for (let i = 0; i < 6; i++) {
                cyl(g, 0.16, 0.16, 4.8, 6, mat('#dfe4ea'), -w / 2 + 4 + i * ((w - 8) / 5), 0, -6.8);
            }
            box(g, 1.4, 16, 1.4, mat('#cfd6df'), w / 2 - 4, 0, -9.2);
            add(g, new THREE.TorusGeometry(1.9, 0.3, 8, 18), glow('#ffd98a', 1.1), w / 2 - 4, 16.6, -9.2);
            return g;
        }
        function buildHospital(rng, w) {
            const g = new THREE.Group();
            box(g, w, 14, 12, facadeMats(w, 14, '#8d99a8', 0.6, rng), 0, 0, -16);
            box(g, w + 1, 0.6, 12.6, mat('#e6ebf1'), 0, 14, -16);
            box(g, 1.2, 4.4, 0.6, glow('#ff4d57', 1.2), 0, 15, -10.6);
            box(g, 4.4, 1.2, 0.6, glow('#ff4d57', 1.2), 0, 16.6, -10.6);
            box(g, 8, 0.4, 4, mat('#f2f4f8'), 0, 3.6, -8.4);
            [-3.4, 3.4].forEach((x) => cyl(g, 0.15, 0.15, 3.6, 6, mat('#dfe4ea'), x, 0, -6.8));
            return g;
        }
        function buildTerminal(rng, w) {
            const g = new THREE.Group();
            box(g, w, 6, 10, facadeMats(w, 6, '#8a96a6', 0.8, rng), 0, 0, -15);
            box(g, w + 1, 0.5, 10.6, mat('#d9dee6'), 0, 6, -15);
            box(g, w - 2, 0.4, 4, mat('#e8edf3'), 0, 4.6, -8.2);
            for (let i = 0; i < 8; i++) cyl(g, 0.15, 0.15, 4.6, 6, mat('#dfe4ea'), -w / 2 + 3 + i * ((w - 6) / 7), 0, -6.6);
            [-w / 4, w / 4].forEach((x) => {
                box(g, 9, 3, 2.8, mat('#d96f3c'), x, 0.6, -7.4);
                box(g, 8.6, 0.9, 2.82, glow('#cfe9ff', 0.6), x, 1.8, -7.4);
            });
            return g;
        }
        function buildCampus(rng) {
            const g = new THREE.Group();
            box(g, 12, 9, 9, facadeMats(12, 9, '#9a8b78', 0.55, rng), -16, 0, -16);
            box(g, 14, 13, 9, facadeMats(14, 13, '#8a98aa', 0.6, rng), 0, 0, -16);
            box(g, 12, 9, 9, facadeMats(12, 9, '#9a8b78', 0.55, rng), 16, 0, -16);
            cyl(g, 1.5, 1.7, 6, 8, mat('#c9b99a'), 0, 13, -16);
            add(g, new THREE.SphereGeometry(0.9, 8, 6), glow('#ffd98a', 1), 0, 20, -16);
            for (let i = -2; i <= 2; i++) tree(g, i * 9, -9.8, 0.8, i % 2 ? '#2f7a4f' : '#b58ae0');
            return g;
        }
        function buildPark() {
            const g = new THREE.Group();
            const lawn = add(g, new THREE.CircleGeometry(15, 24), glow('#1f6a3f', 0.45), 0, 0.1, -20);
            lawn.rotation.x = -Math.PI / 2;
            for (let i = 0; i < 10; i++) {
                const a = (i / 10) * Math.PI * 2;
                tree(g, Math.cos(a) * 11, -20 + Math.sin(a) * 11, 1.1, i % 3 ? '#2f7a4f' : '#b58ae0');
            }
            box(g, 2, 0.1, 22, mat('#6b6556'), 0, 0.05, -16);
            cyl(g, 3, 3, 0.4, 8, mat('#d6c7a4'), 0, 0, -20);
            cyl(g, 0.1, 3.4, 2.4, 8, mat('#b9503c'), 0, 3.6, -20);
            [-9, 9].forEach((x) => {
                cyl(g, 0.1, 0.1, 5, 6, mat('#3a4150'), x, 0, -9.4);
                add(g, new THREE.SphereGeometry(0.3, 8, 6), glow('#ffd98a', 1), x, 5.2, -9.4);
            });
            return g;
        }
        function buildPlaza(rng, w) {
            const g = new THREE.Group();
            const awn = ['#c9503c', '#e0a23a', '#3d8f7c', '#8a5fb0', '#d9708c'];
            const n = Math.floor(w / 7);
            for (let i = 0; i < n; i++) {
                const x = -w / 2 + 3.5 + i * 7;
                box(g, 6, 5, 6, facadeMats(6, 5, '#cdbba0', 0.9, rng), x, 0, -14);
                box(g, 6.4, 0.3, 2.2, mat(awn[i % awn.length]), x, 3.5, -10.7);
            }
            palm(g, -w / 2 + 1, -9.6);
            palm(g, w / 2 - 1, -9.6);
            return g;
        }

        /* ---------- places at their OpenStreetMap coordinates (real scale) ---------- */
        const LAT0 = 20.593; // Jardín Zenea = world origin
        const LNG0 = -100.3922;
        const SCALE = 1; // the map is at real scale: 1 game metre = 1 real metre
        const GEO_X = 111320 * Math.cos((LAT0 * Math.PI) / 180);
        const toWorld = (lat, lng) => ({
            x: ((lng - LNG0) * GEO_X) / SCALE,
            z: (-(lat - LAT0) * 110574) / SCALE,
        });
        const SPOTS = [
            { name: 'Acueducto de Querétaro', model: 'los-arcos', lat: 20.59483, lng: -100.37505, w: 48, build: buildAqueduct },
            { name: 'Jardín Zenea', lat: 20.59301, lng: -100.39226, w: 26, build: buildKiosk },
            { name: 'Templo de Santa Rosa de Viterbo', lat: 20.58805, lng: -100.39658, w: 22, build: buildChurch },
            { name: 'Casa de la Corregidora', lat: 20.59338, lng: -100.39007, w: 36, build: buildCasa },
            { name: 'Cerro de las Campanas', lat: 20.59307, lng: -100.40987, w: 60, build: buildCerro },
            { name: 'Estadio Corregidora', lat: 20.57764, lng: -100.36632, w: 34, build: buildEstadio },
            { name: 'Plaza Antea', lat: 20.67471, lng: -100.43748, w: 52, build: buildAntea },
            { name: 'Privalia Ambienta', lat: 20.66238, lng: -100.38594, w: 40, build: buildPrivalia },
            { name: 'El Refugio', lat: 20.64809, lng: -100.34923, w: 40, build: buildRefugio },
            { name: 'Paseo San Junípero', lat: 20.63285, lng: -100.35479, w: 44, build: buildPaseo },
            {
                name: 'Aeropuerto Intercontinental de Querétaro',
                lat: 20.62173,
                lng: -100.19651,
                w: 70,
                build: buildAirport,
            },
            { name: 'Plaza de Toros Santa María', lat: 20.5749, lng: -100.40529, w: 30, build: buildToros },
            {
                name: 'Terminal de Autobuses (TAQ)',
                lat: 20.57768,
                lng: -100.35928,
                w: 44,
                build: (r) => buildTerminal(r, 44),
            },
            {
                name: 'Hospital Ángeles Centro Sur',
                lat: 20.56411,
                lng: -100.35922,
                w: 28,
                build: (r) => buildHospital(r, 28),
            },
            { name: 'Plaza Boulevard', lat: 20.64174, lng: -100.40636, w: 40, build: (r) => buildMall(r, 40, '#6f7f93') },
            { name: 'Juriquilla', lat: 20.71259, lng: -100.45839, w: 36, build: (r) => buildPlaza(r, 36) },
            { name: 'Zibatá', lat: 20.68649, lng: -100.32883, w: 36, build: (r) => buildPlaza(r, 36) },
            {
                name: 'Tec de Monterrey Campus Querétaro',
                lat: 20.61319,
                lng: -100.40591,
                w: 46,
                build: buildCampus,
            },
            { name: 'Parque Bicentenario', lat: 20.73505, lng: -100.45195, w: 40, build: buildPark },
            { name: 'Parque Milenio III', lat: 20.59431, lng: -100.3501, w: 40, build: buildPark },
            { name: 'Winland · Plaza Constituyentes', lat: 20.550367, lng: -100.423698, w: 36, build: (r) => buildMall(r, 36, '#91564d') },
        ];
        const N = SPOTS.length;
        const startingSpot = SPOTS[window.UBR_LOS_ARCOS ? 0 : 1];
        // Dispatch zones (real centres): ride requests are generated from the zone the driver is in.
        const ZONES = [
            { name: 'Centro Histórico', lat: 20.5925, lng: -100.3925 },
            { name: 'Cerro de las Campanas', lat: 20.585, lng: -100.408 },
            { name: 'Bernardo Quintana', lat: 20.627, lng: -100.408 },
            { name: 'Constituyentes Sur', lat: 20.572, lng: -100.362 },
            { name: 'Milenio III', lat: 20.5945, lng: -100.3505 },
            { name: 'Epigmenio González', lat: 20.648, lng: -100.358 },
            { name: 'Antea · Jurica', lat: 20.675, lng: -100.438 },
            { name: 'Juriquilla', lat: 20.714, lng: -100.452 },
            { name: 'Zibatá', lat: 20.6865, lng: -100.3288 },
            { name: 'Aeropuerto · Colón', lat: 20.62, lng: -100.197 },
        ];
        ZONES.forEach((z) => {
            Object.assign(z, toWorld(z.lat, z.lng));
            z.surge = 1;
        });
        const zoneAt = (x, z) => {
            let best = ZONES[0];
            let bd = 1e12;
            for (const zn of ZONES) {
                const d = (zn.x - x) ** 2 + (zn.z - z) ** 2;
                if (d < bd) {
                    bd = d;
                    best = zn;
                }
            }
            return best;
        };
        /* ---------- real map: OpenStreetMap roads and buildings + SRTM elevation (loaded on demand) ---------- */
        const ROAD_W = [14, 12, 11, 10, 9, 7, 7, 5]; // asphalt width by OSM class (m)
        const WALK_W = [0, 1.5, 2.5, 2.5, 2.5, 2.2, 2, 1.5]; // sidewalk / shoulder, per side (m)
        const ROAD_V = [28, 24, 18, 15, 13, 9, 9, 6]; // cruise speed by class (m/s)
        const CELL = 64; // spatial index cell for road queries
        const CH = 256; // streamed chunk size
        const Y0 = 1826; // elevation of Jardín Zenea
        const EXAG = 1; // vertical exaggeration of the relief
        const MAP = { ready: false };
        let NXs;
        let NZs;
        let ea;
        let eb;
        let ecls;
        let eone;
        let eflag;
        let sigMap = new Map(); // junction node -> traffic light data
        let sigCell = new Map(); // spatial index of the signalised junctions
        let ebr = new Float32Array(0); // bridge deck lift (m) per edge, 0 = on the ground
        let underpass, surfaceDeck, portalDistance;
        const crossingsBelow = new Map();
        const APPROACH_LENGTH = 110;
        const trenchSegments = new Map();
        const roadJoins = new Map();
        let nodeLift = new Float32Array(0); // how far the road surface at each junction is raised (bridge decks and their ramps)
        let liftedEdge = new Uint8Array(0); // 1 when an edge is partly or fully raised
        let ndeg = new Uint8Array(0); // number of streets meeting at each junction
        let junctionOwner, junctionWidth, joinHalf, joinWalk;
        let eg0 = new Float32Array(0); // ground height at the start / end of each bridge edge
        let eg1 = new Float32Array(0);
        let refRel = 0; // height of the taxi above the ground: picks the deck or the road below at an overpass
        let elen;
        let epts;
        let ecum;
        let cellMap; // road index: cell -> [edge, segment, ...]
        let segChunk; // chunk -> [edge, segment, ...] (by segment midpoint)
        let adjStart;
        let adjArcs;
        let TERR = null;
        let OSMB = []; // OSM buildings: { h, pts: Float32Array [x,z,...], cx, cz }
        let bChunk; // chunk -> OSM building indices
        let bHash; // 24 m hash of building centres
        const bTiles = new Map(); // 2 km tiles and the spatial index entries they own
        const staleChunks = new Set();
        const pedestrianObstacles = new Map();
        const lotCells = new Map();
        function indexLot(record, add) {
            const b=record.bounds;
            for(let x=Math.floor(b.x0/32);x<=Math.floor(b.x1/32);x++) for(let z=Math.floor(b.z0/32);z<=Math.floor(b.z1/32);z++) {
                const key=cellKey(x,z);
                if(add) {
                    if(!lotCells.has(key)) lotCells.set(key,new Set());
                    lotCells.get(key).add(record);
                } else {
                    const set=lotCells.get(key);
                    set.delete(record);
                    if(!set.size) lotCells.delete(key);
                }
            }
        }
        function indexObstacle(points, group) {
            let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
            for (let i = 0; i < points.length; i += 2) {
                minX = Math.min(minX, points[i]);
                maxX = Math.max(maxX, points[i]);
                minZ = Math.min(minZ, points[i + 1]);
                maxZ = Math.max(maxZ, points[i + 1]);
            }
            for (let x = Math.floor(minX / 24); x <= Math.floor(maxX / 24); x++) {
                for (let z = Math.floor(minZ / 24); z <= Math.floor(maxZ / 24); z++) {
                    const key = cellKey(x, z);
                    let entries = pedestrianObstacles.get(key);
                    if (!entries) pedestrianObstacles.set(key, (entries = new Set()));
                    entries.add(points);
                    group.userData.obstacles.push([key, points]);
                }
            }
        }
        function insideBuilding(x, z) {
            const entries = pedestrianObstacles.get(cellKey(Math.floor(x / 24), Math.floor(z / 24)));
            if (!entries) return false;
            for (const p of entries) {
                let inside = false;
                for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
                    if ((p[i + 1] > z) !== (p[j + 1] > z) &&
                        x < p[i] + (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1])) inside = !inside;
                }
                if (inside) return true;
            }
            return false;
        }
        let bIndex = {};
        let bTileSize = 2048;
        let gCost;
        let gFrom;
        let gSeen;
        let gVer = 0;
        const cellKey = (cx, cz) => (cx + 8192) * 16384 + (cz + 8192);
        const chunkKey = (cx, cz) => (cx + 1024) * 2048 + (cz + 1024);

        let roadNames = [];
        let laneCounts;
        let maxRoadHalfWidth = Math.max(...ROAD_W) / 2;
        const edgeWidth = (k) => laneCounts?.[k] ? laneCounts[k] * 3.15 + 0.8 : ROAD_W[ecls[k]];
        const roadDetails = new Map();
        function detailAt(x, z) {
            const key = chunkKey(Math.floor(x / CH), Math.floor(z / CH));
            let group = roadDetails.get(key);
            if (!group) roadDetails.set(key, (group = { driveways: [], islands: [] }));
            return group;
        }
        let enm = new Int32Array(0);
        function decodeMap(roads, terr) {
            const n = roads.n;
            const nn = n.length / 2;
            NXs = new Float32Array(nn);
            NZs = new Float32Array(nn);
            for (let i = 0; i < nn; i++) {
                NXs[i] = n[2 * i] / 10;
                NZs[i] = n[2 * i + 1] / 10;
            }
            const E = roads.e;
            const P = roads.p;
            const ne = E.length / 5;
            laneCounts = roads.lanes ? new Uint8Array(ne) : null;
            if (laneCounts) {
                for (let i = 0; i < roads.lanes.length; i += 2) {
                    const n = roads.lanes[i + 1];
                    laneCounts[roads.lanes[i]] = n;
                    maxRoadHalfWidth = Math.max(maxRoadHalfWidth, (n * 3.15 + 0.8) / 2);
                }
            }
            roadDetails.clear();
            for (const way of roads.driveways || []) {
                for (let i = 1; i < way.length; i++) {
                    const [ax, az] = way[i - 1], [bx, bz] = way[i];
                    detailAt((ax + bx) / 20, (az + bz) / 20).driveways.push([ax / 10, az / 10, bx / 10, bz / 10]);
                }
            }
            for (const ring of roads.islands || []) {
                const pts = ring.map(([x, z]) => new THREE.Vector2(x / 10, z / 10));
                const center = pts.reduce((sum, v) => sum.add(v), new THREE.Vector2()).divideScalar(pts.length);
                detailAt(center.x, center.y).islands.push(pts);
            }
            ea = new Int32Array(ne);
            eb = new Int32Array(ne);
            ecls = new Uint8Array(ne);
            eone = new Int8Array(ne);
            roadNames = roads.names || [];
            enm = new Int32Array(ne).fill(-1);
            if (roads.nm) for (let i = 0; i + 1 < roads.nm.length; i += 2) enm[roads.nm[i]] = roads.nm[i + 1];
            nameCorr = roadNames.map((nm) => CORRIDORS.findIndex((c) => c.re.test(nm)));
            eflag = new Uint8Array(ne);
            elen = new Float32Array(ne);
            epts = new Array(ne);
            ecum = new Array(ne);
            cellMap = new Map();
            segChunk = new Map();
            for (let k = 0; k < ne; k++) {
                const o = k * 5;
                const a = E[o];
                const b = E[o + 1];
                const meta = E[o + 2];
                const ps = E[o + 3];
                const np = E[o + 4];
                ea[k] = a;
                eb[k] = b;
                ecls[k] = meta & 15;
                eone[k] = ((meta >> 4) & 3) - 1;
                eflag[k] = meta >> 6;
                const pts = new Float32Array((np + 2) * 2);
                const cum = new Float32Array(np + 2);
                pts[0] = NXs[a];
                pts[1] = NZs[a];
                let px = n[2 * a];
                let pz = n[2 * a + 1];
                for (let j = 0; j < np; j++) {
                    px += P[2 * (ps + j)];
                    pz += P[2 * (ps + j) + 1];
                    pts[2 + 2 * j] = px / 10;
                    pts[3 + 2 * j] = pz / 10;
                }
                pts[2 * np + 2] = NXs[b];
                pts[2 * np + 3] = NZs[b];
                let L = 0;
                for (let j = 1; j < np + 2; j++) {
                    L += Math.hypot(pts[2 * j] - pts[2 * j - 2], pts[2 * j + 1] - pts[2 * j - 1]);
                    cum[j] = L;
                }
                elen[k] = L;
                epts[k] = pts;
                ecum[k] = cum;
                for (let j = 0; j < np + 1; j++) {
                    const x0 = pts[2 * j];
                    const z0 = pts[2 * j + 1];
                    const x1 = pts[2 * j + 2];
                    const z1 = pts[2 * j + 3];
                    const c0 = Math.floor(Math.min(x0, x1) / CELL);
                    const c1 = Math.floor(Math.max(x0, x1) / CELL);
                    const r0 = Math.floor(Math.min(z0, z1) / CELL);
                    const r1 = Math.floor(Math.max(z0, z1) / CELL);
                    for (let cx = c0; cx <= c1; cx++) {
                        for (let cz = r0; cz <= r1; cz++) {
                            const key = cellKey(cx, cz);
                            let arr = cellMap.get(key);
                            if (!arr) cellMap.set(key, (arr = []));
                            arr.push(k, j);
                        }
                    }
                    const ck = chunkKey(Math.floor((x0 + x1) / 2 / CH), Math.floor((z0 + z1) / 2 / CH));
                    let ca = segChunk.get(ck);
                    if (!ca) segChunk.set(ck, (ca = []));
                    ca.push(k, j);
                }
            }
            // directed graph in CSR form; arc = edge * 2 + direction (0: a->b, 1: b->a)
            const cnt = new Int32Array(nn + 1);
            for (let k = 0; k < ne; k++) {
                if (eone[k] !== -1) cnt[ea[k]]++;
                if (eone[k] !== 1) cnt[eb[k]]++;
            }
            adjStart = new Int32Array(nn + 1);
            for (let i = 0; i < nn; i++) adjStart[i + 1] = adjStart[i] + cnt[i];
            adjArcs = new Int32Array(adjStart[nn]);
            const fill = adjStart.slice(0, nn);
            for (let k = 0; k < ne; k++) {
                if (eone[k] !== -1) adjArcs[fill[ea[k]]++] = k * 2;
                if (eone[k] !== 1) adjArcs[fill[eb[k]]++] = k * 2 + 1;
            }
            gCost = new Float32Array(nn);
            gFrom = new Int32Array(nn);
            gSeen = new Int32Array(nn);
            // buildings stream in per tile (see loadBTile)
            OSMB = [];
            bChunk = new Map();
            bHash = new Map();
            bTiles.clear();
            TERR = terr;
            TERR.z = Int16Array.from(terr.z);
            underpass = new Uint8Array(ne);
            surfaceDeck = new Uint8Array(ne);
            trenchSegments.clear();
            // Find physical crossings before changing any flags. Ways sharing a junction meet at grade.
            const tunnels = eflag.slice();
            crossingsBelow.clear();
            const incident = new Map();
            for (let k = 0; k < ne; k++) {
                if (ecls[k] > 7) continue;
                for (const n of [ea[k], eb[k]]) {
                    if (!incident.has(n)) incident.set(n, []);
                    incident.get(n).push(k);
                }
                if (!(tunnels[k] & 2)) continue;
                const p = epts[k];
                for (let j = 0; j < p.length / 2 - 1; j++) {
                    const ax = p[j * 2], az = p[j * 2 + 1], bx = p[j * 2 + 2], bz = p[j * 2 + 3];
                    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
                    const seen = new Set();
                    for (let cx = Math.floor(Math.min(ax, bx) / CELL); cx <= Math.floor(Math.max(ax, bx) / CELL); cx++) {
                        for (let cz = Math.floor(Math.min(az, bz) / CELL); cz <= Math.floor(Math.max(az, bz) / CELL); cz++) {
                            const list = cellMap.get(cellKey(cx, cz)) || [];
                            for (let i = 0; i < list.length; i += 2) {
                                const m = list[i], j2 = list[i + 1], id = m + ne * j2;
                                if (seen.has(id) || tunnels[m] & 2 || ecls[m] > 6 ||
                                    ea[m] === ea[k] || eb[m] === ea[k] || ea[m] === eb[k] || eb[m] === eb[k]) continue;
                                seen.add(id);
                                const q = epts[m], x = q[j2 * 2], z = q[j2 * 2 + 1];
                                const ux = q[j2 * 2 + 2] - x, uz = q[j2 * 2 + 3] - z;
                                const det = dx * uz - dz * ux;
                                if (Math.abs(det) < 0.0001) continue;
                                const t = ((x - ax) * uz - (z - az) * ux) / det;
                                const u = ((x - ax) * dz - (z - az) * dx) / det;
                                if (t < 0 || t > 1 || u < 0 || u > 1) continue;
                                eflag[k] &= ~2;
                                if (tunnels[m] & 1) continue; // the mapped viaduct supplies the clearance
                                surfaceDeck[m] = 1;
                                if (!crossingsBelow.has(k)) crossingsBelow.set(k, []);
                                const center = ecum[k][j] + t * length;
                                const span = Math.min(50, (edgeWidth(m) / 2 + WALK_W[ecls[m]] + 2) * length * Math.hypot(ux, uz) / Math.abs(det));
                                crossingsBelow.get(k).push([Math.max(0, center - span), Math.min(elen[k], center + span)]);
                            }
                        }
                    }
                }
            }
            // Carry the approach grade through connected map edges. A short OSM way may describe only the portal.
            portalDistance = new Float32Array(nn).fill(Infinity);
            const queue = [];
            const relax = (n, d) => {
                if (d < APPROACH_LENGTH && d + 0.001 < portalDistance[n]) {
                    portalDistance[n] = d;
                    queue.push(n);
                }
            };
            for (const [k, spans] of crossingsBelow) for (const [start, end] of spans) {
                relax(ea[k], start);
                relax(eb[k], elen[k] - end);
            }
            for (let i = 0; i < queue.length; i++) {
                const n = queue[i];
                for (const k of incident.get(n) || []) {
                    if (surfaceDeck[k] || tunnels[k] & 1) continue;
                    relax(ea[k] === n ? eb[k] : ea[k], portalDistance[n] + elen[k]);
                }
            }
            for (let k = 0; k < ne; k++) {
                if (surfaceDeck[k] || tunnels[k] & 1 || (!crossingsBelow.has(k) &&
                    !Number.isFinite(Math.min(portalDistance[ea[k]], portalDistance[eb[k]])))) continue;
                underpass[k] = 1;
                eflag[k] &= ~2;
                const p = epts[k], reach = edgeWidth(k) / 2 + WALK_W[ecls[k]] + 8;
                for (let j = 0; j < p.length / 2 - 1; j++) {
                    const ax = p[j * 2], az = p[j * 2 + 1], dx = p[j * 2 + 2] - ax, dz = p[j * 2 + 3] - az;
                    const length = Math.hypot(dx, dz);
                    if (!length) continue;
                    const segment = { k, j, ax, az, tx: dx / length, tz: dz / length, length };
                    for (let cx = Math.floor((Math.min(ax, ax + dx) - reach) / CELL); cx <= Math.floor((Math.max(ax, ax + dx) + reach) / CELL); cx++) {
                        for (let cz = Math.floor((Math.min(az, az + dz) - reach) / CELL); cz <= Math.floor((Math.max(az, az + dz) + reach) / CELL); cz++) {
                            const id = cellKey(cx, cz);
                            if (!trenchSegments.has(id)) trenchSegments.set(id, []);
                            trenchSegments.get(id).push(segment);
                        }
                    }
                }
            }
            // Connected bridge ways share a deck height. The roads meeting their ends supply the approach.
            ebr = new Float32Array(ne);
            eg0 = new Float32Array(ne);
            eg1 = new Float32Array(ne);
            nodeLift = new Float32Array(nn);
            liftedEdge = new Uint8Array(ne);
            ndeg = new Uint8Array(nn);
            junctionOwner = new Int32Array(nn).fill(-1);
            junctionWidth = new Float32Array(nn);
            joinHalf = new Float32Array(nn);
            joinWalk = new Float32Array(nn);
            for (let k = 0; k < ne; k++) {
                if (eflag[k] & 2 || ecls[k] > 7) continue;
                for (const n of [ea[k], eb[k]]) {
                    const half = edgeWidth(k) / 2;
                    joinHalf[n] += half * 0.5;
                    joinWalk[n] += WALK_W[ecls[k]] * 0.5;
                    if (half > junctionWidth[n] || junctionOwner[n] < 0) {
                        junctionWidth[n] = half;
                        junctionOwner[n] = k;
                    }
                }
                ndeg[ea[k]] = Math.min(255, ndeg[ea[k]] + 1);
                ndeg[eb[k]] = Math.min(255, ndeg[eb[k]] + 1);
            }
            const par = new Map();
            const find = (x) => {
                while (par.get(x) !== x) {
                    par.set(x, par.get(par.get(x)));
                    x = par.get(x);
                }
                return x;
            };
            const bridgeEdges = [];
            for (let k = 0; k < ne; k++) {
                if (!(eflag[k] & 1) || surfaceDeck[k] || ecls[k] > 6) continue;
                bridgeEdges.push(k);
                if (!par.has(ea[k])) par.set(ea[k], ea[k]);
                if (!par.has(eb[k])) par.set(eb[k], eb[k]);
                par.set(find(ea[k]), find(eb[k]));
            }
            const chainLen = new Map();
            for (const k of bridgeEdges) {
                const r = find(ea[k]);
                chainLen.set(r, (chainLen.get(r) || 0) + elen[k]);
            }
            const kept = bridgeEdges;
            const touch = new Map();
            for (const k of kept) {
                touch.set(ea[k], (touch.get(ea[k]) || 0) + 1);
                touch.set(eb[k], (touch.get(eb[k]) || 0) + 1);
            }
            const chainH = new Map();
            for (const k of kept) {
                const r = find(ea[k]);
                if (!chainH.has(r)) chainH.set(r, clamp(chainLen.get(r) * 0.15, 5.6, 6.8)); // 5.6 m+ : room for trucks underneath
                const H = chainH.get(r);
                const p = epts[k];
                const np2 = p.length / 2;
                ebr[k] = H;
                eg0[k] = terrainY(p[0], p[1]);
                eg1[k] = terrainY(p[2 * np2 - 2], p[2 * np2 - 1]);
                nodeLift[ea[k]] = H;
                nodeLift[eb[k]] = H;
            }
            // ramps: from every free end of a deck, the connected streets (side streets too) rise smoothly over ~100 m
            {
                const uadj = new Map();
                for (let k = 0; k < ne; k++) {
                    if (eflag[k] & 2 || ebr[k] > 0 || ecls[k] > 7) continue;
                    for (const n of [ea[k], eb[k]]) {
                        let l = uadj.get(n);
                        if (!l) uadj.set(n, (l = []));
                        l.push(k);
                    }
                }
                const dist = new Map();
                const open = [];
                const Hn = new Map();
                for (const k of kept) {
                    for (const n of [ea[k], eb[k]]) {
                        if (touch.get(n) === 1 && !dist.has(n)) {
                            dist.set(n, 0);
                            Hn.set(n, nodeLift[n]);
                            open.push(n);
                        }
                    }
                }
                const ramp = new Map();
                while (open.length) {
                    let bi = 0;
                    for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[bi])) bi = i;
                    const n = open.splice(bi, 1)[0];
                    const d0 = dist.get(n);
                    const H = Hn.get(n);
                    const RL = H * 16;
                    const f = 1 - d0 / RL;
                    ramp.set(n, Math.max(ramp.get(n) || 0, H * f * f * (3 - 2 * f)));
                    for (const k of uadj.get(n) || []) {
                        const m = ea[k] === n ? eb[k] : ea[k];
                        const d1 = d0 + elen[k];
                        if (d1 >= RL) continue;
                        if (!dist.has(m) || d1 < dist.get(m)) {
                            dist.set(m, d1);
                            Hn.set(m, H);
                            open.push(m);
                        }
                    }
                }
                for (const [n, v] of ramp) nodeLift[n] = Math.max(nodeLift[n], v);
            }
            for (let k = 0; k < ne; k++) liftedEdge[k] = underpass[k] || nodeLift[ea[k]] > 0.02 || nodeLift[eb[k]] > 0.02 ? 1 : 0;
            // Adjacent sections of the same carriageway share one cross-section through each bend.
            // Include incoming one-way edges when looking up the neighbour across an OSM node.
            const ends = new Map();
            for (let k = 0; k < ne; k++) {
                if (eflag[k] & 2) continue;
                for (const n of [ea[k], eb[k]]) {
                    if (ndeg[n] !== 2) continue;
                    if (!ends.has(n)) ends.set(n, []);
                    ends.get(n).push(k);
                }
            }
            roadJoins.clear();
            const outward = (k, n) => {
                const p = epts[k], a = ea[k] === n ? 0 : p.length - 2, b = a === 0 ? 2 : a - 2;
                return [p[b] - p[a], p[b + 1] - p[a + 1]];
            };
            for (let k = 0; k < ne; k++) {
                const p = epts[k], normals = new Float32Array(p.length);
                for (let i = 0; i < p.length; i += 2) {
                    let before = i ? [p[i] - p[i - 2], p[i + 1] - p[i - 1]] : null;
                    let after = i + 2 < p.length ? [p[i + 2] - p[i], p[i + 3] - p[i + 1]] : null;
                    if (!before || !after) {
                        const n = i ? eb[k] : ea[k], other = ends.get(n)?.find(edge => edge !== k);
                        if (other !== undefined) {
                            const v = outward(other, n);
                            if (!before) before = [-v[0], -v[1]]; else after = v;
                        }
                    }
                    before ||= after;
                    after ||= before;
                    const a = Math.hypot(...before) || 1, b = Math.hypot(...after) || 1;
                    const ax = before[0] / a, az = before[1] / a, bx = after[0] / b, bz = after[1] / b;
                    const divisor = Math.max(0.55, 1 + ax * bx + az * bz);
                    normals[i] = -(az + bz) / divisor;
                    normals[i + 1] = (ax + bx) / divisor;
                }
                roadJoins.set(k, normals);
            }
            buildSignals();
        }

        // Big crossings get traffic lights: two phases, each approach belongs to one of them
        function buildSignals() {
            const inc = new Map();
            for (let k = 0; k < ea.length; k++) {
                if (eflag[k] & 2 || ecls[k] > 5 || ebr[k] > 0 || liftedEdge[k]) continue;
                for (const n of [ea[k], eb[k]]) {
                    let a = inc.get(n);
                    if (!a) inc.set(n, (a = []));
                    a.push(k);
                }
            }
            sigMap = new Map();
            sigCell = new Map();
            for (const [n, list] of inc) {
                if (list.length < 3) continue;
                let major = 0;
                let mid = 0;
                let minK = list[0];
                for (const k of list) {
                    if (ecls[k] <= 3) major++;
                    if (ecls[k] <= 4) mid++;
                    if (ecls[k] < ecls[minK]) minK = k;
                }
                if (!(ecls[minK] <= 2 && major >= 3)) continue; // only the big crossings (about a thousand in the metro area)
                const dirOf = (k) => {
                    const p = epts[k];
                    const np = p.length / 2;
                    return ea[k] === n ? [p[2] - p[0], p[3] - p[1]] : [p[2 * np - 4] - p[2 * np - 2], p[2 * np - 3] - p[2 * np - 1]];
                };
                const r = dirOf(minK);
                const rl = Math.hypot(r[0], r[1]) || 1;
                const sig = { n, officer: ((n * 2654435761) >>> 0) % 4 === 0, x: NXs[n], z: NZs[n], off: (n * 37) % 44, g: new Map(), dirs: [], hw: junctionWidth[n] };
                for (const k of list) {
                    // The short link between two halves of a divided junction is inside the intersection.
                    const other = ea[k] === n ? eb[k] : ea[k];
                    if (ndeg[other] >= 3 && elen[k] < sig.hw + junctionWidth[other] + 11) continue;
                    const d = dirOf(k);
                    const l = Math.hypot(d[0], d[1]) || 1;
                    const cos = (d[0] * r[0] + d[1] * r[1]) / (l * rl);
                    sig.g.set(k, Math.abs(cos) >= 0.7071 ? 0 : 1);
                    sig.dirs.push({ k, dx: d[0] / l, dz: d[1] / l, hw: edgeWidth(k) / 2 });
                }
                if (!sig.dirs.length) continue;
                sigMap.set(n, sig);
                const ck = cellKey(Math.floor(sig.x / CELL), Math.floor(sig.z / CELL));
                let ca = sigCell.get(ck);
                if (!ca) sigCell.set(ck, (ca = []));
                ca.push(sig);
            }
        }
        // decode one tile of building footprints: [h*2, nPoints, x0, z0, dx1, dz1, ...] in decimetres
        function addBuildings(B, tile, styles = [], landmarks = [], roofPlanes) {
            let styleIndex = 0;
            for (let i = 0, record = 0; i < B.length; record++) {
                const h = B[i] / 2;
                const np = B[i + 1];
                let px = B[i + 2];
                let pz = B[i + 3];
                const pts = new Float32Array(np * 2);
                pts[0] = px / 10;
                pts[1] = pz / 10;
                let sx = pts[0];
                let sz = pts[1];
                for (let j = 1; j < np; j++) {
                    px += B[i + 4 + 2 * (j - 1)];
                    pz += B[i + 5 + 2 * (j - 1)];
                    pts[2 * j] = px / 10;
                    pts[2 * j + 1] = pz / 10;
                    sx += pts[2 * j];
                    sz += pts[2 * j + 1];
                }
                i += 4 + 2 * (np - 1);
                const cx = sx / np;
                const cz = sz / np;
                const ck = chunkKey(Math.floor(cx / CH), Math.floor(cz / CH));
                let ba = bChunk.get(ck);
                if (!ba) bChunk.set(ck, (ba = []));
                // A tile's network arrival order must never change the painted city.
                const id = (Math.imul(Math.round(cx * 10), 73856093) ^ Math.imul(Math.round(cz * 10), 19349663)) >>> 0;
                let style;
                if (styles[styleIndex] === record) {
                    style = styles[styleIndex + 1];
                    styleIndex += 2;
                }
                if (landmarks.includes(record)) continue;
                const recordData={id,h,pts,cx,cz,tile,style,bounds:footprintBounds(pts)};
                const roof = roofPlanes?.[record];
                if (roof) {
                    recordData.roof = roof;
                    const length = Math.hypot(roof[0],1,roof[1]);
                    recordData.roofNormal = [-roof[0]/length,1/length,-roof[1]/length];
                }
                ba.push(recordData);
                indexLot(recordData,true);
                tile.chunks.add(ck);
                const hk = cellKey(Math.floor(cx / 24), Math.floor(cz / 24));
                bHash.set(hk, (bHash.get(hk) || 0) + 1);
                tile.cells.set(hk, (tile.cells.get(hk) || 0) + 1);
            }
        }
        const bTileOfChunk = (cx, cz) => [Math.floor((cx * CH) / bTileSize), Math.floor((cz * CH) / bTileSize)];
        // true once the tile's buildings are in memory; starts the download the first time
        function bTileReady(tx, tz) {
            const key = `${tx}_${tz}`;
            const st = bTiles.get(key);
            if (!bIndex[key]) return true;
            if (st && (st.ready || st.retryAt > performance.now())) return true;
            if (st && !st.retryAt) return false;
            const tile = { tx, tz, chunks: new Set(), cells: new Map(), controller: new AbortController() };
            bTiles.set(key, tile);
            fetch(`assets/map/b/${key}.json`, { signal: tile.controller.signal })
                .then((r) => {
                    if (!r.ok) throw new Error(String(r.status));
                    return r.json();
                })
                .then((j) => {
                    if (bTiles.get(key) !== tile) return;
                    addBuildings(j.b, tile, j.styles, j.landmarks, j.roofPlanes);
                    tile.ready = true;
                    // chunks built before the tile arrived must be rebuilt with their buildings
                    for (const ck of [...chunks.keys()]) {
                        const kx = Math.floor(ck / 2048) - 1024;
                        const kz = (ck % 2048) - 1024;
                        const [ttx, ttz] = bTileOfChunk(kx, kz);
                        if (`${ttx}_${ttz}` === key) staleChunks.add(ck);
                    }
                })
                .catch(() => { tile.retryAt = performance.now() + 15000; });
            return false;
        }
        function evictBuildingTiles(cx, cz) {
            const [tx, tz] = bTileOfChunk(cx, cz);
            for (const [key, tile] of bTiles) {
                if (Math.abs(tile.tx - tx) <= 1 && Math.abs(tile.tz - tz) <= 1) continue;
                if (!tile.ready) tile.controller.abort();
                for (const ck of tile.chunks) {
                    const remaining = bChunk.get(ck).filter(b=>{
                        if (b.tile !== tile) return true;
                        indexLot(b,false);
                        return false;
                    });
                    if (remaining.length) bChunk.set(ck, remaining);
                    else bChunk.delete(ck);
                }
                for (const [hk, count] of tile.cells) {
                    const remaining = bHash.get(hk) - count;
                    if (remaining) bHash.set(hk, remaining);
                    else bHash.delete(hk);
                }
                bTiles.delete(key);
            }
        }
        function sampleElevation(T, x, z) {
            const fx = clamp((x - T.x0) / T.dx, 0, T.cols - 1.001);
            const fz = clamp((z - T.z0) / T.dz, 0, T.rows - 1.001);
            const ix = Math.floor(fx);
            const iz = Math.floor(fz);
            const tx = fx - ix;
            const tz = fz - iz;
            const Z = T.z;
            const c = T.cols;
            const a = Z[iz * c + ix];
            const b = Z[iz * c + ix + 1];
            const d = Z[(iz + 1) * c + ix];
            const e = Z[(iz + 1) * c + ix + 1];
            return (a * (1 - tx) + b * tx) * (1 - tz) + (d * (1 - tx) + e * tx) * tz;
        }
        function elevAt(x, z) {
            if (!TERR) return Y0;
            const regional = sampleElevation(TERR, x, z);
            const fine = TERR.detail;
            if (!fine) return regional;
            const dx = x - fine.x0, dz = z - fine.z0;
            const edge = Math.min(dx, dz, (fine.cols-1)*fine.dx-dx, (fine.rows-1)*fine.dz-dz);
            if (edge <= 0) return regional;
            const measured = 1800 + sampleElevation(fine, x, z) / 10;
            return regional + Math.min(1, edge / 40) * (measured - regional);
        }
        const terrainY = (x, z) => (elevAt(x, z) - Y0) * EXAG;
        function roofYAt(b, x, z, fallback) {
            return b.roof ? b.roof[2] + b.roof[0]*(x-b.cx) + b.roof[1]*(z-b.cz) : fallback;
        }
        // how much edge k is raised at s metres along it (bridge decks and the ramps that reach them)
        function edgeLiftAt(k, s) {
            const t = clamp(s / elen[k], 0, 1);
            const a = nodeLift[ea[k]], b = nodeLift[eb[k]];
            if (!ebr[k] && elen[k] > (a + b) * 16) {
                const ramp = (height, distance) => {
                    if (!height) return 0;
                    const u = clamp(1 - distance / (16 * height), 0, 1);
                    return height * u * u * (3 - 2 * u);
                };
                return ramp(a, s) + ramp(b, elen[k] - s);
            }
            return a * (1 - t) + b * t;
        }
        function trenchDepth(k, station) {
            // The grade is an estimate. Ease each approach to the level section under the crossing.
            let distance = Math.min(portalDistance[ea[k]] + station, portalDistance[eb[k]] + elen[k] - station);
            for (const [start, end] of crossingsBelow.get(k) || []) {
                distance = Math.min(distance, Math.max(0, start - station, station - end));
            }
            const u = clamp(1 - distance / APPROACH_LENGTH, 0, 1);
            return 6.4 * u * u * (3 - 2 * u);
        }
        function groundHeight(x, z) {
            const base = terrainY(x, z);
            const nearby = trenchSegments.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
            if (!nearby) return base;
            let depth = 0;
            for (const { k, j, ax, az, tx, tz, length } of nearby) {
                const u = clamp((x - ax) * tx + (z - az) * tz, 0, length);
                const dist = Math.hypot(x - ax - tx * u, z - az - tz * u);
                const half = edgeWidth(k) / 2 + WALK_W[ecls[k]];
                const excavation = trenchDepth(k, ecum[k][j] + u);
                const clearance = Math.min(0.65, excavation * 0.75);
                depth = Math.max(depth, (excavation + clearance) * clamp((half + 4.4 - dist) / 2, 0, 1));
            }
            return base - depth;
        }
        // height of the road surface of edge k at s metres along it (ground position x, z)
        function edgeY(k, s, x, z) {
            const t = clamp(s / elen[k], 0, 1);
            const ground = terrainY(x, z);
            if (underpass[k]) return ground - trenchDepth(k, s);
            let base = ground;
            if (liftedEdge[k]) {
                const n = t < 0.5 ? ea[k] : eb[k];
                const blend = Math.max(0, 1 - Math.min(s, elen[k] - s) / 15);
                if (nodeLift[n] && blend) base += (terrainY(NXs[n], NZs[n]) - base) * blend;
            }
            if (ebr[k]) base = Math.max(base, eg0[k] + (eg1[k] - eg0[k]) * t);
            return base + edgeLiftAt(k, s);
        }
        // height of the driving surface at (x, z): the deck / ramp when the taxi is on one, the ground otherwise
        function surfaceY(x, z) {
            const q = roadQuery(x, z);
            if (q.edge >= 0 && q.surf !== 'off' && liftedEdge[q.edge]) {
                const p = epts[q.edge];
                return edgeY(q.edge, ecum[q.edge][q.seg] + Math.hypot(q.px - p[2 * q.seg], q.pz - p[2 * q.seg + 1]), q.px, q.pz);
            }
            return terrainY(x, z);
        }
        // is (x, z) on the asphalt of any street (side streets included) or within m metres of it?
        function onAsphalt(x, z, m = 0.5, groundOnly = false) {
            const radius = maxRoadHalfWidth + m;
            const c0x = Math.floor((x - radius) / CELL);
            const c1x = Math.floor((x + radius) / CELL);
            const c0z = Math.floor((z - radius) / CELL);
            const c1z = Math.floor((z + radius) / CELL);
            for (let cx = c0x; cx <= c1x; cx++) {
                for (let cz = c0z; cz <= c1z; cz++) {
                    const arr = cellMap.get(cellKey(cx, cz));
                    if (!arr) continue;
                    for (let i = 0; i < arr.length; i += 2) {
                        const k = arr[i];
                        if ((eflag[k] & 2) || (groundOnly && liftedEdge[k])) continue;
                        const j = arr[i + 1];
                        const p = epts[k];
                        const sx = p[2 * j];
                        const sz = p[2 * j + 1];
                        const dx = p[2 * j + 2] - sx;
                        const dz = p[2 * j + 3] - sz;
                        const l2 = dx * dx + dz * dz || 1e-9;
                        let t = ((x - sx) * dx + (z - sz) * dz) / l2;
                        t = t < 0 ? 0 : t > 1 ? 1 : t;
                        if (Math.hypot(x - (sx + dx * t), z - (sz + dz * t)) - edgeWidth(k) / 2 < m) return true;
                    }
                }
            }
            return false;
        }
        // is a bridge deck passing over (x, z), clearly above the taxi? (the decks turn see-through then)
        function bridgeAbove(x, z) {
            if (!MAP.ready) return false;
            const cx = Math.floor(x / CELL);
            const cz = Math.floor(z / CELL);
            for (let ox = -1; ox <= 1; ox++) {
                for (let oz = -1; oz <= 1; oz++) {
                    const arr = cellMap.get(cellKey(cx + ox, cz + oz));
                    if (!arr) continue;
                    for (let i = 0; i < arr.length; i += 2) {
                        const k = arr[i];
                        if (!(ebr[k] > 0 || surfaceDeck[k])) continue;
                        const j = arr[i + 1];
                        const p = epts[k];
                        const x0 = p[2 * j];
                        const z0 = p[2 * j + 1];
                        const dx = p[2 * j + 2] - x0;
                        const dz = p[2 * j + 3] - z0;
                        const l2 = dx * dx + dz * dz || 1e-9;
                        let t = ((x - x0) * dx + (z - z0) * dz) / l2;
                        t = t < 0 ? 0 : t > 1 ? 1 : t;
                        const qx = x0 + dx * t;
                        const qz = z0 + dz * t;
                        if (Math.hypot(x - qx, z - qz) - edgeWidth(k) / 2 > 1.5) continue;
                        if (edgeY(k, ecum[k][j] + t * Math.sqrt(l2), qx, qz) > car.y + 2.5) return true;
                    }
                }
            }
            return false;
        }

        // What is under (x, z)? asphalt, sidewalk/shoulder, or nothing drivable.
        const RQ = { surf: 'off', edge: -1, seg: 0, px: 0, pz: 0, tx: 1, tz: 0, dist: 1e9, hw: 0, cls: 0 };
        function roadQuery(x, z) {
            let roadC = 1e9;
            let walkC = 1e9;
            let bestE = -1;
            let bestS = 0;
            let bpx = 0;
            let bpz = 0;
            let bd = 1e9;
            let brC = 1e9;
            let brE = -1;
            let brS = 0;
            let brX = 0;
            let brZ = 0;
            let brD = 0;
            let nbC = 1e9;
            let nbE = -1;
            let nbS = 0;
            let nbX = 0;
            let nbZ = 0;
            let nbD = 0;
            if (MAP.ready) {
                const cx = Math.floor(x / CELL);
                const cz = Math.floor(z / CELL);
                const localCut = trenchSegments.has(cellKey(cx, cz));
                const queryLevel = localCut && Math.hypot(x - car.x, z - car.z) < 6 ? refRel : 0;
                for (let ox = -1; ox <= 1; ox++) {
                    for (let oz = -1; oz <= 1; oz++) {
                        const arr = cellMap.get(cellKey(cx + ox, cz + oz));
                        if (!arr) continue;
                        for (let i = 0; i < arr.length; i += 2) {
                            const k = arr[i];
                            if (eflag[k] & 2) continue; // tunnels carry no surface
                            const j = arr[i + 1];
                            const p = epts[k];
                            const x0 = p[2 * j];
                            const z0 = p[2 * j + 1];
                            const dx = p[2 * j + 2] - x0;
                            const dz = p[2 * j + 3] - z0;
                            const l2 = dx * dx + dz * dz || 1e-9;
                            let t = ((x - x0) * dx + (z - z0) * dz) / l2;
                            t = t < 0 ? 0 : t > 1 ? 1 : t;
                            const qx = x0 + dx * t;
                            const qz = z0 + dz * t;
                            const d = Math.hypot(x - qx, z - qz);
                            const cls = ecls[k];
                            if (localCut) {
                                const level = underpass[k] ? -trenchDepth(k, ecum[k][j] + t * Math.sqrt(l2)) : 0;
                                if (Math.abs(queryLevel - level) > 1.7) continue;
                            }
                            const rc = d - edgeWidth(k) / 2;
                            const wc = rc - WALK_W[cls];
                            if (wc < walkC) walkC = wc;
                            if (rc < roadC) {
                                roadC = rc;
                                bestE = k;
                                bestS = j;
                                bpx = qx;
                                bpz = qz;
                                bd = d;
                            }
                            if (ebr[k] > 0) {
                                // Parallel decks can overlap in plan. Follow the nearest centreline on the deck.
                                if (brE < 0 || (rc <= 0 && brC <= 0 ? d < brD : rc < brC)) {
                                    brC = rc;
                                    brE = k;
                                    brS = j;
                                    brX = qx;
                                    brZ = qz;
                                    brD = d;
                                }
                            } else if (rc < nbC) {
                                nbC = rc;
                                nbE = k;
                                nbS = j;
                                nbX = qx;
                                nbZ = qz;
                                nbD = d;
                            }
                        }
                    }
                }
            }
            if (brE >= 0 && brC <= 0) {
                // At a crossing, keep the taxi on its current vertical level.
                const bp = epts[brE];
                const lf = edgeY(brE, ecum[brE][brS] + Math.hypot(brX - bp[2 * brS], brZ - bp[2 * brS + 1]), brX, brZ) - terrainY(brX, brZ);
                if (nbC > 0 || Math.abs(refRel - lf) < Math.abs(refRel)) {
                    roadC = brC;
                    bestE = brE;
                    bestS = brS;
                    bpx = brX;
                    bpz = brZ;
                    bd = brD;
                } else {
                    roadC = nbC;
                    bestE = nbE;
                    bestS = nbS;
                    bpx = nbX;
                    bpz = nbZ;
                    bd = nbD;
                }
            }
            RQ.surf = roadC <= 0 ? 'road' : walkC <= 0 ? 'sidewalk' : 'off';
            RQ.edge = bestE;
            RQ.seg = bestS;
            RQ.px = bpx;
            RQ.pz = bpz;
            RQ.dist = bd;
            if (bestE >= 0) {
                const p = epts[bestE];
                const dx = p[2 * bestS + 2] - p[2 * bestS];
                const dz = p[2 * bestS + 3] - p[2 * bestS + 1];
                const l = Math.hypot(dx, dz) || 1;
                RQ.tx = dx / l;
                RQ.tz = dz / l;
                RQ.cls = ecls[bestE];
                RQ.hw = edgeWidth(bestE) / 2;
            }
            return RQ;
        }

        // Closest drivable road point within maxR (used to place landmarks, riders and route ends).
        function snapRoad(x, z, maxR, maxCls) {
            const cx = Math.floor(x / CELL);
            const cz = Math.floor(z / CELL);
            const R = Math.ceil(maxR / CELL);
            let best = null;
            let bd = 1e12;
            for (let ox = -R; ox <= R; ox++) {
                for (let oz = -R; oz <= R; oz++) {
                    const arr = cellMap.get(cellKey(cx + ox, cz + oz));
                    if (!arr) continue;
                    for (let i = 0; i < arr.length; i += 2) {
                        const k = arr[i];
                        if (eflag[k] & 2 || ecls[k] > maxCls) continue;
                        const j = arr[i + 1];
                        const p = epts[k];
                        const x0 = p[2 * j];
                        const z0 = p[2 * j + 1];
                        const dx = p[2 * j + 2] - x0;
                        const dz = p[2 * j + 3] - z0;
                        const l2 = dx * dx + dz * dz || 1e-9;
                        let t = ((x - x0) * dx + (z - z0) * dz) / l2;
                        t = t < 0 ? 0 : t > 1 ? 1 : t;
                        const qx = x0 + dx * t;
                        const qz = z0 + dz * t;
                        const d = Math.hypot(x - qx, z - qz);
                        if (d < bd) {
                            bd = d;
                            const l = Math.sqrt(l2);
                            best = { k, j, px: qx, pz: qz, d, tx: dx / l, tz: dz / l, along: ecum[k][j] + t * l };
                        }
                    }
                }
            }
            return best;
        }

        /* ---------- routing on the real road graph (A*) ---------- */
        let heapP = [];
        let heapN = [];
        function hPush(p, n) {
            let i = heapP.length;
            heapP.push(p);
            heapN.push(n);
            while (i > 0) {
                const par = (i - 1) >> 1;
                if (heapP[par] <= p) break;
                heapP[i] = heapP[par];
                heapN[i] = heapN[par];
                i = par;
            }
            heapP[i] = p;
            heapN[i] = n;
        }
        function hPop() {
            const top = heapN[0];
            const lp = heapP.pop();
            const ln = heapN.pop();
            const len = heapP.length;
            if (len > 0) {
                let i = 0;
                for (;;) {
                    let c = 2 * i + 1;
                    if (c >= len) break;
                    if (c + 1 < len && heapP[c + 1] < heapP[c]) c++;
                    if (heapP[c] >= lp) break;
                    heapP[i] = heapP[c];
                    heapN[i] = heapN[c];
                    i = c;
                }
                heapP[i] = lp;
                heapN[i] = ln;
            }
            return top;
        }
        const arcTime = (k) => elen[k] / (ROAD_V[ecls[k]] * 0.85);
        // returns waypoints [{x, z, v}] from (sx, sz) heading th to the road point nearest (tx, tz)
        function routePath(sx, sz, th, tx, tz) {
            const s = snapRoad(sx, sz, 160, 6);
            const g = snapRoad(tx, tz, 160, 6);
            if (!s || !g) return null;
            gVer++;
            heapP = [];
            heapN = [];
            const fx = Math.cos(th);
            const fz = -Math.sin(th);
            const startNodes = [
                [ea[s.k], s.along],
                [eb[s.k], elen[s.k] - s.along],
            ];
            for (const [nd, d] of startNodes) {
                const behind = (NXs[nd] - sx) * fx + (NZs[nd] - sz) * fz < 0;
                const c = (d + (behind ? 120 : 0)) / 12;
                if (gSeen[nd] !== gVer || c < gCost[nd]) {
                    gSeen[nd] = gVer;
                    gCost[nd] = c;
                    gFrom[nd] = -1;
                    hPush(c + (Math.hypot(NXs[nd] - tx, NZs[nd] - tz) / 25) * 1.6, nd);
                }
            }
            const goalA = ea[g.k];
            const goalB = eb[g.k];
            let goal = -1;
            let guard = 0;
            while (heapN.length && guard++ < 400000) {
                const nd = hPop();
                if (nd === goalA || nd === goalB) {
                    goal = nd;
                    break;
                }
                const base = gCost[nd];
                for (let i = adjStart[nd]; i < adjStart[nd + 1]; i++) {
                    const arc = adjArcs[i];
                    const k = arc >> 1;
                    const to = arc & 1 ? ea[k] : eb[k];
                    const c = base + arcTime(k);
                    if (gSeen[to] !== gVer || c < gCost[to]) {
                        gSeen[to] = gVer;
                        gCost[to] = c;
                        gFrom[to] = arc;
                        hPush(c + (Math.hypot(NXs[to] - tx, NZs[to] - tz) / 25) * 1.6, to);
                    }
                }
            }
            if (goal < 0) return null;
            const arcs = [];
            for (let nd = goal; gFrom[nd] !== -1; ) {
                const arc = gFrom[nd];
                arcs.push(arc);
                const k = arc >> 1;
                nd = arc & 1 ? eb[k] : ea[k];
            }
            arcs.reverse();
            const out = [];
            const pushEdge = (k, rev, from, to) => {
                const p = epts[k];
                const n = p.length / 2;
                const v = ROAD_V[ecls[k]];
                if (!rev) for (let j = from; j <= to; j++) out.push({ x: p[2 * j], z: p[2 * j + 1], v });
                else for (let j = to; j >= from; j--) out.push({ x: p[2 * j], z: p[2 * j + 1], v });
                return n;
            };
            const firstNode = arcs.length ? (arcs[0] & 1 ? eb[arcs[0] >> 1] : ea[arcs[0] >> 1]) : goal;
            // from the snap point to the first node along the start edge
            {
                const k = s.k;
                const p = epts[k];
                const v = ROAD_V[ecls[k]];
                out.push({ x: s.px, z: s.pz, v });
                if (firstNode === ea[k]) for (let j = s.j; j >= 0; j--) out.push({ x: p[2 * j], z: p[2 * j + 1], v });
                else for (let j = s.j + 1; j < p.length / 2; j++) out.push({ x: p[2 * j], z: p[2 * j + 1], v });
            }
            for (const arc of arcs) {
                const k = arc >> 1;
                pushEdge(k, !!(arc & 1), 1, epts[k].length / 2 - 1);
            }
            // from the goal node to the snap point along the goal edge
            {
                const k = g.k;
                const p = epts[k];
                const v = ROAD_V[ecls[k]];
                if (goal === ea[k]) for (let j = 1; j <= g.j; j++) out.push({ x: p[2 * j], z: p[2 * j + 1], v });
                else for (let j = p.length / 2 - 2; j > g.j; j--) out.push({ x: p[2 * j], z: p[2 * j + 1], v });
                out.push({ x: g.px, z: g.pz, v });
            }
            // thin out points that are closer than 5 m, keeping the corners
            const wp = [];
            let last = null;
            for (const q of out) {
                if (!last || Math.hypot(q.x - last.x, q.z - last.z) >= 5) {
                    wp.push(q);
                    last = q;
                }
            }
            return wp;
        }

        async function loadMapData() {
            const get = (n) =>
                fetch(`assets/map/${n}.json`).then((r) => {
                    if (!r.ok) throw new Error(n);
                    return r.json();
                });
            const [roads, terr, bidx] = await Promise.all([get('roads'), get('terrain'), fetch('assets/map/b/index.json').then((r) => (r.ok ? r.json() : { tile: 2048, tiles: {} }))]);
            bIndex = bidx.tiles || {};
            bTileSize = bidx.tile || 2048;
            decodeMap(roads, terr);
            MAP.ready = true; // spatial queries work from here on
        }
        function initWorld() {
            window.addQroRelief?.(THREE, scene, camera, TERR, terrainY);
            const S = startingSpot;
            car.x = S.parkX;
            car.z = S.parkZ;
            car.th = Math.atan2(-S.tz, S.tx);
            car.y = terrainY(car.x, car.z) + 0.2;
            camTh = car.th;
            updateChunks(9);
        }

        /* ---------- landmarks stand next to the real road nearest to their real position ---------- */
        const keepOut = []; // circles where generic buildings are not drawn
        function placeSpots() {
            const rng = mulberry32(777);
            SPOTS.forEach((sp) => {
                const p = toWorld(sp.lat, sp.lng);
                sp.wx = p.x;
                sp.wz = p.z;
                sp.zone = zoneAt(p.x, p.z);
                const s = snapRoad(p.x, p.z, 400, 5) || snapRoad(p.x, p.z, 900, 7);
                let nx = -s.tz;
                let nz = s.tx; // road normal, turned toward the real place
                if ((p.x - s.px) * nx + (p.z - s.pz) * nz < 0) {
                    nx = -nx;
                    nz = -nz;
                }
                sp.ox = s.px;
                sp.oz = s.pz;
                sp.nx = nx;
                sp.nz = nz;
                sp.door = sp.w * 0.4;
                sp.tx = s.tx;
                sp.tz = s.tz;
                const lx = -nz; // local +x runs along the road
                const lz = nx;
                const off = sp.door - sp.w / 2;
                // riders wait on the sidewalk and the taxi parks in the kerb-side lane, next to the landmark door
                const dx0 = s.px + lx * off;
                const dz0 = s.pz + lz * off;
                const s2 = snapRoad(dx0, dz0, 60, 6) || s;
                let n2x = -s2.tz;
                let n2z = s2.tx;
                if ((dx0 - s2.px) * n2x + (dz0 - s2.pz) * n2z < 0) {
                    n2x = -n2x;
                    n2z = -n2z;
                }
                const hw2 = edgeWidth(s2.k) / 2;
                sp.parkX = s2.px + n2x * Math.min(hw2 * 0.55, 2.6);
                sp.parkZ = s2.pz + n2z * Math.min(hw2 * 0.55, 2.6);
                sp.doorX = s2.px + n2x * (hw2 + WALK_W[ecls[s2.k]] * 0.7);
                sp.doorZ = s2.pz + n2z * (hw2 + WALK_W[ecls[s2.k]] * 0.7);
                if (models && sp.model) {
                    const landmark = new THREE.Group();
                    landmark.userData.obstacles = [];
                    scene.add(landmark);
                    models.placeScenery(landmark, sp.model, 0, 0, 0, 0, model => {
                        model.updateWorldMatrix(true, true);
                        model.traverse(node => {
                            if (node.isMesh) chaseClearance?.add(landmark, node);
                        });
                        for (const pier of model.userData.piers || []) indexObstacle(pier, landmark);
                    });
                    sp.group = landmark;
                    return;
                }
                const g = sp.build(rng);
                facadeAtlas?.cladLandmark(g, /Iglesia|Templo|Casa|Convento|Cerro/i.test(sp.name) ? 1 : /Hospital|Aeropuerto|Antea|Estadio/i.test(sp.name) ? 2 : 0);
                g.rotation.y = Math.atan2(-nx, -nz);
                g.position.set(s.px, terrainY(s.px, s.pz), s.pz);
                // Keep the pickup at the kerb while placing the landmark's ground-level parts on its lot.
                g.updateMatrixWorld(true);
                const bases = [];
                g.traverse(part => {
                    if (!part.geometry) return;
                    part.geometry.computeBoundingBox();
                    const bounds = part.geometry.boundingBox, ring = [];
                    const floor = new THREE.Vector3(bounds.min.x,bounds.min.y,bounds.min.z).applyMatrix4(part.matrixWorld);
                    if (floor.y > g.position.y + 2.45) return;
                    for (const [u,v] of [[bounds.min.x,bounds.min.z],[bounds.max.x,bounds.min.z],[bounds.max.x,bounds.max.z],[bounds.min.x,bounds.max.z]]) {
                        const p = new THREE.Vector3(u,bounds.min.y,v).applyMatrix4(part.matrixWorld);
                        ring.push(p.x-s.px,p.z-s.pz);
                    }
                    bases.push(ring);
                });
                let placed = false;
                for (const scale of [1,0.84,0.65,0.5]) {
                    for (const setback of [0,3,6,10,15,22,32,45]) {
                        for (const tangent of [0,-7,7,-15,15,-26,26]) {
                            const x=s.px+nx*setback+lx*tangent,z=s.pz+nz*setback+lz*tangent;
                            if (bases.some(ring=>occupiesStreet(ring.map((v,i)=>v*scale+(i%2?z:x))))) continue;
                            g.scale.setScalar(scale);
                            g.position.set(x,terrainY(x,z),z);
                            placed=true;
                            break;
                        }
                        if (placed) break;
                    }
                    if (placed) break;
                }
                g.visible=placed;
                scene.add(g);
                sp.group = g;
                if (placed) keepOut.push({ x: g.position.x + nx * 18, z: g.position.z + nz * 18, r: Math.max(sp.w / 2, 18) + 12 });
            });
        }
        const inKeepOut = (x, z) => keepOut.some((k) => (x - k.x) ** 2 + (z - k.z) ** 2 < k.r * k.r);

        /* ---------- chunks: terrain, roads, sidewalks, buildings, trees and lamps, streamed around the car ---------- */
        const winCanvas = document.createElement('canvas');
        winCanvas.width = winCanvas.height = 128;
        {
            const g = winCanvas.getContext('2d');
            g.fillStyle = '#000';
            g.fillRect(0, 0, 128, 128);
            const r = mulberry32(31);
            for (let y = 0; y < 8; y++) {
                for (let x = 0; x < 8; x++) {
                    if (r() < 0.42) {
                        g.fillStyle = '#ffcf7a';
                        g.fillRect(x * 16 + 4, y * 16 + 3, 8, 10);
                    }
                }
            }
        }
        const winTex = new THREE.CanvasTexture(winCanvas);
        winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping;
        winTex.repeat.set(1 / 24, 1 / 25.6);
        winTex.magFilter = THREE.NearestFilter;
        const groundMat = new THREE.MeshStandardMaterial({ color: '#0a0f16', roughness: 1 });
        const roadMat = new THREE.MeshStandardMaterial({ color: '#10141c', roughness: 0.95, side: THREE.DoubleSide });
        const walkMat = new THREE.MeshStandardMaterial({ color: '#2a3342', roughness: 0.95, side: THREE.DoubleSide });
        // bridge decks use their own materials so they can turn see-through when the taxi drives underneath
        const deckMat = new THREE.MeshStandardMaterial({ color: '#10141c', roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 1 });
        const deckWalkMat = new THREE.MeshStandardMaterial({ color: '#2a3342', roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 1 });
        window.applyQroSurfaces?.(THREE, renderer, groundMat, roadMat, deckMat);
        window.finishQroWalks?.(THREE, renderer, [walkMat, deckWalkMat]);
        const edgeMat = new THREE.MeshStandardMaterial({ color: '#8e98a6', emissive: '#8e98a6', emissiveIntensity: 0.12, roughness: 0.9, side: THREE.DoubleSide });
        const concreteMat = new THREE.MeshStandardMaterial({ color: '#99948c', roughness: 0.96, side: THREE.DoubleSide });
        window.finishQroConcrete?.(concreteMat);
        const deckPaintMat = edgeMat.clone();
        let deckFade = 1;
        const dashMat = new THREE.MeshStandardMaterial({
            color: '#d9d6a8',
            emissive: '#d9d6a8',
            emissiveIntensity: 0.45,
            side: THREE.DoubleSide,
        });
        const arrowMat = new THREE.MeshStandardMaterial({
            color: '#ffe08a',
            emissive: '#ffd36b',
            emissiveIntensity: 0.9,
            side: THREE.DoubleSide,
        });
        const bldWallMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            emissiveMap: winTex,
            emissive: '#ffffff',
            emissiveIntensity: 0.75,
            roughness: 0.9,
        });
        facadeFronts.push(bldWallMat);
        const bldRoofMat = mat('#262c3c');
        const facadeAtlas = window.createQroFacades?.(THREE, bldWallMat, bldRoofMat);
        if (facadeAtlas) bldRoofMat.map = facadeAtlas.roof;
        // speed limits by OSM road class (km/h)
        const LIMIT = [100, 80, 60, 50, 50, 40, 40, 30];
        const signPoleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6).translate(0, 1.2, 0);
        const signDiscGeo = new THREE.CircleGeometry(0.42, 20);
        const signMats = {};
        function signMat(lim) {
            if (!signMats[lim]) {
                const c = document.createElement('canvas');
                c.width = c.height = 64;
                const g = c.getContext('2d');
                g.fillStyle = '#f4f4f4';
                g.fillRect(0, 0, 64, 64);
                g.strokeStyle = '#d42a2a';
                g.lineWidth = 9;
                g.beginPath();
                g.arc(32, 32, 26, 0, Math.PI * 2);
                g.stroke();
                g.fillStyle = '#111';
                g.font = '800 25px "DM Sans", Arial, sans-serif';
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                g.fillText(String(lim), 32, 34);
                const t = new THREE.CanvasTexture(c);
                signMats[lim] = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
            }
            return signMats[lim];
        }
        const signPoleMat = mat('#8a93a0');
        const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 7, 6).translate(0, 3.5, 0);
        const bulbGeo = new THREE.SphereGeometry(0.35, 8, 6).translate(0, 7.2, 0);
        const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 2, 6).translate(0, 1, 0);
        const crownGeo = new THREE.IcosahedronGeometry(1.4, 1).translate(0, 3.1, 0);
        const poleMat = mat('#3a4150');
        const bulbMat = glow('#ffd98a', 1);
        const trunkMat = mat('#5a3d2b');
        const crownMat = mat('#2f7a4f');
        const crownMat2 = mat('#b58ae0');
        const streetscape = window.createQroStreetscape?.(THREE, scene, mulberry32);
        const WALL_COLORS = [
            [0.49, 0.39, 0.31],
            [0.45, 0.25, 0.17],
            [0.51, 0.47, 0.38],
            [0.52, 0.32, 0.36],
            [0.32, 0.42, 0.49],
            [0.45, 0.37, 0.48],
            [0.52, 0.41, 0.18],
        ];

        function accNew() {
            return { p: [], n: [], u: [], c: [] };
        }
        function accGeo(a, withColor) {
            if (!a.p.length) return null;
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3));
            g.setAttribute('normal', new THREE.Float32BufferAttribute(a.n, 3));
            if (a.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(a.u, 2));
            else {
                // one texture tile per 4 m of ground, for the retro (textured) graphics mode
                const uv = new Float32Array((a.p.length / 3) * 2);
                for (let i = 0, j = 0; i < a.p.length; i += 3, j += 2) {
                    uv[j] = a.p[i] * 0.25;
                    uv[j + 1] = a.p[i + 2] * 0.25;
                }
                g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
            }
            if (withColor) g.setAttribute('color', new THREE.Float32BufferAttribute(a.c, 3));
            return g;
        }
        // flat quad facing up (a, b, c, d in order)
        function flatQuad(a, v0, v1, v2, v3) {
            const idx = [v0, v1, v2, v0, v2, v3];
            for (const v of idx) {
                a.p.push(v[0], v[1], v[2]);
                a.n.push(0, 1, 0);
            }
        }
        // a band along one road segment between lateral offsets o0..o1, draped over the terrain
        // (k, s0, s1: when the segment belongs to a bridge edge, s is the distance along it and the band rides the deck)
        function sharedOffset(k, station, offset) {
            const fromStart = station < elen[k] * 0.5;
            const node = fromStart ? ea[k] : eb[k];
            if (ndeg[node] !== 2) return offset;
            const reach = Math.min(15, elen[k] * 0.5);
            const blend = 1 - Math.min(1, (fromStart ? station : elen[k] - station) / (reach || 1));
            if (!blend) return offset;
            const hw = edgeWidth(k) / 2, d = Math.abs(offset);
            const joint = d <= hw ? joinHalf[node] * d / hw
                : joinHalf[node] + joinWalk[node] * (d - hw) / (WALK_W[ecls[k]] || 1);
            return offset + (Math.sign(offset) * joint - offset) * blend;
        }
        function band(a, x0, z0, x1, z1, o0, o1, yo, k = -1, s0 = 0, s1 = 0, pavement = null, side = null) {
            const dx = x1 - x0;
            const dz = z1 - z0;
            const l = Math.hypot(dx, dz) || 1;
            const nx = -dz / l;
            const nz = dx / l;
            const raised = k >= 0 && liftedEdge[k] === 1;
            const pt = (x, z, o, s) => {
                const width = k < 0 ? o : sharedOffset(k, s, o);
                const px = x + (side ? side(s, 0) : nx) * width;
                const pz = z + (side ? side(s, 1) : nz) * width;
                const grade = pavement ? pavement(s, o) : raised ? edgeY(k, s, px, pz) : terrainY(px, pz);
                return [px, grade + yo, pz];
            };
            if (a.paving) {
                // Junction fans use world coordinates. Street slabs follow the path around bends.
                completeWalkUV(a);
                const along = k >= 0 ? s0 : x0 * dx / l + z0 * dz / l;
                const lateral = d => k >= 0 ? Math.abs(d) - edgeWidth(k) / 2 : d;
                const u = lateral(o0), v = lateral(o1);
                a.u.push(along,u, along,v, along+l,v, along,u, along+l,v, along+l,u);
            }
            flatQuad(a, pt(x0, z0, o0, s0), pt(x0, z0, o1, s0), pt(x1, z1, o1, s1), pt(x1, z1, o0, s1));
        }
        // a vertical strip (bridge side), facing outwards along (nx, nz)
        function skirt(a, x0, z0, ya0, yb0, x1, z1, ya1, yb1, nx, nz) {
            const q = [[x0, ya0, z0], [x1, ya1, z1], [x1, yb1, z1], [x0, yb0, z0]];
            for (const v of [q[0], q[1], q[2], q[0], q[2], q[3]]) {
                a.p.push(v[0], v[1], v[2]);
                a.n.push(nx, 0, nz);
            }
        }
        function emitBox(walls, caps, cx, cz, w, d, ang, y0, h, col) {
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const corner = (sx, sz) => [cx + ca * sx * w * 0.5 - sa * sz * d * 0.5, cz + sa * sx * w * 0.5 + ca * sz * d * 0.5];
            const c = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
            const off = ((cx * 7.3 + cz * 3.1) % 24) + 24;
            for (let i = 0; i < 4; i++) {
                const A = c[i];
                const Bc = c[(i + 1) % 4];
                const len = Math.hypot(Bc[0] - A[0], Bc[1] - A[1]);
                const nx = (Bc[1] - A[1]) / len;
                const nz = -(Bc[0] - A[0]) / len;
                const q = [
                    [A[0], y0, A[1], off, 0],
                    [Bc[0], y0, Bc[1], off + len, 0],
                    [Bc[0], y0 + h, Bc[1], off + len, h],
                    [A[0], y0 + h, A[1], off, h],
                ];
                for (const v of [q[0], q[2], q[1], q[0], q[3], q[2]]) {
                    walls.p.push(v[0], v[1], v[2]);
                    walls.n.push(nx, 0, nz);
                    walls.u.push(v[3], v[4]);
                    walls.c.push(col[0], col[1], col[2]);
                }
            }
            const top = [c[0], c[2], c[1], c[0], c[3], c[2]];
            for (const v of top) {
                caps.p.push(v[0], y0 + h, v[1]);
                caps.n.push(0, 1, 0);
            }
        }

        const chunks = new Map();
        function placeTacoStand(group, segs, x0, z0, lamps, signs, trees, rng) {
            if (!models) return;
            const firstSide = rng() < .5 ? -1 : 1;
            for (const setback of [2.8, 4.8]) for (const side of [firstSide,-firstSide]) {
                for (let i = 0; i < segs.length; i += 2) {
                    const k = segs[i], j = segs[i + 1], pts = epts[k];
                    if (ecls[k] < 2 || ecls[k] > 6 || liftedEdge[k] || eflag[k] & 2 || !WALK_W[ecls[k]]) continue;
                    const ax = pts[j * 2], az = pts[j * 2 + 1];
                    const dx = pts[j * 2 + 2] - ax, dz = pts[j * 2 + 3] - az;
                    const len = Math.hypot(dx, dz);
                    if (len < 12) continue;
                    const tx = dx / len, tz = dz / len;
                    const offset = (edgeWidth(k) / 2 + WALK_W[ecls[k]] + setback) * side;
                    const x = ax + dx / 2 - tz * offset, z = az + dz / 2 + tx * offset;
                    if (x < x0 + 3 || x > x0 + CH - 3 || z < z0 + 3 || z > z0 + CH - 3 || inKeepOut(x, z) || onAsphalt(x, z, 2.5)) continue;
                    if (lamps.concat(trees).some(([px, , pz]) => Math.hypot(x - px, z - pz) < 2.4) ||
                        signs.some(([px, pz]) => Math.hypot(x - px, z - pz) < 2.4)) continue;
                    const corners = [];
                    let clear = true;
                    const y = terrainY(x, z);
                    for (const [u, v] of [[-1.55, -1], [1.55, -1], [1.55, 1], [-1.55, 1], [0, 0], [-1.55, 0], [1.55, 0], [0, -1], [0, 1]]) {
                        const px = x + tx * u - tz * v, pz = z + tz * u + tx * v;
                        if (insideBuilding(px, pz) || Math.abs(terrainY(px, pz) - y) > 0.15) clear = false;
                        if (corners.length < 8) corners.push(px, pz);
                    }
                    if (!clear || occupiesStreet(corners)) continue;
                    indexObstacle(corners, group);
                    const kind = rng() < .5 ? 'puesto_pastor' : 'puesto_guisado';
                    group.userData.vendor = { x, z, kind };
                    models.placeScenery(group, kind, x, y + .06, z, -Math.atan2(tz, tx));
                    return;
                }
            }
        }
        // Clip each sidewalk and parapet against the asphalt triangles at its own level.
        function completeWalkUV(surface) {
            for (let i = (surface.u.length / 2) * 3; i < surface.p.length; i += 3) {
                surface.u.push(surface.p[i], surface.p[i + 2]);
            }
        }
        function roadsideClipper(roads, decks, verges, ownerKey) {
            const bins = new Map(),
                size = 16;
            const cell = (v) => Math.floor(v / size);
            function index(positions) {
                for (let i = 0; i < positions.length; i += 9) {
                    const [a, b, c] = [0, 3, 6].map((j) => positions.slice(i + j, i + j + 3));
                    const det = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
                    if (Math.abs(det) < 0.0001) continue;
                    const mx = ((b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])) / det;
                    const mz = ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / det;
                    const mask = {
                        planes: [],
                        x0: Math.min(a[0], b[0], c[0]),
                        x1: Math.max(a[0], b[0], c[0]),
                        z0: Math.min(a[2], b[2], c[2]),
                        z1: Math.max(a[2], b[2], c[2]),
                    };
                    for (const [v, w] of [
                        [a, b],
                        [b, c],
                        [c, a],
                    ]) {
                        const dx = w[0] - v[0],
                            dz = w[2] - v[2],
                            n = Math.sign(det) / Math.hypot(dx, dz);
                        mask.planes.push([-dz * n, 0, dx * n, v, 0]);
                    }
                    mask.planes.push([-mx, 1, -mz, a, 0.32], [mx, -1, mz, a, 1.05]);
                    for (let x = cell(mask.x0); x <= cell(mask.x1); x++)
                        for (let z = cell(mask.z0); z <= cell(mask.z1); z++) {
                            const key = cellKey(x, z);
                            if (!bins.has(key)) bins.set(key, []);
                            bins.get(key).push(mask);
                        }
                }
            }
            index(roads.p);
            index(decks.p);
            // Segments are streamed by midpoint. Include the portions of neighbouring chunks touching this verge.
            let minX = Infinity,
                maxX = -Infinity,
                minZ = Infinity,
                maxZ = -Infinity;
            for (const surface of verges)
                for (let i = 0; i < surface.p.length; i += 3) {
                    minX = Math.min(minX, surface.p[i]);
                    maxX = Math.max(maxX, surface.p[i]);
                    minZ = Math.min(minZ, surface.p[i + 2]);
                    maxZ = Math.max(maxZ, surface.p[i + 2]);
                }
            const seen = new Set(),
                remote = accNew();
            for (let x = Math.floor((minX - 36) / CELL); x <= Math.floor((maxX + 36) / CELL); x++)
                for (let z = Math.floor((minZ - 36) / CELL); z <= Math.floor((maxZ + 36) / CELL); z++) {
                    const nearby = cellMap.get(cellKey(x, z)) || [];
                    for (let i = 0; i < nearby.length; i += 2) {
                        const k = nearby[i],
                            j = nearby[i + 1],
                            pts = epts[k],
                            ax = pts[2 * j],
                            az = pts[2 * j + 1],
                            bx = pts[2 * j + 2],
                            bz = pts[2 * j + 3];
                        const id = k + ':' + j;
                        if (
                            eflag[k] & 2 ||
                            chunkKey(Math.floor((ax + bx) / (2 * CH)), Math.floor((az + bz) / (2 * CH))) ===
                                ownerKey ||
                            seen.has(id)
                        )
                            continue;
                        seen.add(id);
                        const L = Math.hypot(bx - ax, bz - az),
                            hw = edgeWidth(k) / 2,
                            yo = 0.12 + (7 - ecls[k]) * 0.012,
                            start = ecum[k][j];
                        if (L < 0.2) continue;
                        const normals = roadJoins.get(k),
                            side = normals
                                ? (s, axis) =>
                                      normals[2 * j + axis] +
                                      ((normals[2 * j + 2 + axis] - normals[2 * j + axis]) * (s - start)) / L
                                : null;
                        const steps = Math.ceil(L / 10);
                        for (let q = 0; q < steps; q++) {
                            const t = q / steps,
                                u = (q + 1) / steps;
                            band(
                                remote,
                                ax + (bx - ax) * t,
                                az + (bz - az) * t,
                                ax + (bx - ax) * u,
                                az + (bz - az) * u,
                                -hw,
                                hw,
                                yo,
                                k,
                                start + t * L,
                                start + u * L,
                                null,
                                side,
                            );
                        }
                        for (const [n, at] of [
                            [ea[k], j === 0],
                            [eb[k], 2 * j + 4 === pts.length],
                        ]) {
                            if (!at || ndeg[n] < 3 || junctionOwner[n] !== k) continue;
                            const rx = NXs[n],
                                rz = NZs[n],
                                r = junctionWidth[n],
                                station = n === ea[k] ? 0 : elen[k];
                            const pt = (x, z) => [x, edgeY(k, station, x, z) + yo + 0.005, z];
                            for (let t = 0; t < 14; t++) {
                                const v = (t * 2 * Math.PI) / 14,
                                    w = ((t + 1) * 2 * Math.PI) / 14;
                                remote.p.push(
                                    ...pt(rx, rz),
                                    ...pt(rx + r * Math.cos(v), rz + r * Math.sin(v)),
                                    ...pt(rx + r * Math.cos(w), rz + r * Math.sin(w)),
                                );
                            }
                        }
                    }
                }
            index(remote.p);
            function subtract(poly, mask) {
                const cuts = [];
                for (const plane of mask.planes) {
                    const [nx, ny, nz, a, margin] = plane;
                    const distance = (v) => nx * (v[0] - a[0]) + ny * (v[1] - a[1]) + nz * (v[2] - a[2]) + margin;
                    const ds = poly.map(distance);
                    if (ds.every((d) => d <= 0.00001)) return [poly];
                    if (ds.some((d) => d < 0)) cuts.push(distance);
                }
                const pieces = [];
                for (const distance of cuts) {
                    const inside = [],
                        outside = [],
                        ds = poly.map(distance);
                    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
                        const a = poly[j],
                            b = poly[i],
                            da = ds[j],
                            db = ds[i];
                        if (da < 0 !== db < 0) {
                            const t = da / (da - db),
                                v = a.map((n, k) => n + t * (b[k] - n));
                            inside.push(v);
                            outside.push(v);
                        }
                        (db >= 0 ? inside : outside).push(b);
                    }
                    if (outside.length >= 3) pieces.push(outside);
                    if (inside.length < 3) break;
                    poly = inside;
                }
                return pieces;
            }
            return (surface) => {
                const out = accNew();
                for (let i = 0; i < surface.p.length; i += 9) {
                    const tri = [0, 3, 6].map((j) => surface.p.slice(i + j, i + j + 3)),
                        normal = surface.n.slice(i, i + 3);
                    const xs = tri.map((v) => v[0]),
                        zs = tri.map((v) => v[2]),
                        x0 = Math.min(...xs),
                        x1 = Math.max(...xs),
                        z0 = Math.min(...zs),
                        z1 = Math.max(...zs);
                    if (surface.u.length)
                        for (let j = 0; j < 3; j++)
                            tri[j].push(...surface.u.slice((2 * i) / 3 + 2 * j, (2 * i) / 3 + 2 * j + 2));
                    let polys = [tri];
                    const used = new Set();
                    for (let x = cell(x0); polys.length && x <= cell(x1); x++)
                        for (let z = cell(z0); polys.length && z <= cell(z1); z++) {
                            for (const m of bins.get(cellKey(x, z)) || []) {
                                if (used.has(m) || m.x1 < x0 || m.x0 > x1 || m.z1 < z0 || m.z0 > z1) continue;
                                used.add(m);
                                polys = polys.flatMap((poly) => subtract(poly, m));
                                if (!polys.length) break;
                            }
                        }
                    for (const poly of polys)
                        for (let j = 1; j + 1 < poly.length; j++)
                            for (const v of [poly[0], poly[j], poly[j + 1]]) {
                                out.p.push(v[0], v[1], v[2]);
                                out.n.push(...normal);
                                if (v.length === 5) out.u.push(v[3], v[4]);
                            }
                }
                return out;
            };
        }
        const rightOfWayCells = new Map();
        const buildingSetbacks = new WeakMap();
        function rectangle(x, z, half) {
            return [x - half, z - half, x + half, z - half, x + half, z + half, x - half, z + half];
        }
        function containsXZ(ring, x, z) {
            let inside = false;
            for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
                if (
                    ring[i + 1] > z !== ring[j + 1] > z &&
                    x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]
                )
                    inside = !inside;
            }
            return inside;
        }
        function intersectsXZ(a, b) {
            if (containsXZ(a, b[0], b[1]) || containsXZ(b, a[0], a[1])) return true;
            for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2)
                for (let q = 0, p = b.length - 2; q < b.length; p = q, q += 2) {
                    const dx = a[i] - a[j],
                        dz = a[i + 1] - a[j + 1],
                        ex = b[q] - b[p],
                        ez = b[q + 1] - b[p + 1];
                    const det = dx * ez - dz * ex;
                    if (Math.abs(det) < 1e-9) continue;
                    const x = b[p] - a[j],
                        z = b[p + 1] - a[j + 1],
                        t = (x * ez - z * ex) / det,
                        u = (x * dz - z * dx) / det;
                    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return true;
                }
            return false;
        }
        function footprintBounds(p) {
            let x0 = Infinity,
                x1 = -Infinity,
                z0 = Infinity,
                z1 = -Infinity;
            for (let i = 0; i < p.length; i += 2) {
                x0 = Math.min(x0, p[i]);
                x1 = Math.max(x1, p[i]);
                z0 = Math.min(z0, p[i + 1]);
                z1 = Math.max(z1, p[i + 1]);
            }
            return { x0, x1, z0, z1 };
        }
        function rightOfWayCell(cx, cz) {
            const id = cellKey(cx, cz);
            if (rightOfWayCells.has(id)) return rightOfWayCells.get(id);
            const masks = [],
                seen = new Set(),
                nodes = new Set();
            const x0 = cx * CELL,
                z0 = cz * CELL,
                x1 = x0 + CELL,
                z1 = z0 + CELL;
            function add(p, road = -1) {
                const b = footprintBounds(p);
                if (b.x0 <= x1 && b.x1 >= x0 && b.z0 <= z1 && b.z1 >= z0) masks.push({ ...b, p, road });
            }
            const reach = Math.ceil(((maxRoadHalfWidth + 4) * 2) / CELL);
            for (let x = cx - reach; x <= cx + reach; x++)
                for (let z = cz - reach; z <= cz + reach; z++) {
                    const parts = cellMap.get(cellKey(x, z)) || [];
                    for (let n = 0; n < parts.length; n += 2) {
                        const k = parts[n],
                            j = parts[n + 1],
                            key = k + epts.length * j;
                        if (seen.has(key) || eflag[k] & 2) continue;
                        seen.add(key);
                        const p = epts[k],
                            ax = p[2 * j],
                            az = p[2 * j + 1],
                            dx = p[2 * j + 2] - ax,
                            dz = p[2 * j + 3] - az;
                        const length = Math.hypot(dx, dz),
                            hw = edgeWidth(k) / 2,
                            half = hw + (WALK_W[ecls[k]] || 0),
                            norm = roadJoins.get(k);
                        if (
                            length < 0.2 ||
                            Math.min(ax, ax + dx) > x1 + half * 2 + 1 ||
                            Math.max(ax, ax + dx) < x0 - half * 2 - 1 ||
                            Math.min(az, az + dz) > z1 + half * 2 + 1 ||
                            Math.max(az, az + dz) < z0 - half * 2 - 1
                        )
                            continue;
                        const sections = Math.ceil(length / 10);
                        function side(t, sign) {
                            const off = (sharedOffset(k, ecum[k][j] + t * length, half) + 0.2) * sign;
                            const nx = norm ? norm[2 * j] + (norm[2 * j + 2] - norm[2 * j]) * t : -dz / length;
                            const nz = norm ? norm[2 * j + 1] + (norm[2 * j + 3] - norm[2 * j + 1]) * t : dx / length;
                            return [ax + dx * t + nx * off, az + dz * t + nz * off];
                        }
                        for (let a = 0; a < sections; a++) {
                            const t = a / sections,
                                u = (a + 1) / sections;
                            add([...side(t, -1), ...side(t, 1), ...side(u, 1), ...side(u, -1)], k);
                        }
                        for (const node of [ea[k], eb[k]]) {
                            if (nodes.has(node) || ndeg[node] < 3) continue;
                            nodes.add(node);
                            const radius = junctionWidth[node] + (WALK_W[ecls[junctionOwner[node]]] || 0) + 0.25,
                                disc = [];
                            for (let a = 0; a < 14; a++)
                                disc.push(
                                    NXs[node] + Math.cos((a * 2 * Math.PI) / 14) * radius,
                                    NZs[node] + Math.sin((a * 2 * Math.PI) / 14) * radius,
                                );
                            add(disc, junctionOwner[node]);
                        }
                    }
                }
            for (let x = Math.floor(x0 / CH) - 1; x <= Math.floor(x1 / CH) + 1; x++)
                for (let z = Math.floor(z0 / CH) - 1; z <= Math.floor(z1 / CH) + 1; z++) {
                    const details = roadDetails.get(chunkKey(x, z));
                    if (!details) continue;
                    for (const ring of details.islands) add(ring.flatMap((v) => [v.x, v.y]));
                    for (const [ax, az, bx, bz] of details.driveways) {
                        const l = Math.hypot(bx - ax, bz - az) || 1,
                            dx = (-(bz - az) * 1.6) / l,
                            dz = ((bx - ax) * 1.6) / l;
                        add([ax + dx, az + dz, bx + dx, bz + dz, bx - dx, bz - dz, ax - dx, az - dz]);
                    }
                }
            if (rightOfWayCells.size >= 1500) rightOfWayCells.delete(rightOfWayCells.keys().next().value);
            rightOfWayCells.set(id, masks);
            return masks;
        }
        function occupiesStreet(p, groundOnly = false) {
            const b = footprintBounds(p);
            for (let x = Math.floor(b.x0 / CELL); x <= Math.floor(b.x1 / CELL); x++)
                for (let z = Math.floor(b.z0 / CELL); z <= Math.floor(b.z1 / CELL); z++) {
                    for (const m of rightOfWayCell(x, z))
                        if ((!groundOnly || m.road < 0 || !(ebr[m.road] || surfaceDeck[m.road])) &&
                            m.x0 <= b.x1 && m.x1 >= b.x0 && m.z0 <= b.z1 && m.z1 >= b.z0 && intersectsXZ(m.p, p))
                            return true;
                }
            return false;
        }
        function objectInLot(x,z,r) {
            const shape=rectangle(x,z,r);
            for(let ix=Math.floor((x-r)/32);ix<=Math.floor((x+r)/32);ix++) for(let iz=Math.floor((z-r)/32);iz<=Math.floor((z+r)/32);iz++) {
                for(const record of lotCells.get(cellKey(ix,iz))||[]) {
                    const b=record.bounds;
                    if(x+r<b.x0||x-r>b.x1||z+r<b.z0||z-r>b.z1)continue;
                    const fit=clearBuilding(record);
                    if(fit && intersectsXZ(shape,fit.pts))return true;
                }
            }
            return insideBuilding(x,z);
        }
        function clearBuilding(b) {
            if (inKeepOut(b.cx, b.cz)) return null;
            if (buildingSetbacks.has(b)) return buildingSetbacks.get(b);
            let result = b;
            if (occupiesStreet(b.pts)) {
                result = null;
                for (const scale of [0.93, 0.84, 0.74]) {
                    const p = b.pts.map((v, i) => {
                        const center = i % 2 ? b.cz : b.cx;
                        return v + clamp((center - v) * (1 - scale), -3, 3);
                    });
                    if (!occupiesStreet(p)) {
                        result = { ...b, pts: p };
                        break;
                    }
                }
            }
            buildingSetbacks.set(b, result);
            return result;
        }
        function buildChunk(cx, cz) {
            const key = chunkKey(cx, cz);
            const grp = new THREE.Group();
            grp.userData.obstacles = [];
            grp.userData.floorEntries = [];
            const rng = mulberry32((cx * 73856093) ^ (cz * 19349663) ^ 0x9e3779b9);
            const x0 = cx * CH;
            const z0 = cz * CH;
            // ---- terrain
            {
                const detail = TERR?.detail;
                const fine = detail && x0+CH > detail.x0 && z0+CH > detail.z0 &&
                    x0 < detail.x0+(detail.cols-1)*detail.dx && z0 < detail.z0+(detail.rows-1)*detail.dz;
                let step = fine ? 4 : 8;
                for (let dx = 0; dx < CH / CELL; dx++) for (let dz = 0; dz < CH / CELL; dz++) {
                    if (trenchSegments.has(cellKey(cx * CH / CELL + dx, cz * CH / CELL + dz))) step = 2;
                }
                grp.userData.groundStep = step;
                const S = step;
                const n = CH / S;
                const a = accNew();
                const indices = [];
                for (let i = 0; i <= n; i++) {
                    for (let j = 0; j <= n; j++) {
                        const x = x0 + i * S, z = z0 + j * S;
                        // Leave a shallow bed beneath the surveyed carriageway. The road
                        // ribbon spans its width, whereas the ground resolves interior bumps.
                        const bed = fine && onAsphalt(x, z, 0.5, true) ? 0.65 : 0;
                        a.p.push(x, groundHeight(x, z) - bed, z);
                        const nx = terrainY(x - 1.5, z) - terrainY(x + 1.5, z);
                        const nz = terrainY(x, z - 1.5) - terrainY(x, z + 1.5);
                        const length = Math.hypot(nx, 3, nz);
                        a.n.push(nx / length, 3 / length, nz / length);
                        if (i === n || j === n) continue;
                        const v = i * (n + 1) + j;
                        indices.push(v, v + n + 2, v + n + 1, v, v + 1, v + n + 2);
                    }
                }
                const ground = accGeo(a, false);
                ground.setIndex(indices);
                grp.userData.groundPositions = ground.attributes.position.array;
                const groundTile = new THREE.Mesh(ground, groundMat);
                grp.add(groundTile);
            }
            // ---- roads, sidewalks, lane dashes, lamps and trees
            const roads = accNew();
            const walks = accNew();
            walks.paving = !!models;
            const details = roadDetails.get(key);
            if (details) {
                for (const [ax, az, bx, bz] of details.driveways) band(walks, ax, az, bx, bz, -1.45, 1.45, 0.08);
                for (const ring of details.islands) {
                    for (const face of THREE.ShapeUtils.triangulateShape(ring, [])) {
                        for (const i of face.reverse()) {
                            const v = ring[i];
                            walks.p.push(v.x, terrainY(v.x, v.y) + 0.28, v.y);
                            walks.n.push(0, 1, 0);
                        }
                    }
                }
            }
            const dashes = accNew();
            const edges = accNew();
            const structure = accNew();
            const cutBanks = accNew();
            const rails = accNew();
            const deckRoad = accNew();
            const deckWalk = accNew();
            deckWalk.paving = !!models;
            const deckPaint = accNew();
            const arrows = accNew();
            const lamps = [], cables = [];
            const signs = [];
            const trees = [];
            const walls = accNew();
            const wallStyles = facadeAtlas ? [] : null;
            const caps = accNew();
            const segs = segChunk.get(key) || [];
            const infill = [];
            const jn = new Map();
            for (let i = 0; i < segs.length; i += 2) {
                const k = segs[i];
                if (eflag[k] & 2) continue;
                const j = segs[i + 1];
                const p = epts[k];
                const ax = p[2 * j];
                const az = p[2 * j + 1];
                const bx = p[2 * j + 2];
                const bz = p[2 * j + 3];
                const L = Math.hypot(bx - ax, bz - az);
                if (L < 0.2) continue;
                const cls = ecls[k];
                const hw = edgeWidth(k) / 2;
                const sw = WALK_W[cls];
                const pieces = Math.max(1, Math.ceil(L / Math.min(10, grp.userData.groundStep * 2)));
                const lifted = liftedEdge[k] === 1;
                const onDeck = ebr[k] > 0 || !!surfaceDeck[k];
                const yRoad = 0.12 + (7 - cls) * 0.012; // bigger streets sit a hair above smaller ones where they cross: no flicker
                const cum0 = ecum[k][j];
                const RA = onDeck ? deckRoad : roads;
                const WA = onDeck ? deckWalk : walks;
                const nseg0 = p.length / 2 - 1;
                for (const [node, atEnd] of [[ea[k], j === 0], [eb[k], j === nseg0 - 1]]) {
                    if (atEnd && ndeg[node] >= 3 && junctionOwner[node] === k) jn.set(node, k);
                }
                const joins = roadJoins.get(k);
                const side = joins ? (s, axis) => {
                    const a = j * 2 + axis;
                    return joins[a] + (joins[a + 2] - joins[a]) * clamp((s - cum0) / L, 0, 1);
                } : null;
                // Fill the exterior wedge between two segments of a curved road.
                if (j > 0 && !joins) {
                    const before = Math.atan2(az - p[j * 2 - 1], ax - p[j * 2 - 2]);
                    const after = Math.atan2(bz - az, bx - ax);
                    const turn = Math.atan2(Math.sin(after - before), Math.cos(after - before));
                    if (Math.abs(turn) > 0.035) {
                        const angle = before - Math.sign(turn) * Math.PI / 2;
                        const count = Math.ceil(Math.abs(turn) / 0.32);
                        const vertex = (a) => {
                            const x = ax + hw * Math.cos(a), z = az + hw * Math.sin(a);
                            return [x, edgeY(k, cum0, x, z) + yRoad, z];
                        };
                        for (let i = 0; i < count; i++) {
                            const v0 = vertex(angle + turn * i / count), v1 = vertex(angle + turn * (i + 1) / count);
                            RA.p.push(ax, edgeY(k, cum0, ax, az) + yRoad, az, ...(turn > 0 ? v1 : v0), ...(turn > 0 ? v0 : v1));
                            RA.n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
                        }
                    }
                }
                const trimStart = ndeg[ea[k]] >= 3 ? junctionWidth[ea[k]] + 0.35 : 0;
                const trimEnd = elen[k] - (ndeg[eb[k]] >= 3 ? junctionWidth[eb[k]] + 0.35 : 0);
                const zebraStations = [];
                if (sigMap.get(ea[k])?.g.has(k)) zebraStations.push(junctionWidth[ea[k]] + 3.3);
                if (sigMap.get(eb[k])?.g.has(k)) zebraStations.push(elen[k] - junctionWidth[eb[k]] - 3.3);
                const paintStart = trimStart + (sigMap.get(ea[k])?.g.has(k) ? 5.2 : 0);
                const paintEnd = trimEnd - (sigMap.get(eb[k])?.g.has(k) ? 5.2 : 0);
                for (let q = 0; q < pieces; q++) {
                    const t0 = q / pieces;
                    const t1 = (q + 1) / pieces;
                    const px0 = ax + (bx - ax) * t0;
                    const pz0 = az + (bz - az) * t0;
                    const px1 = ax + (bx - ax) * t1;
                    const pz1 = az + (bz - az) * t1;
                    const s0 = cum0 + L * t0;
                    const s1 = cum0 + L * t1;
                    const sm = (s0 + s1) / 2;
                    const Lq = Math.hypot(px1 - px0, pz1 - pz0) || 1;
                    const ux = (px1 - px0) / Lq;
                    const uz = (pz1 - pz0) / Lq;
                    const nxx = -uz;
                    const nzz = ux;
                    const first = RA.p.length;
                    band(RA, px0, pz0, px1, pz1, -hw, hw, yRoad, k, s0, s1, null, side);
                    // Match the two rendered asphalt triangles exactly, even across a sloping intersection.
                    const pavement = (station, offset) => {
                        const t = (station - s0) / (s1 - s0), v = (offset + hw) / (2 * hw);
                        const A = RA.p[first + 1], B = RA.p[first + 4], C = RA.p[first + 7], D = RA.p[first + 16];
                        return (v >= t ? A * (1 - v) + B * (v - t) + C * t : A * (1 - t) + C * v + D * (t - v)) - yRoad;
                    };
                    // Clip verges and lane paint at the mouths of connected streets.
                    // An unrelated road overhead has different endpoint nodes.
                    const start = Math.max(s0, trimStart), end = Math.min(s1, trimEnd);
                    const approachBand = (target, o0, o1, height, from = start, to = end) => {
                        if (to <= from) return;
                        band(target, px0 + ux * (from - s0), pz0 + uz * (from - s0),
                            px0 + ux * (to - s0), pz0 + uz * (to - s0), o0, o1, height, k, from, to, o0 >= -hw && o1 <= hw ? pavement : null, side);
                    };
                    if (sw > 0) {
                        approachBand(WA, hw, hw + sw, yRoad + 0.105, s0, s1);
                        approachBand(WA, -hw - sw, -hw, yRoad + 0.105, s0, s1);
                        if (models) for (const sd of [-1, 1]) {
                            const curbs = sd > 0 ? RA.p.slice(first + 3, first + 9) : [...RA.p.slice(first, first + 3), ...RA.p.slice(first + 15, first + 18)];
                            const [x, y, z, x1, y1, z1] = curbs;
                            skirt(WA, x, z, y + 0.105, y, x1, z1, y1 + 0.105, y1, -sd*nxx, -sd*nzz);
                            WA.u.push(s0,0,s1,0,s1,-0.105,s0,0,s1,-0.105,s0,-0.105);
                        }
                    }
                    const outline = onDeck ? deckPaint : edges;
                    approachBand(outline, -hw, -hw + 0.18, yRoad + 0.03);
                    approachBand(outline, hw - 0.18, hw, yRoad + 0.03);
                    if (!onDeck && ((underpass[k] && trenchDepth(k, sm) > 0.18) || (lifted && edgeLiftAt(k, sm) > 0.25))) {
                        // sides that close the gap between a ramp and the ground
                        for (const sd of [-1, 1]) {
                            const o = sd * (hw + sw);
                            const xa = px0 + (side ? side(s0, 0) : nxx) * sharedOffset(k, s0, o);
                            const za = pz0 + (side ? side(s0, 1) : nzz) * sharedOffset(k, s0, o);
                            const xb = px1 + (side ? side(s1, 0) : nxx) * sharedOffset(k, s1, o);
                            const zb = pz1 + (side ? side(s1, 1) : nzz) * sharedOffset(k, s1, o);
                            const ya = edgeY(k, s0, xa, za) + 0.08;
                            const yb = edgeY(k, s1, xb, zb) + 0.08;
                            const cap = underpass[k] ? 0.06 : -0.3;
                            skirt(structure, xa, za, ya, terrainY(xa, za) + cap, xb, zb, yb, terrainY(xb, zb) + cap, nxx * sd, nzz * sd);
                            if (underpass[k]) {
                                // Cap the rim to meet the excavated terrain without an open seam behind the wall.
                                const outside = sd * (hw + sw + 4.4);
                                const lip = o + sd * 0.38;
                                const natural = (station, offset) => {
                                    const t = (station-s0)/(s1-s0);
                                    const x = px0 + (px1-px0)*t + (side ? side(station,0) : nxx)*sharedOffset(k,station,offset);
                                    const z = pz0 + (pz1-pz0)*t + (side ? side(station,1) : nzz)*sharedOffset(k,station,offset);
                                    return terrainY(x,z);
                                };
                                band(structure, px0,pz0,px1,pz1, Math.min(o,lip), Math.max(o,lip), cap,k,s0,s1,natural,side);
                                band(cutBanks, px0,pz0,px1,pz1, Math.min(lip,outside), Math.max(lip,outside), cap,k,s0,s1,natural,side);
                            }
                        }
                    }
                    // Extend the structural slab to the abutments, including short OSM connectors within the span.
                    const midX = (px0 + px1) * 0.5, midZ = (pz0 + pz1) * 0.5;
                    const spansCut = !underpass[k] && trenchSegments.has(cellKey(Math.floor(midX / CELL), Math.floor(midZ / CELL))) &&
                        [-hw, 0, hw].some(o => {
                            const x = midX + nxx * o, z = midZ + nzz * o;
                            return terrainY(x, z) - groundHeight(x, z) > 0.3;
                        });
                    if (ebr[k] || spansCut) {
                        // A low parapet marks the outside of the walkable deck; leave connected junctions open.
                        {
                            const start = s0, end = s1;
                            for (const sd of [-1, 1]) {
                                const outer = sd * (hw + sw), inner = outer - sd * 0.32;
                                approachBand(rails, Math.min(inner, outer), Math.max(inner, outer), 0.78, start, end);
                                for (const off of [inner, outer]) {
                                    const xa = px0 + ux * (start - s0) + (side ? side(start, 0) : nxx) * sharedOffset(k, start, off), za = pz0 + uz * (start - s0) + (side ? side(start, 1) : nzz) * sharedOffset(k, start, off);
                                    const xb = px0 + ux * (end - s0) + (side ? side(end, 0) : nxx) * sharedOffset(k, end, off), zb = pz0 + uz * (end - s0) + (side ? side(end, 1) : nzz) * sharedOffset(k, end, off);
                                    const ya = edgeY(k, start, xa, za), yb = edgeY(k, end, xb, zb);
                                    const normal = off === outer ? sd : -sd;
                                    skirt(rails, xa, za, ya + 0.78, ya + 0.08, xb, zb, yb + 0.78, yb + 0.08, nxx * normal, nzz * normal);
                                }
                            }
                        }
                        const SLAB = 0.85;
                        const SPAN = 20;
                        const half = hw + sw;
                        band(structure, px0, pz0, px1, pz1, -half, half, -SLAB, k, s0, s1, null, side);
                        for (const sd of [-1, 1]) {
                            const o = sd * half;
                            const xa = px0 + (side ? side(s0, 0) : nxx) * sharedOffset(k, s0, o), za = pz0 + (side ? side(s0, 1) : nzz) * sharedOffset(k, s0, o);
                            const xb = px1 + (side ? side(s1, 0) : nxx) * sharedOffset(k, s1, o), zb = pz1 + (side ? side(s1, 1) : nzz) * sharedOffset(k, s1, o);
                            const ya = edgeY(k, s0, xa, za), yb = edgeY(k, s1, xb, zb);
                            skirt(structure, xa, za, ya + 0.08, ya - SLAB, xb, zb, yb + 0.08, yb - SLAB, nxx * sd, nzz * sd);
                        }
                        // a pier every 20 m, flush with the wall, only where no street passes underneath
                        const sp = Math.ceil(s0 / SPAN) * SPAN;
                        if (ebr[k] && sp < s1) {
                            const f = (sp - s0) / (s1 - s0);
                            const cxp = px0 + (px1 - px0) * f;
                            const czp = pz0 + (pz1 - pz0) * f;
                            for (const sd of [-1, 1]) {
                                const o = sd * (half - 0.5);
                                const mx = cxp + nxx * o;
                                const mz = czp + nzz * o;
                                const top = edgeY(k, sp, mx, mz) - SLAB + 0.1;
                                const bot = terrainY(mx, mz) - 0.4;
                                if (top - bot < 0.8) continue;
                                const th = 0.9;
                                const wd = 0.6;
                                const C4 = [
                                    [mx - ux * th - uz * wd, mz - uz * th + ux * wd],
                                    [mx + ux * th - uz * wd, mz + uz * th + ux * wd],
                                    [mx + ux * th + uz * wd, mz + uz * th - ux * wd],
                                    [mx - ux * th + uz * wd, mz - uz * th - ux * wd],
                                ];
                                if (occupiesStreet(C4.flat(), true)) continue;
                                for (let fc = 0; fc < 4; fc++) {
                                    const A = C4[fc];
                                    const B = C4[(fc + 1) % 4];
                                    const nl = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
                                    skirt(structure, A[0], A[1], top, bot, B[0], B[1], top, bot, (B[1] - A[1]) / nl, -(B[0] - A[0]) / nl);
                                }
                            }
                        }
                    }
                    if (!onDeck && eone[k] !== 0 && cls <= 6 && q % 3 === 1 && sm - 2.4 >= paintStart && sm + 2.4 <= paintEnd) {
                        // one-way arrow painted on the asphalt, pointing the way traffic must go
                        const ds = eone[k];
                        const aux = ux * ds;
                        const auz = uz * ds;
                        const cxm = (px0 + px1) / 2;
                        const czm = (pz0 + pz1) / 2;
                        const yy = (x, z) => (lifted ? edgeY(k, sm, x, z) : terrainY(x, z)) + 0.27;
                        const lane = clamp(hw * 0.5, 0, 3);
                        for (const lo of ecls[k] <= 3 && hw > 5 ? [-lane, lane] : [0]) {
                            const mx = cxm - auz * lo;
                            const mz = czm + aux * lo;
                            const P = (f, w) => [mx + aux * f - auz * w, 0, mz + auz * f + aux * w];
                            const A = [P(-1.8, -0.3), P(-1.8, 0.3), P(0.2, 0.3), P(0.2, -0.3)];
                            const H = [P(0.2, -1.1), P(0.2, 1.1), P(2.4, 0)];
                            A.forEach((v) => (v[1] = yy(v[0], v[2])));
                            H.forEach((v) => (v[1] = yy(v[0], v[2])));
                            for (const v of [A[0], A[2], A[1], A[0], A[3], A[2], H[0], H[2], H[1]]) {
                                arrows.p.push(v[0], v[1], v[2]);
                                arrows.n.push(0, 1, 0);
                            }
                        }
                    }
                    for (const station of zebraStations) {
                        const from = Math.max(s0, station - 1.3), to = Math.min(s1, station + 1.3);
                        if (from >= to) continue;
                        for (let o = -hw + 0.7; o + 0.55 <= hw - 0.3; o += 1.15) {
                            approachBand(dashes, o, o + 0.55, yRoad + 0.045, from, to);
                        }
                    }
                    if (laneCounts?.[k] || cls <= 4) {
                        const lanes = laneCounts?.[k] || 2;
                        // Keep the dash phase across bends and chunk boundaries along the same edge.
                        for (let stripe = Math.floor(s0 / 9) * 9; stripe < s1; stripe += 9) {
                            const from = Math.max(stripe, s0, paintStart), to = Math.min(stripe + 3, s1, paintEnd);
                            if (from >= to) continue;
                            for (let lane = 1; lane < lanes; lane++) {
                                const offset = -hw + 2 * hw * lane / lanes;
                                approachBand(onDeck ? deckPaint : dashes, offset - 0.08, offset + 0.08, yRoad + 0.03, from, to);
                            }
                        }
                    }
                }
                const tx = (bx - ax) / L;
                const tz = (bz - az) / L;
                // speed-limit signs on the right-hand side, facing oncoming traffic, just after a junction
                if (cls <= 5 && L > 18) {
                    const nseg = epts[k].length / 2 - 1;
                    const lim = LIMIT[cls];
                    const off = hw + sw + 0.8;
                    if (j === 0 && eone[k] !== -1 && elen[k] > 50) {
                        const u = Math.min(22, L * 0.6);
                        signs.push([ax + tx * u - tz * off, az + tz * u + tx * off, Math.atan2(-tx, -tz), lim]);
                    }
                    if (j === nseg - 1 && eone[k] !== 1 && elen[k] > 50) {
                        const u = Math.min(22, L * 0.6);
                        signs.push([bx - tx * u + tz * off, bz - tz * u - tx * off, Math.atan2(tx, tz), lim]);
                    }
                }
                // lamps on the bigger roads, trees on the neighbourhood streets
                if (streetscape && !lifted && !onDeck && cls <= 7) {
                    const interval = cls <= 3 ? 42 : 33;
                    const length = elen[k], count = Math.floor((length - 12) / interval) + 1;
                    const spacing = count > 1 ? (length - 16) / (count - 1) : 0;
                    const side = k % 2 ? -1 : 1;
                    function poleAt(index) {
                        if (length < 16 || index < 0 || index >= count) return null;
                        const station = count === 1 ? length/2 : 8 + index * spacing;
                        pointOnEdge(k,station);
                        const offset = side * (hw+sw+0.77);
                        const x=tp.x-tp.tz*offset, z=tp.z+tp.tx*offset;
                        if(inKeepOut(x,z) || occupiesStreet(rectangle(x,z,0.25))) return null;
                        return [x,terrainY(x,z),z,streetscape.poleType(x,z,cls),Math.atan2(tp.tx*side,tp.tz*side),k,index];
                    }
                    for(let idx=0;idx<count;idx++){
                        const station=count===1?length/2:8+idx*spacing;
                        if(station<cum0 || station>=cum0+L)continue;
                        const pole=poleAt(idx);
                        if(!pole)continue;
                        lamps.push(pole);
                        if(pole[3]!=='concrete')continue;
                        const next=poleAt(idx+1);
                        if(!next || next[3]!=='concrete')continue;
                        cables.push([pole,next]);
                    }
                } else if (!streetscape && !lifted && !onDeck && cls <= 4 && ((i / 2 + Math.floor(ax)) & 1) === 0) {
                    const side = rng() < 0.5 ? -1 : 1;
                    const mx = (ax + bx) / 2 - tz * side * (hw + sw + 0.7);
                    const mz = (az + bz) / 2 + tx * side * (hw + sw + 0.7);
                    if (!inKeepOut(mx, mz) && !occupiesStreet(rectangle(mx,mz,0.2)) && !objectInLot(mx,mz,0.2)) lamps.push([mx, terrainY(mx, mz) + 0.15, mz]);
                }
                if ((cls >= 5 && cls <= 6 || streetscape && cls >= 2 && cls <= 4) && !lifted && !onDeck) {
                    for (let s = 6 + rng() * 10; s < L; s += 18 + rng() * 14) {
                        if (rng() < 0.45) continue;
                        const side = rng() < 0.5 ? -1 : 1;
                        const mx = ax + tx * s - tz * side * (hw + sw + 0.8);
                        const mz = az + tz * s + tx * side * (hw + sw + 0.8);
                        if (!inKeepOut(mx, mz) && !onAsphalt(mx, mz, 1.0) && (streetscape || !occupiesStreet(rectangle(mx,mz,0.28)) && !objectInLot(mx,mz,0.28))) trees.push([mx, terrainY(mx, mz) + 0.1, mz, rng() < 0.35 ? 1 : 0]);
                    }
                }
                // procedural houses fill the gaps between mapped buildings along neighbourhood streets
                if (!facadeAtlas && cls >= 3 && cls <= 7) {
                    const spacing = cls >= 5 ? 12 : 20;
                    for (let s = 3 + rng() * 6; s < L - 2; s += spacing * (0.85 + rng() * 0.4)) {
                        for (const side of [-1, 1]) {
                            if (rng() < 0.2) continue;
                            infill.push([k, ax + tx * s, az + tz * s, tx, tz, side, cls, rng(), rng(), rng()]);
                        }
                    }
                }
            }
            // ---- rounded junctions: a disc as wide as the widest street fills the gaps between the squared-off road ends
            for (const [n, k] of jn) {
                const jx = NXs[n], jz = NZs[n], R = junctionWidth[n];
                const target = ebr[k] || surfaceDeck[k] ? deckRoad : roads;
                const station = ea[k] === n ? 0 : elen[k];
                const height = (x, z) => edgeY(k, station, x, z) + 0.12 + (7 - ecls[k]) * 0.012 + 0.005;
                const cy0 = height(jx, jz);
                const SEG = 14;
                for (let i = 0; i < SEG; i++) {
                    const a0 = (i / SEG) * Math.PI * 2;
                    const a1 = ((i + 1) / SEG) * Math.PI * 2;
                    const x1 = jx + Math.cos(a0) * R;
                    const z1 = jz + Math.sin(a0) * R;
                    const x2 = jx + Math.cos(a1) * R;
                    const z2 = jz + Math.sin(a1) * R;
                    target.p.push(jx, cy0, jz, x2, height(x2, z2), z2, x1, height(x1, z1), z1);
                    target.n.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
                    const outer = R + WALK_W[ecls[k]];
                    const walk = ebr[k] || surfaceDeck[k] ? deckWalk : walks;
                    const corner = (angle, radius) => {
                        const x = jx + Math.cos(angle) * radius, z = jz + Math.sin(angle) * radius;
                        return [x, height(x, z) + 0.105, z];
                    };
                    flatQuad(walk, corner(a0, R), corner(a1, R), corner(a1, outer), corner(a0, outer));
                }
            }
            // ---- OSM buildings (extruded footprints)
            const bl = bChunk.get(key) || [];
            for (const original of bl) {
                const b = clearBuilding(original);
                if (!b) continue;
                const bi = b.id, pts = b.pts, np = pts.length / 2;
                indexObstacle(pts, grp);
                let minY = 1e9;
                let maxY = -1e9;
                for (let q = 0; q < np; q++) {
                    const y = terrainY(pts[2 * q], pts[2 * q + 1]);
                    minY = Math.min(minY, y);
                    maxY = Math.max(maxY, y);
                }
                const baseY = minY - 0.3;
                const col = WALL_COLORS[mod(bi * 7 + Math.floor(b.cx * 0.13), WALL_COLORS.length)];
                // convex footprints (nearly all of them) are built directly, much cheaper than a general extrusion
                let area2 = 0;
                for (let q = 0; q < np; q++) {
                    const q2 = (q + 1) % np;
                    area2 += pts[2 * q] * pts[2 * q2 + 1] - pts[2 * q2] * pts[2 * q + 1];
                }
                const sg = area2 > 0 ? 1 : -1;
                const wallStart = walls.p.length / 3;
                let convex = np >= 3 && Math.abs(area2) > 1e-6;
                for (let q = 0; q < np && convex; q++) {
                    const q1 = (q + 1) % np;
                    const q2 = (q + 2) % np;
                    const cr = (pts[2 * q1] - pts[2 * q]) * (pts[2 * q2 + 1] - pts[2 * q1 + 1]) - (pts[2 * q1 + 1] - pts[2 * q + 1]) * (pts[2 * q2] - pts[2 * q1]);
                    if (cr * sg < -1e-3) convex = false;
                }
                const pitched = !b.roof && facadeAtlas && convex && np === 4 && b.h < 10 && Math.abs(area2) < 640 &&
                    !(b.style > 0) && b.id % 5 === 0;
                const roofRise = pitched ? Math.min(1.6, b.h * 0.22) : 0;
                const hTot = b.h - roofRise + (maxY - minY) + 0.5;
                const top = baseY + hTot;
                let uoff = Math.abs(b.cx * 7.3 + b.cz * 3.1) % 24;
                const AO0 = 0.66;
                for (let q = 0; q < np; q++) {
                    const q1 = (q + 1) % np;
                    const ax0 = pts[2 * q];
                    const az0 = pts[2 * q + 1];
                    const bx0 = pts[2 * q1];
                    const bz0 = pts[2 * q1 + 1];
                    const len = Math.hypot(bx0 - ax0, bz0 - az0) || 1e-6;
                    const nx = (sg * (bz0 - az0)) / len;
                    const nz = (-sg * (bx0 - ax0)) / len;
                    const A0 = [ax0, baseY, az0, uoff, 0, AO0];
                    const B0 = [bx0, baseY, bz0, uoff + len, 0, AO0];
                    const ay = roofYAt(b, ax0, az0, top), by = roofYAt(b, bx0, bz0, top);
                    const A1 = [ax0, ay, az0, uoff, ay-baseY, 1];
                    const B1 = [bx0, by, bz0, uoff + len, by-baseY, 1];
                    uoff += len;
                    const tris = sg > 0 ? [[A0, B1, B0], [A0, A1, B1]] : [[A0, B0, B1], [A0, B1, A1]];
                    for (const tr3 of tris) {
                        for (const v of tr3) {
                            walls.p.push(v[0], v[1], v[2]);
                            walls.n.push(nx, 0, nz);
                            walls.u.push(v[3], v[4]);
                            walls.c.push(col[0] * v[5], col[1] * v[5], col[2] * v[5]);
                        }
                    }
                }
                if (convex) {
                    for (let q = 1; q < np - 1; q++) {
                        const order = sg < 0 ? [0, q, q + 1] : [0, q + 1, q];
                        for (const vi of order) {
                            const x = pts[2*vi], z = pts[2*vi+1];
                            caps.p.push(x, roofYAt(b,x,z,top), z);
                            if (b.roofNormal) caps.n.push(...b.roofNormal); else caps.n.push(0,1,0);
                        }
                    }
                } else {
                    // A concave roof needs triangulation; its walls use the same metre-based UVs as a convex block.
                    const contour = Array.from({ length: np }, (_, i) => new THREE.Vector2(pts[2 * i], -pts[2 * i + 1]));
                    for (const triangle of THREE.ShapeUtils.triangulateShape(contour, [])) {
                        for (const vi of triangle) {
                            const x = pts[2*vi], z = pts[2*vi+1];
                            caps.p.push(x, roofYAt(b,x,z,top), z);
                            if (b.roofNormal) caps.n.push(...b.roofNormal); else caps.n.push(0,1,0);
                        }
                    }
                }
                // small houses get a hip roof, bigger flat roofs get rooftop equipment (like the buildings in 3D city maps)
                const area = Math.abs(area2) / 2;
                if (wallStyles) {
                    const style = b.style ?? (b.h > 19 ? 2 : area > 1200 ? 3 : Math.hypot(b.cx, b.cz) < 1600 && bi % 3 !== 0 ? 1 : b.id % 4 === 0 ? 5 : 0);
                    while (wallStyles.length < wallStart) wallStyles.push(0);
                    while (wallStyles.length < walls.p.length / 3) wallStyles.push(style);
                }
                const topY = baseY + hTot;
                if (pitched && bi % 2 === 0) {
                    // Ridge follows the long side of the footprint. The roof peak stays at the mapped height.
                    let start = 0, longest = 0;
                    for (let i = 0; i < 4; i++) {
                        const j = (i + 1) % 4;
                        const length = Math.hypot(pts[2 * i] - pts[2 * j], pts[2 * i + 1] - pts[2 * j + 1]);
                        if (length > longest) { start = i; longest = length; }
                    }
                    const vertices = Array.from({ length: 4 }, (_, i) => {
                        const j = (i + start) % 4;
                        return new THREE.Vector3(pts[2 * j], topY, pts[2 * j + 1]);
                    });
                    for (const [a, b] of [[0, 3], [1, 2]]) {
                        const peak = vertices[a].clone().lerp(vertices[b], 0.5);
                        peak.y += roofRise;
                        vertices.push(peak);
                    }
                    for (const face of [[0, 4, 5], [0, 5, 1], [2, 5, 4], [2, 4, 3], [0, 3, 4], [2, 1, 5]]) {
                        if (sg < 0) face.reverse();
                        const [a, b, c] = face.map((i) => vertices[i]);
                        const normal = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
                        for (const v of [a, b, c]) {
                            caps.p.push(v.x, v.y, v.z);
                            caps.n.push(normal.x, normal.y, normal.z);
                        }
                    }
                } else if (pitched || (!facadeAtlas && np <= 10 && area < 320 && b.h < 10)) {
                    const apex = [b.cx, topY + (roofRise || 1.4 + Math.min(2.2, Math.sqrt(area) * 0.12)), b.cz];
                    for (let q = 0; q < np; q++) {
                        const q2 = (q + 1) % np;
                        const A = [pts[2 * q], topY, pts[2 * q + 1]];
                        let B = [pts[2 * q2], topY, pts[2 * q2 + 1]];
                        let Cc = apex;
                        const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
                        const e2 = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]];
                        let nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
                        if (nrm[1] < 0) {
                            const t = B;
                            B = Cc;
                            Cc = t;
                            nrm = nrm.map((v) => -v);
                        }
                        const nl = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
                        for (const v of [A, B, Cc]) {
                            caps.p.push(v[0], v[1], v[2]);
                            caps.n.push(nrm[0] / nl, nrm[1] / nl, nrm[2] / nl);
                        }
                    }
                } else if (!b.roof && area > 450 && b.h > 7) {
                    const r1 = ((Math.abs(Math.floor(b.cx * 3.7 + b.cz * 1.3)) * 2654435761) % 1000) / 1000;
                    emitBox(walls, caps, b.cx + (r1 - 0.5) * 6, b.cz + (0.5 - r1) * 5, 3 + r1 * 2, 2.6, r1 * 3, topY, 1.4 + r1, [0.45, 0.47, 0.5]);
                }
            }
            // ---- infill houses
            for (const f of infill) {
                const [k, hx, hz, tx, tz, side, cls, r1, r2, r3] = f;
                const w = cls >= 5 ? 8 + r1 * 6 : 12 + r1 * 8;
                const d = cls >= 5 ? 7 + r2 * 3 : 10 + r2 * 5;
                const hw = edgeWidth(k) / 2;
                const sw = WALK_W[cls];
                const set = hw + sw + 1.6 + d / 2;
                const cxh = hx - tz * side * set;
                const czh = hz + tx * side * set;
                if (inKeepOut(cxh, czh)) continue;
                if (bHash.get(cellKey(Math.floor(cxh / 24), Math.floor(czh / 24)))) continue;
                let ok = true;
                for (const o of [0, -w * 0.4, w * 0.4]) {
                    const qx = cxh + tx * o;
                    const qz = czh + tz * o;
                    const q = roadQuery(qx, qz);
                    if (q.surf !== 'off' || q.dist - q.hw - WALK_W[q.cls] < d * 0.5 + 0.2) {
                        ok = false;
                        break;
                    }
                }
                if (!ok) continue;
                const h = cls >= 5 ? 4.5 + r3 * 4 : 7 + r3 * 7;
                const gy = terrainY(cxh, czh) - 0.2;
                const corners = [];
                for (const [u, v] of [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]]) {
                    corners.push(cxh+tx*u-tz*v,czh+tz*u+tx*v);
                }
                if (occupiesStreet(corners)) continue;
                emitBox(walls, caps, cxh, czh, w, d, Math.atan2(tz,tx), gy, h, WALL_COLORS[Math.floor(r3*7)%7]);
                if (models) indexObstacle(corners,grp);
            }
            const add2 = (geo, material) => {
                if (!geo) return;
                const mesh = new THREE.Mesh(geo, material);
                grp.add(mesh);
                if (material === concreteMat || material === deckMat || material === bldWallMat || material === bldRoofMat)
                    chaseClearance?.add(grp, mesh);
            };
            const addFloor = (surface, material) => {
                const geometry = accGeo(surface, false);
                floorMesh?.add(grp.userData.floorEntries, geometry);
                add2(geometry, material);
            };
            if (models) {
                completeWalkUV(walks);
                completeWalkUV(deckWalk);
            }
            const clip = roadsideClipper(roads, deckRoad, [walks, deckWalk, rails], key);
            addFloor(roads, roadMat);
            addFloor(clip(walks), walkMat);
            add2(accGeo(dashes, false), dashMat);
            add2(accGeo(edges, false), edgeMat);
            add2(accGeo(structure, false), concreteMat);
            add2(accGeo(cutBanks, false), groundMat);
            add2(accGeo(clip(rails), false), concreteMat);
            addFloor(deckRoad, deckMat);
            addFloor(clip(deckWalk), deckWalkMat);
            add2(accGeo(deckPaint, false), deckPaintMat);
            add2(accGeo(arrows, false), arrowMat);
            for (const [sx, sz, ry, lim] of signs) {
                if (inKeepOut(sx, sz) || occupiesStreet(rectangle(sx,sz,0.12)) || objectInLot(sx,sz,0.12)) continue;
                const y = terrainY(sx, sz);
                const pole = new THREE.Mesh(signPoleGeo, signPoleMat);
                pole.position.set(sx, y, sz);
                const disc = new THREE.Mesh(signDiscGeo, signMat(lim));
                disc.position.set(sx, y + 2.35, sz);
                disc.rotation.y = ry;
                grp.add(pole, disc);
            }
            const wallGeometry = accGeo(walls, true);
            if (wallGeometry && wallStyles) {
                while (wallStyles.length < walls.p.length / 3) wallStyles.push(0);
                wallGeometry.setAttribute('facadeStyle', new THREE.Uint8BufferAttribute(wallStyles, 1));
            }
            add2(wallGeometry, bldWallMat);
            add2(accGeo(caps, false), bldRoofMat);
            if (streetscape) {
                const blocked = (x,z,r) => inKeepOut(x,z) || terrainY(x,z)-groundHeight(x,z)>0.3 || occupiesStreet(rectangle(x,z,r)) || objectInLot(x,z,r);
                streetscape.place(grp, cx, cz, lamps, trees, cables, blocked, (x,z)=>renderedFloor(x,z), (x,z) => onAsphalt(x,z,0.1) || objectInLot(x,z,0.12));
                const furniture = grp.userData.streetFurniture;
                for (const [x,,z] of furniture.poles) indexObstacle(rectangle(x,z,0.21),grp);
                for (const [x,z] of furniture.trees) indexObstacle(rectangle(x,z,0.24),grp);
            } else if (lamps.length) {
                const m = new THREE.Matrix4();
                const poles = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
                const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lamps.length);
                lamps.forEach((l, i) => {
                    m.makeTranslation(l[0], l[1], l[2]);
                    poles.setMatrixAt(i, m);
                    bulbs.setMatrixAt(i, m);
                });
                grp.add(poles, bulbs);
            }
            if (!streetscape) for (const kind of [0, 1]) {
                const list = trees.filter((t) => t[3] === kind);
                if (!list.length) continue;
                const m = new THREE.Matrix4();
                const tr = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
                const cr = new THREE.InstancedMesh(crownGeo, kind ? crownMat2 : crownMat, list.length);
                list.forEach((t, i) => {
                    m.makeTranslation(t[0], t[1], t[2]);
                    tr.setMatrixAt(i, m);
                    cr.setMatrixAt(i, m);
                });
                grp.add(tr, cr);
            }
            scene.add(grp);
            placeTacoStand(grp, segs, x0, z0, lamps, signs, trees, rng);
            if (followSun) grp.traverse((mesh) => {
                if (!mesh.isMesh) return;
                mesh.receiveShadow = true;
                mesh.castShadow = mesh.userData.streetShadow || mesh.material === concreteMat || mesh.material === deckMat || mesh.material === bldWallMat || mesh.material === bldRoofMat ||
                    mesh.material === crownMat || mesh.material === crownMat2;
            });
            chunks.set(key, grp);
        }
        function disposeChunk(key) {
            const g = chunks.get(key);
            if (!g) return;
            staleChunks.delete(key);
            streetscape?.release(g);
            chaseClearance?.remove(g);
            floorMesh?.remove(g.userData.floorEntries);
            for (const [cell, points] of g.userData.obstacles) {
                const entries = pedestrianObstacles.get(cell);
                entries.delete(points);
                if (!entries.size) pedestrianObstacles.delete(cell);
            }
            g.traverse((o) => {
                if (o.isInstancedMesh) o.dispose();
                if ((o.isMesh || o.isLineSegments) && !o.userData.sharedStreetAsset && o.geometry && o.geometry !== poleGeo && o.geometry !== signPoleGeo && o.geometry !== signDiscGeo && o.geometry !== bulbGeo && o.geometry !== trunkGeo && o.geometry !== crownGeo) {
                    o.geometry.dispose();
                }
            });
            scene.remove(g);
            chunks.delete(key);
        }
        // keep the 3x3 chunks around the car built; unload the far ones
        const distantCity = window.createQroDistantCity?.(THREE, scene, CH, terrainY, roadMat, bldWallMat, bldRoofMat, WALL_COLORS, clearBuilding, roofYAt);
        function updateChunks(budget) {
            const focus = driverView?.footPosition || car;
            const cx = Math.floor(focus.x / CH);
            const cz = Math.floor(focus.z / CH);
            evictBuildingTiles(cx, cz);
            const need = [];
            for (let dx = -1; dx <= 1; dx++) {
                for (let dz = -1; dz <= 1; dz++) need.push([cx + dx, cz + dz, Math.abs(dx) + Math.abs(dz)]);
            }
            need.sort((a, b) => a[2] - b[2]);
            let built = 0;
            for (let dx = -2; dx <= 2; dx++) {
                for (let dz = -2; dz <= 2; dz++) bTileReady(...bTileOfChunk(cx + dx, cz + dz)); // prefetch the tiles just ahead
            }
            for (const [x, z] of need) {
                const key = chunkKey(x, z);
                if (!chunks.has(key) || staleChunks.has(key)) {
                    if (built >= budget) break;
                    // Keep a drivable ground mesh while the footprint tile streams.
                    // Replace a stale mesh in the same frame as its successor.
                    if (staleChunks.has(key)) disposeChunk(key);
                    buildChunk(x, z);
                    built++;
                }
            }
            for (const key of [...chunks.keys()]) {
                const kx = Math.floor(key / 2048) - 1024;
                const kz = (key % 2048) - 1024;
                if (Math.abs(kx - cx) > 2 || Math.abs(kz - cz) > 2) disposeChunk(key);
            }
            distantCity?.(cx, cz, chunks, bChunk, bTileReady, bTileOfChunk, chunkKey, (key, asphalt) => {
                const segments = segChunk.get(key) || [];
                for (let i = 0; i < segments.length; i += 2) {
                    const k = segments[i], j = segments[i + 1];
                    if (eflag[k] & 2) continue;
                    const p = epts[k], x = p[2*j], z = p[2*j+1], x1 = p[2*j+2], z1 = p[2*j+3];
                    const half = edgeWidth(k) / 2;
                    band(asphalt, x, z, x1, z1, -half, half, 0.18, k, ecum[k][j], ecum[k][j+1]);
                }
            }, accNew, accGeo);
        }

        const sky = new THREE.Group();
        scene.add(sky);
        const skyHour = window.createQroSky?.(THREE, scene, camera);
        sky.visible = !skyHour;
        let starMat;
        let moonMesh;
        let sunMesh;
        {
            const rng = mulberry32(5);
            const pos = [];
            for (let i = 0; i < 650; i++) {
                const a = rng() * Math.PI * 2;
                const e = Math.acos(1 - rng() * 0.9);
                pos.push(Math.sin(e) * Math.cos(a) * 400, Math.cos(e) * 400, Math.sin(e) * Math.sin(a) * 400);
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            starMat = new THREE.PointsMaterial({
                color: '#d5e3ff',
                size: 1.6,
                sizeAttenuation: false,
                fog: false,
                transparent: true,
            });
            sky.add(new THREE.Points(geo, starMat));
            moonMesh = new THREE.Mesh(
                new THREE.SphereGeometry(13, 16, 12),
                new THREE.MeshBasicMaterial({ color: '#e6eeff', fog: false }),
            );
            moonMesh.position.set(-150, 130, -330);
            sky.add(moonMesh);
            sunMesh = new THREE.Mesh(
                new THREE.SphereGeometry(16, 16, 12),
                new THREE.MeshBasicMaterial({ color: '#fff0b8', fog: false }),
            );
            sunMesh.visible = false;
            sky.add(sunMesh);
            const hillMat = new THREE.MeshBasicMaterial({ color: '#1b2f4a', fog: false });
            for (let a = 0; !models && a < Math.PI * 2; a += Math.PI / 10) {
                const h = 34 + rng() * 36;
                const m = new THREE.Mesh(new THREE.ConeGeometry(60 + rng() * 25, h, 7), hillMat);
                m.position.set(Math.cos(a) * 320, h / 2 - 1, Math.sin(a) * 320);
                sky.add(m);
            }
        }

        /* ---------- the ORA taxi ---------- */
        const carGroup = new THREE.Group();
        scene.add(carGroup);
        const carBody = mat('#f2f1ec', { emissive: '#dadbd6', emissiveIntensity: 0.12 });
        const bodyMesh = add(carGroup, new THREE.SphereGeometry(1, 18, 12), carBody, 0, 0.78, 0);
        bodyMesh.scale.set(2.1, 0.58, 0.92);
        const glass = add(
            carGroup,
            new THREE.SphereGeometry(1, 16, 10),
            new THREE.MeshStandardMaterial({ color: '#1d3144', roughness: 0.3, transparent: true, opacity: 0.7 }),
            -0.1,
            1.28,
            0,
        );
        glass.scale.set(1.15, 0.5, 0.8);
        const roof = add(carGroup, new THREE.SphereGeometry(1, 14, 8), mat('#15171a'), -0.1, 1.66, 0);
        roof.scale.set(1.08, 0.2, 0.76);
        [-0.55, 0.55].forEach((z) => {
            const l = add(carGroup, new THREE.SphereGeometry(0.26, 10, 8), glow('#ffe39a', 1.4), 1.72, 0.86, z);
            l.scale.set(0.55, 1, 1);
        });
        const tailLens = new THREE.MeshStandardMaterial({ color: '#a41d28', emissive: '#ff1827' });
        const reverseLens = new THREE.MeshStandardMaterial({ color: '#b4bdc4', emissive: '#eff8ff', emissiveIntensity: 0 });
        box(carGroup, 0.09, 0.07, 1.28, tailLens, -1.61, 1.11, 0);
        for (const side of [-1, 1]) {
            box(carGroup, 0.12, 0.08, 0.26, tailLens, -1.92, 0.67, side * 0.49);
            box(carGroup, 0.12, 0.08, 0.12, reverseLens, -2.02, 0.67, side * 0.29);
        }
        const wheelPivots = [];
        const plateX = -bodyMesh.scale.x - 0.012;
        box(carGroup, 0.036, 0.20, 0.58, mat('#16202b'), plateX, 0.77, 0);
        const plateLogo = new THREE.TextureLoader().load('assets/images/ubr-action-logo.png');
        const platePrint = new THREE.MeshBasicMaterial({ map: plateLogo, transparent: true, depthWrite: false });
        add(carGroup, new THREE.PlaneGeometry(0.54, 0.166), platePrint, plateX - 0.02, 0.77, 0).rotation.y = -Math.PI / 2;
        [
            [1.28, 0.85],
            [1.28, -0.85],
            [-1.28, 0.85],
            [-1.28, -0.85],
        ].forEach(([x, z]) => {
            const pivot = new THREE.Group();
            pivot.position.set(x, 0.38, z);
            const tire = add(pivot, new THREE.CylinderGeometry(0.38, 0.38, 0.26, 14), mat('#14161c'), 0, 0, 0);
            tire.rotation.x = Math.PI / 2;
            for (let i = 0; i < 3; i++) {
                const spoke = box(pivot, 0.5, 0.055, 0.28, mat(i === 0 ? '#b8212d' : '#bcc0c1'), 0, 0, 0);
                spoke.rotation.z = (i * Math.PI) / 3;
            }
            carGroup.add(pivot);
            wheelPivots.push(pivot);
        });
        add(carGroup, new THREE.SphereGeometry(0.2, 8, 6), glow('#f1d3b8', 0.5), 0.55, 1.35, 0.4);
        const passHead = add(carGroup, new THREE.SphereGeometry(0.2, 8, 6), glow('#ffffff', 0.5), -0.75, 1.35, 0.4);
        passHead.visible = false;
        const carLight = new THREE.PointLight('#ffe2a8', 1.3, 18);
        carLight.position.set(2.8, 1.6, 1.2);
        carGroup.add(carLight);
        const rearLight = models ? new THREE.PointLight(0xff172e, 0, 6) : null;
        if (rearLight) {
            rearLight.position.set(-2.35, 0.72, 0);
            carGroup.add(rearLight);
        }
        const playerModelReady = models?.attach(carGroup, 'ora03');

        /* ---------- riders and beacons ---------- */
        const RIDER_COLORS = ['#ff9ecb', '#ffb36b', '#c9a6ff', '#9dffb8'];
        const riderBody = new THREE.CylinderGeometry(0.22, 0.26, 1, 8);
        const riderHead = new THREE.SphereGeometry(0.21, 8, 6);
        const pedestrianModels = models?.streetPeople || ['student', 'office', 'vendor', 'neighbour', 'elder', 'market', 'driver', 'commuter'];
        let pedestrianIndex = 0;
        let officerIndex = 0;
        function makeRider(color, role) {
            const g = new THREE.Group();
            g.userData.riderColor = color;
            if (!models) {
                add(g, riderBody, glow(color, 0.5), 0, 0.55, 0);
                add(g, riderHead, glow('#f1d3b8', 0.4), 0, 1.45, 0);
            }
            scene.add(g);
            const appearance = role === 'officer' ? (officerIndex++ % 2 ? 'traffic_officer' : 'officer')
                : pedestrianModels[pedestrianIndex++ % pedestrianModels.length];
            models?.queue(g, appearance);
            return g;
        }
        const parcelGeometry = new THREE.BoxGeometry(0.38, 0.36, 0.26);
        function makeParcel() {
            const bag = new THREE.Group();
            add(bag, parcelGeometry, glow('#bc8552', 0.1), 0, 0.18, 0);
            scene.add(bag);
            return bag;
        }
        const beaconGeo = new THREE.CylinderGeometry(0.9, 0.9, 46, 10, 1, true);
        function makeBeacon(color) {
            const m = new THREE.Mesh(
                beaconGeo,
                new THREE.MeshBasicMaterial({
                    color,
                    transparent: true,
                    opacity: 0.6,
                    fog: false,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                }),
            );
            m.position.y = 23;
            scene.add(m);
            return m;
        }
        const destBeacon = makeBeacon('#7dffa8');
        destBeacon.visible = false;

        /* ---------- game state ---------- */
        let t = 0;
        let mode = 'demo'; // demo (autopilot, in the page) | title (expanded, waiting for SPACE) | play
        const car = { x: 20, z: 3.2, th: 0, v: 0, odo: 0 }; // th: heading, forward = (cos th, -sin th)
        let camTh = car.th;
        let pass = null; // rider on board: { dest, color, t, total, reward }
        let fares = []; // riders waiting at spots
        let walkers = []; // riders walking away after drop-off
        // ride-hailing layer (play mode)
        let online = false; // receiving requests?
        let offer = null; // request waiting for an answer
        let mission = null; // accepted request, until the drop-off
        let dispatchT = 0;
        let offerBeepT = 0;
        let surgeT = 0;
        let sound = true;
        let audio = null;
        let mapOpen = false;
        const stats = { earned: 0, trips: 0, accepted: 0, declined: 0, missed: 0 };
        let boardFare = null;
        let boardT = 0;
        let dropT = 0;
        let route = [];
        let routeKey = '';
        let gps = [];
        let gpsKey = '';
        let gpsT = 0;
        const keys = {};
        stats.cancelled = 0;
        stats.violations = 0;
        stats.fines = 0;
        // driver record
        let strikes = 0; // accidents; 3 = account suspended
        let driverRating = 5;
        const career = { balance: 0, ratings: [], rating: 5 };
        try {
            const saved = JSON.parse(localStorage.getItem('ubr-driver-career') || '{}');
            if (Number.isSafeInteger(saved.balance) && saved.balance >= 0) career.balance = saved.balance;
            if (Array.isArray(saved.ratings)) career.ratings = saved.ratings.filter(n => Number.isFinite(n) && n >= 1 && n <= 5).slice(-100);
            if (career.ratings.length) career.rating = career.ratings.reduce((a, b) => a + b) / career.ratings.length;
        } catch { /* Play without browser storage. */ }
        function saveCareer() {
            try { localStorage.setItem('ubr-driver-career', JSON.stringify(career)); } catch { /* Private browsing. */ }
        }
        let gameOver = false;
        let walkT = 0;
        let wrongT = 0;
        let recklessT = 0;
        let redCd = 0;
        let overT = 0;
        let limCd = 0;
        let speedLim = 0;
        let lastSig = { n: -1, d: 1e9 };
        let smoothT = 0;
        let alarmT = 0;
        let crashCd = 0;
        let trafficTick = 0;
        let warn = { text: '', t: 0 };
        const cam = { msg: null, cueD: null, cueP: null, shake: 0, flash: 0, proud: 0 };

        /* ---------- clock: day and night ---------- */
        let tod = 21; // hour of the day, 0-24
        const CLOCK_RATE = 0.025; // demo: a whole day lasts 16 minutes
        const SHIFT_HOURS = 4; // a shift is four game hours...
        const SHIFT_GOAL = 750; // ...and the goal is this many MXN
        const URBAN_KMH = 32; // time budget per kilometre on an urban trip
        let shiftLeft = SHIFT_HOURS;
        let shiftDone = false;
        let lastDay = -1;
        const NIGHT_SKY = new THREE.Color('#050a14');
        const DAY_SKY = new THREE.Color('#739ac2');
        const tint = new THREE.Color();
        const daylight = () => clamp((Math.sin((Math.PI * (tod - 6)) / 12) + 0.12) / 0.5, 0, 1);
        function applyDaylight() {
            const d = daylight();
            if (Math.abs(d - lastDay) < 0.01) return;
            lastDay = d;
            hemi.intensity = 0.35 + 0.8 * d;
            hemi.color.set('#6f8bc0').lerp(tint.set('#d6e8ff'), d);
            moonLight.intensity = 0.6 + 0.75 * d;
            moonLight.color.set('#bcd0ff').lerp(tint.set('#fff1d6'), d);
            facadeFronts.forEach((m) => (m.emissiveIntensity = 0.75 - 0.68 * d));
            glow('#ffd98a', 1).emissiveIntensity = 1 - 0.92 * d; // street lamps
            starMat.opacity = 1 - d;
            moonMesh.visible = d < 0.5;
            sunMesh.visible = d > 0.05;
            scene.background.copy(NIGHT_SKY).lerp(DAY_SKY, d);
            scene.fog.color.copy(scene.background);
            carLight.intensity = 1.3 - 1.0 * d;
        }
        const clockText = () => {
            const h = Math.floor(tod);
            return `${String(h).padStart(2, '0')}:${String(Math.floor((tod - h) * 60)).padStart(2, '0')}`;
        };
        // How busy each zone gets, and the daily rhythm (morning and evening rush, busy midday, calm night)
        const ZONE_TRAFFIC = {
            'Centro Histórico': 1,
            'Cerro de las Campanas': 0.7,
            'Bernardo Quintana': 1,
            'Constituyentes Sur': 0.85,
            'Milenio III': 0.7,
            'Epigmenio González': 0.6,
            'Antea · Jurica': 0.75,
            Juriquilla: 0.65,
            Zibatá: 0.4,
            'Aeropuerto · Colón': 0.35,
        };
        function hourTraffic(h) {
            const peak = (c, w) => Math.exp(-((h - c) ** 2) / (2 * w * w));
            // 5-9 am: school and work runs · 2-3 pm: schools out · 5-8 pm: everyone going home
            return clamp(0.1 + 0.9 * Math.max(peak(7, 1.5), peak(14.3, 1.2) * 0.7, peak(18.5, 1.7)), 0, 1);
        }
        const congestionAt = (zone) => clamp(hourTraffic(tod) * (ZONE_TRAFFIC[zone.name] ?? 0.6), 0, 1);
        const trafficLabel = (c) => (c > 0.7 ? 'HEAVY' : c > 0.4 ? 'MODERATE' : 'LIGHT');
        // Typical Querétaro corridors (from local knowledge, not live data): base load and rush-hour peaks [hour, width, amplitude]
        const CORRIDORS = [
            { re: /bernardo quintana/i, base: 0.5, pk: [[7.6, 1.3, 0.5], [18.4, 1.7, 0.6]] },
            { re: /constituyentes/i, base: 0.45, pk: [[7.6, 1.3, 0.45], [18.2, 1.6, 0.55]] },
            { re: /(5|cinco) de febrero/i, base: 0.55, pk: [[7.2, 1.4, 0.5], [17.8, 1.8, 0.55]], truck: true },
            { re: /corregidora/i, base: 0.4, pk: [[8, 1.2, 0.45], [18.5, 1.6, 0.5]] },
            { re: /universidad/i, base: 0.35, pk: [[7.3, 1.0, 0.5], [13.8, 1.0, 0.3], [18, 1.5, 0.4]] },
            { re: /paseo de la rep[uú]blica/i, base: 0.4, pk: [[7.8, 1.2, 0.45], [18.3, 1.6, 0.5]] },
            { re: /libramiento|m[eé]xico.quer[eé]taro|quer[eé]taro.irapuato|^carretera/i, base: 0.55, pk: [[7.5, 1.5, 0.4], [18.8, 1.8, 0.45]], truck: true },
            { re: /zaragoza|madero|5 de mayo|hidalgo|benito ju[aá]rez/i, base: 0.5, pk: [[12.5, 3, 0.35], [18, 1.5, 0.3]] },
        ];
        let nameCorr = [];
        function corrAt(k) {
            if (!(k >= 0)) return 0;
            const ni = enm[k];
            if (!(ni >= 0)) return 0;
            const ci = nameCorr[ni];
            if (!(ci >= 0)) return 0;
            const C = CORRIDORS[ci];
            let v = C.base * 0.5;
            for (const [h, w, a] of C.pk) v += a * Math.exp(-((tod - h) ** 2) / (2 * w * w));
            return clamp(v, 0, 1);
        }
        const isTruckRoad = (k) => ecls[k] <= 1 || (enm[k] >= 0 && nameCorr[enm[k]] >= 0 && !!CORRIDORS[nameCorr[enm[k]]].truck);
        const congestionOn = (zone, k) => clamp(congestionAt(zone) * 0.7 + corrAt(k) * 0.6, 0, 1);

        /* ---------- other cars, with colliders (they follow the real road graph) ---------- */
        const TRAFFIC_COLORS = ['#c94b4b', '#4b7bc9', '#d9c14a', '#6bbf6b', '#b0b8c4', '#8a63c9', '#e08a3c', '#e6e6e6'];
        // Mexican street mix: sedans, pickups ("trocas"), combis, city buses, cargo trucks, tractor-trailers and motorbikes
        const VEH = {
            car: { len: 4.2, wid: 1.85, h: 1.9, vm: 1, acc: 5, w: 13, maxCls: 6 },
            police: { len: 4.6, wid: 1.9, h: 1.9, vm: 1.1, acc: 6, w: 2, maxCls: 6 },
            pickup: { len: 5.2, wid: 2.0, h: 2.0, vm: 0.95, acc: 4.5, w: 6, maxCls: 6 },
            combi: { len: 4.9, wid: 1.95, h: 2.1, vm: 0.9, acc: 4, w: 3, maxCls: 5 },
            bus: { len: 10.5, wid: 2.55, h: 3.2, vm: 0.75, acc: 2.6, w: 3, maxCls: 4 },
            cargo: { len: 8.6, wid: 2.5, h: 3.2, vm: 0.8, acc: 3, w: 3, maxCls: 4 },
            trailer: { len: 17, wid: 2.6, h: 3.5, vm: 0.7, acc: 2, w: models ? 3 : 2, maxCls: 3 },
            moto: { len: 2.1, wid: 0.8, h: 1.6, vm: 1.1, acc: 6, w: 2, maxCls: 6 },
        };
        const VEH_COLORS = {
            car: TRAFFIC_COLORS,
            pickup: ['#e8e8e8', '#b0b8c4', '#c94b4b', '#3b5f93', '#2f2f35'],
            combi: ['#e8e8e8', '#e6d98a', '#9fc4e6'],
            bus: ['#3c8d5a', '#e8e8e8', '#d9a43a', '#c94b4b'],
            cargo: ['#e8e8e8', '#c94b4b', '#4b7bc9', '#d9c14a'],
            trailer: ['#e8e8e8', '#c94b4b', '#4b7bc9', '#e08a3c', '#3c8d5a'],
            moto: ['#2f2f35', '#c94b4b', '#d9c14a'],
            police: ['#f2f2f2'],
        };
        const trafficLamp = new THREE.BoxGeometry(0.12, 0.28, 0.4);
        const glassMat = mat('#1d2a3a');
        const darkMat = mat('#16191f');
        const patrolSign = document.createElement('canvas');
        patrolSign.width = 512;
        patrolSign.height = 96;
        const signInk = patrolSign.getContext('2d');
        signInk.fillStyle = '#e8eeed';
        signInk.fillRect(0, 0, 512, 96);
        signInk.fillStyle = '#17364e';
        signInk.font = 'bold 53px Arial';
        signInk.textAlign = 'center';
        signInk.fillText('LaTira QRO S.A.', 256, 66);
        const patrolLettering = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(patrolSign) });
        // every vehicle faces +x; its centre is the origin
        function buildVehicle(type, color) {
            const g = new THREE.Group();
            const body = mat(color, { emissive: color, emissiveIntensity: 0.3 });
            const box = (w, h, d, m, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);
            const lamps = (x, y, z) => {
                add(g, trafficLamp, glow('#ffe9a8', 1.2), x, y, z);
                add(g, trafficLamp, glow('#ffe9a8', 1.2), x, y, -z);
            };
            const tails = (x, y, z) => {
                add(g, trafficLamp, glow('#ff4d57', 1.1), x, y, z);
                add(g, trafficLamp, glow('#ff4d57', 1.1), x, y, -z);
            };
            const L = VEH[type].len;
            if (type === 'car') {
                box(4.2, 0.95, 1.85, body, 0, 0.78, 0);
                box(2.2, 0.8, 1.65, glassMat, -0.2, 1.55, 0);
                lamps(2.12, 0.9, 0.62);
                tails(-2.12, 0.9, 0.62);
            } else if (type === 'police') {
                box(4.6, 0.95, 1.9, body, 0, 0.78, 0);
                box(4.62, 0.3, 1.92, mat('#2b57b8'), 0, 0.6, 0);
                for (const side of [-1, 1]) {
                    add(g, new THREE.PlaneGeometry(2.1, 0.39), patrolLettering, 0, 0.95, side * 0.961).rotation.y = side === 1 ? 0 : Math.PI;
                }
                box(2.2, 0.8, 1.7, glassMat, -0.2, 1.55, 0);
                const red = new THREE.MeshStandardMaterial({ color: '#ff2b2b', emissive: '#ff2b2b', emissiveIntensity: 1.5 });
                const blue = new THREE.MeshStandardMaterial({ color: '#2b6bff', emissive: '#2b6bff', emissiveIntensity: 0.2 });
                box(0.35, 0.2, 0.7, red, -0.2, 2.05, 0.4);
                box(0.35, 0.2, 0.7, blue, -0.2, 2.05, -0.4);
                g.userData.bar = [red, blue];
                lamps(2.32, 0.9, 0.62);
                tails(-2.32, 0.9, 0.62);
            } else if (type === 'pickup') {
                box(5.2, 0.7, 2.0, body, 0, 0.85, 0);
                box(1.9, 0.9, 1.85, body, 1.0, 1.65, 0);
                box(1.5, 0.55, 1.88, glassMat, 1.15, 1.75, 0);
                box(2.6, 0.5, 0.12, body, -1.3, 1.45, 0.95);
                box(2.6, 0.5, 0.12, body, -1.3, 1.45, -0.95);
                box(0.12, 0.5, 1.9, body, -2.55, 1.45, 0);
                lamps(2.62, 0.95, 0.75);
                tails(-2.62, 0.95, 0.75);
            } else if (type === 'combi') {
                box(4.9, 1.35, 1.95, body, 0, 1.0, 0);
                box(4.2, 0.7, 1.97, glassMat, -0.2, 1.75, 0);
                box(4.7, 0.12, 1.9, body, -0.1, 2.12, 0);
                lamps(2.47, 0.95, 0.7);
                tails(-2.47, 0.95, 0.7);
            } else if (type === 'bus') {
                box(10.5, 2.5, 2.55, body, 0, 1.75, 0);
                box(9.4, 0.85, 2.58, glassMat, -0.3, 2.35, 0);
                box(10.3, 0.15, 2.4, mat('#e8e8e8'), 0, 3.05, 0);
                lamps(5.27, 0.95, 0.95);
                tails(-5.27, 0.95, 0.95);
            } else if (type === 'cargo') {
                box(8.6, 0.5, 2.3, darkMat, 0, 0.75, 0);
                box(2.3, 1.9, 2.4, body, 3.1, 1.95, 0);
                box(1.5, 0.8, 2.42, glassMat, 3.5, 2.35, 0);
                box(5.9, 2.6, 2.5, mat('#e8e8e8', { emissive: '#e8e8e8', emissiveIntensity: 0.25 }), -1.3, 2.3, 0);
                lamps(4.27, 1.0, 0.85);
                tails(-4.27, 1.0, 0.85);
            } else if (type === 'trailer') {
                box(17, 0.5, 2.3, darkMat, 0, 0.75, 0);
                box(3.0, 2.2, 2.5, body, 6.9, 2.1, 0);
                box(1.7, 0.9, 2.52, glassMat, 7.5, 2.6, 0);
                box(12.6, 2.75, 2.55, mat(color, { emissive: color, emissiveIntensity: 0.22 }), -1.7, 2.45, 0);
                lamps(8.47, 1.0, 0.9);
                tails(-8.47, 1.0, 0.9);
            } else {
                box(2.0, 0.55, 0.4, body, 0, 0.7, 0);
                box(0.55, 0.7, 0.45, glassMat, -0.1, 1.2, 0);
                box(0.3, 0.3, 0.3, mat('#d8b38c'), -0.1, 1.7, 0);
                lamps(1.02, 0.85, 0.0);
                tails(-1.02, 0.85, 0.0);
            }
            return g;
        }
        const traffic = [];
        {
            const kinds = [];
            Object.keys(VEH).forEach((t) => {
                for (let i = 0; i < Math.max(VEH[t].w, models?.variantCount(t) || 0); i++) kinds.push(t);
            });
            const rr = mulberry32(2026);
            for (let i = kinds.length - 1; i > 0; i--) {
                const j = Math.floor(rr() * (i + 1));
                [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
            }
            const counts = {};
            kinds.forEach((type, i) => {
                const pal = VEH_COLORS[type];
                const color = pal[i % pal.length];
                const g = models ? new THREE.Group() : buildVehicle(type, color);
                const index = counts[type] || 0;
                counts[type] = index + 1;
                const [model, len, wid] = models?.vehicleVariant(type, index) || [type, VEH[type].len, VEH[type].wid];
                models?.queue(g, 'veh_' + model, color);
                g.visible = false;
                scene.add(g);
                traffic.push({ mesh: g, bar: g.userData.bar || null, type, color, len, wid, active: false, k: 0, dir: 0, u: 0, x: 0, z: 0, fx: 1, fz: 0, v: 0, hold: 0, yaw: 0 });
            });
        }
        /* ---------- traffic lights: 44 s cycle, two phases; heads are a pool placed at the junctions near the taxi ---------- */
        const SIG_CYCLE = 44;
        // 0 green, 1 yellow, 2 red
        function sigState(sig, g) {
            const ph = (t + sig.off + g * 22) % SIG_CYCLE;
            return ph < 17 ? 0 : ph < 20 ? 1 : 2;
        }
        const LAMP_OF_STATE = [2, 1, 0]; // red on top, yellow, green at the bottom
        const SIG_COLORS = ['#ff3b3b', '#ffc84d', '#43ff8a'];
        const headPoleGeo = new THREE.CylinderGeometry(0.1, 0.12, 5.2, 6).translate(0, 2.6, 0);
        const headBoxGeo = new THREE.BoxGeometry(0.5, 1.5, 0.4);
        const headLampGeo = new THREE.SphereGeometry(0.17, 8, 6);
        const HEADS = [];
        for (let i = 0; i < 22; i++) {
            const g = new THREE.Group();
            add(g, headPoleGeo, mat('#3a4150'), 0, 0, 0);
            add(g, headBoxGeo, mat('#101318'), 0, 5.0, 0);
            const lamps = SIG_COLORS.map((c, j) => {
                const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.1 });
                const mesh = new THREE.Mesh(headLampGeo, m);
                mesh.position.set(0, 5.45 - j * 0.45, 0.22);
                g.add(mesh);
                return m;
            });
            g.visible = false;
            scene.add(g);
            HEADS.push({ g, lamps, sig: null, dI: null });
        }
        const OFFICERS = [];
        for (let i = 0; i < 8; i++) {
            const m = makeRider('#2f5fbf', 'officer'); // traffic officer in a blue uniform
            m.visible = false;
            OFFICERS.push({ mesh: m, sig: null, shown: false, x: 0, z: 0 });
        }
        function witnessed() {
            for (const c of traffic) if (c.active && c.type === 'police' && Math.hypot(c.x - car.x, c.z - car.z) < 55) return true;
            for (const o of OFFICERS) if (o.shown && Math.hypot(o.x - car.x, o.z - car.z) < 45) return true;
            return false;
        }
        let sigTick = 0;
        function updateSignals(dt) {
            if (!MAP.ready || !sigMap.size) return;
            sigTick -= dt;
            if (sigTick <= 0) {
                sigTick = 0.5;
                const cand = [];
                const cx = Math.floor(car.x / CELL);
                const cz = Math.floor(car.z / CELL);
                for (let ox = -3; ox <= 3; ox++) {
                    for (let oz = -3; oz <= 3; oz++) {
                        const arr = sigCell.get(cellKey(cx + ox, cz + oz));
                        if (!arr) continue;
                        for (const sg of arr) {
                            const d = Math.hypot(sg.x - car.x, sg.z - car.z);
                            for (const dI of sg.dirs) cand.push({ sg, dI, d });
                        }
                    }
                }
                cand.sort((a, b) => a.d - b.d);
                HEADS.forEach((h, i) => {
                    const c = cand[i];
                    if (!c) {
                        h.sig = null;
                        h.g.visible = false;
                        return;
                    }
                    const { sg, dI } = c;
                    h.sig = sg;
                    h.dI = dI;
                    let x = sg.x + dI.dx * (sg.hw + 3.4) + dI.dz * (dI.hw + 3.2);
                    let z = sg.z + dI.dz * (sg.hw + 3.4) - dI.dx * (dI.hw + 3.2);
                    if (occupiesStreet(rectangle(x,z,0.15)) || objectInLot(x,z,0.15)) {
                        x += dI.dx*2.5 + dI.dz*1.5;
                        z += dI.dz*2.5 - dI.dx*1.5;
                        if (occupiesStreet(rectangle(x,z,0.15)) || objectInLot(x,z,0.15)) {
                            h.sig = null;
                            h.g.visible = false;
                            return;
                        }
                    }
                    h.g.position.set(x, terrainY(x, z), z);
                    h.g.rotation.y = Math.atan2(dI.dx, dI.dz); // the lamps face the traffic that arrives along this road
                    h.g.visible = true;
                });
                const offc = [];
                const seenSig = new Set();
                for (const c of cand) {
                    if (c.d > 170 || offc.length >= OFFICERS.length) break;
                    if (c.sg.officer && !seenSig.has(c.sg.n)) {
                        seenSig.add(c.sg.n);
                        offc.push(c.sg);
                    }
                }
                OFFICERS.forEach((o, i) => {
                    const sg = offc[i];
                    if (!sg) {
                        o.sig = null;
                        o.shown = false;
                        o.mesh.visible = false;
                        return;
                    }
                    const dI = sg.dirs[0];
                    o.sig = sg;
                    o.shown = true;
                    o.x = sg.x + dI.dx * (sg.hw + 3) - dI.dz * (dI.hw + 1.8);
                    o.z = sg.z + dI.dz * (sg.hw + 3) + dI.dx * (dI.hw + 1.8);
                    if (onAsphalt(o.x, o.z, 0.4)) {
                        o.sig = null;
                        o.shown = false;
                        o.mesh.visible = false;
                        return;
                    }
                    o.mesh.position.set(o.x, renderedFloor(o.x, o.z), o.z);
                    o.mesh.visible = true;
                });
            }
            for (const h of HEADS) {
                if (!h.sig) continue;
                const lit = LAMP_OF_STATE[sigState(h.sig, h.sig.g.get(h.dI.k))];
                h.lamps.forEach((m, j) => (m.emissiveIntensity = j === lit ? 1.7 : 0.08));
            }
        }
        const tp = { x: 0, z: 0, tx: 1, tz: 0 };
        function pointOnEdge(k, s) {
            const cum = ecum[k];
            const p = epts[k];
            const n = cum.length - 1;
            let j = 0;
            while (j < n - 1 && cum[j + 1] < s) j++;
            const l = cum[j + 1] - cum[j] || 1e-9;
            const t = clamp((s - cum[j]) / l, 0, 1);
            const x0 = p[2 * j];
            const z0 = p[2 * j + 1];
            const x1 = p[2 * j + 2];
            const z1 = p[2 * j + 3];
            const L = Math.hypot(x1 - x0, z1 - z0) || 1;
            tp.x = x0 + (x1 - x0) * t;
            tp.z = z0 + (z1 - z0) * t;
            tp.tx = (x1 - x0) / L;
            tp.tz = (z1 - z0) / L;
        }
        // position the car in its lane, on the right-hand side of its direction of travel
        function trafficPose(c) {
            const k = c.k;
            pointOnEdge(k, c.dir === 0 ? c.u : elen[k] - c.u);
            const tx = c.dir === 0 ? tp.tx : -tp.tx;
            const tz = c.dir === 0 ? tp.tz : -tp.tz;
            const lane = clamp(edgeWidth(k) * 0.25, 1.3, 3);
            c.x = tp.x - tz * lane;
            c.z = tp.z + tx * lane;
            c.fx = tx;
            c.fz = tz;
            c.lift = liftedEdge[k] ? edgeY(k, c.dir === 0 ? c.u : elen[k] - c.u, c.x, c.z) - terrainY(c.x, c.z) : 0;
        }
        function nextArc(node, fromEdge, type) {
            const opts = [];
            for (let i = adjStart[node]; i < adjStart[node + 1]; i++) {
                const arc = adjArcs[i];
                const k = arc >> 1;
                if (k === fromEdge || ecls[k] > VEH[type].maxCls || eflag[k] & 2) continue;
                if (type === 'trailer' && !isTruckRoad(k)) continue;
                opts.push(arc);
            }
            return opts.length ? opts[Math.floor(simulationRandom() * opts.length)] : -1;
        }
        function placeTraffic(c) {
            for (let tries = 0; tries < 14; tries++) {
                const ang = simulationRandom() * Math.PI * 2;
                const dist = 60 + simulationRandom() * 150;
                const s = snapRoad(car.x + Math.cos(ang) * dist, car.z + Math.sin(ang) * dist, 40, VEH[c.type].maxCls);
                if (!s) continue;
                const k = s.k;
                if ((c.type === 'trailer' || (c.type === 'cargo' && tries < 11)) && !isTruckRoad(k)) continue;
                const dir = eone[k] === 1 ? 0 : eone[k] === -1 ? 1 : simulationRandom() < 0.5 ? 0 : 1;
                c.k = k;
                c.dir = dir;
                c.u = dir === 0 ? s.along : elen[k] - s.along;
                c.v = 4 + simulationRandom() * 5;
                c.hold = 0;
                trafficPose(c);
                if (Math.hypot(c.x - car.x, c.z - car.z) < 35) continue;
                if (traffic.some((o) => o !== c && o.active && Math.hypot(o.x - c.x, o.z - c.z) < 6 + (o.len + c.len) / 2)) continue;
                c.active = true;
                c.mesh.visible = true;
                c.yaw = Math.atan2(-c.fz, c.fx);
                return true;
            }
            c.active = false;
            c.mesh.visible = false;
            return false;
        }
        let nextTrafficSlot = 0;
        function updateTraffic(dt) {
            const on = mode !== 'demo' && !gameOver && MAP.ready;
            const qe = on ? roadQuery(car.x, car.z).edge : -1;
            const cong = qe >= 0 ? congestionOn(zoneAt(car.x, car.z), qe) : congestionAt(zoneAt(car.x, car.z));
            const want = on ? Math.round(4 + 30 * cong) : 0;
            const act = traffic.filter((c) => c.active);
            trafficTick -= dt;
            if (trafficTick <= 0) {
                trafficTick = 0.25;
                if (act.length < want) {
                    for (let i = 0; i < traffic.length; i++) {
                        const c = traffic[nextTrafficSlot];
                        nextTrafficSlot = (nextTrafficSlot + 1) % traffic.length;
                        if (c.active) continue;
                        placeTraffic(c);
                        break;
                    }
                } else if (act.length > want) {
                    let far = null;
                    let fd = -1;
                    for (const c of act) {
                        const d = Math.hypot(c.x - car.x, c.z - car.z);
                        if (d > fd) {
                            fd = d;
                            far = c;
                        }
                    }
                    if (far) {
                        far.active = false;
                        far.mesh.visible = false;
                    }
                }
            }
            for (const c of act) {
                let gap = 1e9;
                let ov = 0;
                for (const o of act) {
                    if (o === c) continue;
                    const dx = o.x - c.x;
                    const dz = o.z - c.z;
                    const along = dx * c.fx + dz * c.fz;
                    const lat = Math.abs(dx * c.fz - dz * c.fx);
                    const lenGap = (c.len + o.len) / 2 + 0.2;
                    if (along > 0 && lat < 1.7 && along - lenGap < gap && Math.abs(o.lift - c.lift) <= 1.7 + 0.1 * along) {
                        gap = along - lenGap;
                        ov = Math.max(0, o.v * (o.fx * c.fx + o.fz * c.fz));
                    }
                }
                {
                    const dx = car.x - c.x;
                    const dz = car.z - c.z;
                    const along = dx * c.fx + dz * c.fz;
                    const lat = Math.abs(dx * c.fz - dz * c.fx);
                    if (along > 0 && lat < 2 && along - (c.len + 4.2) / 2 - 0.2 < gap && Math.abs(refRel - c.lift) <= 1.7 + 0.1 * along) {
                        gap = along - (c.len + 4.2) / 2 - 0.2;
                        ov = Math.max(0, car.v * (Math.cos(car.th) * c.fx - Math.sin(car.th) * c.fz));
                    }
                }
                {
                    const sg = sigMap.size ? sigMap.get(c.dir === 0 ? eb[c.k] : ea[c.k]) : null;
                    const gp = sg ? sg.g.get(c.k) : undefined;
                    if (gp !== undefined) {
                        const stt = sigState(sg, gp);
                        const toLine = elen[c.k] - c.u - c.len / 2 - (sg.hw + 5.4); // stop before the zebra crossing
                        if (stt !== 0 && toLine > -2 && !(stt === 1 && toLine < (c.v * c.v) / 10)) {
                            if (toLine + 4.5 < gap) {
                                gap = toLine + 4.5;
                                ov = 0;
                            }
                        }
                    }
                }
                const congV = clamp(congestionAt(zoneAt(c.x, c.z)) * 0.6 + corrAt(c.k) * 0.7, 0, 1);
                const free = Math.max(3, ROAD_V[ecls[c.k]] * VEH[c.type].vm * (1 - 0.65 * congV));
                let target = free;
                if (c.hold > 0) {
                    c.hold -= dt;
                    target = 0;
                } else if (gap < 16) {
                    target = gap < 4.5 ? 0 : Math.min(target, ov + (gap - 4.5) * 0.5);
                }
                c.braking = target < c.v - 0.4 || c.hold > 0 || target < 0.3;
                c.v += clamp(target - c.v, -14 * dt, VEH[c.type].acc * dt);
                c.u += c.v * dt;
                if (models) c.spin = ((c.spin || 0) + c.v * dt / 0.38) % (Math.PI * 2);
                if (c.u >= elen[c.k]) {
                    // end of this road segment: take one of the roads that leave the junction
                    const node = c.dir === 0 ? eb[c.k] : ea[c.k];
                    const next = nextArc(node, c.k, c.type);
                    if (next < 0) {
                        placeTraffic(c);
                        continue;
                    }
                    c.u -= elen[c.k];
                    c.k = next >> 1;
                    c.dir = next & 1;
                }
                trafficPose(c);
                c.yaw += angDiff(Math.atan2(-c.fz, c.fx), c.yaw) * Math.min(1, dt * 8);
                if (Math.hypot(c.x - car.x, c.z - car.z) > 260) {
                    c.active = false;
                    c.mesh.visible = false;
                }
            }
        }
        // anything slow ahead of the player (used by the autopilot and the traffic-jam impatience)
        function trafficAhead(r) {
            const fx = Math.cos(car.th);
            const fz = -Math.sin(car.th);
            let best = null;
            for (const c of traffic) {
                if (!c.active) continue;
                const dx = c.x - car.x;
                const dz = c.z - car.z;
                const along = dx * fx + dz * fz;
                const lat = Math.abs(dx * fz - dz * fx);
                if (along > 0 && along < r && lat < 2.6 && Math.abs(refRel - c.lift) <= 1.7 + 0.1 * along && (!best || along < best.along)) best = { c, along };
            }
            return best;
        }

        /* ---------- driving rules: crashes, sidewalk, wrong way ---------- */
        const pick = (arr) => arr[Math.floor(simulationRandom() * arr.length)];
        function say(who, text, mood, secs) {
            cam.msg = { who, text, t: secs || 4 };
            if (who === 'RIDER') cam.cueP = { mood, t: 3 };
            else if (who === 'DRIVER') cam.cueD = { mood, t: 3 };
        }
        function rate(delta) {
            if (mission) mission.score = Math.max(1, mission.score + delta);
        }
        let pullT = 0; // seconds left to pull over after a police unit saw you break a rule
        let pullGrace = 0;
        function fine(amount, why) {
            const seen = pullT <= 0 && pullGrace <= 0 && witnessed();
            if (seen) amount = Math.round(amount * 1.5);
            if (seen) pullT = 12;
            stats.earned = Math.max(0, stats.earned - amount);
            career.balance = Math.max(0, career.balance - amount);
            saveCareer();
            stats.fines += amount;
            stats.violations++;
            rate(-0.2);
            toast(`Fine -$${amount} · ${why}`);
            sfx('decline');
        }
        function crash(c) {
            const fx = Math.cos(car.th);
            const fz = -Math.sin(car.th);
            const rel = Math.hypot(fx * car.v - c.fx * c.v, fz * car.v - c.fz * c.v);
            // push the taxi out of the other car and bounce it back
            const dx = car.x - c.x;
            const dz = car.z - c.z;
            const d = Math.hypot(dx, dz) || 1;
            const base = taxiSupport();
            const side = -dx*c.fz + dz*c.fx;
            const sideSpeed = Math.abs(car.v * (fz*c.fx - fx*c.fz));
            if (Math.abs(side) > c.wid/2 && Math.abs(dx*c.fx+dz*c.fz) < c.len/2 && sideSpeed < 3.5) {
                const push = Math.sign(side)*Math.min(.4, Math.max(.04, c.wid/2+.92-Math.abs(side)));
                if (base) supportedStep(-c.fz*push, c.fx*push, base);
                car.v *= .97;
                crashCd = .25;
                return;
            }
            if (base) supportedStep((dx / d) * 0.72, (dz / d) * 0.72, base);
            car.v *= -0.25;
            c.v = 0;
            c.hold = 2.2;
            crashCd = 1.6;
            if (rel < 3.5) {
                toast('Careful!');
                return;
            }
            const major = rel > 9;
            strikes++;
            cam.shake = 0.9;
            cam.flash = 0.5;
            sfx('crash');
            rumble(380, 1);
            fine(major ? 250 : 80, major ? 'serious collision' : 'collision');
            rate(major ? -1.2 : -0.5);
            say('RIDER', pick(['¡¡Ay!! ¿Qué pasó?!', '¡Me asustaste! ¡Fíjate!', '¡Choc—! ¿Estás bien?']), 'scared');
            if (strikes >= 3) return endGame();
            toast(`Accident · strike ${strikes}/3`);
            if (major && pass) {
                // the rider bails out of the car
                const S = SPOTS[pass.dest];
                walkers.push({ mesh: makeRider(pass.color), x: car.x, z: car.z - 2, tx: S.doorX, tz: S.doorZ });
                pass = null;
                mission = null;
                dropT = 0;
                route = [];
                routeKey = '';
                destBeacon.visible = false;
                stats.cancelled++;
                toast('The rider left the trip');
            }
        }
        function trafficCollide(h) {
            if (crashCd > 0) {
                crashCd -= h;
                return;
            }
            const fx = Math.cos(car.th);
            const fz = -Math.sin(car.th);
            for (const c of traffic) {
                if (!c.active || Math.hypot(c.x - car.x, c.z - car.z) > 6 + c.len / 2) continue;
                const surface = edgeY(c.k, c.dir === 0 ? c.u : elen[c.k] - c.u, c.x, c.z);
                const base = taxiSupport();
                if (!base || Math.abs(surface - terrainY(car.x, car.z) - base.rel) > 1.7) continue;
                const dx = c.x - car.x, dz = c.z - car.z;
                const cos = Math.abs(fx * c.fx + fz * c.fz), sin = Math.abs(fx * c.fz - fz * c.fx);
                // The separating axes of the two oriented footprints also work for a long coach or a motorcycle.
                if (Math.abs(dx * fx + dz * fz) > 2.12 + c.len / 2 * cos + c.wid / 2 * sin ||
                    Math.abs(dz * fx - dx * fz) > 0.91 + c.len / 2 * sin + c.wid / 2 * cos ||
                    Math.abs(dx * c.fx + dz * c.fz) > c.len / 2 + 2.12 * cos + 0.91 * sin ||
                    Math.abs(dz * c.fx - dx * c.fz) > c.wid / 2 + 2.12 * sin + 0.91 * cos) continue;
                crash(c);
                return;
            }
        }
        /* ---------- pedestrians: they walk the sidewalks and cross only on zebra crossings, on red; hitting one is a severe penalty ---------- */
        const PED_COLORS = ['#e8e1d0', '#7fb2ff', '#ff8c7a', '#b5e07a', '#d9a6ff', '#ffd36b'];
        const peds = [];
        const PED_MAX = 22;
        // zebra crossings next to the taxi: both ends must be real sidewalk, so nobody ever gets stuck in the street
        let cwCache = [];
        let cwTimer = 0;
        function buildCrosswalks() {
            const out = [];
            const cx = Math.floor(car.x / CELL);
            const cz = Math.floor(car.z / CELL);
            for (let ox = -3; ox <= 3; ox++) {
                for (let oz = -3; oz <= 3; oz++) {
                    const arr = sigCell.get(cellKey(cx + ox, cz + oz));
                    if (!arr) continue;
                    for (const sg of arr) {
                        for (const dI of sg.dirs) {
                            if (liftedEdge[dI.k] || ebr[dI.k] > 0) continue;
                            const hw = dI.hw;
                            const s = sg.hw + 3.3;
                            pointOnEdge(dI.k, ea[dI.k] === sg.n ? s : elen[dI.k] - s);
                            const mx = tp.x, mz = tp.z, nx = -tp.tz, nz = tp.tx;
                            const e1 = [mx + nx * (hw + 1.4), mz + nz * (hw + 1.4)];
                            const e2 = [mx - nx * (hw + 1.4), mz - nz * (hw + 1.4)];
                            if (roadQuery(e1[0], e1[1]).surf !== 'sidewalk') continue;
                            if (roadQuery(e2[0], e2[1]).surf !== 'sidewalk') continue;
                            out.push({ sg, dI, e1, e2 });
                        }
                    }
                }
            }
            return out;
        }
        // seconds of red left for the traffic that arrives along this approach (0 when it is not red)
        function redLeft(sg, g) {
            const ph = (t + sg.off + g * 22) % SIG_CYCLE;
            return ph >= 20 ? SIG_CYCLE - ph : 0;
        }
        function spawnPed() {
            if (cwCache.length && simulationRandom() < 0.4 && peds.filter((p) => p.cw).length < 6) {
                const cw = cwCache[Math.floor(simulationRandom() * cwCache.length)];
                if (!insideBuilding(...cw.e1) && !insideBuilding(...cw.e2) && !peds.some((p) => p.cw === cw)) {
                    const flip = simulationRandom() < 0.5;
                    const from = flip ? cw.e1 : cw.e2;
                    const to = flip ? cw.e2 : cw.e1;
                    peds.push({ x: from[0], z: from[1], tx: to[0], tz: to[1], cw, mode: 'wait', dx: 0, dz: 0, sp: 1.4, hit: 0, mesh: makeRider(pick(PED_COLORS)), ph: simulationRandom() * 6 });
                    return;
                }
            }
            const a = simulationRandom() * Math.PI * 2;
            const r = 28 + simulationRandom() * 62;
            const x = car.x + Math.cos(a) * r;
            const z = car.z + Math.sin(a) * r;
            const q = roadQuery(x, z);
            if (q.surf !== 'sidewalk' || q.edge < 0 || ebr[q.edge] > 0 || liftedEdge[q.edge] || insideBuilding(x, z)) return;
            const sgn = simulationRandom() < 0.5 ? 1 : -1;
            peds.push({ x, z, dx: q.tx * sgn, dz: q.tz * sgn, mode: 'walk', sp: 1.1 + simulationRandom() * 0.7, hit: 0, mesh: makeRider(pick(PED_COLORS)), ph: simulationRandom() * 6 });
        }
        function updatePeds(dt) {
            if (mode !== 'play') {
                while (peds.length) scene.remove(peds.pop().mesh);
                return;
            }
            cwTimer -= dt;
            if (cwTimer <= 0) {
                cwTimer = 2;
                cwCache = buildCrosswalks();
            }
            const dens = clamp(0.25 + hourTraffic(tod) * 0.75, 0, 1) * (0.35 + 0.65 * daylight());
            const want = Math.round(4 + (PED_MAX - 4) * dens);
            if (peds.length < want && simulationRandom() < 0.25) spawnPed();
            for (let i = peds.length - 1; i >= 0; i--) {
                const p = peds[i];
                const far = Math.hypot(p.x - car.x, p.z - car.z) > 115;
                if (far || (p.hit && (p.hit -= dt) <= 0)) {
                    scene.remove(p.mesh);
                    peds.splice(i, 1);
                    continue;
                }
                if (p.hit) continue;
                if (p.mode === 'wait') {
                    // stand on the kerb until the traffic of this approach has red and there is enough of it left to cross
                    const g = p.cw.sg.g.get(p.cw.dI.k);
                    if (g !== undefined && redLeft(p.cw.sg, g) > 11) p.mode = 'cross';
                    continue;
                }
                if (p.mode === 'cross') {
                    const ddx = p.tx - p.x;
                    const ddz = p.tz - p.z;
                    const dd = Math.hypot(ddx, ddz);
                    const mv = p.sp * dt;
                    if (dd <= mv) {
                        p.x = p.tx;
                        p.z = p.tz;
                        p.mode = 'walk'; // reached the far kerb: carries on along that sidewalk
                        const sgn = simulationRandom() < 0.5 ? 1 : -1;
                        p.dx = p.cw.dI.dx * sgn;
                        p.dz = p.cw.dI.dz * sgn;
                        p.cw = null;
                    } else {
                        p.x += (ddx / dd) * mv;
                        p.z += (ddz / dd) * mv;
                    }
                    continue;
                }
                const nx = p.x + p.dx * p.sp * dt;
                const nz = p.z + p.dz * p.sp * dt;
                const q = roadQuery(nx, nz);
                if (q.surf === 'sidewalk' && !(q.edge >= 0 && liftedEdge[q.edge]) && !insideBuilding(nx, nz)) {
                    p.x = nx;
                    p.z = nz;
                } else {
                    p.dx = -p.dx; // end of the sidewalk: turn around
                    p.dz = -p.dz;
                }
            }
        }
        function pedCollide() {
            if (Math.abs(car.v) < 1.5 || (taxiSupport()?.rel || 0) > 1.7) return;
            for (const p of peds) {
                if (p.hit || Math.hypot(p.x - car.x, p.z - car.z) > 2.6) continue;
                const fx = Math.cos(car.th);
                const fz = -Math.sin(car.th);
                for (const a of [-1.6, 0, 1.6]) {
                    if (Math.hypot(p.x - (car.x + fx * a), p.z - (car.z + fz * a)) < 1.25) {
                        p.hit = 3;
                        strikes++;
                        cam.shake = 1;
                        cam.flash = 0.8;
                        sfx('crash');
                        rumble(450, 1);
                        fine(400, 'hit a pedestrian');
                        rate(-1.5);
                        car.v *= 0.2;
                        say('RIDER', '¡¡Atropellaste a alguien!!', 'scared');
                        say('DRIVER', '¡No, no, no!', 'shock');
                        if (strikes >= 3) return endGame();
                        toast(tr('pedHit', strikes));
                        return;
                    }
                }
            }
        }
        function raise(text) {
            warn = { text, t: 0.4 };
            if (alarmT <= 0) {
                sfx('alarm');
                rumble(120, 0.35);
                alarmT = 0.55;
            }
        }
        function rules(dt) {
            alarmT -= dt;
            if (warn.t > 0) warn.t -= dt;
            const q = roadQuery(car.x, car.z);
            const surf = q.surf;
            walkT = surf === 'sidewalk' && Math.abs(car.v) > 1.5 ? walkT + dt : Math.max(0, walkT - dt * 2);
            let wrong = false;
            if (car.v > 4 && surf === 'road' && q.edge >= 0 && q.dist < q.hw - 0.4) {
                const fx = Math.cos(car.th);
                const fz = -Math.sin(car.th);
                const dotT = fx * q.tx + fz * q.tz;
                if (eone[q.edge] !== 0) wrong = dotT * eone[q.edge] < -0.6; // against a one-way street
                else if (Math.abs(dotT) > 0.7 && q.hw >= 3) {
                    const lat = (car.x - q.px) * -fz + (car.z - q.pz) * fx; // offset to the right of travel
                    wrong = lat < -0.9; // on the left of the centre line
                }
            }
            wrongT = wrong ? wrongT + dt : Math.max(0, wrongT - dt * 2);
            if (pullGrace > 0) pullGrace -= dt;
            if (pullT > 0) {
                pullT -= dt;
                raise(tr('policeStop'));
                if (Math.abs(car.v) < 2.5) {
                    pullT = 0;
                    pullGrace = 8;
                    toast(tr('policeWarn'));
                } else if (pullT <= 0) {
                    pullT = 0;
                    pullGrace = 8;
                    strikes++;
                    rate(-0.6);
                    fine(400, 'evading the police');
                    if (strikes >= 3) return endGame();
                    toast(`Strike ${strikes}/3`);
                }
            }
            // speed limit: 20 km/h over it for three seconds is a fine (50% more if a police unit sees it)
            speedLim = q.edge >= 0 && q.surf !== 'off' ? LIMIT[ecls[q.edge]] : 0;
            limCd -= dt;
            {
                const kmhNow = Math.abs(car.v) * 3.6;
                if (speedLim && kmhNow > speedLim + 20) overT += dt;
                else overT = Math.max(0, overT - dt * 2);
                if (overT > 3 && limCd <= 0) {
                    overT = 0;
                    limCd = 25;
                    fine(150, `speeding (limit ${speedLim})`);
                }
            }
            // red lights: crossing the stop line of a junction while your light is red is a fine
            redCd -= dt;
            if (q.edge >= 0 && sigMap.size) {
                let sg = null;
                for (const cand of [sigMap.get(ea[q.edge]), sigMap.get(eb[q.edge])]) {
                    if (cand && (!sg || Math.hypot(cand.x - car.x, cand.z - car.z) < Math.hypot(sg.x - car.x, sg.z - car.z))) sg = cand;
                }
                if (sg && Math.hypot(sg.x - car.x, sg.z - car.z) < 30) {
                    const gp = sg.g.get(q.edge);
                    const d = Math.hypot(sg.x - car.x, sg.z - car.z);
                    if (lastSig.n !== sg.n) lastSig = { n: sg.n, d: 1e9 };
                    if (gp !== undefined && lastSig.d > sg.hw + 2 && d <= sg.hw + 2 && car.v > 2 && sigState(sg, gp) === 2 && redCd <= 0) {
                        redCd = 8;
                        fine(300, 'ran a red light');
                        raise(tr('redLight'));
                    }
                    lastSig.d = d;
                }
            }
            if (walkT > 0.35) raise('⚠ YOU ARE ON THE SIDEWALK');
            else if (wrongT > 0.5) raise('⚠ WRONG WAY');
            if (walkT > 3) {
                walkT = 0;
                fine(40, 'driving on the sidewalk');
                say('RIDER', pick(['¡Oye, vas por la banqueta!', '¡Cuidado con la gente!']), 'angry');
                say('DRIVER', 'Ups… de vuelta al asfalto.', 'worry');
            }
            if (wrongT > 2.5) {
                wrongT = 0;
                fine(30, 'wrong way');
            }
            if (pass) {
                // riders notice reckless speed and smooth driving
                if (car.v > 22) recklessT += dt;
                else recklessT = Math.min(0, recklessT) < 0 ? recklessT + dt : 0;
                if (recklessT > 3) {
                    recklessT = -8;
                    rate(-0.2);
                    say('RIDER', pick(['¡Más despacio, por favor!', '¡Vas muy rápido!']), 'scared');
                }
                if (car.v < 21 && warn.t <= 0) smoothT += dt;
                else smoothT = 0;
                if (smoothT > 25 && !pass.praised) {
                    pass.praised = true;
                    say('RIDER', pick(['¡Qué buen manejo!', 'Vas muy suave, gracias.']), 'happy');
                    say('DRIVER', 'UBR Action, siempre en control.', 'proud');
                }
                // traffic jam impatience
                const stuck = Math.abs(car.v) < 1.2 && trafficAhead(15);
                pass.jam = stuck ? pass.jam + dt : Math.max(0, pass.jam - dt * 2);
                if (pass.jam > 10 && !pass.jam1) {
                    pass.jam1 = true;
                    rate(-0.2);
                    say('RIDER', pick(['¿Siempre hay tanto tráfico aquí?', 'Se me hace tarde…']), 'annoyed');
                    say('DRIVER', 'Respira… el tráfico es el villano de hoy.', 'stress');
                }
                if (pass.jam > 24 && !pass.jam2) {
                    pass.jam2 = true;
                    rate(-0.3);
                    say('RIDER', 'Ya me desesperé con este tráfico.', 'angry');
                }
                if (pass.jam > 42) endTripInTraffic();
            }
        }
        function endTripInTraffic() {
            const part = Math.round(mission ? mission.fare * 0.4 : 0);
            stats.earned += part;
            career.balance += part;
            saveCareer();
            stats.cancelled++;
            const S = SPOTS[pass.dest];
            walkers.push({ mesh: makeRider(pass.color), x: car.x, z: car.z - 2, tx: S.doorX, tz: S.doorZ });
            toast(`Rider got out in traffic · partial fare $${part}`);
            pass = null;
            mission = null;
            dropT = 0;
            route = [];
            routeKey = '';
            destBeacon.visible = false;
            dispatchT = 6;
        }
        function endGame() {
            gameOver = true;
            elOver.hidden = false;
            elOver.querySelector('h2').textContent = tr('suspT');
            elOver.querySelector('p').textContent = tr('suspP');
            $('.ubr-over-stats').textContent =
                `${stats.trips} trips · ${money(stats.earned)} MXN earned · ${stats.fines ? money(stats.fines) + ' in fines' : 'no fines'}`;
            say('DRIVER', 'Cuenta suspendida… fin del turno.', 'dead', 8);
            sfx('miss');
        }
        // ORA battery: drains while driving, recharges while parked at a charging point
        let batt = 100;
        const PACK_KWH = 63.14;
        const TYPICAL_KWH_KM = 0.165;
        let recentKwhKm = TYPICAL_KWH_KM;
        let battWarn1 = false;
        let battWarn2 = false;
        let chargeSpots = null;
        let isCharging = false;
        function chargeNear() {
            if (!chargeSpots) {
                chargeSpots = [];
                SPOTS.forEach((s, i) => {
                    if (/Antea|Boulevard|Privalia|Aeropuerto|Centro Sur/.test(s.name)) chargeSpots.push(i);
                });
            }
            for (const i of chargeSpots) if (doorDist(i) < 18) return true;
            return false;
        }
        function charging(hours) {
            if (Math.abs(car.v) > 0.15 || gasP > 0.05 || !chargeNear()) return false;
            const chargeKw = 50 - 35 * clamp((batt - 80) / 20, 0, 1);
            batt = Math.min(100, batt + (100 * chargeKw * hours) / PACK_KWH);
            if (batt > 40) battWarn1 = battWarn2 = false;
            return true;
        }
        function endShift() {
            if (gameOver) return;
            gameOver = true;
            shiftDone = true;
            const won = stats.earned >= SHIFT_GOAL;
            elOver.hidden = false;
            elOver.querySelector('h2').textContent = won ? tr('winT') : tr('loseT');
            elOver.querySelector('p').textContent = won ? tr('winP', SHIFT_GOAL, SHIFT_HOURS) : tr('loseP', money(stats.earned), SHIFT_GOAL);
            $('.ubr-over-stats').textContent =
                `${stats.trips} trips · ${money(stats.earned)} MXN earned · ${stats.fines ? money(stats.fines) + ' in fines' : 'no fines'} · ★${driverRating.toFixed(2)}`;
            say('DRIVER', won ? '¡Meta cumplida!' : 'No alcanzó… mañana más.', won ? 'proud' : 'worry', 8);
            sfx(won ? 'ok' : 'miss');
        }
        function restartGame() {
            shiftLeft = SHIFT_HOURS;
            shiftDone = false;
            aSm = 0;
            pullT = 0;
            pullGrace = 0;
            batt = 100;
            recentKwhKm = TYPICAL_KWH_KM;
            battWarn1 = battWarn2 = false;
            peds.forEach((p) => scene.remove(p.mesh));
            peds.length = 0;
            resetFares();
            Object.assign(stats, { earned: 0, trips: 0, accepted: 0, declined: 0, missed: 0, cancelled: 0, violations: 0, fines: 0 });
            strikes = 0;
            driverRating = career.rating;
            gameOver = false;
            walkT = wrongT = recklessT = smoothT = 0;
            warn = { text: '', t: 0 };
            car.v = 0;
            elOver.hidden = true;
            const shiftHour = new URLSearchParams(location.search).get('shift');
            tod = ({ morning: 7, afternoon: 14, evening: 19.5 })[shiftHour] ??
                (window.UBR_LOS_ARCOS ? 12 : pick([5.5, 6, 12, 16.5, 19.5]));
            gasP = brkP = car.steer = 0;
            driverView?.reset();
            toast(tr('goal', SHIFT_GOAL, SHIFT_HOURS));
        }

        /* ---------- language: follows the site switcher, then the system language (EN / ES / JA) ---------- */
        const I18N = {
            en: {
                mapHelp: 'Wheel or +/− to zoom · drag to move · M to close',
                touchGas: 'GAS', touchBrake: 'BRAKE<br>REV', touchHand: 'HAND<br>BRAKE', touchLeft: 'Steer left', touchRight: 'Steer right',
                mapCredit: 'Map © OpenStreetMap contributors · Buildings © Overture Maps Foundation · Heights derived from INEGI 5 m elevation models',
                satelliteCredit: 'Contains modified Copernicus Sentinel data 2024',
                press: 'PRESS SPACE BAR TO PLAY', tap: 'TAP TO PLAY', skipK: 'SKIP · SPACE', skipT: 'TAP TO SKIP ▸',
                earn: 'EARNINGS · MXN', map: 'MAP', sndOn: 'SOUND ON', sndOff: 'SOUND OFF', decline: 'Decline', accept: 'Accept',
                online: 'ONLINE', goOnline: 'GO ONLINE', clkT: 'traffic', clkG: 'goal', clkL: 'left', trH: 'HEAVY', trM: 'MODERATE', trL: 'LIGHT', paused: 'PAUSED', demHigh: 'High demand', demBusy: 'Busy', demNorm: 'Normal', redLight: '⚠ RED LIGHT', policeStop: '🚔 POLICE · PULL OVER', policeWarn: 'Officer: ticket issued. Drive carefully.', camHead: 'FRONT CAM', gfx: 'GRAPHICS', threeSoon: 'The Full 3D version is coming soon', radio: 'RADIO', radioOff: 'RADIO OFF',
                keys: '<b>W</b>/<b>↑</b> / <b>RT</b> accelerate &nbsp;·&nbsp; <b>S</b>/<b>↓</b> / <b>LT</b> brake &amp; reverse &nbsp;·&nbsp; <b>A</b><b>D</b>/<b>←</b><b>→</b> / stick steer &nbsp;·&nbsp; <b>SPACE</b> handbrake<br/><b>O</b> online / offline &nbsp;·&nbsp; <b>ENTER</b> accept &nbsp;·&nbsp; <b>X</b> decline &nbsp;·&nbsp; <b>M</b> city map &nbsp;·&nbsp; <b>T</b> radio &nbsp;·&nbsp; <b>N</b> next song &nbsp;·&nbsp; <b>G</b> graphics (ASCII / Doom)<br/>Earn the shift goal before time runs out. Go online, pick riders up at the glowing markers, follow the GPS, mind the one-way arrows, and watch the battery.<br/><small>Map data © OpenStreetMap contributors · Buildings © Overture Maps Foundation · Building heights derived from INEGI 5 m elevation models</small>',
                hintK: '<kbd>W</kbd> gas &nbsp; <kbd>S</kbd> brake &nbsp; <kbd>O</kbd> online &nbsp; <kbd>M</kbd> map &nbsp; <kbd>Enter</kbd> accept &nbsp; <kbd>X</kbd> decline &nbsp; <kbd>T</kbd> radio &nbsp; <kbd>Space</kbd> handbrake',
                hintP: '<kbd>Stick</kbd> steer &nbsp; <kbd>RT</kbd> gas &nbsp; <kbd>LT</kbd> brake &nbsp; <kbd>A</kbd> accept &nbsp; <kbd>B</kbd> decline &nbsp; <kbd>Y</kbd> online &nbsp; <kbd>X</kbd> handbrake &nbsp; <kbd>Start</kbd> map &nbsp; <kbd>D-pad</kbd> radio',
                goal: (g, h) => `Goal: $${g} MXN in ${h} h · press O to go online`,
                startK: 'Press O to go online and receive requests', startP: 'Press Y to go online and receive requests', startT: 'Tap GO ONLINE to receive requests',
                battLow: '⚡ Battery low · find a charger (Antea, Boulevard, Privalia, Airport)', pedHit: (n) => `Pedestrian hit · strike ${n}/3`,
                late: 'Rider is running late: the fare is dropping', winT: 'SHIFT GOAL REACHED', winP: (g, h) => `You made your $${g} MXN goal in ${h} hours. Nice driving!`,
                loseT: 'SHIFT OVER', loseP: (e, g) => `You earned ${e} of the $${g} MXN goal.`, suspT: 'ACCOUNT SUSPENDED', suspP: 'Too many accidents on the road.',
                skipMsg: 'If the video does not start, skip to continue.', charging: 'charging',
            },
            es: {
                mapHelp: 'Rueda o +/− para acercar · arrastra para mover · M para cerrar',
                touchGas: 'ACEL.', touchBrake: 'FRENO<br>REV.', touchHand: 'FRENO<br>MANO', touchLeft: 'Girar a la izquierda', touchRight: 'Girar a la derecha',
                mapCredit: 'Mapa © colaboradores de OpenStreetMap · Edificios © Overture Maps Foundation · Alturas derivadas de los modelos de elevación de 5 m del INEGI',
                satelliteCredit: 'Contiene datos modificados de Copernicus Sentinel de 2024',
                press: 'PRESIONA ESPACIO PARA JUGAR', tap: 'TOCA PARA JUGAR', skipK: 'SALTAR · ESPACIO', skipT: 'TOCA PARA SALTAR ▸',
                earn: 'GANANCIAS · MXN', map: 'MAPA', sndOn: 'SONIDO SÍ', sndOff: 'SONIDO NO', decline: 'Rechazar', accept: 'Aceptar',
                online: 'EN LÍNEA', goOnline: 'CONECTARME', clkT: 'tráfico', clkG: 'meta', clkL: 'restan', trH: 'PESADO', trM: 'MODERADO', trL: 'LIGERO', paused: 'PAUSA', demHigh: 'Demanda alta', demBusy: 'Movida', demNorm: 'Normal', redLight: '⚠ SEMÁFORO EN ROJO', policeStop: '🚔 POLICÍA · ORILLATE', policeWarn: 'Oficial: multa levantada. Maneja con cuidado.', camHead: 'CÁMARA', gfx: 'GRÁFICOS', threeSoon: 'La versión Full 3D llegará pronto', radio: 'RADIO', radioOff: 'RADIO APAGADO',
                keys: '<b>W</b>/<b>↑</b> / <b>RT</b> acelerar &nbsp;·&nbsp; <b>S</b>/<b>↓</b> / <b>LT</b> frenar y reversa &nbsp;·&nbsp; <b>A</b><b>D</b>/<b>←</b><b>→</b> / palanca dirigir &nbsp;·&nbsp; <b>ESPACIO</b> freno de mano<br/><b>O</b> conectar / desconectar &nbsp;·&nbsp; <b>ENTER</b> aceptar &nbsp;·&nbsp; <b>X</b> rechazar &nbsp;·&nbsp; <b>M</b> mapa &nbsp;·&nbsp; <b>T</b> radio &nbsp;·&nbsp; <b>N</b> siguiente canción &nbsp;·&nbsp; <b>G</b> gráficos (ASCII / Doom)<br/>Junta la meta del turno antes de que se acabe el tiempo. Conéctate, recoge pasajeros en las marcas brillantes, sigue el GPS, respeta las flechas de sentido y cuida la batería.<br/><small>Datos del mapa © colaboradores de OpenStreetMap · Edificios © Overture Maps Foundation · Alturas derivadas de modelos de elevación de 5 m del INEGI</small>',
                hintK: '<kbd>W</kbd> acelerar &nbsp; <kbd>S</kbd> frenar &nbsp; <kbd>O</kbd> conectar &nbsp; <kbd>M</kbd> mapa &nbsp; <kbd>Enter</kbd> aceptar &nbsp; <kbd>X</kbd> rechazar &nbsp; <kbd>T</kbd> radio &nbsp; <kbd>Espacio</kbd> freno de mano',
                hintP: '<kbd>Palanca</kbd> dirigir &nbsp; <kbd>RT</kbd> acelerar &nbsp; <kbd>LT</kbd> frenar &nbsp; <kbd>A</kbd> aceptar &nbsp; <kbd>B</kbd> rechazar &nbsp; <kbd>Y</kbd> conectar &nbsp; <kbd>X</kbd> freno de mano &nbsp; <kbd>Start</kbd> mapa &nbsp; <kbd>Cruceta</kbd> radio',
                goal: (g, h) => `Meta: $${g} MXN en ${h} h · presiona O para conectarte`,
                startK: 'Presiona O para conectarte y recibir viajes', startP: 'Presiona Y para conectarte y recibir viajes', startT: 'Toca CONECTARME para recibir viajes',
                battLow: '⚡ Batería baja · busca un cargador (Antea, Boulevard, Privalia, Aeropuerto)', pedHit: (n) => `Atropellaste a un peatón · falta ${n}/3`,
                late: 'El pasajero va tarde: la tarifa está bajando', winT: 'META CUMPLIDA', winP: (g, h) => `Lograste tus $${g} MXN en ${h} horas. ¡Buen manejo!`,
                loseT: 'FIN DEL TURNO', loseP: (e, g) => `Ganaste ${e} de la meta de $${g} MXN.`, suspT: 'CUENTA SUSPENDIDA', suspP: 'Demasiados accidentes en la vía.',
                skipMsg: 'Si el video no inicia, salta para continuar.', charging: 'cargando',
            },
            ja: {
                mapHelp: 'ホイールまたは +/− で拡大縮小 · ドラッグで移動 · M で閉じる',
                touchGas: 'アクセル', touchBrake: 'ブレーキ<br>後退', touchHand: '駐車<br>ブレーキ', touchLeft: '左に曲がる', touchRight: '右に曲がる',
                mapCredit: '地図 © OpenStreetMap contributors · 建物 © Overture Maps Foundation · 建物の高さはINEGIの5 m標高モデルから算出',
                satelliteCredit: '2024年のCopernicus Sentinelデータを加工して使用',
                press: 'スペースキーでプレイ', tap: 'タップしてプレイ', skipK: 'スキップ · SPACE', skipT: 'タップでスキップ ▸',
                earn: '収入 · MXN', map: 'マップ', sndOn: 'サウンド ON', sndOff: 'サウンド OFF', decline: '拒否', accept: '承諾',
                online: 'オンライン', goOnline: 'オンラインにする', clkT: '交通', clkG: '目標', clkL: '残り', trH: '渋滞', trM: 'やや混雑', trL: '空いている', paused: '一時停止', demHigh: '需要が高い', demBusy: 'やや多い', demNorm: '通常', redLight: '⚠ 赤信号', policeStop: '🚔 警察 · 停車してください', policeWarn: '警官: 切符を切られました。安全運転で。', camHead: 'フロントカメラ', gfx: 'グラフィック', threeSoon: 'Full 3D版は近日公開予定です', radio: 'ラジオ', radioOff: 'ラジオ OFF',
                keys: '<b>W</b>/<b>↑</b> / <b>RT</b> アクセル &nbsp;·&nbsp; <b>S</b>/<b>↓</b> / <b>LT</b> ブレーキ・バック &nbsp;·&nbsp; <b>A</b><b>D</b>/<b>←</b><b>→</b> / スティック ハンドル &nbsp;·&nbsp; <b>SPACE</b> サイドブレーキ<br/><b>O</b> オンライン切替 &nbsp;·&nbsp; <b>ENTER</b> 承諾 &nbsp;·&nbsp; <b>X</b> 拒否 &nbsp;·&nbsp; <b>M</b> マップ &nbsp;·&nbsp; <b>T</b> ラジオ &nbsp;·&nbsp; <b>N</b> 次の曲 &nbsp;·&nbsp; <b>G</b> グラフィック (ASCII / Doom)<br/>時間内にシフトの目標を稼ごう。オンラインにして光るマーカーで乗客を乗せ、GPSに従い、一方通行の矢印を守り、バッテリーに注意。<br/><small>地図データ © OpenStreetMap contributors · 建物 © Overture Maps Foundation · 建物の高さはINEGIの5 m標高モデルから算出</small>',
                hintK: '<kbd>W</kbd> アクセル &nbsp; <kbd>S</kbd> ブレーキ &nbsp; <kbd>O</kbd> オンライン &nbsp; <kbd>M</kbd> マップ &nbsp; <kbd>Enter</kbd> 承諾 &nbsp; <kbd>X</kbd> 拒否 &nbsp; <kbd>T</kbd> ラジオ &nbsp; <kbd>Space</kbd> サイドブレーキ',
                hintP: '<kbd>スティック</kbd> ハンドル &nbsp; <kbd>RT</kbd> アクセル &nbsp; <kbd>LT</kbd> ブレーキ &nbsp; <kbd>A</kbd> 承諾 &nbsp; <kbd>B</kbd> 拒否 &nbsp; <kbd>Y</kbd> オンライン &nbsp; <kbd>X</kbd> サイドブレーキ &nbsp; <kbd>Start</kbd> マップ &nbsp; <kbd>十字キー</kbd> ラジオ',
                goal: (g, h) => `目標: ${h}時間で$${g} MXN · Oでオンライン`,
                startK: 'Oでオンラインにして配車リクエストを受ける', startP: 'Yでオンラインにして配車リクエストを受ける', startT: '「オンラインにする」をタップ',
                battLow: '⚡ バッテリー残量わずか · 充電スポットへ（アンテア、ブールバード、プリバリア、空港）', pedHit: (n) => `歩行者と衝突 · ストライク ${n}/3`,
                late: '乗客が遅れている: 運賃が下がっています', winT: '目標達成！', winP: (g, h) => `${h}時間で$${g} MXNの目標を達成。ナイスドライブ！`,
                loseT: 'シフト終了', loseP: (e, g) => `目標$${g} MXNのうち${e}を獲得。`, suspT: 'アカウント停止', suspP: '事故が多すぎました。',
                skipMsg: '動画が始まらない場合はスキップしてください。', charging: '充電中',
            },
        };
        const gameLang = () => {
            let l = null;
            try {
                l = localStorage.getItem('portfolio-lang');
            } catch (e) {
                /* storage blocked */
            }
            if (!l || !I18N[String(l).slice(0, 2).toLowerCase()]) l = document.documentElement.lang || navigator.language || 'en';
            l = String(l).slice(0, 2).toLowerCase();
            return I18N[l] ? l : 'en';
        };
        Object.assign(I18N.es, { delivery: 'Envío', collect: 'Recoger pedido', deliver: 'Entregar pedido', collected: 'Pedido recogido', delivered: 'Pedido entregado' });
        Object.assign(I18N.en, { delivery: 'Delivery', collect: 'Collect order', deliver: 'Deliver order', collected: 'Order collected', delivered: 'Order delivered' });
        Object.assign(I18N.ja, { delivery: '配達', collect: '商品を受け取る', deliver: '商品を届ける', collected: '受け取り完了', delivered: '配達完了' });
        const tr = (k, ...a) => {
            const v = I18N[gameLang()][k] ?? I18N.en[k];
            return typeof v === 'function' ? v(...a) : v;
        };

        /* ---------- radio: the site's songs as an in-car radio (T toggles, N changes song) ---------- */
        const RADIO = [
            ['Okinawa Adventure 3D', 'okinawa-adventure-3d'], ['Jason, Drive Through Okinawa', 'jason-drive-through-okinawa'],
            ['Digital Selection', 'digital-selection'], ['Deep Space Menu', 'deep-space-menu'], ['CBGT', 'cbgt'], ['Nara Adventure', 'nara-adventure'],
            ['WAMV', 'wamv'], ['Almighty Nakagawa', 'almighty-nakagawa'], ['Ashita ga Kawaru', 'ashita-ga-kawaru'], ['Menu de Dieu', 'menu-de-dieu'],
        ];
        const radioEl = new Audio();
        radioEl.preload = 'none';
        let radioOn = false;
        let radioIdx = Math.floor(simulationRandom() * RADIO.length);
        let radioBtn = null;
        let gfxBtn = null;
        const THREE_URL = 'https://bsenzio.github.io/UBRAction3D/'; // the fully textured 3D version lives in its own repository (GitHub Pages)
        let radioVol = 0.7;
        let rplayBtn = null;
        function radioLabel() {
            if (radioBtn) radioBtn.textContent = radioOn ? `♪ ${RADIO[radioIdx][0]}` : tr('radioOff');
            if (rplayBtn) rplayBtn.textContent = radioOn ? '⏸' : '▶';
        }
        function radioPrev() {
            radioIdx = (radioIdx - 1 + RADIO.length) % RADIO.length;
            radioOn = true;
            radioStart();
            radioLabel();
        }
        function radioStart() {
            document.querySelectorAll('audio').forEach((a) => {
                if (a !== radioEl) a.pause(); // the site's background music hands over to the car radio
            });
            window.dispatchEvent(new Event('portfolio:silence')); // ...and so does the site jukebox
            radioEl.src = `assets/audio/music/${RADIO[radioIdx][1]}.mp3`;
            radioEl.volume = 0.5 * radioVol;
            radioEl.play().catch(() => {
                radioOn = false;
                radioLabel();
            });
        }
        function radioToggle() {
            radioOn = !radioOn;
            if (radioOn) radioStart();
            else radioEl.pause();
            radioLabel();
        }
        function radioNext() {
            radioIdx = (radioIdx + 1) % RADIO.length;
            radioOn = true;
            radioStart();
            radioLabel();
        }
        radioEl.addEventListener('ended', () => {
            if (radioOn) radioNext();
        });
        radioEl.addEventListener('error', () => {
            if (radioOn) radioNext();
        });
        function radioDuck() {
            if (radioOn) radioEl.volume = (mode === 'intro' ? 0 : offer ? 0.12 : 0.5) * radioVol;
        }

        const CRUISE = 15;
        const doorDist = (i) => Math.hypot(SPOTS[i].doorX - car.x, SPOTS[i].doorZ - car.z);
        const manhattan = (ax, az, bx, bz) => Math.abs(ax - bx) + Math.abs(az - bz);
        const km = (m) => (m * SCALE) / 1000; // game metres -> real kilometres

        // pick a place close to (ax, az): used by the self-driving demo so it stays in its neighbourhood
        function localSpot(ax, az, exclude, radius) {
            const c = [];
            SPOTS.forEach((s, i) => {
                if (!exclude.has(i)) c.push({ i, d: Math.hypot(s.doorX - ax, s.doorZ - az) });
            });
            c.sort((a, b) => a.d - b.d);
            const near = c.filter((x) => x.d < radius);
            const pool = near.length ? near : c.slice(0, 2);
            return pool[Math.floor(simulationRandom() * pool.length)].i;
        }
        function spawnFare(near) {
            const used = new Set(fares.map((f) => f.spot));
            const spot = near != null ? near : localSpot(car.x, car.z, used, 1800);
            const dest = localSpot(SPOTS[spot].doorX, SPOTS[spot].doorZ, new Set([spot]), 1800);
            const color = RIDER_COLORS[Math.floor(simulationRandom() * RIDER_COLORS.length)];
            fares.push({ spot, dest, color, mesh: makeRider(color), beacon: makeBeacon('#ffc34d'), boarding: 0 });
        }
        function dropFareMeshes(f) {
            scene.remove(f.mesh);
            scene.remove(f.beacon);
        }
        function resetFares() {
            fares.forEach(dropFareMeshes);
            fares = [];
            walkers.forEach((w) => scene.remove(w.mesh));
            walkers = [];
            pass = null;
            mission = null;
            offer = null;
            online = false;
            mapOpen = false;
            if (elOffer) elOffer.hidden = true;
            if (elWorld) elWorld.hidden = true;
            boardFare = null;
            boardT = dropT = 0;
            route = [];
            routeKey = '';
            destBeacon.visible = false;
        }
        function ensureFares() {
            if (mode === 'play') return; // in play mode riders only come from accepted requests
            const want = pass ? 0 : 1;
            while (fares.length < want) spawnFare();
        }
        function nearestFare() {
            let best = null;
            let bd = 1e9;
            for (const f of fares) {
                const d = doorDist(f.spot);
                if (d < bd) {
                    bd = d;
                    best = f;
                }
            }
            return best;
        }
        const targetSpot = () => (pass ? pass.dest : (nearestFare() || {}).spot);

        function board(f) {
            const gap = manhattan(SPOTS[f.spot].doorX, SPOTS[f.spot].doorZ, SPOTS[f.dest].doorX, SPOTS[f.dest].doorZ);
            // time limit scales with the route length (and the zone's traffic); past it the rider gets impatient
            const total = (18 + gap / 9) * (1 + 0.25 * congestionAt(zoneAt(car.x, car.z)));
            pass = {
                delivery: !!mission?.delivery,
                dest: f.dest,
                color: f.color,
                party: mission ? mission.party || 1 : 1,
                t: total,
                total,
                reward: mission ? mission.fare : 0,
                jam: 0,
                jam1: false,
                jam2: false,
                praised: false,
            };
            smoothT = 0;
            recklessT = 0;
            fares = fares.filter((x) => x !== f);
            dropFareMeshes(f);
            boardFare = null;
            boardT = 0;
            route = [];
            routeKey = '';
            toast(mission?.delivery ? tr('collected') : mission ? `Trip started · ${mission.name}` : 'Hola!');
        }
        function dropOff() {
            const dest = pass.dest;
            const color = pass.color;
            if (mode === 'play' && mission) {
                // the rider rates the trip; a good rating and arriving on time earn a tip
                const stars = clamp(mission.score - (pass.t <= 0 ? 0.3 : 0), 1, 5);
                const onTime = pass.t > 0;
                const tip =
                    onTime && stars >= 4.8 ? pick([10, 20, 30]) : onTime && stars >= 4.3 ? pick([0, 10, 10]) : 0;
                const late = Math.max(0, -pass.t); // seconds past the limit: the fare shrinks as the rider loses patience
                const earned = Math.max(20, Math.round(pass.reward * clamp(1 - late / 120, 0.6, 1))) + tip;
                stats.earned += earned;
                stats.trips++;
                career.ratings.push(stars);
                if (career.ratings.length > 100) career.ratings.shift();
                career.rating = driverRating = career.ratings.reduce((a, b) => a + b, 0) / career.ratings.length;
                career.balance += earned;
                saveCareer();
                toast(`+$${earned} MXN · rated ★${stars.toFixed(1)}${tip ? ` · tip $${tip}` : ''}`);
                sfx('ok');
                if (mission.delivery) {
                    say('DRIVER', tr('delivered'), 'proud');
                } else if (stars >= 4.5) {
                    say('RIDER', tip ? 'Gracias, te dejé propina. ¡Buen turno!' : '¡Gracias por el viaje!', 'happy');
                    if (tip) cam.proud = 3;
                    say('DRIVER', 'Misión cumplida.', 'proud');
                } else {
                    say('RIDER', stars < 3.5 ? 'Qué viaje tan pesado…' : 'Gracias. Podría ser mejor.', 'annoyed');
                    say('DRIVER', 'Lo haré mejor la próxima.', 'worry');
                }
                mission = null;
                dispatchT = 5 + simulationRandom() * 5;
            }
            const S = SPOTS[dest];
            if (!pass.delivery) walkers.push({ mesh: makeRider(color), x: car.x, z: car.z, tx: S.doorX, tz: S.doorZ });
            pass = null;
            dropT = 0;
            route = [];
            routeKey = '';
            destBeacon.visible = false;
            if (mode !== 'play') spawnFare(dest); // the next rider steps out where we just dropped one
        }

        /* ---------- ride requests, like the driver app ---------- */
        const NAMES = [
            'Mariana',
            'Luis',
            'Fernanda',
            'Carlos',
            'Daniela',
            'Jorge',
            'Ximena',
            'Andrés',
            'Paola',
            'Diego',
            'Valeria',
            'Miguel',
            'Regina',
            'Héctor',
            'Camila',
            'Raúl',
        ];
        function ensureAudio() {
            if (!audio) {
                try {
                    audio = new (window.AudioContext || window.webkitAudioContext)();
                } catch (e) {
                    audio = null;
                }
            }
            if (audio && audio.state === 'suspended') audio.resume();
        }
        function tone(freq, at, dur, type, vol) {
            if (!audio || !sound) return;
            const o = audio.createOscillator();
            const g = audio.createGain();
            const t0 = audio.currentTime + at;
            o.type = type || 'sine';
            o.frequency.value = freq;
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            o.connect(g);
            g.connect(audio.destination);
            o.start(t0);
            o.stop(t0 + dur + 0.03);
        }
        function sfx(kind) {
            ensureAudio();
            if (kind === 'pip') {
                // the "pip-pip" of an incoming request
                tone(1175, 0, 0.11, 'square', 0.06);
                tone(1568, 0.17, 0.11, 'square', 0.06);
            } else if (kind === 'accept') {
                tone(660, 0, 0.1);
                tone(990, 0.1, 0.2);
            } else if (kind === 'decline') tone(330, 0, 0.2, 'triangle', 0.12);
            else if (kind === 'miss') tone(240, 0, 0.3, 'sawtooth', 0.05);
            else if (kind === 'on') {
                tone(520, 0, 0.1);
                tone(780, 0.1, 0.1);
                tone(1040, 0.2, 0.18);
            } else if (kind === 'off') {
                tone(780, 0, 0.1);
                tone(520, 0.1, 0.2);
            } else if (kind === 'ok') {
                tone(880, 0, 0.1);
                tone(1175, 0.1, 0.1);
                tone(1568, 0.2, 0.22);
            } else if (kind === 'alarm') {
                // restricted-zone alarm
                tone(880, 0, 0.12, 'square', 0.07);
                tone(620, 0.14, 0.12, 'square', 0.07);
            } else if (kind === 'crash') {
                tone(120, 0, 0.35, 'sawtooth', 0.16);
                tone(70, 0.02, 0.4, 'square', 0.12);
            }
        }
        function refreshSurge() {
            ZONES.forEach((z) => {
                const load = congestionAt(z);
                z.surge = Math.round((1 + load * (0.4 + simulationRandom() * 0.6)) * 10) / 10;
            });
        }
        refreshSurge();
        function makeOffer() {
            const zone = zoneAt(car.x, car.z);
            const cands = SPOTS.map((s, i) => ({ i, d: Math.hypot(s.doorX - car.x, s.doorZ - car.z) })).sort(
                (a, b) => a.d - b.d,
            );
            // requests come from the zone the driver is in (or very close by)
            const inZone = cands.filter((c) => SPOTS[c.i].zone === zone || c.d < 2500);
            const pool = (inZone.length ? inZone : cands.slice(0, 3)).slice(0, 5);
            const pickup = pool[Math.floor(simulationRandom() * pool.length)].i;
            const same = SPOTS.map((s, i) => i).filter((i) => i !== pickup && SPOTS[i].zone === SPOTS[pickup].zone);
            const destinations = same.length && simulationRandom() < 0.6 ? same : SPOTS.map((s,i)=>i).filter(i=>i!==pickup);
            const popular = tod >= 6 && tod < 10 ? /Campus|Hospital|Terminal|Aeropuerto|Tec de Monterrey/i
                : tod >= 17 && tod < 22 ? /Refugio|Privalia|Juriquilla|Milenio|Plaza|Jardín/i : /Plaza|Centro|Jardín|Parque/i;
            const preferred = destinations.filter(i=>popular.test(SPOTS[i].name));
            const choices = preferred.length && simulationRandom()<0.55 ? preferred : destinations;
            const dest = choices[Math.floor(simulationRandom()*choices.length)];
            const P = SPOTS[pickup];
            const D = SPOTS[dest];
            function roadKm(x,z,heading,spot) {
                const path = routePath(x,z,heading,spot.parkX,spot.parkZ);
                if (!path?.length) return km(manhattan(x,z,spot.doorX,spot.doorZ));
                let distance=0;
                for (const point of path) { distance+=Math.hypot(point.x-x,point.z-z); x=point.x; z=point.z; }
                return km(distance+Math.hypot(spot.parkX-x,spot.parkZ-z));
            }
            const pickKm = roadKm(car.x,car.z,car.th,P);
            const tripKm = roadKm(P.parkX,P.parkZ,Math.atan2(P.parkZ-D.parkZ,D.parkX-P.parkX),D);
            const tripMin = Math.round((tripKm / 28) * 60 + 3);
            const etaMin = Math.max(1, Math.round((pickKm / 28) * 60));
            const surge = P.zone.surge;
            // simulated fare: base + per km + per minute, times the zone's demand multiplier
            const mealRush = tod >= 13 && tod < 16 || tod >= 19 && tod < 22;
            const delivery = simulationRandom() < (mealRush ? 0.56 : 0.22);
            const party = delivery ? 0 : simulationRandom() < 0.62 ? 1 : simulationRandom() < 0.7 ? 2 : 3;
            const fare = delivery ? Math.round((24 + 4.8 * tripKm + 0.65 * tripMin) * surge)
                : Math.round(Math.max(45, (22 + 8.4 * tripKm + 1.1 * tripMin) * surge));
            offer = {
                delivery,
                pickup,
                dest,
                fare,
                party,
                surge,
                pickKm,
                etaMin,
                tripKm,
                tripMin,
                name: NAMES[Math.floor(simulationRandom() * NAMES.length)],
                rating: (4.6 + simulationRandom() * 0.4).toFixed(2),
                color: RIDER_COLORS[Math.floor(simulationRandom() * RIDER_COLORS.length)],
                zone: zone.name,
                left: 15,
                total: 15,
            };
            // waiting times: how long the rider will wait for you, and whether they ask you to wait for them
            const riderRating = parseFloat(offer.rating);
            const busy = congestionAt(zone);
            const etaGame = manhattan(P.doorX, P.doorZ, car.x, car.z) / 12;
            offer.patience = Math.round(Math.max(etaGame,pickKm * 1000 / 12) * 1.8 + 28);
            const pWait = 0.2 + (5 - riderRating) * 1.2 + 0.3 * busy; // lower rating / busier zone = more waiting
            offer.delay =
                simulationRandom() < pWait ? Math.round(6 + simulationRandom() * (14 + 60 * (5 - riderRating + busy * 0.5))) : 0;
            offer.maxWait = 70;
            if (delivery) offer.delay = 0;
            offerBeepT = 0;
            showOffer();
        }
        function acceptOffer() {
            if (!offer) return;
            stats.accepted++;
            mission = offer;
            Object.assign(mission, { score: 5, t: 0, arrived: false, waitT: 0 });
            offer = null;
            hideOffer();
            fares.forEach(dropFareMeshes);
            fares = [
                {
                    spot: mission.pickup,
                    dest: mission.dest,
                    color: mission.color,
                    mesh: mission.delivery ? makeParcel() : makeRider(mission.color),
                    beacon: makeBeacon('#ffc34d'),
                    boarding: 0,
                },
            ];
            route = [];
            routeKey = '';
            gps = [];
            gpsT = 0;
            sfx('accept');
            toast(`Accepted · pick up ${mission.name}`);
        }
        function declineOffer(missed) {
            if (!offer) return;
            if (missed) {
                stats.missed++;
                toast('Request expired');
                sfx('miss');
            } else {
                stats.declined++;
                sfx('decline');
            }
            offer = null;
            hideOffer();
            dispatchT = 4 + simulationRandom() * 5;
        }
        function setOnline(on) {
            if (on === online) return;
            if (!on && (mission || pass)) {
                toast('Finish your trip first');
                return;
            }
            online = on;
            if (!on && offer) {
                offer = null;
                hideOffer();
            }
            dispatchT = on ? 2.5 : 0;
            sfx(on ? 'on' : 'off');
            toast(on ? "You're online · waiting for requests" : "You're offline");
        }

        /* ---------- routing on the real roads ---------- */
        const laneOf = (v) => (v <= 6 ? 1.2 : v <= 9 ? 1.7 : v <= 15 ? 2.3 : 3);
        function buildRoute(spotIdx) {
            const S = SPOTS[spotIdx];
            const wp = routePath(car.x, car.z, car.th, S.parkX, S.parkZ) || [];
            // drive on the right-hand side of the road
            for (let i = 1; i < wp.length - 1; i++) {
                const dx = wp[i + 1].x - wp[i - 1].x;
                const dz = wp[i + 1].z - wp[i - 1].z;
                const l = Math.hypot(dx, dz) || 1;
                const lane = laneOf(wp[i].v);
                wp[i].x += (-dz / l) * lane;
                wp[i].z += (dx / l) * lane;
            }
            wp.push({ x: S.parkX, z: S.parkZ, v: 8, final: true }); // the kerb-side spot next to the rider
            return wp;
        }

        /* ---------- driving ---------- */
        // Remember the actual carriageway under the wheels. A street passing below a deck
        // can share its map coordinates without sharing a driveable connection.
        let support = null;
        function wheelSupport(x, z, previous, margin) {
            const ground = terrainY(x, z);
            const level = previous ? previous.rel : refRel;
            function onSegment(k, j) {
                const p = epts[k], i = j * 2;
                const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1];
                const length = ecum[k][j + 1] - ecum[k][j];
                if (length < 0.01) return null;
                const tx = dx / length, tz = dz / length;
                const along = (x - p[i]) * tx + (z - p[i + 1]) * tz;
                const u = clamp(along, 0, length);
                const hw = edgeWidth(k) / 2 - margin;
                const distance = Math.hypot(x - p[i] - tx * u, z - p[i + 1] - tz * u);
                if (distance > hw) return null;
                if (along < 0 && j === 0 && ndeg[ea[k]] <= 1 ||
                    along > length && i + 4 === p.length && ndeg[eb[k]] <= 1) return null;
                const rel = liftedEdge[k] ? edgeY(k, ecum[k][j] + u, x, z) - ground : 0;
                if (Math.abs(rel - level) > 1.35) return null;
                if (previous && k !== previous.k && Math.max(Math.abs(level), Math.abs(rel)) > 0.8) {
                    const pk = previous.k;
                    const joins = (n, endDistance) => (n === ea[pk] || n === eb[pk]) && endDistance <= hw + 4;
                    const station = ecum[k][j] + u;
                    if (!joins(ea[k], station) && !joins(eb[k], elen[k] - station)) return null;
                }
                return { k, j, tx, tz, rel, x, z, distance };
            }
            if (previous) {
                const same = onSegment(previous.k, previous.j);
                if (same) return same;
            }
            let best = null;
            const r = maxRoadHalfWidth;
            for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) {
                for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
                    const arr = cellMap.get(cellKey(cx, cz));
                    if (!arr) continue;
                    for (let i = 0; i < arr.length; i += 2) {
                        if (eflag[arr[i]] & 2) continue;
                        const hit = onSegment(arr[i], arr[i + 1]);
                        if (hit && (!best || hit.distance < best.distance)) best = hit;
                    }
                }
            }
            return best;
        }
        function taxiSupport() {
            if (!support || support.x !== car.x || support.z !== car.z) {
                support = wheelSupport(car.x, car.z, null, 0);
            }
            return support;
        }
        function supportedStep(dx, dz, base) {
            const x = car.x + dx, z = car.z + dz;
            const hit = wheelSupport(x, z, base, 0.89);
            if (!hit) return false;
            const fx = Math.cos(car.th) * 1.35, fz = -Math.sin(car.th) * 1.35;
            if (!wheelSupport(x + fx, z + fz, hit, 0.89) || !wheelSupport(x - fx, z - fz, hit, 0.89)) return false;
            car.x = x;
            car.z = z;
            support = hit;
            refRel = hit.rel;
            return true;
        }
        function move(dist) {
            if (!dist) return;
            const steps = Math.ceil(Math.abs(dist) / 0.85);
            const dx = Math.cos(car.th) * dist / steps, dz = -Math.sin(car.th) * dist / steps;
            const startX = car.x, startZ = car.z;
            for (let i = 0; i < steps; i++) {
                const base = taxiSupport();
                if (base && supportedStep(dx, dz, base)) continue;
                const along = base ? dx * base.tx + dz * base.tz : 0;
                if (base && Math.abs(along) > 0.00001) {
                    // A wheel can turn across the kerb while the centre is still on the road.
                    // Recover clearance toward the current lane, keeping the deck and axle checks.
                    const points = epts[base.k], j = base.j * 2;
                    const offset = (car.z - points[j + 1]) * base.tx - (car.x - points[j]) * base.tz;
                    const inward = clamp(offset, -Math.abs(dist / steps), Math.abs(dist / steps));
                    if (supportedStep(along * base.tx, along * base.tz, base) ||
                        supportedStep(along * base.tx + base.tz * inward, along * base.tz - base.tx * inward, base)) {
                        car.v *= Math.exp(-0.025 * Math.abs(dist / steps));
                        continue;
                    }
                }
                car.v = 0;
                aSm = 0;
                break;
            }
            car.odo += Math.sign(dist) * Math.hypot(car.x - startX, car.z - startZ);
        }
        function useBattery(distanceKm, hours, dt, v0, v1) {
            const kmh = 3.6 * Math.abs(v1);
            const roadKwh = distanceKm * (0.112 + 0.000005 * kmh * kmh);
            const kineticKwh = (1580 * (v1 * v1 - v0 * v0)) / 7200000;
            const traction = distanceKm ? Math.max(0, kineticKwh) / 0.88 : 0;
            const recovered = distanceKm && aSm < -0.5 ? Math.min(Math.max(0, -kineticKwh) * 0.60, 28 * dt / 3600) : 0;
            const sun = daylight();
            const cabinKw = 0.48 + 0.90 * sun + 0.14 * (1 - sun);
            const used = roadKwh + traction + cabinKw * hours - recovered;
            batt = clamp(batt - (100 * used) / PACK_KWH, 0, 100);
            if (distanceKm > 0) {
                const weight = -Math.expm1(-distanceKm / 2);
                recentKwhKm += (clamp(used / distanceKm, 0.07, 0.55) - recentKwhKm) * weight;
            }
        }
        let aSm = 0; // smoothed longitudinal acceleration (m/s²)
        let gasP = 0; // accelerator pedal position 0..1
        let brkP = 0; // brake pedal position 0..1
        function driveManual(dt) {
            if (gameOver) {
                car.v -= car.v * 3 * dt; // the account is suspended: the taxi just rolls to a stop
                move(car.v * dt);
                return;
            }
            const up = keys.ArrowUp || keys.KeyW || touch.gas;
            const down = keys.ArrowDown || keys.KeyS || touch.brake || pad.brake > 0.25;
            const left = keys.ArrowLeft || keys.KeyA || touch.left;
            const right = keys.ArrowRight || keys.KeyD || touch.right;
            const hand = keys.Space || touch.hand || pad.hand;
            let thr = up ? 1 : pad.thr; // gas: key / button / analog trigger (the stick only steers)
            if (batt <= 0) thr = 0; // flat battery: coast to a stop and recharge
            // the pedals are pressed and released gradually, like a foot on them
            gasP += ((thr > 0.05 ? thr : 0) - gasP) * Math.min(1, dt * (thr > 0.05 ? 2.4 : 6));
            const brakeDemand = keys.ArrowDown || keys.KeyS || touch.brake ? 1 : pad.brake;
            brkP += (brakeDemand - brkP) * Math.min(1, dt * (down ? 7 : 8));
            let v = car.v;
            const VMAX = 160 / 3.6; // GWM ORA 03: 160 km/h
            const vCap = batt < 10 ? 14 : VMAX; // low battery: limp mode
            // Electric drivetrain: constant torque up to ~56 km/h, then constant power; drag grows with v²;
            // lifting off the pedal regenerates (one-pedal feel); the brake pedal blends regen and friction brakes.
            let aT = 0; // target acceleration, m/s²
            if (hand) aT = v > 0 ? -9 : v < 0 ? 9 : 0;
            else if (down && v > 0.4) aT = -(1.2 + 7.5 * brkP);
            else if (down) aT = -2.2 * brkP; // stopped: reverse
            else {
                aT = Math.min(4.0, 62 / Math.max(v, 1)) * gasP; // torque limit, then power limit
                if (v > 0.5) aT -= (1 - gasP) * 0.6 * Math.min(1, v / 5); // regen on lift-off
            }
            if (v > 0.5) aT -= 0.00076 * v * v + 0.1; // air drag + rolling resistance
            else if (v < -0.5) aT += 0.00076 * v * v + 0.1;
            if (v >= vCap && aT > 0) aT = 0;
            // jerk limit: the car builds torque smoothly and eases off just as smoothly
            aSm += clamp(aT - aSm, -14 * dt, 7 * dt);
            v += aSm * dt;
            if (hand && car.v * v <= 0 || down && car.v > 0 && v < 0) {
                v = 0; // braking never throws the car into reverse
                aSm = 0;
            }
            v = clamp(v, -8, Math.max(vCap, v > vCap ? Math.max(vCap, car.v - 6 * dt) : vCap));
            if (batt < 20 && !battWarn1) {
                battWarn1 = true;
                toast(tr('battLow'));
            }
            if (batt < 8 && !battWarn2) {
                battWarn2 = true;
                say('DRIVER', 'Batería crítica…', 'worry');
            }
            car.v = v;
            let steer = (left ? 1 : 0) - (right ? 1 : 0);
            if (Math.abs(pad.steer) > Math.abs(steer)) steer = pad.steer;
            // Low-speed bicycle model, 2.65 m wheelbase. Limit lateral acceleration at speed.
            const lock = Math.atan2(2.65 * 6.8, Math.max(26, v * v));
            const targetSteer = steer * lock;
            car.steer = (car.steer || 0) + clamp(targetSteer - (car.steer || 0), -1.65 * dt, 1.65 * dt);
            const previousHeading = car.th;
            car.th += v / 2.65 * Math.tan(car.steer) * dt;
            const base = taxiSupport();
            if (base && car.th !== previousHeading) {
                const fore = 1.35 * Math.cos(car.th), side = -1.35 * Math.sin(car.th);
                if (!wheelSupport(car.x+fore, car.z+side, base, .89) ||
                    !wheelSupport(car.x-fore, car.z-side, base, .89)) car.th = previousHeading;
            }
            move(v * dt);
        }
        function driveAuto(dt) {
            const spot = targetSpot();
            if (spot == null) {
                car.v -= car.v * 2 * dt;
                move(car.v * dt);
                return;
            }
            const key = spot + (pass ? 'D' : 'P');
            if (routeKey !== key) {
                route = buildRoute(spot);
                routeKey = key;
            }
            const wp = route[0];
            let want = 0;
            if (wp) {
                const dx = wp.x - car.x;
                const dz = wp.z - car.z;
                const d = Math.hypot(dx, dz);
                const err = angDiff(Math.atan2(-dz, dx), car.th);
                car.th += clamp(err * 3.2, -2.4, 2.4) * dt;
                want = wp.final ? Math.min(wp.v || CRUISE, 1.5 + d * 0.7) : wp.v || CRUISE;
                if (Math.abs(err) > 0.5) want = Math.min(want, 5);
                const ahead = trafficAhead(16); // the autopilot keeps its distance from other cars
                if (ahead) want = Math.min(want, Math.max(0, (ahead.along - 5.5) * 0.9));
                if (wp.final) {
                    if (d < 0.9) want = 0;
                    if (d < 2 && Math.abs(car.v) < 0.5) route.shift();
                } else if (d < 5.5) {
                    route.shift();
                }
            }
            const acc = (want > car.v ? 8 : 18) * dt;
            car.v += clamp(want - car.v, -acc, acc);
            move(car.v * dt);
        }

        // the rider is at the pickup spot: sometimes they ask you to wait (longer for low ratings and busy zones)
        function riderArrived() {
            const m = mission;
            if (m.delivery) { toast(tr('collect')); return; }
            if (m.delay <= 2) {
                say('RIDER', '¡Ya te vi! Voy para allá.', 'happy');
                return;
            }
            const secs = Math.round(m.delay);
            say(
                'RIDER',
                pick([
                    `Espérame tantito por favor, ya bajo (${secs} s).`,
                    'Dame un momento, ya casi salgo.',
                    'Perdón, estoy buscando mis llaves. ¡Ya voy!',
                    'Ya voy saliendo, no te vayas porfa.',
                ]),
                'worry',
                5,
            );
            toast(`${m.name} asks you to wait`);
            say('DRIVER', 'Sin prisa. La noche es larga.', 'calm');
        }
        function cancelMission(why) {
            const m = mission;
            fares.forEach(dropFareMeshes);
            fares = [];
            boardFare = null;
            boardT = 0;
            mission = null;
            route = [];
            routeKey = '';
            gps = [];
            stats.cancelled++;
            dispatchT = 5;
            if (why === 'late') {
                driverRating = Math.max(1, Math.round((driverRating - 0.06) * 100) / 100);
                toast(`${m.name} cancelled: you took too long`);
                say('RIDER', 'Me cansé de esperar, ¡cancelé!', 'angry');
                sfx('miss');
            } else {
                stats.earned += 25;
                career.balance += 25;
                saveCareer();
                toast(`${m.name} did not show up · wait fee +$25`);
                say('DRIVER', 'Cuota de espera cobrada. Siguiente misión.', 'calm');
                sfx('decline');
            }
        }

        function service(dt) {
            const slow = Math.abs(car.v) < 0.65 && !driverView?.walking;
            if (!pass) {
                const f = nearestFare();
                const d = f ? doorDist(f.spot) : 1e9;
                let ready = true; // has the rider come out to the car?
                if (mode === 'play' && mission && f) {
                    mission.t += dt;
                    if (!mission.arrived && d < 12 && slow) {
                        mission.arrived = true;
                        mission.waitT = 0;
                        riderArrived();
                    }
                    if (!mission.arrived && mission.t > mission.patience) {
                        cancelMission('late');
                        ready = false;
                    } else if (mission.arrived) {
                        mission.waitT += dt;
                        ready = mission.waitT >= mission.delay;
                        if (!ready && mission.waitT > mission.maxWait) {
                            cancelMission('noshow');
                            ready = false;
                        }
                    }
                }
                if (f && ready && d < 11 && slow) {
                    if (boardFare !== f) {
                        if (boardFare) boardFare.boarding = 0;
                        boardFare = f;
                        boardT = 0;
                    }
                    boardT += dt;
                    f.boarding = Math.min(1, boardT / 0.8);
                    if (boardT >= 0.8) board(f);
                } else if (boardFare) {
                    boardFare.boarding = 0;
                    boardFare = null;
                    boardT = 0;
                }
            } else {
                if (doorDist(pass.dest) < 11 && slow) {
                    dropT += dt;
                    if (dropT >= 0.8) dropOff();
                } else {
                    dropT = 0;
                }
                if (pass && mode === 'play') {
                    pass.t -= dt; // decides the on-time tip and, once negative, the rider's impatience
                    if (pass.t < 0) {
                        pass.late = -pass.t; // drives the annoyed/angry faces
                        if (!pass.lateWarn) {
                            pass.lateWarn = true;
                            say('RIDER', '¡Voy tarde! ¿Puedes ir más rápido?', 'annoyed');
                            toast(tr('late'));
                        }
                    }
                }
            }
            for (const w of walkers) {
                const dx = w.tx - w.x;
                const dz = w.tz - w.z;
                const d = Math.hypot(dx, dz);
                const m = 3 * dt;
                if (d <= m) w.done = true;
                else {
                    w.x += (dx / d) * m;
                    w.z += (dz / d) * m;
                }
            }
            walkers = walkers.filter((w) => {
                if (w.done) scene.remove(w.mesh);
                return !w.done;
            });
            ensureFares();
        }

        function update(dt) {
            if (!MAP.ready) return;
            pollPad();
            radioDuck();
            if (mapOpen && mode === 'play') return; // the big map pauses the game
            if (driverView?.menuOpen) return;
            const n = Math.max(1, Math.ceil(dt / 0.04));
            const h = dt / n;
            for (let i = 0; i < n; i++) {
                t += h;
                if (mode === 'play') {
                    const previousOdo = car.odo, previousSpeed = car.v;
                    if (driverView?.walking) driverView.walk(h, keys, touch, pad);
                    else driveManual(h);
                    if (!gameOver) {
                        const distanceKm = km(Math.abs(car.odo - previousOdo));
                        const hours = Math.max(h / 3600, distanceKm / URBAN_KMH);
                        tod = mod(tod + hours, 24);
                        shiftLeft -= hours;
                        isCharging = charging(hours);
                        if (!isCharging) useBattery(distanceKm, hours, h, previousSpeed, car.v);
                        if (shiftLeft <= 0) endShift();
                        trafficCollide(h);
                        pedCollide();
                        rules(h);
                    }
                } else {
                    tod = mod(tod + h * CLOCK_RATE, 24);
                    driveAuto(h);
                }
                service(h);
            }
            updateTraffic(dt);
            updateSignals(dt);
            updatePeds(dt);
            cam.shake = Math.max(0, cam.shake - dt);
            cam.flash = Math.max(0, cam.flash - dt);
            cam.proud = Math.max(0, cam.proud - dt);
            if (cam.msg && (cam.msg.t -= dt) <= 0) cam.msg = null;
            if (cam.cueD && (cam.cueD.t -= dt) <= 0) cam.cueD = null;
            if (cam.cueP && (cam.cueP.t -= dt) <= 0) cam.cueP = null;
            if (mode === 'play') {
                surgeT -= dt;
                if (surgeT <= 0) {
                    surgeT = 25;
                    refreshSurge();
                }
                // the dispatcher sends a request, based on the zone you are in, every few seconds while online
                if (online && !offer && !mission && !pass) {
                    dispatchT -= dt;
                    if (dispatchT <= 0) makeOffer();
                }
                if (offer) {
                    offer.left -= dt;
                    offerBeepT -= dt;
                    if (offerBeepT <= 0) {
                        sfx('pip');
                        offerBeepT = 1.3;
                    }
                    if (offer.left <= 0) declineOffer(true);
                }
                gpsT -= dt;
                if (gpsT <= 0) {
                    gpsT = 1;
                    const sp = targetSpot();
                    if (sp == null) {
                        gps = [];
                        gpsKey = '';
                    } else {
                        const key = sp + (pass ? 'D' : 'P');
                        let off = gps.length === 0;
                        if (!off) {
                            let md = 1e9;
                            for (let i = 0; i < Math.min(gps.length, 14); i++) md = Math.min(md, Math.hypot(gps[i].x - car.x, gps[i].z - car.z));
                            off = md > 50;
                        }
                        if (key !== gpsKey || off) {
                            gps = buildRoute(sp);
                            gpsKey = key;
                        }
                        // drop the waypoints already passed
                        while (gps.length > 2 && Math.hypot(gps[1].x - car.x, gps[1].z - car.z) < Math.hypot(gps[1].x - gps[0].x, gps[1].z - gps[0].z)) gps.shift();
                    }
                }
            }
        }

        /* ---------- HUD, mini GPS and title screen (DOM) ---------- */
        const hud = document.createElement('div');
        hud.className = 'ubr-hud';
        hud.hidden = true;
        hud.innerHTML =
            '<div class="ubr-score"><span>EARNINGS · MXN</span><b>$0</b><small>0 trips</small><small class="ubr-safety"></small></div>' +
            '<div class="ubr-zone"><span>ZONE</span><b>—</b><em></em><small class="ubr-clock"></small></div>' +
            '<div class="ubr-cams ubr-deck"><div class="ubr-cam front"><div class="ubr-cam-head"><i></i><span class="ubr-cam-title">FRONT CAM</span>' +
            '<span class="ubr-pax-nav"><button type="button" class="ubr-swap ubr-swap-cam" title="Switch to the passengers">👥 0 ⇄</button><button type="button" class="ubr-pn" data-d="-1" aria-label="Previous card">‹</button>' +
            '<span class="ubr-pn-dots"></span><button type="button" class="ubr-pn" data-d="1" aria-label="Next card">›</button></span></div>' +
            '<canvas class="ubr-cam-canvas" width="190" height="150"></canvas>' +
            '<div class="ubr-cam-cap"><b></b><span></span></div></div>' +
            '<div class="ubr-cam ubr-pax"><div class="ubr-cam-head"><i></i><span class="ubr-pax-title">PASSENGERS</span>' +
            '<span class="ubr-pax-nav"><button type="button" class="ubr-swap ubr-swap-pax" title="Back to the front cam">📷 ⇄</button><button type="button" class="ubr-pn" data-d="-1" aria-label="Previous card">‹</button>' +
            '<span class="ubr-pn-dots"></span><button type="button" class="ubr-pn" data-d="1" aria-label="Next card">›</button></span></div>' +
            '<canvas class="ubr-pax-canvas" width="190" height="150"></canvas>' +
            '<div class="ubr-cam-cap"><b></b><span></span></div></div></div>' +
            '<div class="ubr-alert" role="alert" hidden></div>' +
            '<div class="ubr-over" hidden><h2>ACCOUNT SUSPENDED</h2><p>Too many accidents on the road.</p>' +
            '<p class="ubr-over-stats"></p><p><kbd>R</kbd> or <kbd>Enter</kbd> start a new shift</p></div>' +
            '<div class="ubr-mission" hidden><span class="ubr-label"></span><b class="ubr-name"></b>' +
            '<span class="ubr-meta"></span><i class="ubr-bar"><u></u></i></div>' +
            '<div class="ubr-arrow" aria-hidden="true">▲</div>' +
            '<div class="ubr-phone"><div class="ubr-phone-bar"><span class="ubr-phone-time">6:00</span><i class="ubr-phone-cam"></i><span>5G ▂▄▆</span></div>' +
            '<div class="ubr-phone-app">UBR Driver</div>' +
            '<div class="ubr-offer" role="alertdialog" aria-label="New ride request" hidden>' +
            '<div class="ubr-offer-top"><span>NEW REQUEST</span><em class="ubr-surge"></em></div>' +
            '<div class="ubr-offer-fare">$0</div>' +
            '<div class="ubr-offer-rider"></div>' +
            '<div class="ubr-offer-stop"><i class="dot a"></i><div><b class="ubr-pick-name"></b><small class="ubr-pick-meta"></small></div></div>' +
            '<div class="ubr-offer-stop"><i class="dot b"></i><div><b class="ubr-drop-name"></b><small class="ubr-drop-meta"></small></div></div>' +
            '<i class="ubr-offer-bar"><u></u></i>' +
            '<div class="ubr-offer-actions">' +
            '<button type="button" class="ubr-decline">Decline <kbd>X</kbd></button>' +
            '<button type="button" class="ubr-accept">Accept <kbd>Enter</kbd></button></div></div>' +
            '<div class="ubr-phone-btns">' +
            '<button type="button" class="ubr-online">GO ONLINE <kbd>O</kbd></button>' +
            '<button type="button" class="ubr-chip ubr-mapbtn">MAP <kbd>M</kbd></button></div>' +
            '<i class="ubr-phone-home"></i></div>' +
            '<div class="ubr-mapwrap"><canvas class="ubr-map" width="220" height="290"></canvas></div>' +
            '<div class="ubr-dash">' +
            '<button type="button" class="ubr-pedal brake" aria-label="Brake"><i></i><span>BRAKE</span></button>' +
            '<div class="ubr-cluster"><div class="ubr-cluster-top"><span class="ubr-dash-name">GWM ORA 03</span>' +
            '<span class="ubr-gears"><b data-g="P">P</b><b data-g="R">R</b><b data-g="N">N</b><b data-g="D">D</b></span></div>' +
            '<div class="ubr-cluster-body"><canvas class="ubr-gauge" width="220" height="116"></canvas><span class="ubr-limit" title="Speed limit"><b>--</b></span>' +
            '<div class="ubr-speed"><b>0</b><span>km/h</span></div></div>' +
            '<div class="ubr-power"><i class="regen"></i><i class="drive"></i></div>' +
            '<div class="ubr-cluster-bot"><span class="ubr-batt-bar"><i></i></span><span class="ubr-dash-batt"></span><span class="ubr-dash-range"></span></div></div>' +
            '<div class="ubr-screen"><div class="ubr-screen-head"><span>ORA</span><span class="ubr-screen-time"></span></div>' +
            '<button type="button" class="ubr-chip ubr-radiobtn">RADIO</button>' +
            '<div class="ubr-media"><button type="button" class="ubr-mbtn ubr-rprev" aria-label="Previous song">⏮</button>' +
            '<button type="button" class="ubr-mbtn ubr-rplay" aria-label="Play or pause">▶</button>' +
            '<button type="button" class="ubr-mbtn ubr-rnext" aria-label="Next song">⏭</button>' +
            '<input class="ubr-rvol" type="range" min="0" max="100" value="70" aria-label="Volume"></div>' +
            '<div class="ubr-screen-apps"><button type="button" class="ubr-chip ubr-sndbtn">SOUND ON</button></div></div>' +
            '<button type="button" class="ubr-pedal gas" aria-label="Accelerator"><i></i><span>ACCEL</span></button></div>' +
            '<div class="ubr-modes"><span class="ubr-modes-label">MODE</span>' +
            '<button type="button" class="ubr-chip ubr-gfxbtn">GRAPHICS</button>' +
            '<button type="button" class="ubr-chip ubr-3dbtn">FULL 3D ↗</button></div>' +
            '<div class="ubr-hint"><kbd>O</kbd> online &nbsp; <kbd>M</kbd> map &nbsp; <kbd>Enter</kbd> accept &nbsp; <kbd>X</kbd> decline &nbsp; <kbd>Space</kbd> handbrake</div>' +
            '<div class="ubr-toast" aria-live="polite"></div>' +
            '<div class="ubr-world" hidden><canvas class="ubr-worldmap" width="960" height="560"></canvas>' +
            '<div class="ubr-zoom"><button type="button" data-z="in" aria-label="Zoom in">+</button>' +
            '<button type="button" data-z="out" aria-label="Zoom out">−</button>' +
            '<button type="button" data-z="car" aria-label="Centre on the taxi">⌖</button></div>' +
            '<p><b class="ubr-world-pause"></b> · QUERÉTARO · <span class="ubr-world-help"></span> · <span class="ubr-world-credit"></span></p></div>';
        document.body.append(hud);
        const $ = (s) => hud.querySelector(s);
        const elScore = $('.ubr-score b');
        const elHint = $('.ubr-hint');
        const elScoreSub = $('.ubr-score small');
        const elSafety = $('.ubr-safety');
        const elClock = $('.ubr-clock');
        const elAlert = $('.ubr-alert');
        const elOver = $('.ubr-over');
        const camCanvas = $('.ubr-cam-canvas');
        const cctx = camCanvas.getContext('2d');
        const elCamWho = $('.ubr-cam-cap b');
        const elCamText = $('.ubr-cam-cap span');
        const paxCanvas = $('.ubr-pax-canvas');
        const pctx = paxCanvas.getContext('2d');
        const elPaxWho = $('.ubr-pax .ubr-cam-cap b');
        const elPaxText = $('.ubr-pax .ubr-cam-cap span');
        const elDots = hud.querySelectorAll('.ubr-pn-dots');
        const swapCam = $('.ubr-swap-cam');
        const swapPax = $('.ubr-swap-pax');
        hud.querySelectorAll('.ubr-swap').forEach((b) =>
            b.addEventListener('click', (e) => {
                e.stopPropagation();
                deck = deck === 0 ? 1 : 0; // one tap: driver <-> passengers
                paxCapKey = '';
            }),
        );
        const camCard = $('.ubr-deck .ubr-cam');
        const paxCard = $('.ubr-pax');
        let deck = 0; // 0 = front cam in front; 1 = passengers (top view); 2.. = one card per rider
        let paxPage = 0; // which passenger card is showing (0 = top view of the taxi)
        camCard.addEventListener('click', () => {
            if (!camCard.classList.contains('front')) deck = 0;
        });
        paxCard.addEventListener('click', () => {
            if (!paxCard.classList.contains('front')) deck = 1;
        });
        const paxFlip = (d) => {
            deck += d;
            paxCapKey = '';
        };
        hud.querySelectorAll('.ubr-pn').forEach((b) => b.addEventListener('click', () => paxFlip(+b.dataset.d)));
        {
            let sx = null;
            [paxCanvas, camCanvas].forEach((cv) => {
                cv.addEventListener('pointerdown', (e) => (sx = e.clientX));
                cv.addEventListener('pointerup', (e) => {
                    if (sx !== null && Math.abs(e.clientX - sx) > 24) paxFlip(e.clientX < sx ? 1 : -1);
                    sx = null;
                });
            });
        }
        const elZone = $('.ubr-zone b');
        const elSurge = $('.ubr-zone em');
        const elMission = $('.ubr-mission');
        const elLabel = $('.ubr-label');
        const elName = $('.ubr-name');
        const elMeta = $('.ubr-meta');
        const elBar = $('.ubr-bar u');
        const elArrow = $('.ubr-arrow');
        const elSpeed = $('.ubr-speed b');
        const gaugeCv = $('.ubr-gauge');
        const gctx = gaugeCv.getContext('2d');
        const gearEls = hud.querySelectorAll('.ubr-gears b');
        const elLimit = $('.ubr-limit');
        const elLimitNum = $('.ubr-limit b');
        const elDashRange = $('.ubr-dash-range');
        const elBattBar = $('.ubr-batt-bar i');
        const elPowerDrive = $('.ubr-power .drive');
        const elPowerRegen = $('.ubr-power .regen');
        const elPhoneTime = $('.ubr-phone-time');
        const elScreenTime = $('.ubr-screen-time');
        const elDashBatt = $('.ubr-dash-batt');
        const pedalGas = $('.ubr-pedal.gas');
        const pedalBrake = $('.ubr-pedal.brake');
        [
            [pedalGas, 'gas'],
            [pedalBrake, 'brake'],
        ].forEach(([el, k]) => {
            const set = (v) => (touch[k] = v);
            el.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                try {
                    el.setPointerCapture(e.pointerId);
                } catch (err) {
                    /* not capturable */
                }
                set(true);
            });
            ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => el.addEventListener(n, () => set(false)));
        });
        // speedometer of the GWM ORA 03: 0-160 km/h
        function drawGauge(kmh) {
            const W = gaugeCv.width;
            const H = gaugeCv.height;
            const cx = W / 2;
            const cy = H - 14;
            const R = H - 26;
            const ang = (v) => Math.PI + (clamp(v, 0, 160) / 160) * Math.PI;
            gctx.clearRect(0, 0, W, H);
            gctx.lineCap = 'round';
            gctx.lineWidth = 11;
            gctx.strokeStyle = 'rgba(120,150,190,.22)';
            gctx.beginPath();
            gctx.arc(cx, cy, R, Math.PI, Math.PI * 2);
            gctx.stroke();
            const col = kmh > 140 ? '#ff5f6d' : kmh > 100 ? '#ffc34d' : '#43e9d0';
            if (kmh > 0.5) {
                gctx.strokeStyle = col;
                gctx.beginPath();
                gctx.arc(cx, cy, R, Math.PI, ang(kmh));
                gctx.stroke();
            }
            gctx.lineWidth = 2;
            gctx.fillStyle = '#c4d4e6';
            gctx.font = '600 11px "DM Sans", sans-serif';
            gctx.textAlign = 'center';
            gctx.textBaseline = 'middle';
            for (let v = 0; v <= 160; v += 10) {
                const a = ang(v);
                const major = v % 20 === 0;
                const r0 = R - 11;
                const r1 = R - (major ? 22 : 17);
                gctx.strokeStyle = v > 140 ? '#ff7f89' : '#9db4cc';
                gctx.beginPath();
                gctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
                gctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
                gctx.stroke();
                if (v % 40 === 0) gctx.fillText(String(v), cx + Math.cos(a) * (R - 34), cy + Math.sin(a) * (R - 34));
            }
            const a = ang(kmh);
            gctx.strokeStyle = '#fff';
            gctx.lineWidth = 3;
            gctx.beginPath();
            gctx.moveTo(cx - Math.cos(a) * 8, cy - Math.sin(a) * 8);
            gctx.lineTo(cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14));
            gctx.stroke();
            gctx.fillStyle = '#0b1522';
            gctx.strokeStyle = col;
            gctx.lineWidth = 3;
            gctx.beginPath();
            gctx.arc(cx, cy, 8, 0, Math.PI * 2);
            gctx.fill();
            gctx.stroke();
        }
        const elToast = $('.ubr-toast');
        const elOnline = $('.ubr-online');
        const elSnd = $('.ubr-sndbtn');
        const elOffer = $('.ubr-offer');
        const elOfferBar = $('.ubr-offer-bar u');
        const elWorld = $('.ubr-world');
        const mapCanvas = $('.ubr-map');
        const mctx = mapCanvas.getContext('2d');
        const worldCanvas = $('.ubr-worldmap');
        const wctx = worldCanvas.getContext('2d');
        function toast(text) {
            elToast.textContent = text;
            elToast.classList.remove('show');
            void elToast.offsetWidth;
            elToast.classList.add('show');
        }
        const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
        function showOffer() {
            const o = offer;
            if (!o) return;
            $('.ubr-offer-fare').textContent = money(o.fare);
            $('.ubr-surge').textContent = o.surge >= 1.2 ? `x${o.surge.toFixed(1)} demand` : '';
            $('.ubr-offer-rider').textContent = `${o.delivery ? tr('delivery') + ' · ' : ''}★ ${o.rating} · ${o.name}${o.party > 1 ? ' · ×' + o.party : ''}`;
            $('.ubr-pick-name').textContent = SPOTS[o.pickup].name;
            $('.ubr-pick-meta').textContent = `${o.etaMin} min away · ${o.pickKm.toFixed(1)} km`;
            $('.ubr-drop-name').textContent = SPOTS[o.dest].name;
            $('.ubr-drop-meta').textContent = `${o.tripMin} min trip · ${o.tripKm.toFixed(1)} km`;
            elOffer.hidden = false;
        }
        function hideOffer() {
            elOffer.hidden = true;
        }
        $('.ubr-accept').addEventListener('click', (e) => {
            e.currentTarget.blur();
            acceptOffer();
        });
        $('.ubr-decline').addEventListener('click', (e) => {
            e.currentTarget.blur();
            declineOffer(false);
        });
        elOnline.addEventListener('click', (e) => {
            e.currentTarget.blur();
            ensureAudio();
            setOnline(!online);
        });
        $('.ubr-mapbtn').addEventListener('click', (e) => {
            e.currentTarget.blur();
            toggleMap();
        });
        elSnd.addEventListener('click', (e) => {
            e.currentTarget.blur();
            sound = !sound;
            elSnd.textContent = sound ? tr('sndOn') : tr('sndOff');
        });
        let mapZoom = 1; // 1 = whole metro area; more = closer
        let mapCx = 0;
        let mapCz = 0;
        let mapSc0 = 1;
        const elWorldPause = $('.ubr-world-pause');
        function toggleMap() {
            mapOpen = !mapOpen;
            elWorld.hidden = !mapOpen;
            elWorldPause.textContent = `⏸ ${tr('paused')}`; // the game stands still while the big map is open
            if (mapOpen) drawWorldMap();
        }
        const canvasPt = (e) => {
            const r = worldCanvas.getBoundingClientRect();
            return [((e.clientX - r.left) * worldCanvas.width) / r.width, ((e.clientY - r.top) * worldCanvas.height) / r.height];
        };
        // zoom about a point of the canvas (the cursor); the point under it stays put
        function zoomMap(f, px = worldCanvas.width / 2, py = worldCanvas.height / 2) {
            const sc = mapSc0 * mapZoom;
            const wx = (px - worldCanvas.width / 2) / sc + mapCx;
            const wz = (py - worldCanvas.height / 2) / sc + mapCz;
            mapZoom = clamp(mapZoom * f, 1, 14);
            const sc2 = mapSc0 * mapZoom;
            mapCx = wx - (px - worldCanvas.width / 2) / sc2;
            mapCz = wz - (py - worldCanvas.height / 2) / sc2;
            drawWorldMap();
        }
        worldCanvas.addEventListener(
            'wheel',
            (e) => {
                e.preventDefault();
                const [px, py] = canvasPt(e);
                zoomMap(e.deltaY < 0 ? 1.25 : 0.8, px, py);
            },
            { passive: false },
        );
        {
            let drag = null;
            worldCanvas.addEventListener('pointerdown', (e) => {
                drag = { x: e.clientX, y: e.clientY };
                try {
                    worldCanvas.setPointerCapture(e.pointerId);
                } catch (err) {
                    /* not capturable */
                }
            });
            worldCanvas.addEventListener('pointermove', (e) => {
                if (!drag || mapZoom <= 1.001) return;
                const r = worldCanvas.getBoundingClientRect();
                const k = worldCanvas.width / r.width / (mapSc0 * mapZoom);
                mapCx -= (e.clientX - drag.x) * k;
                mapCz -= (e.clientY - drag.y) * k;
                drag = { x: e.clientX, y: e.clientY };
                drawWorldMap();
            });
            ['pointerup', 'pointercancel'].forEach((n) => worldCanvas.addEventListener(n, () => (drag = null)));
            worldCanvas.addEventListener('dblclick', (e) => {
                const [px, py] = canvasPt(e);
                zoomMap(2, px, py);
            });
        }
        hud.querySelectorAll('.ubr-zoom button').forEach((b) =>
            b.addEventListener('click', () => {
                b.blur();
                if (b.dataset.z === 'in') zoomMap(1.5);
                else if (b.dataset.z === 'out') zoomMap(1 / 1.5);
                else {
                    mapZoom = Math.max(mapZoom, 3);
                    mapCx = car.x;
                    mapCz = car.z;
                    drawWorldMap();
                }
            }),
        );

        const titleEl = document.createElement('div');
        titleEl.className = 'ubr-title';
        titleEl.hidden = true;
        const smoke = Array.from({ length: 9 }, (_, i) => {
            const dx = -(40 + i * 17 + (i % 3) * 14);
            return `<i style="--dx:${dx}px;--dy:${-18 - (i % 4) * 9}px;--d:${(i * 0.31).toFixed(2)}s;--s:${(0.9 + (i % 3) * 0.35).toFixed(2)}"></i>`;
        }).join('');
        titleEl.innerHTML =
            '<div class="ubr-logo" role="img" aria-label="UBR Action">' +
            '<img src="assets/images/ubr-action-logo.png" alt="" width="1142" height="352" decoding="async" />' +
            '<svg class="ubr-wheel" viewBox="-108 -108 216 216" aria-hidden="true">' +
            '<g class="ubr-spin" fill="none" stroke="#fff" stroke-linejoin="round">' +
            '<circle r="102" stroke-width="3.5"/><circle r="93" stroke-width="2"/>' +
            '<circle r="62" stroke-width="2.5"/><circle r="50" stroke-width="2"/>' +
            [0, 1, 2, 3, 4]
                .map(
                    (k) =>
                        `<path d="M0 -28 L10 -60 L0 -94 L-10 -60 Z" fill="#fff" transform="rotate(${k * 72})"/>` +
                        `<path d="M0 -50 L0 -86" stroke="#071018" stroke-width="2.2" transform="rotate(${k * 72})"/>`,
                )
                .join('') +
            '<circle r="25" stroke-width="3.5"/><path d="M4 -13 L-7 3 H0 L-4 14 L7 -3 H0 Z" fill="#fff" stroke="none"/>' +
            '</g>' +
            '<path d="M-96 -24 q-9 0 -9 9 v30 q0 9 9 9 h12 v-48 z" fill="#fff"/></svg>' +
            `<div class="ubr-smoke" aria-hidden="true">${smoke}</div>` +
            '</div>' +
            '<p class="ubr-press"><span class="k">PRESS SPACE BAR TO PLAY</span><span class="t">TAP TO PLAY</span></p>' +
            '<p class="ubr-keys"><b>W</b>/<b>↑</b> accelerate &nbsp;·&nbsp; <b>S</b>/<b>↓</b> brake &amp; reverse &nbsp;·&nbsp; ' +
            '<b>A</b><b>D</b>/<b>←</b><b>→</b> steer &nbsp;·&nbsp; <b>SPACE</b> handbrake<br/>' +
            '<b>O</b> go online / offline &nbsp;·&nbsp; <b>ENTER</b> accept &nbsp;·&nbsp; <b>X</b> decline &nbsp;·&nbsp; <b>M</b> city map<br/>' +
            '<span class="pad">Gamepad: <b>RT</b> gas · <b>LT</b> brake · stick steer · <b>A</b> start / accept · <b>B</b> decline · <b>Y</b> online · <b>Start</b> map<br/></span>' +
            'Go online, get requests from the zone you are in, pick riders up at the glowing markers and follow the GPS.</p>';
        document.body.append(titleEl);
        if (models) {
            const links = document.createElement('div');
            links.style.cssText = 'position:relative;display:flex;justify-content:center;flex-wrap:wrap';
            for (const [href, labels] of [
                ['./index.html?drive&shift=morning', { es: 'Local · Mañana', en: 'Local · Morning', ja: 'ローカル・朝' }],
                ['./index.html?drive&shift=afternoon', { es: 'Local · Tarde', en: 'Local · Afternoon', ja: 'ローカル・午後' }],
                ['./index.html?drive&shift=evening', { es: 'Local · Noche', en: 'Local · Evening', ja: 'ローカル・夜' }],
                ['./catalogo.html', { es: 'Catálogo 3D', en: '3D catalog', ja: '3Dカタログ' }],
            ]) {
                const link = document.createElement('a');
                link.href = href;
                link.textContent = labels[gameLang()];
                link.style.cssText = 'pointer-events:auto;color:#b7ecda;font:600 14px system-ui;padding:.5rem';
                link.addEventListener('pointerdown', (event) => event.stopPropagation());
                link.addEventListener('keydown', (event) => event.stopPropagation());
                links.append(link);
            }
            titleEl.append(links);
        }
        titleEl.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch') lastInput = 'touch';
            startPlay();
        });

        const labelFont = '600 10px "DM Sans", system-ui, sans-serif';
        function streetNow() {
            const q = roadQuery(car.x, car.z);
            if (q.edge >= 0 && enm[q.edge] >= 0) return roadNames[enm[q.edge]];
            return '';
        }
        function drawMap() {
            const W = mapCanvas.width;
            const H = mapCanvas.height;
            const cx = W / 2;
            const cy = H * 0.68; // the car sits low so you see more of what is ahead, like a phone map
            const sc = W / 380;
            mctx.setTransform(1, 0, 0, 1, 0, 0);
            mctx.fillStyle = '#0b1522';
            mctx.fillRect(0, 0, W, H);
            mctx.save();
            mctx.translate(cx, cy);
            mctx.rotate(car.th - Math.PI / 2);
            mctx.scale(sc, sc);
            mctx.translate(-car.x, -car.z);
            mctx.lineCap = 'round';
            mctx.lineJoin = 'round';
            const seen = new Set();
            const mcx = Math.floor(car.x / CELL);
            const mcz = Math.floor(car.z / CELL);
            const labels = new Map();
            const arrows = [];
            for (let pass2 = 0; pass2 < 2; pass2++) {
                seen.clear();
                for (let ox = -6; ox <= 6; ox++) {
                    for (let oz = -6; oz <= 6; oz++) {
                        const arr = cellMap.get(cellKey(mcx + ox, mcz + oz));
                        if (!arr) continue;
                        for (let i = 0; i < arr.length; i += 2) {
                            const k = arr[i];
                            if (seen.has(k)) continue;
                            seen.add(k);
                            const p = epts[k];
                            const major = ecls[k] <= 3;
                            const wd = ecls[k] <= 2 ? 15 : ecls[k] <= 4 ? 11 : 7;
                            mctx.strokeStyle = pass2 === 0 ? '#06101c' : major ? '#6fa3cc' : '#385674';
                            mctx.lineWidth = pass2 === 0 ? wd + 4 : wd;
                            mctx.beginPath();
                            mctx.moveTo(p[0], p[1]);
                            for (let j = 1; j < p.length / 2; j++) mctx.lineTo(p[2 * j], p[2 * j + 1]);
                            mctx.stroke();
                            if (pass2 === 1) {
                                if (eone[k] !== 0 && ecls[k] <= 5) {
                                    for (let j = 0; j + 1 < p.length / 2; j++) {
                                        const dx = (p[2 * j + 2] - p[2 * j]) * eone[k];
                                        const dz = (p[2 * j + 3] - p[2 * j + 1]) * eone[k];
                                        const l = Math.hypot(dx, dz);
                                        if (l > 18) arrows.push((p[2 * j] + p[2 * j + 2]) / 2, (p[2 * j + 1] + p[2 * j + 3]) / 2, dx / l, dz / l);
                                    }
                                }
                                if (enm[k] >= 0 && ecls[k] <= 5 && elen[k] > 30) {
                                    const m = Math.floor(p.length / 4);
                                    const lx = p[2 * m];
                                    const lz = p[2 * m + 1];
                                    const d = Math.hypot(lx - car.x, lz - car.z);
                                    const old = labels.get(enm[k]);
                                    if (!old || d < old.d) labels.set(enm[k], { d, x: lx, z: lz, c: ecls[k] });
                                }
                            }
                        }
                    }
                }
            }
            // one-way arrows (yellow) show which way traffic may flow
            mctx.fillStyle = '#ffd98a';
            for (let i = 0; i < arrows.length; i += 4) {
                const x = arrows[i];
                const z = arrows[i + 1];
                const dx = arrows[i + 2];
                const dz = arrows[i + 3];
                mctx.beginPath();
                mctx.moveTo(x + dx * 9, z + dz * 9);
                mctx.lineTo(x - dx * 6 - dz * 6, z - dz * 6 + dx * 6);
                mctx.lineTo(x - dx * 6 + dz * 6, z - dz * 6 - dx * 6);
                mctx.closePath();
                mctx.fill();
            }
            if (gps.length) {
                mctx.strokeStyle = '#7dffa8';
                mctx.lineWidth = 7;
                mctx.beginPath();
                mctx.moveTo(car.x, car.z);
                gps.forEach((p) => mctx.lineTo(p.x, p.z));
                mctx.stroke();
            }
            const dest = pass ? pass.dest : -1;
            const waiting = new Set(fares.map((f) => f.spot));
            SPOTS.forEach((S, i) => {
                const x = S.doorX;
                const z = S.doorZ;
                if (Math.hypot(x - car.x, z - car.z) > 600) return;
                mctx.fillStyle = i === dest ? '#7dffa8' : waiting.has(i) ? '#ffc34d' : '#6f8fb0';
                mctx.beginPath();
                mctx.arc(x, z, i === dest || waiting.has(i) ? 14 : 8, 0, Math.PI * 2);
                mctx.fill();
            });
            mctx.restore();
            // street names, drawn upright over the rotated map
            const ca = Math.cos(car.th - Math.PI / 2);
            const sa = Math.sin(car.th - Math.PI / 2);
            mctx.font = labelFont;
            mctx.textAlign = 'center';
            mctx.textBaseline = 'middle';
            const boxes = [];
            Array.from(labels.entries())
                .sort((p, q) => p[1].c - q[1].c || p[1].d - q[1].d)
                .slice(0, 14)
                .forEach(([id, L]) => {
                    const rx = (L.x - car.x) * sc;
                    const rz = (L.z - car.z) * sc;
                    const x = cx + rx * ca - rz * sa;
                    const y = cy + rx * sa + rz * ca;
                    let name = roadNames[id].replace(/^(Avenida|Calle|Boulevard|Blvd\.|Av\.|Carretera|Prolongación|Prol\.)\s+/i, '');
                    if (name.length > 20) name = name.slice(0, 19) + '…';
                    const w = mctx.measureText(name).width + 4;
                    if (x - w / 2 < 2 || x + w / 2 > W - 2 || y < 16 || y > H - 8) return;
                    for (const b of boxes) if (Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < 12) return;
                    boxes.push([x, y, w]);
                    mctx.lineWidth = 3;
                    mctx.strokeStyle = 'rgba(6,14,26,.92)';
                    mctx.strokeText(name, x, y);
                    mctx.fillStyle = '#e6f0fa';
                    mctx.fillText(name, x, y);
                });
            // current street banner
            const here = streetNow();
            if (here) {
                mctx.fillStyle = 'rgba(6,14,26,.82)';
                mctx.fillRect(0, 0, W, 17);
                mctx.fillStyle = '#8debdc';
                mctx.fillText(here.length > 30 ? here.slice(0, 29) + '…' : here, W / 2, 9);
            }
            mctx.textAlign = 'left';
            mctx.textBaseline = 'alphabetic';
            mctx.fillStyle = '#8debdc';
            mctx.strokeStyle = '#06101a';
            mctx.lineWidth = 2;
            mctx.beginPath();
            mctx.moveTo(cx, cy - 12);
            mctx.lineTo(cx + 8, cy + 10);
            mctx.lineTo(cx, cy + 6);
            mctx.lineTo(cx - 8, cy + 10);
            mctx.closePath();
            mctx.fill();
            mctx.stroke();
        }
        // Big map: every place at its real relative position (OpenStreetMap coordinates, compressed 1:5)
        function drawWorldMap() {
            const W = worldCanvas.width;
            const H = worldCanvas.height;
            let fx0 = 1e9;
            let fx1 = -1e9;
            let fz0 = 1e9;
            let fz1 = -1e9;
            SPOTS.forEach((s) => {
                fx0 = Math.min(fx0, s.wx);
                fx1 = Math.max(fx1, s.wx);
                fz0 = Math.min(fz0, s.wz);
                fz1 = Math.max(fz1, s.wz);
            });
            const pad = 1000;
            fx0 -= pad;
            fx1 += pad;
            fz0 -= pad;
            fz1 += pad;
            mapSc0 = Math.min(W / (fx1 - fx0), H / (fz1 - fz0));
            const sc = mapSc0 * mapZoom;
            if (mapZoom <= 1.001) {
                mapCx = (fx0 + fx1) / 2;
                mapCz = (fz0 + fz1) / 2;
            } else {
                mapCx = clamp(mapCx, fx0, fx1);
                mapCz = clamp(mapCz, fz0, fz1);
            }
            const X = (x) => (x - mapCx) * sc + W / 2;
            const Z = (z) => (z - mapCz) * sc + H / 2;
            const x0 = mapCx - W / 2 / sc;
            const x1 = mapCx + W / 2 / sc;
            const z0 = mapCz - H / 2 / sc;
            const z1 = mapCz + H / 2 / sc;
            wctx.setTransform(1, 0, 0, 1, 0, 0);
            wctx.fillStyle = '#07101c';
            wctx.fillRect(0, 0, W, H);
            drawWorldRoads(X, Z, x0, x1, z0, z1, sc);
            wctx.font = '600 12px "DM Sans", sans-serif';
            wctx.textBaseline = 'middle';
            // demand heat: busier zones glow amber / red (current surge, boosted at rush hours)
            ZONES.forEach((zn) => {
                const mine = zoneAt(car.x, car.z) === zn;
                const dem = zn.surge * (0.75 + 0.5 * hourTraffic(tod));
                const lvl = dem >= 1.55 ? 2 : dem >= 1.2 ? 1 : 0;
                const rad = 1300 * sc;
                const cx = X(zn.x);
                const cz = Z(zn.z);
                const col = lvl === 2 ? '255,95,109' : lvl === 1 ? '255,195,77' : mine ? '141,235,220' : '110,150,200';
                const al = lvl === 2 ? 0.55 : lvl === 1 ? 0.36 : mine ? 0.16 : 0.07;
                const gr = wctx.createRadialGradient(cx, cz, 0, cx, cz, rad);
                gr.addColorStop(0, `rgba(${col},${al})`);
                gr.addColorStop(0.7, `rgba(${col},${al * 0.5})`);
                gr.addColorStop(1, `rgba(${col},0)`);
                wctx.fillStyle = gr;
                wctx.beginPath();
                wctx.arc(cx, cz, rad, 0, Math.PI * 2);
                wctx.fill();
                wctx.fillStyle = lvl === 2 ? '#ff8d96' : lvl === 1 ? '#ffd98a' : mine ? '#8debdc' : 'rgba(150,180,215,.55)';
                wctx.textAlign = 'center';
                wctx.fillText(zn.name.toUpperCase() + (lvl ? `  ▲ x${zn.surge.toFixed(1)}` : ''), cx, cz - 1160 * sc);
            });
            const hot = new Set();
            if (offer) hot.add(offer.pickup);
            if (mission) hot.add(mission.pickup);
            wctx.textAlign = 'left';
            SPOTS.forEach((s, i) => {
                const isDest = pass && pass.dest === i;
                const isPick = !pass && mission && mission.pickup === i;
                wctx.fillStyle = isDest ? '#7dffa8' : isPick || hot.has(i) ? '#ffc34d' : '#8fb4d8';
                wctx.beginPath();
                wctx.arc(X(s.wx), Z(s.wz), isDest || isPick || hot.has(i) ? 6 : 4, 0, Math.PI * 2);
                wctx.fill();
                wctx.lineWidth = 3;
                wctx.strokeStyle = '#07101c';
                wctx.strokeText(s.name, X(s.wx) + 9, Z(s.wz));
                wctx.fillStyle = isDest || isPick ? '#eafff4' : 'rgba(220,235,250,.95)';
                wctx.fillText(s.name, X(s.wx) + 9, Z(s.wz));
            });
            if (gps.length) {
                wctx.strokeStyle = '#7dffa8';
                wctx.lineWidth = 2.5;
                wctx.beginPath();
                wctx.moveTo(X(car.x), Z(car.z));
                gps.forEach((p) => wctx.lineTo(X(p.x), Z(p.z)));
                wctx.stroke();
            }
            wctx.save();
            wctx.translate(X(car.x), Z(car.z));
            wctx.rotate(car.th - Math.PI / 2);
            wctx.fillStyle = '#8debdc';
            wctx.strokeStyle = '#06101a';
            wctx.lineWidth = 2;
            wctx.beginPath();
            wctx.moveTo(0, -11);
            wctx.lineTo(7, 9);
            wctx.lineTo(0, 5);
            wctx.lineTo(-7, 9);
            wctx.closePath();
            wctx.fill();
            wctx.stroke();
            wctx.restore();
            wctx.fillStyle = 'rgba(190,210,230,.7)';
            wctx.textAlign = 'right';
            wctx.fillText('N ↑', W - 14, 18);
            wctx.textAlign = 'left';
            [['#ff5f6d', tr('demHigh')], ['#ffc34d', tr('demBusy')], ['#6e96c8', tr('demNorm')]].forEach(([c, t], i) => {
                wctx.fillStyle = c;
                wctx.beginPath();
                wctx.arc(18, H - 62 + i * 18, 5, 0, Math.PI * 2);
                wctx.fill();
                wctx.fillStyle = 'rgba(210,226,244,.85)';
                wctx.fillText(t, 30, H - 62 + i * 18);
            });
        }
        /* ---------- anime front cam: reacts to how the shift is going ---------- */
        const DRIVER_ART = {
            calm: 'calm',
            smirk: 'calm',
            focused: 'calm',
            happy: 'happy',
            proud: 'proud',
            worry: 'worry',
            stress: 'stress',
            shock: 'shock',
            scared: 'shock',
            angry: 'angry',
            annoyed: 'annoyed',
            sleepy: 'annoyed',
            dead: 'dead',
        };
        const driverArt = {};
        const capLogo = new Image();
        capLogo.src = './assets/images/ubr-action-logo.png';
        ['calm', 'happy', 'proud', 'worry', 'stress', 'shock', 'angry', 'annoyed', 'dead'].forEach((n) => {
            const im = new Image();
            im.decoding = 'async';
            im.src = `assets/anime/ubr-${n}.webp`;
            driverArt[n] = im;
        });
        const PAX_ART = { calm: 'calm', happy: 'happy', proud: 'proud', worry: 'worry', stress: 'stress', scared: 'shock', shock: 'shock', angry: 'angry', annoyed: 'annoyed', sleepy: 'sleepy' };
        const paxArt = {};
        ['student', 'biz'].forEach((t) =>
            ['calm', 'happy', 'proud', 'worry', 'stress', 'shock', 'angry', 'annoyed', 'sleepy'].forEach((n) => {
                const im = new Image();
                im.decoding = 'async';
                im.src = `assets/anime/pax-${t}-${n}.webp`;
                paxArt[`${t}-${n}`] = im;
            })
        );
        let driverMood = '';
        let moodSince = 0;
        function roundRectPath(g, x, y, w, h, r) {
            g.moveTo(x + r, y);
            g.arcTo(x + w, y, x + w, y + h, r);
            g.arcTo(x + w, y + h, x, y + h, r);
            g.arcTo(x, y + h, x, y, r);
            g.arcTo(x, y, x + w, y, r);
            g.closePath();
        }
        const SKINS = ['#f3cfae', '#d9a577', '#b87f55', '#f0c8a0'];
        const HAIRS = { '#ff9ecb': '#d8508c', '#ffb36b': '#7a4a22', '#c9a6ff': '#3a2a66', '#9dffb8': '#1f5a48' };
        const STYLES = ['long', 'bob', 'spiky', 'bun'];
        function sweatDrop(g, x, y, s) {
            g.fillStyle = '#7fd3ff';
            g.beginPath();
            g.moveTo(x, y - 6 * s);
            g.quadraticCurveTo(x + 4 * s, y + s, x, y + 4 * s);
            g.quadraticCurveTo(x - 4 * s, y + s, x, y - 6 * s);
            g.fill();
        }
        function sparkle(g, x, y, r, a) {
            g.fillStyle = `rgba(255,240,170,${a})`;
            g.beginPath();
            g.moveTo(x, y - r);
            g.lineTo(x + r * 0.3, y - r * 0.3);
            g.lineTo(x + r, y);
            g.lineTo(x + r * 0.3, y + r * 0.3);
            g.lineTo(x, y + r);
            g.lineTo(x - r * 0.3, y + r * 0.3);
            g.lineTo(x - r, y);
            g.lineTo(x - r * 0.3, y - r * 0.3);
            g.closePath();
            g.fill();
        }
        function drawFace(g, cx, cy, s, o) {
            const mood = o.mood;
            const ink = '#1a1420';
            g.lineCap = 'round';
            g.lineJoin = 'round';
            g.fillStyle = o.body; // shoulders
            g.beginPath();
            g.ellipse(cx, cy + 52 * s, 36 * s, 26 * s, 0, Math.PI, 0);
            g.fill();
            if (o.scarf) {
                g.fillStyle = '#d9344a';
                g.beginPath();
                g.ellipse(cx, cy + 27 * s, 18 * s, 6.5 * s, 0, 0, Math.PI * 2);
                g.fill();
                g.beginPath();
                g.moveTo(cx + 8 * s, cy + 29 * s);
                g.lineTo(cx + 26 * s + o.wave, cy + 44 * s);
                g.lineTo(cx + 14 * s, cy + 46 * s);
                g.closePath();
                g.fill();
            }
            g.fillStyle = o.skin;
            g.fillRect(cx - 6 * s, cy + 14 * s, 12 * s, 14 * s);
            if (o.style === 'long') {
                g.fillStyle = o.hair;
                g.beginPath();
                g.ellipse(cx, cy + 8 * s, 26 * s, 32 * s, 0, 0, Math.PI * 2);
                g.fill();
            }
            g.fillStyle = o.skin;
            [-1, 1].forEach((k) => {
                g.beginPath();
                g.ellipse(cx + k * 21 * s, cy + 2 * s, 3.5 * s, 5 * s, 0, 0, Math.PI * 2);
                g.fill();
            });
            g.beginPath();
            g.ellipse(cx, cy, 21 * s, 23 * s, 0, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = o.hair; // hair
            g.beginPath();
            g.ellipse(cx, cy - 5 * s, 23 * s, 21 * s, 0, Math.PI, 0);
            g.fill();
            if (o.style === 'spiky') {
                for (let i = -3; i <= 3; i++) {
                    g.beginPath();
                    g.moveTo(cx + i * 7 * s - 5 * s, cy - 20 * s);
                    g.lineTo(cx + i * 7 * s, cy - 36 * s + Math.abs(i) * 3 * s);
                    g.lineTo(cx + i * 7 * s + 5 * s, cy - 20 * s);
                    g.fill();
                }
            }
            if (o.style === 'bun') {
                g.beginPath();
                g.arc(cx, cy - 30 * s, 8 * s, 0, Math.PI * 2);
                g.fill();
            }
            [-14, -5, 5, 14].forEach((bx, i) => {
                g.beginPath();
                g.moveTo(cx + (bx - 6) * s, cy - 18 * s);
                g.lineTo(cx + (bx + (i % 2 ? -1 : 1)) * s, cy - 2 * s - (i % 2) * 4 * s);
                g.lineTo(cx + (bx + 6) * s, cy - 18 * s);
                g.fill();
            });
            const ey = cy + 2 * s;
            g.strokeStyle = ink;
            g.lineWidth = 2.4 * s;
            for (const k of [-1, 1]) {
                const ex = cx + k * 9 * s;
                if (o.blink || mood === 'sleepy') {
                    g.beginPath();
                    g.moveTo(ex - 5 * s, ey + s);
                    g.lineTo(ex + 5 * s, ey + s);
                    g.stroke();
                } else if (mood === 'happy' || mood === 'proud') {
                    g.beginPath();
                    g.arc(ex, ey + 3 * s, 5 * s, Math.PI * 1.1, Math.PI * 1.9);
                    g.stroke();
                } else if (mood === 'dead') {
                    g.beginPath();
                    g.moveTo(ex - 4 * s, ey - 4 * s);
                    g.lineTo(ex + 4 * s, ey + 4 * s);
                    g.moveTo(ex + 4 * s, ey - 4 * s);
                    g.lineTo(ex - 4 * s, ey + 4 * s);
                    g.stroke();
                } else {
                    const big = mood === 'scared' || mood === 'shock';
                    const ry = mood === 'angry' ? 4.2 : mood === 'annoyed' ? 5 : big ? 8.2 : 6.6;
                    g.fillStyle = '#fff';
                    g.beginPath();
                    g.ellipse(ex, ey, (big ? 7.4 : 5.8) * s, ry * s, 0, 0, Math.PI * 2);
                    g.fill();
                    g.lineWidth = 1.4 * s;
                    g.stroke();
                    g.fillStyle = o.iris;
                    g.beginPath();
                    g.ellipse(ex, ey, (big ? 2.6 : 3.8) * s, Math.min(ry * 0.85, big ? 2.6 : 5) * s, 0, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = ink;
                    g.beginPath();
                    g.arc(ex, ey, 1.6 * s, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = '#fff';
                    g.beginPath();
                    g.arc(ex - 1.6 * s, ey - 1.8 * s, 1.3 * s, 0, Math.PI * 2);
                    g.fill();
                    if (mood === 'annoyed') {
                        g.fillStyle = o.skin;
                        g.fillRect(ex - 8 * s, ey - 8 * s, 16 * s, ry * 0.85 * s);
                        g.lineWidth = 2 * s;
                        g.beginPath();
                        g.moveTo(ex - 6 * s, ey - 1 * s);
                        g.lineTo(ex + 6 * s, ey - 1 * s);
                        g.stroke();
                    }
                    g.lineWidth = 2.4 * s;
                }
                const by = ey - 11 * s; // brows: angry slants in, worry slants out
                let yo = by;
                let yi = by;
                if (mood === 'angry') {
                    yo = by - s;
                    yi = by + 3.5 * s;
                } else if (mood === 'worry' || mood === 'stress' || mood === 'scared') {
                    yo = by + s;
                    yi = by - 3.5 * s;
                } else if (mood === 'annoyed') {
                    yo = yi = by + s;
                }
                g.beginPath();
                g.moveTo(ex + k * 6 * s, yo);
                g.lineTo(ex - k * 6 * s, yi);
                g.stroke();
            }
            const my = cy + 13 * s;
            g.lineWidth = 2 * s;
            if (mood === 'happy') {
                g.fillStyle = '#7a1f2e';
                g.beginPath();
                g.arc(cx, my - 2 * s, 7 * s, 0, Math.PI);
                g.fill();
                g.fillStyle = '#ff7d8f';
                g.beginPath();
                g.arc(cx, my + 3.5 * s, 3.4 * s, 0, Math.PI);
                g.fill();
            } else if (mood === 'proud' || mood === 'smirk') {
                g.beginPath();
                g.moveTo(cx - 6 * s, my);
                g.quadraticCurveTo(cx + 2 * s, my + 6 * s, cx + 8 * s, my - 3 * s);
                g.stroke();
            } else if (mood === 'scared' || mood === 'shock') {
                g.fillStyle = '#5a1a28';
                g.beginPath();
                g.ellipse(cx, my + 2 * s, 4 * s, 5.5 * s, 0, 0, Math.PI * 2);
                g.fill();
            } else if (mood === 'angry') {
                g.beginPath();
                g.moveTo(cx - 6 * s, my + 3 * s);
                g.quadraticCurveTo(cx, my - 3 * s, cx + 6 * s, my + 3 * s);
                g.stroke();
            } else if (mood === 'worry' || mood === 'stress') {
                g.beginPath();
                g.moveTo(cx - 7 * s, my + s);
                g.bezierCurveTo(cx - 3 * s, my - 2 * s, cx - s, my + 4 * s, cx + 2 * s, my + s);
                g.lineTo(cx + 7 * s, my);
                g.stroke();
            } else if (mood === 'annoyed' || mood === 'dead' || mood === 'sleepy') {
                g.beginPath();
                g.moveTo(cx - 5 * s, my + s);
                g.lineTo(cx + 5 * s, my + s);
                g.stroke();
            } else {
                g.beginPath();
                g.moveTo(cx - 5 * s, my);
                g.quadraticCurveTo(cx, my + 4 * s, cx + 5 * s, my);
                g.stroke();
            }
            if (mood === 'happy' || mood === 'proud') {
                g.fillStyle = 'rgba(255,120,140,.45)';
                [-1, 1].forEach((k) => {
                    g.beginPath();
                    g.ellipse(cx + k * 14 * s, cy + 9 * s, 5 * s, 3 * s, 0, 0, Math.PI * 2);
                    g.fill();
                });
            }
            if (mood === 'worry' || mood === 'stress' || mood === 'scared' || mood === 'shock') {
                sweatDrop(g, cx + 22 * s, cy - 8 * s, s);
            }
            if (mood === 'angry' || mood === 'annoyed') {
                g.strokeStyle = '#ff4d57';
                g.lineWidth = 2 * s;
                g.beginPath();
                g.moveTo(cx + 12 * s, cy - 20 * s);
                g.lineTo(cx + 18 * s, cy - 14 * s);
                g.moveTo(cx + 18 * s, cy - 20 * s);
                g.lineTo(cx + 12 * s, cy - 14 * s);
                g.stroke();
            }
            if (mood === 'shock' || mood === 'scared') {
                g.fillStyle = '#ff4d57';
                g.font = `800 ${18 * s}px sans-serif`;
                g.fillText('!', cx - 28 * s, cy - 20 * s);
            }
            if (o.sparkles) {
                sparkle(g, cx - 28 * s, cy - 14 * s, 6 * s, 0.9);
                sparkle(g, cx + 30 * s, cy - 26 * s, 4.5 * s, 0.8);
            }
        }
        function moods() {
            let d = 'calm';
            if (gameOver) d = 'dead';
            else if (cam.cueD) d = cam.cueD.mood;
            else if (cam.flash > 0) d = 'shock';
            else if (warn.t > 0) d = 'worry';
            else if (pass && pass.jam > 8) d = 'stress';
            else if (cam.proud > 0) d = 'proud';
            else if (car.v > 22) d = 'smirk';
            let p = 'away';
            if (pass) {
                p = 'calm';
                if (cam.cueP) p = cam.cueP.mood;
                else if (cam.flash > 0) p = 'scared';
                else if (pass.jam > 20 || pass.late > 30) p = 'angry';
                else if (warn.t > 0 || pass.jam > 10 || pass.late > 6) p = 'annoyed';
                else if (car.v > 22) p = 'scared';
                else if (daylight() < 0.3 && Math.abs(car.v) < 12) p = 'sleepy';
                else if (pass.praised) p = 'happy';
            }
            return [d === 'focused' ? 'smirk' : d, p];
        }
        let capKey = '';
        function drawCam(now) {
            const W = camCanvas.width;
            const H = camCanvas.height;
            const g = cctx;
            const [dm, pm] = moods();
            const day = daylight();
            const sp = Math.abs(car.v);
            g.save();
            if (cam.shake > 0) g.translate((effectsRandom() - 0.5) * 9 * cam.shake, (effectsRandom() - 0.5) * 9 * cam.shake);
            const gr = g.createLinearGradient(0, 0, 0, H);
            gr.addColorStop(0, day > 0.5 ? '#3c5b7e' : '#101e34');
            gr.addColorStop(1, day > 0.5 ? '#1c2c40' : '#070d18');
            g.fillStyle = gr;
            g.fillRect(-12, -12, W + 24, H + 24);
            const bob = Math.sin(now / 520) * 1.4;
            const blink = now % 3300 < 130;
            // UBR Action: AI-drawn anime portraits, one per mood (the vector drawing is the fallback)
            const dImg = driverArt[DRIVER_ART[dm] || 'calm'];
            if (dImg && dImg.complete && dImg.naturalWidth) {
                if (driverMood !== dm) {
                    driverMood = dm;
                    moodSince = now;
                }
                const pop = 1 + (1 - Math.min(1, (now - moodSince) / 220)) * 0.07; // a quick pop on every change
                const sz = 128 * pop;
                const px = W / 2 - sz / 2;
                const py = H / 2 + 2 + bob * 0.5 - sz / 2;
                g.save();
                g.beginPath();
                roundRectPath(g, px, py, sz, sz, 16);
                g.clip();
                g.drawImage(dImg, px, py, sz, sz);
                if (capLogo.complete && capLogo.naturalWidth) {
                    g.save();
                    const mood = DRIVER_ART[dm] || 'calm';
                    const cx = { calm:.48, happy:.48, proud:.51, shock:.49, angry:.43, stress:.44 }[mood] || .47;
                    g.translate(px + sz*cx, py + sz*(mood === 'dead' ? .15 : .13));
                    g.rotate(-.045);
                    g.fillStyle = '#15252c';
                    g.beginPath();
                    roundRectPath(g, -sz*.125, -sz*.05, sz*.25, sz*.1, sz*.02);
                    g.fill();
                    g.drawImage(capLogo, -sz*.112, -sz*.035, sz*.224, sz*.07);
                    g.restore();
                }
                g.restore();
                g.strokeStyle = cam.proud > 0 ? '#ffd98a' : dm === 'angry' || dm === 'shock' || dm === 'stress' ? '#ff6b75' : '#8debdc';
                g.lineWidth = 2.5;
                g.beginPath();
                roundRectPath(g, px, py, sz, sz, 16);
                g.stroke();
            } else {
                drawFace(g, W / 2, H / 2 + 8 + bob, 0.95, {
                    mood: dm,
                    blink,
                    skin: '#f0c49a',
                    hair: '#14121c',
                    style: 'spiky',
                    iris: '#3a6fb0',
                    body: '#223a5e',
                    scarf: true,
                    wave: Math.sin(now / 240) * 3 * (sp / 14),
                    sparkles: cam.proud > 0,
                });
                g.strokeStyle = '#2b3d58'; // steering wheel
                g.lineWidth = 6;
                g.beginPath();
                g.ellipse(W / 2, H - 4, 48, 16, 0, Math.PI, 0);
                g.stroke();
            }
            if (cam.flash > 0) {
                g.fillStyle = `rgba(255,255,255,${Math.min(1, cam.flash * 1.6)})`;
                g.fillRect(-12, -12, W + 24, H + 24);
            }
            g.restore();
            // caption
            let who;
            let text;
            if (cam.msg && cam.msg.who !== 'RIDER') {
                who = cam.msg.who === 'DRIVER' ? 'UBR ACTION' : 'SYSTEM';
                text = cam.msg.text;
            } else {
                who = 'UBR ACTION';
                text = gameOver
                    ? 'Account suspended.'
                    : pass
                      ? `Trip in progress · ${SPOTS[pass.dest].name}`
                      : mission
                        ? `Heading to pick up ${mission.name}`
                        : online
                          ? 'Online. Waiting for a request…'
                          : 'Offline. Taking a breather.';
            }
            const k = who + text;
            if (k !== capKey) {
                capKey = k;
                elCamWho.textContent = who;
                elCamText.textContent = text;
            }
            drawPax(now, pm);
        }
        // top view of the taxi: up to three riders in the back seats, each with an anime portrait that follows their mood
        function drawPax(now, pm) {
            const g = pctx;
            const W = paxCanvas.width;
            const H = paxCanvas.height;
            const n = pass && !pass.delivery ? Math.min(3, pass.party || 1) : 0;
            const pages = n ? n + 1 : 1;
            const total = pages + 1; // the front cam plus the passenger cards
            deck = ((deck % total) + total) % total;
            paxPage = Math.max(0, deck - 1);
            const dots = Array.from({ length: total }, (_, i) => (i === deck ? '●' : '○')).join(' ');
            elDots.forEach((e) => (e.textContent = dots));
            swapCam.textContent = `👥 ${n} ⇄`;
            swapPax.textContent = `📷 ${n ? '· ' + n + ' 👥' : ''} ⇄`;
            camCard.classList.toggle('front', deck === 0);
            paxCard.classList.toggle('front', deck !== 0);
            if (paxPage > 0) {
                drawRiderCard(g, W, H, paxPage - 1, pm);
                return;
            }
            g.clearRect(0, 0, W, H);
            g.fillStyle = '#0a111e';
            g.fillRect(0, 0, W, H);
            const cx = 58;
            // body
            g.fillStyle = '#0b1220';
            g.beginPath();
            roundRectPath(g, cx - 31, 9, 62, 134, 22);
            g.fill();
            g.fillStyle = '#e9f0f7';
            g.beginPath();
            roundRectPath(g, cx - 29, 11, 58, 130, 21);
            g.fill();
            g.fillStyle = '#43e9d0'; // ORA teal stripe
            g.fillRect(cx - 29, 74, 58, 3);
            g.fillStyle = '#1b2a3d'; // windscreen and rear window
            g.beginPath();
            roundRectPath(g, cx - 24, 28, 48, 20, 6);
            g.fill();
            g.beginPath();
            roundRectPath(g, cx - 22, 124, 44, 12, 5);
            g.fill();
            g.fillStyle = '#c9d6e4'; // roof
            g.beginPath();
            roundRectPath(g, cx - 24, 52, 48, 68, 10);
            g.fill();
            g.fillStyle = '#ffd98a'; // taxi sign
            g.fillRect(cx - 8, 82, 16, 5);
            g.fillStyle = '#fff2a8';
            g.fillRect(cx - 25, 12, 8, 4);
            g.fillRect(cx + 17, 12, 8, 4);
            g.fillStyle = '#ff3b44';
            g.fillRect(cx - 25, 137, 8, 3);
            g.fillRect(cx + 17, 137, 8, 3);
            g.fillStyle = '#05080e'; // wheels
            for (const [wx, wy] of [[cx - 35, 22], [cx + 29, 22], [cx - 35, 106], [cx + 29, 106]]) {
                g.beginPath();
                roundRectPath(g, wx, wy, 7, 20, 3);
                g.fill();
            }
            // seats: driver front-left, empty front-right, rear bench
            const seat = (x, y, fill) => {
                g.fillStyle = fill;
                g.beginPath();
                roundRectPath(g, x - 9, y - 9, 18, 18, 5);
                g.fill();
            };
            seat(cx - 11, 60, '#9fb2c6');
            seat(cx + 11, 60, '#9fb2c6');
            [-17, 0, 17].forEach((o) => seat(cx + o, 102, '#9fb2c6'));
            const head = (x, y, skin, hair, col) => {
                g.fillStyle = col;
                g.beginPath();
                g.ellipse(x, y + 3, 9, 6, 0, 0, Math.PI * 2);
                g.fill();
                g.fillStyle = skin;
                g.beginPath();
                g.arc(x, y, 6, 0, Math.PI * 2);
                g.fill();
                g.fillStyle = hair;
                g.beginPath();
                g.arc(x, y - 1, 6, Math.PI, Math.PI * 2);
                g.fill();
            };
            // the driver
            head(cx - 11, 60, '#f0c49a', '#f4f4f4', '#223a5e');
            // riders take the rear seats from the right
            const order = n === 1 ? [17] : n === 2 ? [17, -17] : [17, 0, -17];
            order.forEach((o, i) => head(cx + o, 102, SKINS[(i + 1) % SKINS.length], '#2a1b12', pass ? pass.color : '#9dffb8'));
            // portraits column, one per rider
            const ci = pass ? Math.max(0, RIDER_COLORS.indexOf(pass.color)) : 0;
            const tile = 44;
            const gap = 4;
            const totalH = Math.max(1, n) * tile + (Math.max(1, n) - 1) * gap;
            const ty0 = (H - totalH) / 2;
            for (let i = 0; i < Math.max(1, n); i++) {
                const x = 112;
                const y = ty0 + i * (tile + gap);
                g.fillStyle = '#101a2a';
                g.beginPath();
                roundRectPath(g, x, y, tile + 8, tile, 10);
                g.fill();
                if (!n) {
                    g.fillStyle = 'rgba(160,190,220,.55)';
                    g.font = '600 11px "DM Sans", sans-serif';
                    g.textAlign = 'center';
                    g.fillText(mission ? 'on the way…' : 'empty', x + (tile + 8) / 2, y + tile / 2 + 4);
                    g.textAlign = 'left';
                    continue;
                }
                // each rider is a different character; companions mostly stay calm unless things get bad
                const mood = i === 0 || pm === 'angry' || pm === 'scared' ? pm : pm === 'annoyed' ? 'worry' : 'calm';
                const img = paxArt[`${(ci + i) % 2 ? 'biz' : 'student'}-${PAX_ART[mood] || 'calm'}`];
                if (img && img.complete && img.naturalWidth) {
                    g.save();
                    g.beginPath();
                    roundRectPath(g, x + 4, y + 2, tile, tile - 4, 8);
                    g.clip();
                    g.drawImage(img, x + 4, y + 2, tile, tile);
                    g.restore();
                }
                g.strokeStyle = mood === 'angry' || mood === 'annoyed' || mood === 'scared' ? '#ff6b75' : mood === 'happy' || mood === 'proud' ? '#ffd98a' : '#8debdc';
                g.lineWidth = 2;
                g.beginPath();
                roundRectPath(g, x, y, tile + 8, tile, 10);
                g.stroke();
            }
            const who = pass ? 'RIDER' : 'PASSENGERS';
            const rider = cam.msg && cam.msg.who === 'RIDER';
            const text = rider
                ? cam.msg.text
                : pass
                  ? `${n} rider${n > 1 ? 's' : ''} · ${mission ? mission.name : ''}`
                  : mission
                    ? `Pick-up: ${mission.name}${mission.party > 1 ? ' · ×' + mission.party : ''}`
                    : 'No riders on board';
            const key = who + text;
            if (key !== paxCapKey) {
                paxCapKey = key;
                elPaxWho.textContent = who;
                elPaxText.textContent = text;
            }
        }
        let paxCapKey = '';
        const MOOD_WORD = { calm: 'Calm', happy: 'Happy', proud: 'Impressed', worry: 'Worried', stress: 'Stressed', scared: 'Scared', shock: 'Scared', angry: 'Angry', annoyed: 'Annoyed', sleepy: 'Sleepy' };
        // one card per rider: a big anime portrait, who they are and how they feel (flip with the arrows, a swipe or [ ])
        function drawRiderCard(g, W, H, i, pm) {
            const ci = Math.max(0, RIDER_COLORS.indexOf(pass.color));
            const mood = i === 0 || pm === 'angry' || pm === 'scared' ? pm : pm === 'annoyed' ? 'worry' : 'calm';
            const type = (ci + i) % 2 ? 'biz' : 'student';
            const name = i === 0 && mission ? mission.name : NAMES[(ci * 5 + i * 7 + 3) % NAMES.length];
            g.clearRect(0, 0, W, H);
            const gr = g.createLinearGradient(0, 0, W, H);
            gr.addColorStop(0, '#13233a');
            gr.addColorStop(1, '#070d18');
            g.fillStyle = gr;
            g.fillRect(0, 0, W, H);
            const img = paxArt[`${type}-${PAX_ART[mood] || 'calm'}`];
            const sz = 118;
            const px = 10;
            const py = (H - sz) / 2;
            g.save();
            g.beginPath();
            roundRectPath(g, px, py, sz, sz, 14);
            g.clip();
            if (img && img.complete && img.naturalWidth) g.drawImage(img, px, py, sz, sz);
            g.restore();
            const warm = mood === 'angry' || mood === 'annoyed' || mood === 'scared';
            g.strokeStyle = warm ? '#ff6b75' : mood === 'happy' || mood === 'proud' ? '#ffd98a' : '#8debdc';
            g.lineWidth = 2.5;
            g.beginPath();
            roundRectPath(g, px, py, sz, sz, 14);
            g.stroke();
            g.fillStyle = '#e6f0fa';
            g.font = '700 13px "DM Sans", sans-serif';
            g.fillText(name.length > 9 ? name.slice(0, 8) + '…' : name, 136, py + 18);
            g.font = '600 11px "DM Sans", sans-serif';
            g.fillStyle = '#8debdc';
            g.fillText(type === 'biz' ? 'Business' : 'Student', 136, py + 36);
            g.fillStyle = warm ? '#ff8d96' : '#ffd98a';
            g.fillText(MOOD_WORD[mood] || 'Calm', 136, py + 54);
            g.fillStyle = 'rgba(160,190,220,.6)';
            g.fillText(`Seat ${i + 1}/${Math.min(3, pass.party || 1)}`, 136, py + 108);
            const key = `card${i}${name}${mood}`;
            if (key !== paxCapKey) {
                paxCapKey = key;
                elPaxWho.textContent = `RIDER ${i + 1}`;
                elPaxText.textContent = `${name} · ${MOOD_WORD[mood] || 'Calm'}`;
            }
        }
        // road layer of the big map: drawn into a cache and redrawn only when the view changes
        let roadLayer = null;
        let roadLayerKey = '';
        function drawWorldRoads(X, Z, x0, x1, z0, z1, sc) {
            const key = `${mapZoom.toFixed(2)}|${Math.round(mapCx / 120)},${Math.round(mapCz / 120)}|${wctx.canvas.width}`;
            if (key !== roadLayerKey) {
                roadLayerKey = key;
                roadLayer = document.createElement('canvas');
                roadLayer.width = wctx.canvas.width;
                roadLayer.height = wctx.canvas.height;
                const g = roadLayer.getContext('2d');
                g.lineCap = 'round';
                const maxCls = mapZoom > 3 ? 6 : mapZoom > 1.6 ? 5 : 4;
                const cx0 = Math.floor(x0 / CELL);
                const cx1 = Math.floor(x1 / CELL);
                const cz0 = Math.floor(z0 / CELL);
                const cz1 = Math.floor(z1 / CELL);
                const seen = new Set();
                const wlabels = new Map();
                for (let cx = cx0; cx <= cx1; cx++) {
                    for (let cz = cz0; cz <= cz1; cz++) {
                        const arr = cellMap.get(cellKey(cx, cz));
                        if (!arr) continue;
                        for (let i = 0; i < arr.length; i += 2) {
                            const k = arr[i];
                            if (seen.has(k) || ecls[k] > maxCls) continue;
                            seen.add(k);
                            const p = epts[k];
                            g.strokeStyle = ecls[k] <= 2 ? '#5d8fbf' : ecls[k] <= 4 ? '#37587a' : '#24384f';
                            g.lineWidth = ecls[k] <= 2 ? 2.2 : ecls[k] <= 4 ? 1.4 : 0.8;
                            g.beginPath();
                            g.moveTo(X(p[0]), Z(p[1]));
                            for (let j = 1; j < p.length / 2; j++) g.lineTo(X(p[2 * j]), Z(p[2 * j + 1]));
                            g.stroke();
                            if (enm[k] >= 0 && ecls[k] <= (mapZoom > 3 ? 4 : mapZoom > 1.6 ? 3 : 2) && elen[k] > (mapZoom > 3 ? 70 : mapZoom > 1.6 ? 130 : 220)) {
                                const m = Math.floor(p.length / 4);
                                const prev = wlabels.get(enm[k]);
                                if (!prev || elen[k] > prev.len) wlabels.set(enm[k], { len: elen[k], x: X(p[2 * m]), y: Z(p[2 * m + 1]), c: ecls[k] });
                            }
                        }
                    }
                }
                g.font = '600 10px "DM Sans", system-ui, sans-serif';
                g.textAlign = 'center';
                g.textBaseline = 'middle';
                const taken = [];
                Array.from(wlabels.entries())
                    .sort((a, b) => a[1].c - b[1].c || b[1].len - a[1].len)
                    .slice(0, 70)
                    .forEach(([id, L]) => {
                        let name = roadNames[id].replace(/^(Avenida|Calle|Boulevard|Blvd\.|Av\.|Carretera|Prolongación|Prol\.)\s+/i, '');
                        if (name.length > 24) name = name.slice(0, 23) + '…';
                        const w = g.measureText(name).width + 4;
                        if (L.x < w / 2 || L.x > roadLayer.width - w / 2 || L.y < 8 || L.y > roadLayer.height - 8) return;
                        for (const t of taken) if (Math.abs(t[0] - L.x) < (t[2] + w) / 2 && Math.abs(t[1] - L.y) < 12) return;
                        taken.push([L.x, L.y, w]);
                        g.lineWidth = 3;
                        g.strokeStyle = 'rgba(6,14,26,.92)';
                        g.strokeText(name, L.x, L.y);
                        g.fillStyle = '#dbe8f5';
                        g.fillText(name, L.x, L.y);
                    });
            }
            wctx.drawImage(roadLayer, 0, 0);
        }
        let worldT = 0;
        function updateHud(dt) {
            const acc = stats.accepted + stats.declined + stats.missed;
            elScore.textContent = money(stats.earned);
            elScoreSub.textContent = `${stats.trips} trip${stats.trips === 1 ? '' : 's'} · ${
                acc ? Math.round((stats.accepted / acc) * 100) : 100
            }% accepted`;
            const zone = zoneAt(car.x, car.z);
            const stNow = streetNow();
            elZone.textContent = stNow ? `${zone.name} · ${stNow}` : zone.name;
            elSurge.textContent = zone.surge >= 1.2 ? `x${zone.surge.toFixed(1)} demand` : 'normal demand';
            const kmh = Math.abs(car.v) * 3.6;
            elSpeed.textContent = String(Math.round(kmh));
            elLimitNum.textContent = speedLim ? String(speedLim) : '--';
            elLimit.classList.toggle('over', !!speedLim && kmh > speedLim + 8);
            drawGauge(kmh);
            const gearNow = car.v < -0.3 ? 'R' : Math.abs(car.v) < 0.3 && gasP < 0.05 ? 'P' : 'D';
            gearEls.forEach((el) => el.classList.toggle('on', el.dataset.g === gearNow));
            elDashRange.textContent = `${Math.round((batt * PACK_KWH) / (100 * recentKwhKm))} km`;
            elBattBar.style.width = `${Math.round(batt)}%`;
            elBattBar.parentNode.classList.toggle('low', batt < 20);
            elPowerDrive.style.width = `${(clamp(aSm / 4, 0, 1) * 50).toFixed(1)}%`;
            elPowerRegen.style.width = `${(clamp(-aSm / 6, 0, 1) * 50).toFixed(1)}%`;
            const clk = clockText();
            elPhoneTime.textContent = clk;
            elScreenTime.textContent = clk;
            elDashBatt.textContent = `${isCharging ? '⚡' : ''}${Math.round(batt)}%`;
            elDashBatt.classList.toggle('low', batt < 20);
            driverView?.instruments(kmh,gearNow,elDashBatt.textContent,elDashRange.textContent,speedLim);
            pedalGas.style.setProperty('--p', gasP.toFixed(2));
            pedalBrake.style.setProperty('--p', brkP.toFixed(2));
            if (window.ubrActions) window.ubrActions.button(elOnline,'online',online ? tr('online') : tr('goOnline'),'O');
            else elOnline.innerHTML = `${online ? tr('online') : tr('goOnline')} <kbd>O</kbd>`;
            elOnline.classList.toggle('on', online);
            elOnline.classList.toggle('call', !online);
            elSafety.textContent = `${'♥'.repeat(Math.max(0, 3 - strikes))}${'♡'.repeat(Math.min(3, strikes))}  ★${driverRating.toFixed(2)}  ${isCharging ? '⚡' : '🔋'}${Math.round(batt)}%${isCharging ? ' ' + tr('charging') : ''}`;
            const cong = congestionOn(zone, roadQuery(car.x, car.z).edge);
            const shiftTxt =
                mode === 'play'
                    ? ` · ${tr('clkG')} ${money(stats.earned)}/$${SHIFT_GOAL} · ${Math.floor(Math.max(0, shiftLeft))}h${String(Math.floor((Math.max(0, shiftLeft) % 1) * 60)).padStart(2, '0')} ${tr('clkL')}`
                    : '';
            elClock.textContent = `${clockText()} ${daylight() > 0.5 ? '☀' : '☾'} · ${tr('clkT')} ${tr({ HEAVY: 'trH', MODERATE: 'trM', LIGHT: 'trL' }[trafficLabel(cong)])}${shiftTxt}`;
            elAlert.hidden = !(warn.t > 0);
            if (warn.t > 0) elAlert.textContent = warn.text;
            const sp = targetSpot();
            if (sp == null) {
                elMission.hidden = true;
                elArrow.style.visibility = 'hidden';
            } else {
                const S = SPOTS[sp];
                elMission.hidden = false;
                const who = mission ? mission.name : '';
                const waiting = mission && !pass && mission.arrived && mission.delay > 2;
                elLabel.textContent = pass ? `DROP-OFF · ${who}` : waiting ? `RIDER COMING · ${who}` : `PICKUP · ${who}`;
                if (mission?.delivery) elLabel.textContent = (pass ? tr('deliver') : tr('collect')) + ' · ' + who;
                elName.textContent = S.name;
                const d = doorDist(sp);
                let extra = '';
                if (pass) extra = ` · tip window ${Math.max(0, Math.ceil(pass.t))} s`;
                else if (mission && !mission.arrived) extra = ` · arrive in ${Math.max(0, Math.ceil(mission.patience - mission.t))} s`;
                else if (waiting) extra = ` · ready in ${Math.max(0, Math.ceil(mission.delay - mission.waitT))} s`;
                elMeta.textContent =
                    `${km(d).toFixed(1)} km` + (mission ? ` · fare ${money(mission.fare)}` : '') + extra;
                let frac = 1;
                if (pass) frac = pass.t / pass.total;
                else if (mission && !mission.arrived) frac = 1 - mission.t / mission.patience;
                else if (waiting) frac = mission.waitT / mission.delay;
                elBar.style.width = `${clamp(frac, 0, 1) * 100}%`;
                const rel = angDiff(Math.atan2(-(S.doorZ - car.z), S.doorX - car.x), car.th);
                elArrow.style.visibility = 'visible';
                elArrow.style.transform = `rotate(${-rel}rad)`;
                elArrow.classList.toggle('go', !!pass);
            }
            if (hintKey !== lastInput) {
                hintKey = lastInput;
                const hints = HINTS[lastInput] || HINTS.kbd;
                elHint.innerHTML = window.ubrActions ? window.ubrActions.hints(hints,lastInput) : hints;
            }
            if (offer) elOfferBar.style.width = `${clamp(offer.left / offer.total, 0, 1) * 100}%`;
            drawMap();
            drawCam(performance.now());
            if (mapOpen && performance.now() - worldT > 250) {
                worldT = performance.now();
                drawWorldMap();
            }
        }

        /* ---------- scene update ---------- */
        // Keep the number of real scene lights bounded while every vehicle retains its own luminous lenses.
        const trafficBeams = [];
        if (models) for (let i = 0; i < 3; i++) {
            const beam = new THREE.SpotLight(0xffedce, 0, 34, 0.39, 0.58, 1);
            scene.add(beam, beam.target);
            trafficBeams.push(beam);
        }
        function aimTrafficLights(night) {
            if (!trafficBeams.length) return;
            const active = night > 0.015 ? traffic.filter(c => c.active)
                .sort((a, b) => Math.hypot(a.x - car.x, a.z - car.z) - Math.hypot(b.x - car.x, b.z - car.z)) : [];
            trafficBeams.forEach((beam, i) => {
                const c = active[i];
                beam.intensity = c ? 3.5 * night : 0;
                if (!c) return;
                const reach = c.len / 2;
                beam.position.set(c.x + c.fx * reach, c.mesh.position.y + 0.78, c.z + c.fz * reach);
                const x = c.x + c.fx * (reach + 16), z = c.z + c.fz * (reach + 16);
                beam.target.position.set(x, renderedFloor(x, z, c.lift), z);
            });
        }
        function renderedFloor(x, z, level, requireMesh = false) {
            if (!floorMesh) return groundHeight(x, z) + (level || 0) + 0.2;
            // Use the same diagonal as the visible terrain grid on unpaved ground.
            const cellX = Math.floor(x / CELL), cellZ = Math.floor(z / CELL);
            const chunk = chunks.get(chunkKey(Math.floor(x / CH), Math.floor(z / CH)));
            const step = chunk?.userData.groundStep || (trenchSegments.has(cellKey(cellX, cellZ)) ? 2 : 8);
            const ax = Math.floor(x / step) * step, az = Math.floor(z / step) * step;
            const u = (x - ax) / step, v = (z - az) / step;
            const ground = chunk?.userData.groundPositions;
            const stride = CH / step + 1;
            const i = (ax - Math.floor(x / CH) * CH) / step;
            const j = (az - Math.floor(z / CH) * CH) / step;
            const index = (i * stride + j) * 3 + 1;
            const A = ground ? ground[index] : groundHeight(ax, az);
            const C = ground ? ground[index + (stride + 1) * 3] : groundHeight(ax + step, az + step);
            const h = u >= v ? A * (1 - u) + (ground ? ground[index + 3 * stride] : groundHeight(ax + step, az)) * (u - v) + C * v
                : A * (1 - v) + (ground ? ground[index + 3] : groundHeight(ax, az + step)) * (v - u) + C * u;
            const expected = terrainY(x, z) + (level || 0) + 0.18;
            const surface = floorMesh.height(x, z, expected, h);
            return !requireMesh && level !== undefined && Math.abs(surface - expected) > 1.1 ? expected : surface;
        }
        function seatVehicle(group, x, z, yaw, level) {
            const wheels = group.userData.modelState?.contacts;
            if (!wheels?.length) {
                group.position.y = renderedFloor(x, z, level);
                return;
            }
            const ca = Math.cos(yaw), sa = Math.sin(yaw);
            let front = 0, rear = 0, right = 0, left = 0, sum = 0;
            for (const wheel of wheels) {
                const wx = x + ca * wheel.x + sa * wheel.z, wz = z - sa * wheel.x + ca * wheel.z;
                const h = renderedFloor(wx, wz, level) - wheel.y;
                sum += h;
                if (wheel.x > wheels.cx) front += h / wheels.front; else rear += h / wheels.rear;
                if (wheel.z > wheels.cz) right += h / wheels.right; else left += h / wheels.left;
            }
            const pitch = wheels.spanX > 0.2 ? (front - rear) / wheels.spanX : 0;
            const crossfall = wheels.spanZ > 0.25 ? (right - left) / wheels.spanZ : 0;
            group.rotation.order = 'YZX';
            group.rotation.set(-Math.atan(crossfall), yaw, Math.atan(pitch), 'YZX');
            group.position.y = sum / wheels.length - pitch * wheels.cx - crossfall * wheels.cz;
        }
        function updateScene() {
            updateChunks(1);
            const contact = taxiSupport();
            car.y = (contact ? terrainY(car.x, car.z) + contact.rel : surfaceY(car.x, car.z)) + 0.2;
            refRel = car.y - 0.2 - terrainY(car.x, car.z);
            {
                const target = !models && bridgeAbove(car.x, car.z) ? 0.25 : 1;
                deckFade += (target - deckFade) * 0.2;
                if (Math.abs(deckMat.opacity - deckFade) > 0.01) {
                    deckPaintMat.opacity = deckMat.opacity = deckWalkMat.opacity = deckFade;
                    deckPaintMat.transparent = deckMat.transparent = deckWalkMat.transparent = deckFade < 0.99;
                }
            }
            applyDaylight();
            const sunA = (Math.PI * (tod - 6)) / 12;
            followSun?.(car, sunA);
            skyHour?.(sunA, daylight(), scene.fog.color);
            sunMesh.position.set(Math.cos(sunA) * 300, Math.sin(sunA) * 240, -220);
            moonMesh.position.set(-Math.cos(sunA) * 300, -Math.sin(sunA) * 240, -220);
            const night = 1 - daylight();
            streetscape?.light(car,night);
            for (const c of traffic) {
                if (!c.active) continue;
                const cy = liftedEdge[c.k] ? edgeY(c.k, c.dir === 0 ? c.u : elen[c.k] - c.u, c.x, c.z) : terrainY(c.x, c.z);
                c.mesh.position.set(c.x, cy + 0.2, c.z);
                if (c.bar) {
                    const on = Math.floor(t * 4) % 2 === 0; // patrol light bar
                    c.bar[0].emissiveIntensity = on ? 2 : 0.2;
                    c.bar[1].emissiveIntensity = on ? 0.2 : 2;
                }
                c.mesh.rotation.y = c.yaw;
                if (models) seatVehicle(c.mesh, c.x, c.z, c.yaw, c.lift);
                models?.poseVehicle(c.mesh, c.spin || 0, 0, Math.floor(t * 4) % 2 === 0, night, c.braking);
            }
            aimTrafficLights(night);
            carGroup.position.set(car.x, car.y, car.z);
            carGroup.rotation.order = 'YZX';
            const axleHeight = (offset) => {
                const x = car.x + Math.cos(car.th) * offset, z = car.z - Math.sin(car.th) * offset;
                return terrainY(x, z) + (wheelSupport(x, z, contact, 0)?.rel ?? refRel);
            };
            carGroup.rotation.z = Math.atan2(
                axleHeight(2) - axleHeight(-2),
                4,
            );
            carGroup.rotation.y = car.th;
            if (models) seatVehicle(carGroup, car.x, car.z, car.th, contact?.rel || 0);
            const spin = car.odo / 0.38;
            wheelPivots.forEach((p) => (p.rotation.z = -spin));
            models?.poseVehicle(carGroup, car.odo / 0.35, mode === 'play' ? car.steer || 0 : 0, false, night);
            const reversing = car.v < -0.12;
            const braking = mode === 'play' && (reversing ? gasP > 0.1 : brkP > 0.1 || (car.v > 1 && aSm < -1.0));
            tailLens.emissiveIntensity = braking ? 4 : 0.12 + 2.1 * night;
            reverseLens.emissiveIntensity = reversing ? 3.5 : 0;
            const lamps = carGroup.userData.modelState?.lamps;
            if (lamps?.taillamps) lamps.taillamps.emissiveIntensity = tailLens.emissiveIntensity * 2;
            if (lamps?.reverselamps) lamps.reverselamps.emissiveIntensity = reverseLens.emissiveIntensity;
            if (rearLight) {
                rearLight.color.setHex(reversing ? 0xe9f3ff : 0xff1830);
                rearLight.intensity = reversing ? 2.8 : (braking ? 1.6 : 0.6) * night;
            }
            const pulse = Math.sin(t * 4) > 0 ? 1.3 : 0.2;
            blinkers.forEach((b) => (b.emissiveIntensity = pulse));
            passHead.visible = !!pass && !pass.delivery;
            if (pass) passHead.material.color.set(pass.color);
            for (const f of fares) {
                models?.posePerson(f.mesh, f.boarding > 0, t);
                const S = SPOTS[f.spot];
                const dx = S.doorX;
                const dz = S.doorZ;
                const k = f.boarding;
                // while boarding, the rider walks over to the taxi
                const len = Math.hypot(dx - car.x, dz - car.z) || 1;
                const tx = car.x + ((dx - car.x) / len) * 1.6;
                const tz = car.z + ((dz - car.z) / len) * 1.6;
                const x = dx + (tx - dx) * k, z = dz + (tz - dz) * k;
                f.mesh.position.set(x, renderedFloor(x, z), z);
                f.beacon.position.set(dx, terrainY(dx, dz) + 23, dz);
                f.beacon.visible = k === 0;
                f.beacon.material.opacity = 0.45 + 0.2 * Math.sin(t * 5);
            }
            if (pass) {
                const S = SPOTS[pass.dest];
                destBeacon.visible = true;
                destBeacon.position.set(S.doorX, terrainY(S.doorX, S.doorZ) + 23, S.doorZ);
                destBeacon.material.opacity = 0.45 + 0.2 * Math.sin(t * 5);
            }
            for (const w of walkers) {
                models?.posePerson(w.mesh, true, t);
                w.mesh.position.set(w.x, renderedFloor(w.x, w.z), w.z);
                w.mesh.rotation.y = Math.atan2(w.z - w.tz, w.tx - w.x);
            }
            if (models) for (const officer of OFFICERS) {
                if (officer.shown) models.posePerson(officer.mesh, false, t);
            }
            for (const p of peds) {
                models?.posePerson(p.mesh, !p.hit && p.mode !== 'wait', t + p.ph);
                if (models && !p.hit) p.mesh.rotation.y = p.mode === 'cross'
                    ? Math.atan2(p.z - p.tz, p.tx - p.x) : Math.atan2(-p.dz, p.dx);
                p.mesh.position.set(p.x, renderedFloor(p.x, p.z) + (p.hit ? 0.3 : 0), p.z);
                p.mesh.rotation.z = p.hit ? Math.PI / 2 : 0;
            }
            syncSprites();
            // chase camera behind and above the taxi; it swings gently while the taxi drives itself
            camTh += angDiff(car.th, camTh) * 0.12;
            const fx = Math.cos(camTh);
            const fz = -Math.sin(camTh);
            const sway = mode === 'play' ? 0 : Math.sin(t * 0.07) * 6;
            camera.position.set(car.x - fx * 13 - fz * sway, car.y + 4.1, car.z - fz * 13 + fx * sway);
            if (!driverView?.firstPerson && !driverView?.walking) chaseClearance?.adjust(camera, car);
            camera.lookAt(car.x + fx * 2.4, car.y + 0.6, car.z + fz * 2.4);
            driverView?.pose(mode === 'play', t);
            sky.position.set(camera.position.x, car.y, camera.position.z);
        }

        /* ---------- ASCII output ---------- */
        let cols = 0;
        let rows = 0;
        let cw = 8;
        let ch = 16;
        let fontSize = 13;
        const levels = [88, 150, 205, 255];
        const keyColors = [];
        for (let k = 0; k < 64; k++) {
            keyColors.push(`rgb(${levels[(k >> 4) & 3]},${levels[(k >> 2) & 3]},${levels[k & 3]})`);
        }

        /* ---------- graphics modes: ASCII text, or RETRO (a low-resolution, textured, dithered 90s-shooter look) ---------- */
        let gfx = 'ascii'; // ASCII is always the default; the Doom look is opt-in (G) and is not remembered
        const retro = () => gfx === 'doom' && full;
        let RW = 320;
        let RH = 180;
        const rsm = document.createElement('canvas');
        const rctx = rsm.getContext('2d', { willReadFrequently: true });
        function makeTex(size, draw) {
            const c = document.createElement('canvas');
            c.width = c.height = size;
            const g = c.getContext('2d');
            draw(g, size, mulberry32(size * 17 + 5));
            const t = new THREE.CanvasTexture(c);
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.magFilter = STANDALONE ? THREE.LinearFilter : THREE.NearestFilter;
            t.minFilter = STANDALONE ? THREE.LinearMipmapLinearFilter : THREE.NearestMipmapNearestFilter;
            t.anisotropy = STANDALONE ? 8 : 1;
            return t;
        }
        const speckle = (g, size, r, base, amp, n) => {
            g.fillStyle = `rgb(${base},${base},${base})`;
            g.fillRect(0, 0, size, size);
            for (let i = 0; i < n; i++) {
                const v = Math.round(base + (r() - 0.5) * amp * 2);
                g.fillStyle = `rgb(${v},${v},${v})`;
                g.fillRect(Math.floor(r() * size), Math.floor(r() * size), 1 + Math.floor(r() * 2), 1);
            }
        };
        const groundTex = makeTex(32, (g, n, r) => speckle(g, n, r, 215, 38, 260));
        const roadTex = makeTex(32, (g, n, r) => {
            speckle(g, n, r, 225, 22, 300);
            g.fillStyle = 'rgb(170,170,170)';
            for (let i = 0; i < 4; i++) g.fillRect(Math.floor(r() * n), Math.floor(r() * n), 5 + Math.floor(r() * 8), 1);
        });
        const walkTex = makeTex(32, (g, n, r) => {
            speckle(g, n, r, 235, 12, 120);
            g.fillStyle = 'rgb(150,150,150)';
            g.fillRect(0, 0, n, 1);
            g.fillRect(0, n / 2, n, 1);
            g.fillRect(0, 0, 1, n);
            g.fillRect(n / 2, 0, 1, n);
        });
        // facades: bricks with dark window panes where the (emissive) lit windows are
        const wallTex = makeTex(128, (g, n, r) => {
            g.fillStyle = 'rgb(236,236,236)';
            g.fillRect(0, 0, n, n);
            for (let y = 0; y < n; y += 8) {
                g.fillStyle = 'rgb(196,196,196)';
                g.fillRect(0, y, n, 1);
                for (let x = (y / 8) % 2 ? 0 : 8; x < n; x += 16) g.fillRect(x, y, 1, 8);
            }
            const w = mulberry32(31);
            for (let y = 0; y < 8; y++) {
                for (let x = 0; x < 8; x++) {
                    w();
                    g.fillStyle = 'rgb(70,78,92)';
                    g.fillRect(x * 16 + 4, y * 16 + 3, 8, 10);
                    g.fillStyle = 'rgb(120,128,140)';
                    g.fillRect(x * 16 + 4, y * 16 + 3, 8, 1);
                }
            }
            for (let i = 0; i < 140; i++) {
                g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.07})`;
                g.fillRect(Math.floor(r() * n), Math.floor(r() * n), 2, 1);
            }
        });
        wallTex.repeat.set(1 / 24, 1 / 25.6);
        const gfxOrig = {
            ground: groundMat.color.getHex(),
            road: roadMat.color.getHex(),
            walk: walkMat.color.getHex(),
            roof: bldRoofMat.color.getHex(),
        };
        function applyGfx() {
            const on = retro() || STANDALONE;
            groundMat.map = on ? groundTex : null;
            roadMat.map = on ? roadTex : null;
            walkMat.map = walkMat.userData.concrete || (on ? walkTex : null);
            deckMat.map = on ? roadTex : null;
            deckWalkMat.map = deckWalkMat.userData.concrete || (on ? walkTex : null);
            deckMat.color.setHex(on ? 0x6a6d78 : gfxOrig.road);
            deckWalkMat.color.setHex(on ? 0xa8a49a : gfxOrig.walk);
            bldWallMat.map = facadeAtlas?.wall || (on ? wallTex : null);
            groundMat.color.setHex(on ? 0x7d8a62 : gfxOrig.ground);
            roadMat.color.setHex(on ? 0x6a6d78 : gfxOrig.road);
            walkMat.color.setHex(on ? 0xa8a49a : gfxOrig.walk);
            bldRoofMat.color.setHex(facadeAtlas ? 0xbcb6ae : on ? 0x8a5a48 : gfxOrig.roof);
            if (facadeAtlas) {
                // Palette swatches are sRGB; Three r128 lights the surface in linear space.
                for (const material of [groundMat, roadMat, walkMat, deckMat, deckWalkMat, bldRoofMat]) {
                    material.color.convertSRGBToLinear();
                }
            }
            if (walkMat.userData.concrete) {
                walkMat.color.setHex(0xffffff);
                deckWalkMat.color.setHex(0xffffff);
            }
            [groundMat, roadMat, walkMat, deckMat, deckWalkMat, bldWallMat, bldRoofMat].forEach((m) => (m.needsUpdate = true));
            canvas.style.imageRendering = on ? 'pixelated' : '';
            if (gfxBtn) gfxBtn.textContent = `GFX · ${gfx === 'doom' ? 'DOOM' : 'ASCII'}`;
        }
        function setGfx(g) {
            if (STANDALONE) return;
            gfx = g;
            applyGfx();
            layout();
            if (full) toast(`${tr('gfx')}: ${g === 'doom' ? 'DOOM' : 'ASCII'}`);
            render(true);
        }
        function renderRetro() {
            // plain image, no palette or dithering: the Doom feel comes from textured walls and flat sprites
            ctx.imageSmoothingEnabled = false;
            ctx.clearRect(0, 0, innerWidth, innerHeight);
            ctx.drawImage(glCanvas, 0, 0, innerWidth, innerHeight);
        }

        /* ---------- retro mode sprites: other cars and people become flat pixel-art billboards, like a 90s shooter ---------- */
        const spriteTex = new Map();
        function pxTex(key, w, h, draw) {
            let t = spriteTex.get(key);
            if (!t) {
                const c = document.createElement('canvas');
                c.width = w;
                c.height = h;
                draw(c.getContext('2d'));
                t = new THREE.CanvasTexture(c);
                t.magFilter = t.minFilter = THREE.NearestFilter;
                t.generateMipmaps = false;
                spriteTex.set(key, t);
            }
            return t;
        }
        const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
        function carTex(color, front, type = 'car') {
            const V = VEH[type] || VEH.car;
            const px = 6;
            const w = Math.max(10, Math.round(V.len * px));
            const h = Math.max(8, Math.round((V.h + 0.4) * px));
            return pxTex(`veh${type}${color}${front}`, w, h, (g) => {
                g.fillStyle = '#0b0b0e'; // wheels
                g.fillRect(1, h - 3, Math.max(3, w * 0.16), 3);
                g.fillRect(w - 1 - Math.max(3, w * 0.16), h - 3, Math.max(3, w * 0.16), 3);
                if (type === 'moto') {
                    g.fillStyle = color;
                    g.fillRect(1, h * 0.45, w - 2, h * 0.3);
                    g.fillStyle = '#d8b38c';
                    g.fillRect(w * 0.35, 1, w * 0.3, h * 0.25);
                    g.fillStyle = '#16202e';
                    g.fillRect(w * 0.3, h * 0.28, w * 0.4, h * 0.2);
                    return;
                }
                const bodyTop = type === 'car' ? h * 0.42 : type === 'pickup' ? h * 0.45 : type === 'combi' ? h * 0.15 : h * 0.1;
                g.fillStyle = type === 'cargo' || type === 'trailer' ? '#e8e8e8' : color;
                g.fillRect(1, bodyTop, w - 2, h - 3 - bodyTop);
                g.fillStyle = shade(color, 0.65);
                g.fillRect(1, h - 6, w - 2, 3);
                if (type === 'cargo' || type === 'trailer') {
                    g.fillStyle = color; // cab
                    g.fillRect(front ? 1 : w - Math.round(w * 0.2) - 1, h * 0.35, Math.round(w * 0.2), h * 0.55);
                    g.fillStyle = '#16202e';
                    g.fillRect(front ? 3 : w - Math.round(w * 0.2) + 1, h * 0.42, Math.round(w * 0.14), h * 0.18);
                    g.fillStyle = shade(color, 0.8);
                    g.fillRect(Math.round(w * 0.25), h * 0.2, Math.round(w * 0.5), 2);
                } else {
                    g.fillStyle = '#16202e'; // windows
                    const wy = type === 'car' ? 2 : bodyTop + 2;
                    const wh = type === 'car' ? h * 0.36 : Math.max(3, h * 0.28);
                    g.fillRect(Math.round(w * 0.2), wy, Math.round(w * 0.6), wh);
                    g.fillStyle = '#5d7893';
                    g.fillRect(Math.round(w * 0.2), wy, Math.round(w * 0.6), 1);
                }
                g.fillStyle = front ? '#fff2a8' : '#ff3b44';
                g.fillRect(2, h - 8, 3, 2);
                g.fillRect(w - 5, h - 8, 3, 2);
            });
        }
        function personTex(color) {
            return pxTex(`person${color}`, 10, 20, (g) => {
                g.fillStyle = '#e8c39e';
                g.fillRect(3, 0, 4, 4);
                g.fillStyle = '#2a1b12';
                g.fillRect(3, 0, 4, 1);
                g.fillStyle = color;
                g.fillRect(2, 4, 6, 8);
                g.fillRect(0, 5, 2, 6);
                g.fillRect(8, 5, 2, 6);
                g.fillStyle = '#232a3a';
                g.fillRect(2, 12, 3, 8);
                g.fillRect(5, 12, 3, 8);
            });
        }
        const sprites = new Map(); // game object -> its sprite
        function spriteOf(obj, tex, w, h) {
            let sp = sprites.get(obj);
            if (!sp) {
                sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.5 }));
                sprites.set(obj, sp);
                scene.add(sp);
            }
            if (sp.material.map !== tex) {
                sp.material.map = tex;
                sp.material.needsUpdate = true;
            }
            sp.scale.set(w, h, 1);
            return sp;
        }
        function syncSprites() {
            const on = retro();
            if (!on && !sprites.size) return;
            const live = new Set();
            const dim = 0.35 + 0.65 * daylight();
            const camFx = Math.cos(camTh);
            const camFz = -Math.sin(camTh);
            const person = (obj, mesh, shown, knocked) => {
                if (!shown || !on) {
                    mesh.visible = !!shown;
                    return;
                }
                mesh.visible = false;
                live.add(obj);
                const col = mesh.userData.riderColor;
                const h = knocked ? 0.5 : 1.9;
                const sp = spriteOf(obj, personTex(col), knocked ? 1.9 : 0.95, h);
                sp.position.set(mesh.position.x, mesh.position.y + h / 2 - 0.1, mesh.position.z);
                sp.material.color.setScalar(dim);
            };
            for (const c of traffic) {
                if (!c.active || !on) {
                    c.mesh.visible = !!c.active;
                    continue;
                }
                c.mesh.visible = false;
                live.add(c);
                const front = c.fx * camFx + c.fz * camFz < 0;
                const V = VEH[c.type];
                const sp = spriteOf(c, carTex(c.color, front, c.type), V.len, V.h + 0.4);
                sp.position.set(c.mesh.position.x, c.mesh.position.y + (V.h + 0.4) / 2 - 0.1, c.mesh.position.z);
                sp.material.color.setScalar(dim);
            }
            peds.forEach((p) => person(p, p.mesh, true, p.hit > 0));
            OFFICERS.forEach((o) => person(o, o.mesh, o.shown, false));
            walkers.forEach((w) => person(w, w.mesh, true, false));
            fares.forEach((f) => person(f, f.mesh, true, false));
            for (const [obj, sp] of sprites) {
                if (!live.has(obj)) {
                    scene.remove(sp);
                    sp.material.dispose();
                    sprites.delete(obj);
                }
            }
        }

        function layout() {
            const vw = STANDALONE ? document.body.clientWidth : innerWidth;
            const vh = STANDALONE ? document.body.clientHeight : innerHeight;
            if (vw < 50 || vh < 50) {
                cols = rows = 0;
                return;
            }
            if (STANDALONE) {
                renderer.setSize(vw, vh, false);
                camera.aspect = vw / vh;
                camera.updateProjectionMatrix();
                cols = rows = 2;
                return;
            }
            fontSize = vw >= 1000 ? 9 : 8; // small glyphs = a finer, more detailed 3D picture
            const dpr = Math.min(devicePixelRatio || 1, 2);
            canvas.width = Math.round(vw * dpr);
            canvas.height = Math.round(vh * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.font = `${fontSize}px ${FONT}`;
            ctx.textBaseline = 'top';
            cw = ctx.measureText('M').width || fontSize * 0.6;
            ch = Math.round(fontSize * 1.2);
            cols = Math.ceil(vw / cw) + 1;
            rows = Math.ceil(vh / ch);
            small.width = cols;
            small.height = rows;
            if (retro()) {
                RW = 480;
                RH = clamp(Math.round((RW * vh) / vw), 180, 420);
                rsm.width = RW;
                rsm.height = RH;
                renderer.setSize(RW, RH, false);
                camera.aspect = vw / vh;
            } else {
                renderer.setSize(cols * 2, rows * 2, false);
                camera.aspect = (cols * cw) / (rows * ch);
            }
            camera.updateProjectionMatrix();
        }

        // Only the part of the page from "The story collection" down shows the scene.
        const heading = document.querySelector('.carousel-heading');
        const reader = document.getElementById('storyReader');
        let clipOn = false;
        let full = false;

        // Round button, bottom right: shows the whole animation full screen (Esc to leave).
        const ICON_EXPAND =
            '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
        const ICON_COLLAPSE =
            '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
        const fsBtn = document.createElement('button');
        fsBtn.type = 'button';
        fsBtn.className = 'ascii-fs';
        fsBtn.hidden = true;
        fsBtn.innerHTML = ICON_EXPAND;
        fsBtn.setAttribute('aria-label', 'View the animation full screen');
        fsBtn.title = 'Full screen';
        document.body.append(fsBtn);

        /* ---------- gamepad, touch controls and the intro video ---------- */
        const pad = { active: false, steer: 0, thr: 0, brake: 0, hand: false, prev: [], index: -1 };
        const touch = { left: false, right: false, gas: false, brake: false, hand: false };
        let lastInput = 'kbd';
        let hintKey = '';
        const HINTS = {
            get kbd() {
                return tr('hintK');
            },
            get pad() {
                return tr('hintP');
            },
            touch: '',
        };
        function pollPad() {
            const list = navigator.getGamepads ? navigator.getGamepads() : [];
            let gp = null;
            for (const p of list) {
                if (p && p.connected) {
                    gp = p;
                    break;
                }
            }
            pad.active = !!gp;
            if (!gp) {
                pad.steer = pad.thr = pad.brake = 0;
                pad.hand = false;
                pad.prev = [];
                pad.index = -1;
                return;
            }
            pad.index = gp.index;
            const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v);
            const val = (i) => (gp.buttons[i] ? gp.buttons[i].value : 0);
            const on = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
            const ax = dz(gp.axes[0] || 0);
            const ay = dz(gp.axes[1] || 0);
            pad.steer = clamp(-ax + (on(14) ? 1 : 0) - (on(15) ? 1 : 0), -1, 1);
            // the stick only steers: gas is RT/RB, brake (and reverse) is LT/LB
            pad.thr = Math.max(val(7), on(5) ? 1 : 0);
            pad.brake = Math.max(val(6), on(4) ? 1 : 0);
            pad.hand = on(2); // X / Square
            const edge = (i) => on(i) && !pad.prev[i];
            let any = ax !== 0 || ay !== 0;
            for (let i = 0; i < gp.buttons.length; i++) if (on(i)) any = true;
            if (any) lastInput = 'pad';
            if (full) {
                if (edge(0)) {
                    // A / Cross: skip the intro, start, accept a request, or restart
                    if (mode === 'intro') endIntro();
                    else if (gameOver) restartGame();
                    else if (mode === 'title') startPlay();
                    else if (mode === 'play') acceptOffer();
                }
                if (edge(9) && mode === 'intro') endIntro();
                if (mode === 'play' && !gameOver) {
                    if (edge(1)) declineOffer(false); // B / Circle
                    if (edge(3)) {
                        ensureAudio();
                        setOnline(!online); // Y / Triangle
                    }
                    if (edge(9)) toggleMap(); // Start / Options
                    if (edge(12)) radioToggle(); // D-pad up: radio on/off
                    if (edge(13) || edge(15)) radioNext(); // D-pad down/right: next song
                }
                if (edge(8) && gameOver) restartGame();
            }
            for (let i = 0; i < gp.buttons.length; i++) pad.prev[i] = on(i);
        }
        function rumble(ms, strength) {
            try {
                const gp = (navigator.getGamepads ? navigator.getGamepads() : [])[pad.index];
                if (gp && gp.vibrationActuator && gp.vibrationActuator.playEffect) {
                    gp.vibrationActuator.playEffect('dual-rumble', {
                        duration: ms,
                        strongMagnitude: strength,
                        weakMagnitude: strength * 0.6,
                    });
                }
            } catch (e) {
                /* not every browser can vibrate */
            }
        }
        addEventListener('gamepadconnected', () => {
            lastInput = 'pad';
            if (full) toast('Controller connected');
        });

        // on-screen controls for phones and tablets
        const touchEl = document.createElement('div');
        touchEl.className = 'ubr-touch';
        touchEl.hidden = true;
        touchEl.innerHTML =
            '<div class="ubr-t-left"><button type="button" data-k="left" aria-label="Steer left">◀</button>' +
            '<button type="button" data-k="right" aria-label="Steer right">▶</button></div>' +
            '<div class="ubr-t-right"><button type="button" data-k="hand" class="small">HAND<br/>BRAKE</button>' +
            '<button type="button" data-k="gas" class="big">GAS</button>' +
            '<button type="button" data-k="brake">BRAKE<br/>REV</button></div>';
        document.body.append(touchEl);
        touchEl.querySelectorAll('button').forEach((b) => {
            const k = b.dataset.k;
            const set = (v) => {
                touch[k] = v;
                b.classList.toggle('down', v);
                if (v) lastInput = 'touch';
            };
            b.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                try {
                    b.setPointerCapture(e.pointerId);
                } catch (err) {
                    /* ignore */
                }
                ensureAudio();
                set(true);
            });
            ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => b.addEventListener(ev, () => set(false)));
            b.addEventListener('contextmenu', (e) => e.preventDefault());
        });

        // the UBR Action video plays first when the scene is expanded (once per visit); SPACE, a tap or A skips it
        const INTRO_ID = 'fxvuvvIFAzw';
        const introEl = document.createElement('div');
        introEl.className = 'ubr-intro';
        introEl.hidden = true;
        introEl.innerHTML =
            '<div class="ubr-intro-frame"><video class="ubr-intro-video" playsinline preload="auto"></video><canvas class="ubr-intro-ascii"></canvas>' +
            '<iframe title="UBR Action" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>' +
            '<p class="ubr-intro-msg" hidden></p>' +
            '<button type="button" class="ubr-skip"><span class="k">SKIP · SPACE</span><span class="t">TAP TO SKIP ▸</span></button>';
        document.body.append(introEl);
        const introFrame = introEl.querySelector('iframe');
        const introMsg = introEl.querySelector('.ubr-intro-msg');
        const introVideo = introEl.querySelector('video');
        const introCv = introEl.querySelector('.ubr-intro-ascii');
        const ictx = introCv.getContext('2d');
        const iSmall = document.createElement('canvas');
        const isctx = iSmall.getContext('2d', { willReadFrequently: true });
        let introMode = ''; // 'ascii' (the video, drawn as live text) | 'youtube' (fallback player)
        let introRaf = 0;
        let introTimer = 0;
        // The intro video is converted to coloured text frame by frame, with the same look as the 3D scene.
        function drawIntroAscii() {
            if (introMode !== 'ascii') return;
            introRaf = requestAnimationFrame(drawIntroAscii);
            const w = introCv.clientWidth;
            const h = introCv.clientHeight;
            if (w < 60 || h < 40 || introVideo.readyState < 2) return;
            const dpr = Math.min(devicePixelRatio || 1, 2);
            if (introCv.width !== Math.round(w * dpr) || introCv.height !== Math.round(h * dpr)) {
                introCv.width = Math.round(w * dpr);
                introCv.height = Math.round(h * dpr);
            }
            const fs = w >= 900 ? 9 : w >= 520 ? 7 : 6;
            const chh = Math.round(fs * 1.2);
            ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ictx.font = `${fs}px ${FONT}`;
            ictx.textBaseline = 'top';
            const cwi = ictx.measureText('M').width || fs * 0.6;
            const cols = Math.max(20, Math.floor(w / cwi));
            const rows = Math.max(10, Math.floor(h / chh));
            iSmall.width = cols;
            iSmall.height = rows;
            isctx.drawImage(introVideo, 0, 0, cols, rows);
            const data = isctx.getImageData(0, 0, cols, rows).data;
            ictx.fillStyle = '#02060c';
            ictx.fillRect(0, 0, w, h);
            for (let y = 0; y < rows; y++) {
                const buckets = new Map();
                for (let x = 0; x < cols; x++) {
                    const i = (y * cols + x) * 4;
                    const r = data[i];
                    const g = data[i + 1];
                    const b = data[i + 2];
                    const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
                    if (L < 0.05) continue;
                    const c = RAMP[Math.min(9, Math.floor(Math.pow(L, 0.72) * 10))];
                    if (c === ' ') continue;
                    const mx = Math.max(r, g, b) || 1;
                    const sc = 255 / mx;
                    const q = (v) => {
                        const n = v * sc;
                        return n < 110 ? 0 : n < 170 ? 1 : n < 225 ? 2 : 3;
                    };
                    const key = (q(r) << 4) | (q(g) << 2) | q(b);
                    let arr = buckets.get(key);
                    if (!arr) {
                        arr = new Array(cols).fill(' ');
                        buckets.set(key, arr);
                    }
                    arr[x] = c;
                }
                buckets.forEach((arr, key) => {
                    ictx.fillStyle = keyColors[key];
                    ictx.fillText(arr.join('').trimEnd(), 0, y * chh);
                });
            }
        }
        function playIntroYoutube() {
            if (STANDALONE) { endIntro(); return; }
            introMode = 'youtube';
            introEl.classList.add('yt');
            cancelAnimationFrame(introRaf);
            introVideo.pause();
            introFrame.src = `https://www.youtube-nocookie.com/embed/${INTRO_ID}?autoplay=1&controls=0&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&disablekb=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
            clearTimeout(introTimer);
            introTimer = setTimeout(() => {
                introMsg.hidden = false;
                introMsg.textContent = tr('skipMsg');
            }, 7000);
        }
        introVideo.addEventListener('ended', () => {
            if (introMode === 'ascii') endIntro();
        });
        introVideo.addEventListener('error', () => {
            if (introMode === 'ascii') playIntroYoutube();
        });
        const introSeen = () => {
            try {
                return sessionStorage.getItem('ubrIntroSeen') === '1';
            } catch (e) {
                return false;
            }
        };
        function showIntro() {
            introEl.hidden = false;
            introEl.classList.remove('yt');
            introMsg.hidden = true;
            introMode = 'ascii';
            introVideo.src = 'assets/intro/ubr-intro.mp4';
            introVideo.currentTime = 0;
            introVideo.muted = false;
            const start = () => {
                cancelAnimationFrame(introRaf);
                introRaf = requestAnimationFrame(drawIntroAscii);
            };
            const p = introVideo.play();
            if (p && p.then) {
                p.then(start).catch(() => {
                    // the browser refused sound: play it silent rather than not at all
                    introVideo.muted = true;
                    introVideo.play().then(start).catch(playIntroYoutube);
                });
            } else start();
        }
        function hideIntro() {
            clearTimeout(introTimer);
            cancelAnimationFrame(introRaf);
            introMode = '';
            introEl.hidden = true;
            introVideo.pause();
            introVideo.removeAttribute('src');
            introVideo.load();
            introFrame.src = 'about:blank';
        }
        function endIntro() {
            if (mode !== 'intro') return;
            try {
                sessionStorage.setItem('ubrIntroSeen', '1');
            } catch (e) {
                /* private mode: the intro will simply play again next time */
            }
            hideIntro();
            beginGame(); // the intro ran after SPACE: the shift starts right where it left off
        }
        introEl.addEventListener('pointerdown', () => endIntro());
        introFrame.addEventListener('load', () => {
            const listen = () => {
                try {
                    const w = introFrame.contentWindow;
                    w.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
                    w.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }), '*');
                } catch (e) {
                    /* the frame is not ready yet */
                }
            };
            listen();
            setTimeout(listen, 800);
            setTimeout(listen, 2200);
        });
        addEventListener('message', (e) => {
            if (mode !== 'intro' || introMode !== 'youtube' || e.source !== introFrame.contentWindow) return;
            let d = e.data;
            if (typeof d === 'string') {
                try {
                    d = JSON.parse(d);
                } catch (err) {
                    return;
                }
            }
            if (!d) return;
            const playing = (d.event === 'onStateChange' && d.info === 1) || (d.event === 'infoDelivery' && d.info && d.info.playerState === 1);
            if (playing) {
                clearTimeout(introTimer); // it started: no need for the "does not start" hint
                introMsg.hidden = true;
            }
            if ((d.event === 'onStateChange' && d.info === 0) || (d.event === 'infoDelivery' && d.info && d.info.playerState === 0)) {
                endIntro();
            } else if (d.event === 'onError') {
                introMsg.hidden = false;
                introMsg.textContent = 'This video cannot be played here. Skip to continue.';
            }
        });

        function startPlay() {
            if (mode !== 'title') return;
            ensureAudio();
            if (STANDALONE && !radioOn) radioToggle();
            mode = 'intro'; // SPACE plays the intro video first (SPACE / Enter / A / a tap skips it)
            titleEl.hidden = true;
            showIntro();
        }
        driverView = window.createUbrDriver?.({
            THREE, scene, camera, hud, car, carGroup, models, career, saveCareer, gameLang, insideBuilding,
            renderedFloor: (x,z,height) => renderedFloor(x,z,height-terrainY(x,z)-.18,true),
            getShift: () => ({ mode, gameOver, mapOpen, hour: tod }), toast,
            casino: SPOTS.find(s => s.name.startsWith('Winland')),
            vendors: () => Array.from(chunks.values(), chunk => chunk.userData.vendor).filter(Boolean),
        });
        function beginGame() {
            mode = 'play';
            {
                // start on the asphalt, facing along the street (the landmark's parking spot can face a wall)
                const back = snapRoad(car.x, car.z, 60, 6);
                if (back) {
                    car.x = back.px;
                    car.z = back.pz;
                    const q = roadQuery(car.x, car.z);
                    if (q.edge >= 0) {
                        let th = Math.atan2(-q.tz, q.tx);
                        if (eone[q.edge] !== 0) th = Math.atan2(-q.tz * eone[q.edge], q.tx * eone[q.edge]); // one-way: face the allowed direction
                        else if (Math.cos(angDiff(th, car.th)) < 0) th += Math.PI;
                        car.th = th;
                        if (window.UBR_LOS_ARCOS) {
                            const lane = clamp(edgeWidth(q.edge) * 0.25, 1.3, 3);
                            car.x += Math.sin(th) * lane;
                            car.z += Math.cos(th) * lane;
                        }
                    }
                    camTh = car.th;
                    car.v = 0;
                }
            }
            restartGame(); // fresh shift: earnings, strikes and rating reset; the day starts at 06:30
            titleEl.hidden = true;
            hud.hidden = false;
            touchEl.hidden = !isTouch();
            gps = [];
            gpsT = 0;
            surgeT = 25;
            refreshSurge();
            ensureAudio();
            elSnd.textContent = sound ? tr('sndOn') : tr('sndOff');
            toast(lastInput === 'touch' ? tr('startT') : lastInput === 'pad' ? tr('startP') : tr('startK'));
        }
        function setFull(on) {
            if (full === on) return;
            full = on;
            document.documentElement.classList.toggle('ascii-full', on);
            applyGfx();
            layout();
            fsBtn.innerHTML = on ? ICON_COLLAPSE : ICON_EXPAND;
            fsBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'View the animation full screen');
            fsBtn.title = on ? 'Exit full screen' : 'Full screen';
            fsBtn.blur();
            Object.keys(keys).forEach((k) => delete keys[k]);
            document.documentElement.classList.toggle('ascii-touch', on && isTouch());
            if (on) {
                applyLang();
                if (canPlay() && !radioOn) radioToggle(); // expanding the scene: the site goes quiet and the car radio takes over
                if (!canPlay()) mode = 'demo';
                else mode = 'title';
                titleEl.hidden = mode !== 'title';
            } else {
                hideIntro();
                if (radioOn) radioToggle(); // leaving the game turns the car radio off
                touchEl.hidden = true;
                Object.keys(touch).forEach((k) => (touch[k] = false));
                if (mode === 'play') resetFares();
                gameOver = false;
                elOver.hidden = true;
                warn.t = 0;
                traffic.forEach((c) => {
                    c.active = false;
                    c.mesh.visible = false;
                });
                mode = 'demo';
                titleEl.hidden = true;
                hud.hidden = true;
            }
            try {
                if (on && !document.fullscreenElement && navigator.userActivation?.isActive !== false && document.documentElement.requestFullscreen) {
                    document.documentElement.requestFullscreen().catch(() => {});
                } else if (!on && document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                }
            } catch (e) {
                /* the page-level overlay still works without the Fullscreen API */
            }
            updateClip();
            if (reduced.matches) render(true);
        }
        function setWindowed(windowed) {
            const html = document.documentElement;
            html.classList.toggle('ubr-windowed', windowed);
            const labels = { es: ['Pantalla normal','Pantalla completa'], en: ['Windowed view','Full screen'], ja: ['通常表示','全画面表示'] };
            const label = (labels[gameLang()] || labels.en)[windowed ? 1 : 0];
            fsBtn.title = label;
            fsBtn.setAttribute('aria-label', label);
            fsBtn.innerHTML = windowed ? ICON_EXPAND : ICON_COLLAPSE;
            layout();
        }
        async function toggleWindow() {
            const windowed = !document.documentElement.classList.contains('ubr-windowed');
            setWindowed(windowed);
            try {
                if (windowed && document.fullscreenElement) await document.exitFullscreen();
                else if (!windowed && !document.fullscreenElement) await document.documentElement.requestFullscreen?.();
            } catch { /* The in-page size toggle also works in an embedded browser. */ }
        }
        for (const type of ['keydown','keyup']) fsBtn.addEventListener(type, e => {
            if (e.key === ' ' || e.key === 'Enter') e.stopPropagation();
        });
        fsBtn.addEventListener('click', e => {
            if (e.detail) fsBtn.blur();
            if (STANDALONE) toggleWindow();
            else setFull(!full);
        });
        const GAME_KEYS = [
            'Space',
            'ArrowUp',
            'ArrowDown',
            'ArrowLeft',
            'ArrowRight',
            'KeyW',
            'KeyA',
            'KeyS',
            'KeyD',
            'Enter',
            'KeyX',
            'Backspace',
            'KeyO',
            'KeyM',
            'KeyR',
            'KeyT',
            'KeyN',
            'KeyG',
            'BracketLeft',
            'BracketRight',
            'Equal',
            'Minus',
            'NumpadAdd',
            'NumpadSubtract',
        ];
        addEventListener('keydown', (e) => {
            if (!full) return;
            if (driverView?.menuOpen) return;
            if (e.key === 'Escape') {
                if (STANDALONE) {
                    setWindowed(true);
                    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                } else setFull(false);
                return;
            }
            if (GAME_KEYS.includes(e.code)) e.preventDefault();
            keys[e.code] = true;
            if (e.repeat) return;
            lastInput = 'kbd';
            if (mode === 'intro') {
                if (e.code === 'Space' || e.code === 'Enter') endIntro();
                return;
            }
            if (e.code === 'BracketLeft') paxFlip(-1);
            else if (e.code === 'BracketRight') paxFlip(1);
            else if (e.code === 'KeyG') setGfx(gfx === 'doom' ? 'ascii' : 'doom');
            else if (gameOver && (e.code === 'KeyR' || e.code === 'Enter')) restartGame();
            else if (e.code === 'Space') startPlay();
            else if (mode === 'play' && !gameOver) {
                if (e.code === 'KeyO') {
                    ensureAudio();
                    setOnline(!online);
                } else if (e.code === 'KeyM') toggleMap();
                else if (e.code === 'KeyV') driverView?.changeCamera();
                else if (e.code === 'KeyF') driverView?.changeSeat();
                else if (e.code === 'KeyE') driverView?.interact();
                else if (mapOpen && (e.code === 'Equal' || e.code === 'NumpadAdd')) zoomMap(1.4);
                else if (mapOpen && (e.code === 'Minus' || e.code === 'NumpadSubtract')) zoomMap(1 / 1.4);
                else if (e.code === 'KeyT') radioToggle();
                else if (e.code === 'KeyN') radioNext();
                else if (e.code === 'Enter') acceptOffer();
                else if (e.code === 'KeyX' || e.code === 'Backspace') declineOffer(false);
            }
        });
        addEventListener('keyup', (e) => {
            if (!full) return;
            if (GAME_KEYS.includes(e.code)) e.preventDefault();
            keys[e.code] = false;
        });
        addEventListener('blur', () => Object.keys(keys).forEach((k) => delete keys[k]));
        document.addEventListener('fullscreenchange', () => {
            if (!document.fullscreenElement && full) {
                if (STANDALONE) setWindowed(true);
                else setFull(false);
            }
        });

        function updateClip() {
            let top = Infinity;
            if (heading && heading.offsetParent !== null) top = heading.getBoundingClientRect().top;
            else if (reader && !reader.hidden) top = reader.getBoundingClientRect().top;
            clipOn = full || top < innerHeight - 4;
            canvas.style.visibility = clipOn ? 'visible' : 'hidden';
            canvas.style.clipPath = clipOn && !full ? `inset(${Math.max(0, Math.round(top))}px 0 0 0)` : '';
            fsBtn.hidden = !clipOn || !MAP.ready;
        }
        canvas.style.visibility = 'hidden';

        let lastHudMs = -Infinity;
        function render(force) {
            if (!MAP.ready) return;
            if (STANDALONE) {
                updateScene();
                const now = performance.now();
                // The dashboard includes two canvases. Refresh it at 15 Hz independently of driving.
                if (mode === 'play' && (force || now - lastHudMs >= 1000 / 15)) {
                    updateHud();
                    lastHudMs = now;
                }
                renderer.render(scene, camera);
                return;
            }
            updateClip();
            if (!clipOn && !force) return; // nothing of the scene is on screen: skip the work
            if (cols < 2 || rows < 2 || !glCanvas.width || !glCanvas.height) {
                layout(); // the page may have been laid out at 0 px (hidden pane); try again
                if (cols < 2 || rows < 2) return;
            }
            updateScene();
            if (mode === 'play') updateHud();
            renderer.render(scene, camera);
            if (retro()) {
                renderRetro();
                return;
            }
            sctx.clearRect(0, 0, cols, rows);
            sctx.drawImage(glCanvas, 0, 0, cols, rows);
            const data = sctx.getImageData(0, 0, cols, rows).data;
            ctx.clearRect(0, 0, innerWidth, innerHeight);
            ctx.font = `${fontSize}px ${FONT}`;
            ctx.textBaseline = 'top';
            for (let y = 0; y < rows; y++) {
                const buckets = new Map();
                for (let x = 0; x < cols; x++) {
                    const i = (y * cols + x) * 4;
                    const r = data[i];
                    const g = data[i + 1];
                    const b = data[i + 2];
                    let L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
                    if (L < 0.12) continue;
                    L = Math.min(1, (L - 0.05) * 1.25);
                    const c = RAMP[Math.min(9, Math.floor(Math.pow(L, 0.95) * 10))];
                    if (c === ' ') continue;
                    const mx = Math.max(r, g, b) || 1;
                    const s = 255 / mx;
                    const q = (v) => {
                        const n = v * s;
                        return n < 110 ? 0 : n < 170 ? 1 : n < 225 ? 2 : 3;
                    };
                    const key = (q(r) << 4) | (q(g) << 2) | q(b);
                    let arr = buckets.get(key);
                    if (!arr) {
                        arr = new Array(cols).fill(' ');
                        buckets.set(key, arr);
                    }
                    arr[x] = c;
                }
                buckets.forEach((arr, key) => {
                    ctx.fillStyle = keyColors[key];
                    ctx.fillText(arr.join('').trimEnd(), 0, y * ch);
                });
            }
        }

        /* ---------- loop ---------- */
        let raf = 0;
        let last = 0;
        const frameMs = () => (STANDALONE ? 1000 / 60 : mode === 'play' ? 1000 / 24 : innerWidth < 700 ? 1000 / 10 : 1000 / 15);
        function frame(now) {
            raf = requestAnimationFrame(frame);
            if (now - last < frameMs()) return;
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            update(dt);
            render();
        }
        function start() {
            if (raf || document.hidden || reduced.matches) return;
            last = performance.now();
            raf = requestAnimationFrame(frame);
        }
        function stop() {
            cancelAnimationFrame(raf);
            raf = 0;
        }
        function sync() {
            stop();
            if (reduced.matches) {
                for (let i = 0; i < 100; i++) update(0.1);
                render(true);
            } else {
                start();
            }
        }

        let resizeTimer = 0;
        layout();
        // the map (about 1.5 MB compressed) is only fetched here, when the scene first shows
        radioBtn = $('.ubr-radiobtn');
        rplayBtn = $('.ubr-rplay');
        $('.ubr-rprev').addEventListener('click', radioPrev);
        rplayBtn.addEventListener('click', radioToggle);
        $('.ubr-rnext').addEventListener('click', radioNext);
        $('.ubr-rvol').addEventListener('input', (e) => {
            radioVol = e.target.value / 100;
            radioDuck();
            e.target.blur(); // keep the keyboard for driving
        });
        gfxBtn = $('.ubr-gfxbtn');
        $('.ubr-3dbtn').addEventListener('click', () => {
            if (THREE_URL) window.open(THREE_URL, '_blank', 'noopener');
            else toast(tr('threeSoon'));
        });
        gfxBtn.addEventListener('click', () => setGfx(gfx === 'doom' ? 'ascii' : 'doom'));
        radioBtn.addEventListener('click', () => (radioOn ? radioNext() : radioToggle()));
        function applyLang() {
            const set = (sel, v, root) => {
                const el = (root || hud).querySelector(sel);
                if (el) el.innerHTML = v;
            };
            set('.ubr-score span', tr('earn'));
            set('[data-k="gas"]', tr('touchGas'), touchEl);
            set('[data-k="brake"]', tr('touchBrake'), touchEl);
            set('[data-k="hand"]', tr('touchHand'), touchEl);
            touchEl.querySelector('[data-k="left"]').setAttribute('aria-label', tr('touchLeft'));
            touchEl.querySelector('[data-k="right"]').setAttribute('aria-label', tr('touchRight'));
            set('.ubr-world-help', tr('mapHelp'));
            const imageryCredit = window.applyQroSurfaces ? ' · ' + tr('satelliteCredit') : '';
            set('.ubr-world-credit', tr('mapCredit') + imageryCredit);
            set('.ubr-mapbtn', `${tr('map')} <kbd>M</kbd>`);
            set('.ubr-decline', `${tr('decline')} <kbd>X</kbd>`);
            set('.ubr-accept', `${tr('accept')} <kbd>Enter</kbd>`);
            if (window.ubrActions) {
                for (const [selector,id,key] of [['.ubr-mapbtn','map','M'],['.ubr-accept','accept','Enter'],['.ubr-decline','decline','X']]) {
                    window.ubrActions.button($(selector),id,tr(id),key);
                }
                for (const id of ['gas','brake']) {
                    window.ubrActions.button($('.ubr-pedal.'+id),id,tr(id==='gas' ? 'touchGas' : 'touchBrake').replace(/<[^>]+>/g,' '),id==='gas' ? 'W' : 'S');
                }
                for (const el of touchEl.querySelectorAll('[data-k]')) {
                    const id=el.dataset.k;
                    const name=tr('touch'+id[0].toUpperCase()+id.slice(1)).replace(/<[^>]+>/g,' ');
                    window.ubrActions.button(el,id,name);
                }
            }
            set('.ubr-cam-title', tr('camHead'));
            set('.ubr-press .k', tr('press'), titleEl);
            set('.ubr-press .t', tr('tap'), titleEl);
            set('.ubr-keys', tr('keys').replace('</small>', imageryCredit + '</small>'), titleEl);
            set('.ubr-skip .k', tr('skipK'), introEl);
            set('.ubr-skip .t', tr('skipT'), introEl);
            elSnd.textContent = sound ? tr('sndOn') : tr('sndOff');
            hintKey = '';
            radioLabel();
            applyGfx();
        }
        applyLang();
        addEventListener('storage', applyLang);
        document.addEventListener('click', (e) => {
            if (e.target.closest && e.target.closest('.lang-switch, [data-lang], .site-lang')) setTimeout(applyLang, 300);
        });
        loadMapData()
            .then(async () => {
                await playerModelReady;
                placeSpots();
                const S0 = startingSpot;
                const [t0x, t0z] = bTileOfChunk(Math.floor(S0.parkX / CH), Math.floor(S0.parkZ / CH));
                for (let tries = 0; tries < 80; tries++) {
                    let ok = true;
                    for (let ax = -1; ax <= 1; ax++) for (let az = -1; az <= 1; az++) ok = bTileReady(t0x + ax, t0z + az) && ok;
                    if (ok) break;
                    await new Promise((r) => setTimeout(r, 100));
                }
                initWorld();
                sync();
                if (STANDALONE) {
                    const boot = document.getElementById('boot');
                    if (boot) boot.remove();
                    setFull(true);
                    setWindowed(false);
                    if (window.UBR_LOS_ARCOS) beginGame();
                    render(true);
                }
            })
            .catch((err) => {
                canvas.remove();
                const boot = document.getElementById('boot');
                if (boot) boot.textContent = 'Could not load the map: ' + err;
            });
        addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                layout();
                render(reduced.matches);
            }, 120);
        });
        addEventListener('scroll', updateClip, { passive: true });
        document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
        reduced.addEventListener('change', sync);
    }
})();
