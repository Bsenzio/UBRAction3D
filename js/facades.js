// Local facade atlas. Each padded 512 px bay covers a two-storey elevation.
window.createQroFacades = function (THREE, material, roofMaterial) {
    const loader = new THREE.TextureLoader();
    const wall = loader.load('./assets/map/qro-elevations.webp');
    const properties = loader.load('./assets/map/qro-elevations-material.webp');
    wall.encoding = THREE.sRGBEncoding;
    wall.anisotropy = properties.anisotropy = 8;
    material.map = wall;
    material.emissiveMap = properties;
    material.roughnessMap = properties;
    material.emissive.setHex(0xffbb77);
    material.roughness = 1;
    material.bumpMap = properties;
    material.onBeforeCompile = shader => {
        shader.vertexShader = 'attribute float facadeStyle; varying float bay;\n' +
            shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n bay = facadeStyle;');
        shader.fragmentShader = 'varying float bay;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
            float style = bay == 4.0 && vUv.y >= 6.4 ? 0.0 : bay;
            vec2 tile = vec2(mod(style, 4.0), 1.0 - floor(style / 4.0));
            vec2 local = (4.0 + 504.0 * fract(vUv / vec2(8.0, 6.4))) / 512.0;
            vec2 bayUV = (tile + local) / vec2(4.0, 2.0);
            diffuseColor *= mapTexelToLinear(texture2D(map, bayUV));
        `).replace('#include <roughnessmap_fragment>',
            'float roughnessFactor = roughness * texture2D(roughnessMap,bayUV).g;')
          .replace('#include <normal_fragment_maps>',
            'float relief=0.018*texture2D(bumpMap,bayUV).r; normal=perturbNormalArb(-vViewPosition, normal,vec2(dFdx(relief),dFdy(relief)),faceDirection);')
          .replace('#include <emissivemap_fragment>',
            'totalEmissiveRadiance *= texture2D(emissiveMap,bayUV).b;');
    };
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
    const plaster = loader.load('./assets/map/wall-plaster-04.webp');
    plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping;
    plaster.encoding = THREE.sRGBEncoding;
    const finishes = new Map();
    function cladLandmark(group, style) {
        group.traverse(node => {
            if (!node.isMesh || Array.isArray(node.material) || node.material.map) return;
            const geometry = node.geometry, p = geometry.parameters || {};
            if (p.width >= 3 && p.height >= 2.6 && p.depth >= 1) {
                // Box UVs run from zero to one, independent of the dimensions of the building.
                const uv = geometry.attributes.uv, normal = geometry.attributes.normal;
                for (let i = 0; i < uv.count; i++) {
                    const side = Math.abs(normal.getX(i)) > .5;
                    uv.setXY(i, uv.getX(i) * (side ? p.depth : p.width), uv.getY(i) * p.height);
                }
                geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(uv.count*3).fill(1), 3));
                geometry.setAttribute('facadeStyle', new THREE.Uint8BufferAttribute(new Uint8Array(uv.count).fill(style), 1));
                node.material = [material, material, roofMaterial, roofMaterial, material, material];
            } else if (p.height >= 1.5 || p.width > 3 || p.radius > 1.5) {
                if (!finishes.has(node.material)) {
                    const finish = node.material.clone();
                    finish.map = plaster;
                    finishes.set(node.material, finish);
                }
                node.material = finishes.get(node.material);
            }
        });
    }
    return { wall, roof: roofMap, cladLandmark };
};

window.createQroLighting = function (THREE, renderer, scene, sun) {
    scene.userData.prepareReflections = panorama => {
        const env = panorama.clone();
        env.encoding = THREE.sRGBEncoding;
        env.mapping = THREE.EquirectangularReflectionMapping;
        env.needsUpdate = true;
        const filter = new THREE.PMREMGenerator(renderer);
        scene.userData.cabinReflection = filter.fromEquirectangular(env).texture;
        filter.dispose();
        env.dispose();
    };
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
