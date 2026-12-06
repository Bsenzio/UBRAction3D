// Repeating two-storey bays share one colour atlas and one night-light mask.
window.createQroFacades = function (THREE, material, roofMaterial) {
    const size = 128;
    const makeCanvas = () => Object.assign(document.createElement('canvas'), { width: size * 8, height: size });
    const paint = makeCanvas();
    const lights = makeCanvas();
    const g = paint.getContext('2d');
    const night = lights.getContext('2d');
    night.fillRect(0, 0, lights.width, size);
    function pane(x, y, w, h, lit) {
        g.fillStyle = '#ded6bf';
        g.fillRect(x - 2, y - 2, w + 4, h + 5);
        g.fillStyle = '#556674';
        g.fillRect(x, y, w, h);
        g.fillStyle = '#9fb1b4';
        g.fillRect(x, y, w, 3);
        if (lit) {
            night.fillStyle = '#e6af72';
            night.fillRect(x, y + 3, w, h - 3);
        }
        g.fillStyle = '#323b43';
        g.fillRect(x + Math.floor(w / 2), y, 2, h);
    }
    for (let style = 0; style < 5; style++) {
        g.save();
        night.save();
        g.translate(style * size, 0);
        night.translate(style * size, 0);
        g.fillStyle = ['#eee1bd', '#edc9a4', '#a4b7ba', '#c1c1b7', '#dfc19c'][style];
        g.fillRect(0, 0, size, size);
        for (let y = 0; y < size; y += 64) {
            if (style === 4) {
                pane(4, y + 16, 79, 44, true);
                pane(91, y + 16, 33, 47, false);
                g.fillStyle = '#8a452d';
                g.fillRect(0, y + 5, size, 10);
                for (let x = 0; x < size; x += 16) {
                    g.fillStyle = '#e7d5b5';
                    g.fillRect(x, y + 5, 6, 10);
                }
            } else if (style === 3) {
                g.fillStyle = '#87928b';
                for (let x = 0; x < size; x += 5) g.fillRect(x, y, 1, 64);
                pane(12, y + 9, 103, 13, false);
            } else if (style === 2) {
                for (let x = 0; x < size; x += 32) pane(x + 2, y + 3, 28, 54, (x + y) % 96 === 0);
            } else {
                g.fillStyle = '#bfae99';
                g.fillRect(0, y + 60, size, 4);
                for (let x = 12; x < size; x += 64) {
                    if (style === 1) {
                        g.fillStyle = '#a46f50';
                        g.beginPath();
                        g.arc(x + 20, y + 26, 21, Math.PI, 2 * Math.PI);
                        g.fill();
                        g.fillRect(x - 1, y + 25, 42, 32);
                    }
                    pane(x + 4, y + 21, 32, 31, (x === 12) === (y === 0));
                }
            }
        }
        g.restore();
        night.restore();
    }
    material.map = new THREE.CanvasTexture(paint);
    const plaster = new Image();
    plaster.onload = () => {
        // Multiply scan detail into the plaster while preserving window glass and trim.
        const scan = document.createElement('canvas');
        scan.width = scan.height = size;
        const ctx = scan.getContext('2d');
        ctx.drawImage(plaster, 0, 0, size, size);
        const pixels = ctx.getImageData(0, 0, size, size).data;
        const atlas = g.getImageData(0, 0, paint.width, size);
        const palette = [[238,225,189], [237,201,164], [164,183,186], [193,193,183], [223,193,156]];
        let mean = 0;
        for (let i = 0; i < pixels.length; i += 4) mean += pixels[i];
        mean /= size * size;
        for (let y = 0; y < size; y++) for (let x = 0; x < size * palette.length; x++) {
            const i = (y * paint.width + x) * 4, base = palette[Math.floor(x / size)];
            if (atlas.data[i] !== base[0] || atlas.data[i + 1] !== base[1]) continue;
            const detail = pixels[(y * size + x % size) * 4] - mean;
            for (let c = 0; c < 3; c++) atlas.data[i + c] += detail * 1.2;
        }
        g.putImageData(atlas, 0, 0);
        material.map.needsUpdate = true;
    };
    plaster.src = './assets/map/wall-plaster-04.webp';
    material.emissiveMap = new THREE.CanvasTexture(lights);
    // The tile number is constant over each triangle. Repeat in metres inside the selected bay.
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = 'attribute float facadeStyle; varying float vFacadeStyle;\n' +
            shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vFacadeStyle = facadeStyle;');
        shader.fragmentShader = 'varying float vFacadeStyle;\n' + shader.fragmentShader;
        const style = '(vFacadeStyle == 4.0 && vUv.y >= 3.2 ? 0.0 : vFacadeStyle)';
        const uv = 'vec2((' + style + ' + clamp(fract(vUv.x / 8.0), 0.008, 0.992)) / 8.0, fract(vUv.y / 6.4))';
        for (const part of ['map_fragment', 'emissivemap_fragment']) {
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <' + part + '>', THREE.ShaderChunk[part].replace(/\bvUv\b/g, uv),
            );
        }
    };
    const loader = new THREE.TextureLoader();
    const roofMap = loader.load('assets/map/walk-concrete.webp');
    const tiles = loader.load('assets/map/clay-roof-02.webp');
    for (const map of [roofMap, tiles]) {
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.anisotropy = 4;
    }
    // The roof buffers carry world-space positions even on distant buildings.
    // Project materials in metres so adjoining triangles and city chunks meet.
    roofMaterial.onBeforeCompile = shader => {
        shader.uniforms.clayTiles = { value: tiles };
        shader.vertexShader = 'varying vec3 roofPosition;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\n roofPosition = position;');
        shader.fragmentShader = 'varying vec3 roofPosition; uniform sampler2D clayTiles;\n' + shader.fragmentShader.replace(
            '#include <map_fragment>', `vec3 face = normalize(cross(dFdx(roofPosition), dFdy(roofPosition)));
            if (abs(face.y) < 0.99 && abs(face.y) > 0.2) {
                vec2 slope = normalize(face.xz) * sign(face.y);
                vec2 uv = vec2(dot(roofPosition.xz, vec2(slope.y, -slope.x)), dot(roofPosition.xz, slope));
                diffuseColor.rgb *= mapTexelToLinear(texture2D(clayTiles, uv / 3.0)).rgb;
            } else {
                diffuseColor.rgb *= mapTexelToLinear(texture2D(map, roofPosition.xz / 2.0)).rgb;
            }`);
    };
    return { wall: material.map, roof: roofMap };
};

window.createQroLighting = function (THREE, renderer, scene, sun) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.77;
    if (!matchMedia('(pointer: coarse)').matches) {
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 275 });
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.normalBias = 0.08;
    }
    scene.add(sun.target);
    return (car, angle) => {
        const x = Math.round(car.x), z = Math.round(car.z);
        sun.target.position.set(x, car.y, z);
        const daylightSide = Math.sin(angle) >= 0 ? 1 : -1;
        sun.position.set(x + daylightSide * 115 * Math.cos(angle), car.y + 145 * Math.abs(Math.sin(angle)), z - daylightSide * 45);
    };
};
