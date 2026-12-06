// Sentinel-2 pixels locate the terrain colour. Lane geometry remains independent of the 10 m imagery.
window.applyQroSurfaces = function (THREE, renderer, ground, road, deck) {
    const small = matchMedia('(pointer: coarse)').matches || renderer.capabilities.maxTextureSize < 4000;
    const url = 'assets/map/qro-s2-20240304' + (small ? '-small' : '') + '.webp';
    const loader = new THREE.TextureLoader();
    Promise.all([loader.loadAsync(url), loader.loadAsync('assets/map/asphalt-04-grain.webp')]).then(([atlas, paving]) => {
        atlas.flipY = false;
        atlas.minFilter = THREE.LinearFilter;
        atlas.generateMipmaps = false;
        paving.wrapS = paving.wrapT = THREE.RepeatWrapping;
        paving.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        for (const material of [ground, road, deck]) {
            const isGround = material === ground;
            material.customProgramCacheKey = () => isGround ? 'qro-ground-s2' : 'qro-road-s2';
            material.onBeforeCompile = (shader) => {
                shader.uniforms.qroSatellite = { value: atlas };
                if (!isGround) shader.uniforms.qroPaving = { value: paving };
                shader.vertexShader = 'varying vec2 vQroMetres;\n' + shader.vertexShader.replace(
                    '#include <begin_vertex>', '#include <begin_vertex>\n vQroMetres = position.xz;',
                );
                shader.fragmentShader = 'uniform sampler2D qroSatellite; varying vec2 vQroMetres;\n' +
                    (isGround ? '' : 'uniform sampler2D qroPaving;\n') + shader.fragmentShader;
                const surface = isGround
                    ? 'diffuseColor.rgb = pow(max(satellite, vec3(0.025)), vec3(2.2)) * (0.76 + 0.26 * grain);'
                    : `float brightness = dot(satellite, vec3(0.299, 0.587, 0.114));
                       vec3 asphalt = mix(vec3(0.067, 0.066, 0.065), vec3(0.22, 0.20, 0.18), smoothstep(0.15, 0.65, brightness));
                       float aggregate = texture2D(qroPaving, vQroMetres * 0.25).r;
                       diffuseColor.rgb = asphalt * clamp(1.0 + 2.8 * (aggregate - 0.51), 0.22, 1.8);`;
                shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
                    vec2 coords = (vQroMetres - vec2(-13500.0, -20500.0)) / vec2(40000.0, 32000.0);
                    if (all(greaterThanEqual(coords, vec2(0.0))) && all(lessThanEqual(coords, vec2(1.0)))) {
                        vec3 satellite = texture2D(qroSatellite, coords).rgb;
                        float grain = 1.0;
                        #ifdef USE_MAP
                        grain = texture2D(map, vUv).r;
                        #endif
                        ${surface}
                    }`);
            };
            material.needsUpdate = true;
        }
    }).catch((error) => console.warn('UBR terrain textures could not load', error.message));
};
