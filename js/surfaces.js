let qroRegionalColour;
const regionalHaze = `
    #ifdef USE_FOG
        float haze = 1.0 - exp(-max(0.0, fogDepth) / 7800.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(haze, 0.94));
    #endif`;
// Blend streamed geometry back into the registered orthoimage before its last available chunk.
const streetscapeHaze = `
    #ifdef USE_FOG
        float haze = 1.0 - exp(-max(0.0, fogDepth) / 4700.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze);
        float transition = smoothstep(620.0,950.0,fogDepth);
        if (transition > 0.0) {
            vec2 pixel = mod(floor(gl_FragCoord.xy),4.0);
            vec2 bit = mod(pixel,2.0), high = floor(pixel/2.0);
            float lowRank = 2.0*bit.x+3.0*bit.y-4.0*bit.x*bit.y;
            float highRank = 2.0*high.x+3.0*high.y-4.0*high.x*high.y;
            if ((4.0*lowRank+highRank+0.5)/16.0 < transition) discard;
        }
    #endif`;
// Sentinel-2 pixels locate the terrain colour. Lane geometry remains independent of the 10 m imagery.
window.applyQroSurfaces = function (THREE, renderer, ground, road, deck) {
    const small = matchMedia('(pointer: coarse)').matches || renderer.capabilities.maxTextureSize < 4000;
    const url = 'assets/map/qro-s2-20240304' + (small ? '-small' : '') + '.webp';
    const loader = new THREE.TextureLoader();
    qroRegionalColour = loader.loadAsync(url);
    Promise.all([qroRegionalColour, loader.loadAsync('assets/map/asphalt-04-grain.webp')]).then(([atlas, paving]) => {
        atlas.flipY = false;
        atlas.minFilter = renderer.capabilities.isWebGL2 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        atlas.generateMipmaps = renderer.capabilities.isWebGL2;
        atlas.anisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());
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
                shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', isGround ? regionalHaze : streetscapeHaze);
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


// Index the upward-facing triangles of the meshes that are actually drawn.
// Each streamed chunk owns its entries, including triangles that straddle a chunk boundary.
// Keep the chase camera on the driver's side of nearby masonry, roofs and decks.
window.createQroChaseClearance = function (THREE) {
    const owners = new Map();
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const ray = new THREE.Raycaster(), hits = [];
    const focus = new THREE.Vector3(), direction = new THREE.Vector3(), right = new THREE.Vector3();
    const sweep = new THREE.Box3();
    let arm = Infinity, last = 0;
    return {
        add(owner, mesh) {
            const geometry = mesh.geometry;
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            const proxy = new THREE.Mesh(geometry, material);
            proxy.matrixWorld.copy(mesh.matrixWorld);
            const bounds = geometry.boundingBox.clone().applyMatrix4(proxy.matrixWorld);
            if (!owners.has(owner)) owners.set(owner, []);
            owners.get(owner).push({ proxy, bounds });
        },
        remove(owner) { owners.delete(owner); },
        adjust(camera, car) {
            focus.set(car.x, car.y + .9, car.z);
            direction.subVectors(camera.position, focus);
            const nominal = direction.length();
            if (!nominal) return;
            direction.divideScalar(nominal);
            right.set(-direction.z, 0, direction.x).normalize();
            // Include the near plane when edging past a pillar at an angle.
            const halfWidth = camera.near * Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
            sweep.makeEmpty().expandByPoint(focus).expandByPoint(camera.position).expandByScalar(halfWidth);
            let clear = nominal;
            for (const objects of owners.values()) {
                for (const { proxy, bounds } of objects) {
                    if (!sweep.intersectsBox(bounds)) continue;
                    for (const offset of [0, -halfWidth, halfWidth]) {
                        ray.ray.origin.copy(focus).addScaledVector(right, offset);
                        ray.ray.direction.copy(direction);
                        ray.far = clear + camera.near;
                        if (!ray.ray.intersectsBox(bounds)) continue;
                        hits.length = 0;
                        proxy.raycast(ray, hits);
                        for (const hit of hits) clear = Math.min(clear, Math.max(.05, hit.distance - camera.near));
                    }
                }
            }
            const now = performance.now();
            arm = Math.min(clear, arm + Math.min(100, now-last) * .015);
            last = now;
            camera.position.copy(focus).addScaledVector(direction, arm);
        },
    };
};

window.createQroFloor = function () {
    const cells = new Map();
    const key = (x, z) => (x + 65536) * 131072 + z + 65536;
    const cell = (v) => Math.floor(v / 12);
    function add(owner, geometry) {
        if (!geometry) return;
        const positions = geometry.attributes.position.array,
            normals = geometry.attributes.normal.array;
        const groups = new Map();
        for (let i = 0; i < positions.length; i += 9) {
            if (normals[i + 1] < 0.5) continue;
            const ax = positions[i],
                az = positions[i + 2],
                bx = positions[i + 3],
                bz = positions[i + 5];
            const cx = positions[i + 6],
                cz = positions[i + 8];
            for (let x = cell(Math.min(ax, bx, cx)); x <= cell(Math.max(ax, bx, cx)); x++) {
                for (let z = cell(Math.min(az, bz, cz)); z <= cell(Math.max(az, bz, cz)); z++) {
                    const id = key(x, z);
                    let group = groups.get(id);
                    if (!group) {
                        group = { positions, indices: [] };
                        groups.set(id, group);
                        if (!cells.has(id)) cells.set(id, new Set());
                        cells.get(id).add(group);
                        owner.push([id, group]);
                    }
                    group.indices.push(i);
                }
            }
        }
    }
    function remove(owner) {
        for (const [id, group] of owner) {
            const entries = cells.get(id);
            entries.delete(group);
            if (!entries.size) cells.delete(id);
        }
    }
    function height(x, z, expected, ground) {
        const groups = cells.get(key(cell(x), cell(z)));
        if (!groups) return ground;
        let result,
            error = Infinity;
        for (const { positions: p, indices } of groups)
            for (const i of indices) {
                const dx = x - p[i],
                    dz = z - p[i + 2];
                const ux = p[i + 3] - p[i],
                    uz = p[i + 5] - p[i + 2];
                const vx = p[i + 6] - p[i],
                    vz = p[i + 8] - p[i + 2];
                const det = ux * vz - uz * vx;
                if (Math.abs(det) < 1e-8) continue;
                const u = (dx * vz - dz * vx) / det,
                    v = (ux * dz - uz * dx) / det;
                if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
                const y = p[i + 1] + (p[i + 4] - p[i + 1]) * u + (p[i + 7] - p[i + 1]) * v;
                const delta = Math.abs(y - expected);
                if (
                    result === undefined ||
                    (Math.abs(result - y) < 0.35 && y > result) ||
                    (Math.abs(result - y) >= 0.35 && delta < error)
                ) {
                    result = y;
                    error = delta;
                }
            }
        if (result === undefined || (error > 1.2 && Math.abs(ground - expected) < error)) return ground;
        return ground > result && Math.abs(ground - expected) < 0.7 ? ground : result;
    }
    return { add, remove, height };
};

window.addQroRelief = function (THREE, scene, camera, terrain, height) {
    // Lower the coarse mesh only in the near field, where the streamed ground and underpasses take over.
    const material = new THREE.MeshLambertMaterial({ color: 0x91826d });
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            transformed.y -= 32.0 * (1.0 - smoothstep(480.0, 1200.0, length((modelViewMatrix * vec4(position,1.0)).xyz)));`,
        );
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <map_fragment>',
                `#include <map_fragment>
            #ifdef USE_MAP
                diffuseColor.rgb = pow(max(diffuseColor.rgb,vec3(0.016)),vec3(2.2));
            #endif`,
            )
            .replace('#include <fog_fragment>', regionalHaze);
    };
    qroRegionalColour
        .then((atlas) => {
            // The same georeferenced satellite pixels cover both the near terrain and the far slopes.
            material.map = atlas;
            material.color.setScalar(0.9);
            material.needsUpdate = true;
        })
        .catch(() => {});
    // Frustum-cull the distant slopes in tiles. Borders sample exactly the same terrain vertices.
    const step = 2,
        span = 96;
    for (let z0 = 0; z0 < terrain.rows - 1; z0 += span)
        for (let x0 = 0; x0 < terrain.cols - 1; x0 += span) {
            const points = [],
                uv = [],
                indices = [];
            const cols = Math.ceil(Math.min(span, terrain.cols - 1 - x0) / step) + 1;
            const rows = Math.ceil(Math.min(span, terrain.rows - 1 - z0) / step) + 1;
            for (let j = 0; j < rows; j++)
                for (let i = 0; i < cols; i++) {
                    const x = terrain.x0 + Math.min(terrain.cols - 1, x0 + i * step) * terrain.dx;
                    const z = terrain.z0 + Math.min(terrain.rows - 1, z0 + j * step) * terrain.dz;
                    points.push(x, height(x, z) - 2, z);
                    uv.push((x + 13500) / 40000, (z + 20500) / 32000);
                    if (i + 1 < cols && j + 1 < rows) {
                        const k = j * cols + i;
                        indices.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1);
                    }
                }
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
            geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            geometry.setIndex(indices);
            geometry.computeVertexNormals();
            const relief = new THREE.Mesh(geometry, material);
            relief.renderOrder = -10;
            scene.add(relief);
        }
    camera.far = 24000;
    camera.updateProjectionMatrix();
};

window.finishQroConcrete = function (material) {
    material.onBeforeCompile = (shader) => {
        shader.vertexShader =
            'varying vec3 vWall; varying vec3 vWallNormal;\n' +
            shader.vertexShader.replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\n vWall = position; vWallNormal = normal;',
            );
        shader.fragmentShader =
            'varying vec3 vWall; varying vec3 vWallNormal;\n' +
            shader.fragmentShader.replace(
                '#include <color_fragment>',
                `#include <color_fragment>
            vec3 axis = abs(vWallNormal);
            vec2 panel = axis.y > 0.65 ? vWall.xz : vec2(axis.x > axis.z ? vWall.z : vWall.x, vWall.y);
            vec2 joint = abs(fract(panel / vec2(3.6, 1.35) + 0.5) - 0.5) * vec2(3.6, 1.35);
            float seam = smoothstep(0.009, 0.035, min(joint.x, joint.y));
            float stain = sin(panel.x * 2.4 + sin(panel.y * 0.44)) * 0.013 + sin(panel.x * 0.56 + panel.y) * 0.022;
            diffuseColor.rgb *= 0.85 + 0.15 * seam + stain;`,
            );
    };
};

// Each diffuse/normal tile represents two metres of scanned outdoor concrete.
window.finishQroWalks = function (THREE, renderer, materials) {
    const loader = new THREE.TextureLoader();
    Promise.all(
        ['walk-concrete.webp', 'walk-normal.webp'].map((file) => loader.loadAsync('assets/map/' + file)),
    )
        .then(([albedo, normal]) => {
            for (const texture of [albedo, normal]) {
                texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
                texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
                texture.repeat.setScalar(0.5);
            }
            albedo.encoding = THREE.sRGBEncoding;
            for (const material of materials) {
                material.userData.concrete = material.map = albedo;
                material.color.setHex(0xffffff);
                material.normalMap = normal;
                material.normalScale.setScalar(0.4);
                material.onBeforeCompile = (shader) => {
                    shader.fragmentShader = shader.fragmentShader.replace(
                        '#include <map_fragment>',
                        `#include <map_fragment>
                    // Slab joints are in metres. Fade the recess as it becomes smaller than a pixel.
                    vec2 metres = vUv * 2.0;
                    float edge = abs(fract(metres.x / 1.65 + 0.5) - 0.5) * 1.65;
                    float pixel = max(fwidth(metres.x), 0.002);
                    float joint = (1.0 - smoothstep(0.004, 0.009 + pixel, edge)) * min(1.0, 0.014 / pixel);
                    float grey = dot(diffuseColor.rgb, vec3(0.25,0.62,0.13));
                    diffuseColor.rgb = mix(vec3(grey),diffuseColor.rgb,0.32) * 1.16;
                    float curb = 1.0-smoothstep(0.13,0.15,metres.y);
                    diffuseColor.rgb *= (1.0 - 0.38 * joint) * (1.0 + 0.17 * curb * step(-0.2,metres.y));`,
                    );
                };
                material.needsUpdate = true;
            }
        })
        .catch((error) => console.warn('UBR sidewalk texture', error.message));
};

// An equirectangular photograph supplies the day sky. Its horizon stays level as the sun moves.
window.createQroSky = function (THREE, scene) {
    const uniforms = {
        panorama: { value: null },
        ready: { value: 0 },
        day: { value: 1 },
        solar: { value: new THREE.Vector3(0, 1, 0) },
        lunar: { value: new THREE.Vector3(0, -1, 0) },
        horizon: { value: new THREE.Color() },
    };
    const sky = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        new THREE.ShaderMaterial({
            uniforms,
            side: THREE.BackSide,
            depthWrite: false,
            depthTest: false,
            vertexShader: `varying vec3 ray;
            void main() {
                ray = position;
                vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
                gl_Position = clip.xyww;
            }`,
            fragmentShader: `uniform sampler2D panorama; uniform float day, ready;
            uniform vec3 solar, lunar, horizon; varying vec3 ray;
            const float PI = 3.14159265;
            void main() {
                vec3 dir = normalize(ray);
                float az = atan(dir.z, dir.x), alt = asin(clamp(dir.y, -1.0, 1.0));
                float sunAlt = clamp(asin(solar.y), 0.07, 1.5);
                float mapped = alt < sunAlt ? alt * 0.51 / sunAlt
                    : 0.51 + (alt - sunAlt) * (PI * 0.5 - 0.51) / (PI * 0.5 - sunAlt);
                vec2 uv = vec2(fract(0.596 + (az - atan(solar.z, solar.x)) / (2.0 * PI)), 0.5 + max(mapped, 0.0) / PI);
                vec3 photo = mix(mix(vec3(0.77,0.84,0.88),vec3(0.23,0.42,0.68),max(dir.y,0.0)), texture2D(panorama, uv).rgb, ready);
                float twilight = 1.0 - smoothstep(0.02, 0.36, solar.y);
                float warm = twilight * exp(-max(alt, 0.0) * 4.0) * (0.52 + 0.48 * dot(dir, solar));
                vec3 dayColor = mix(photo, vec3(0.96,0.54,0.33), warm * 0.70);
                vec3 night = mix(vec3(0.087,0.113,0.153),vec3(0.014,0.027,0.063),smoothstep(-0.05,0.68,dir.y));
                vec2 starCell = vec2(az,alt) * 270.0;
                float star = fract(sin(dot(floor(starCell),vec2(12.9898,78.233))) * 4375.5453);
                night += vec3(0.55,0.64,0.75) * step(0.996,star) * exp(-20.0 * dot(fract(starCell)-0.5,fract(starCell)-0.5)) * smoothstep(0.04,0.4,dir.y);
                float moon = distance(dir,lunar);
                night += vec3(0.72,0.77,0.85) * (1.0-smoothstep(0.004,0.0065,moon)) + vec3(0.025,0.034,0.05)*exp(-18.0*moon);
                vec3 color = mix(night,dayColor,smoothstep(-0.18,0.21,solar.y));
                gl_FragColor = vec4(mix(color, horizon, 0.40 * exp(-max(alt,0.0)*20.0)),1.0);
            }`,
        }),
    );
    sky.frustumCulled = false;
    sky.renderOrder = -100;
    scene.add(sky);
    new THREE.TextureLoader().load('assets/map/day-sky.webp', (texture) => {
        texture.wrapS = THREE.RepeatWrapping;
        uniforms.panorama.value = texture;
        scene.userData.prepareReflections?.(texture);
        uniforms.ready.value = 1;
    });
    const twilightColor = new THREE.Color(0xdba990),
        nightHaze = new THREE.Color(0x172332),
        dayHaze = new THREE.Color(0xa8c5d6);
    return (angle, day, horizon) => {
        uniforms.solar.value.set(115 * Math.cos(angle), 145 * Math.sin(angle), -45).normalize();
        uniforms.lunar.value.copy(uniforms.solar.value).multiplyScalar(-1);
        uniforms.day.value = day;
        const twilight = Math.max(0, 1 - Math.abs(uniforms.solar.value.y - 0.035) / 0.18);
        uniforms.horizon.value
            .copy(nightHaze)
            .lerp(dayHaze, day)
            .lerp(twilightColor, twilight * 0.72);
        horizon.copy(uniforms.horizon.value);
    };
};

// Keep mapped outlines and road ribbons visible beyond the nine fully detailed driving chunks.
window.createQroDistantCity = function (THREE, scene, size, elevation, roadMat, masonry, roofMat, palette, clearBuilding, roofYAt) {
    for (const material of [masonry,roofMat]) {
        const originalShader = material.onBeforeCompile.bind(material);
        const originalKey = material.customProgramCacheKey();
        material.onBeforeCompile = shader => {
            originalShader(shader);
            shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>',streetscapeHaze);
        };
        material.customProgramCacheKey = () => originalKey + '-regional-haze';
        material.needsUpdate = true;
    }
    const visible = new Map();
    const earth = new THREE.MeshLambertMaterial({ color: 0xe8e5de });
    earth.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <map_fragment>',
                `#include <map_fragment>
            #ifdef USE_MAP
            diffuseColor.rgb = pow(max(diffuseColor.rgb,vec3(0.016)),vec3(2.2));
            #endif`,
            )
            .replace('#include <fog_fragment>', regionalHaze);
    };
    qroRegionalColour
        .then((atlas) => {
            earth.map = atlas;
            earth.needsUpdate = true;
        })
        .catch(() => {});
    function buildings(records, accumulator) {
        const wall = accumulator(),
            caps = accumulator(),
            styles = [];
        for (const original of records || []) {
            const b=clearBuilding(original);
            if(!b) continue;
            const ring = [],
                floor = [],
                p = b.pts;
            for (let i = 0; i < p.length; i += 2) {
                ring.push(new THREE.Vector2(p[i], p[i + 1]));
                floor.push(elevation(p[i], p[i + 1]));
            }
            if (ring.length < 3) continue;
            const top = Math.max(...floor) + b.h + 0.2,
                area = THREE.ShapeUtils.area(ring);
            const sign = Math.sign(area) || 1,
                color =
                    palette[
                        (((b.id * 7 + Math.floor(b.cx * 0.13)) % palette.length) + palette.length) %
                            palette.length
                    ];
            const style =
                b.style ??
                (b.h > 19
                    ? 2
                    : Math.abs(area) > 1200
                      ? 3
                      : Math.hypot(b.cx, b.cz) < 1600 && b.id % 3 !== 0
                        ? 1
                        : b.id % 4 === 0 ? 5 : 0);
            const roof = THREE.ShapeUtils.triangulateShape(ring, []);
            for (const face of roof)
                for (const i of face.reverse()) {
                    caps.p.push(ring[i].x, roofYAt(b,ring[i].x,ring[i].y,top), ring[i].y);
                    if (b.roofNormal) caps.n.push(...b.roofNormal); else caps.n.push(0,1,0);
                }
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const a = ring[j],
                    c = ring[i],
                    dx = c.x - a.x,
                    dz = c.y - a.y,
                    len = Math.hypot(dx, dz) || 1;
                const base = Math.min(floor[j], floor[i]) - 1;
                const verts = [
                    [a, base],
                    [c, base],
                    [c, roofYAt(b,c.x,c.y,top)],
                    [a, base],
                    [c, roofYAt(b,c.x,c.y,top)],
                    [a, roofYAt(b,a.x,a.y,top)],
                ];
                if (sign > 0) verts.reverse();
                for (const [v, h] of verts) {
                    wall.p.push(v.x, h, v.y);
                    wall.n.push((sign * dz) / len, 0, (-sign * dx) / len);
                    wall.c.push(...color);
                    wall.u.push(v === a ? 0 : len, h - base);
                    styles.push(style);
                }
            }
        }
        return { wall, caps, styles };
    }
    function ground(x0, z0, accumulator) {
        const surface = accumulator(),
            step = size / 12;
        const pt = (x, z) => [x, elevation(x, z) - 0.46, z];
        for (let i = 0; i < 12; i++)
            for (let j = 0; j < 12; j++) {
                const x = x0 + i * step,
                    z = z0 + j * step,
                    a = pt(x, z),
                    b = pt(x + step, z),
                    c = pt(x + step, z + step),
                    d = pt(x, z + step);
                for (const v of [a, c, b, a, d, c]) {
                    surface.p.push(...v);
                    surface.n.push(0, 1, 0);
                    surface.u.push((v[0] + 13500) / 40000, (v[2] + 20500) / 32000);
                }
            }
        return surface;
    }
    function remove(key, group) {
        group.children.forEach((child) => child.geometry.dispose());
        scene.remove(group);
        visible.delete(key);
    }
    return (cx, cz, detail, records, ready, tile, keyOf, roads, accumulator, geometry) => {
        for (const [key, g] of visible)
            if (detail.has(key) || Math.max(Math.abs(g.userData.cx - cx), Math.abs(g.userData.cz - cz)) > 4)
                remove(key, g);
        let budget = 2;
        for (let r = 1; r <= 4; r++)
            for (let dx = -r; dx <= r; dx++)
                for (let dz = -r; dz <= r; dz++) {
                    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
                    const x = cx + dx,
                        z = cz + dz,
                        key = keyOf(x, z),
                        existing = visible.get(key),
                        count = records.get(key)?.length || 0;
                    if (detail.has(key) || existing?.userData.count === count) continue;
                    if (!ready(...tile(x, z))) continue;
                    if (existing) remove(key, existing);
                    const g = new THREE.Group(),
                        surface = accumulator();
                    g.userData = { cx: x, cz: z, count };
                    roads(key, surface);
                    const { wall, caps, styles } = buildings(records.get(key), accumulator);
                    for (const [acc, mat] of [
                        [ground(x * size, z * size, accumulator), earth],
                        [surface, roadMat],
                        [wall, masonry],
                        [caps, roofMat],
                    ]) {
                        const geo = geometry(acc, mat === masonry);
                        if (geo && mat === masonry)
                            geo.setAttribute('facadeStyle', new THREE.Uint8BufferAttribute(styles, 1));
                        if (geo) g.add(new THREE.Mesh(geo, mat));
                    }
                    scene.add(g);
                    visible.set(key, g);
                    if (--budget === 0) return;
                }
    };
};
