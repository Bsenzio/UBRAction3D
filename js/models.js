// Only the standalone page loads this file. The build lists the GLBs actually packaged.
window.createQroModels = function (THREE, loadScript) {
    const files = new Set(window.UBR_MODEL_FILES);
    const cache = new Map();
    const base = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/';
    let loader;
    let skeletonUtils;
    function source(name) {
        if (!cache.has(name)) {
            loader ||= loadScript(base + 'loaders/GLTFLoader.js').then(() => new THREE.GLTFLoader());
            cache.set(name, loader.then((reader) => reader.loadAsync('assets/models/' + name + '.glb')));
        }
        return cache.get(name);
    }
    async function attach(group, name, color, person = false) {
        if (!files.has(name)) return;
        // Snapshot only the original meshes. The taxi's point light stays on its parent.
        const original = group.children.filter((o) => !o.isLight);
        try {
            const gltf = await source(name);
            if (person) {
                skeletonUtils ||= loadScript(base + 'utils/SkeletonUtils.js');
                await skeletonUtils;
            }
            const model = person ? THREE.SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);
            const state = { wheels: [], lamps: {} };
            const materials = new Map();
            function instanceMaterial(m) {
                if (materials.has(m)) return materials.get(m);
                let used = m;
                if (m.name === 'body' && color) {
                    used = m.clone();
                    used.color.set(color);
                } else if (m.name === 'lightbar_red' || m.name === 'lightbar_blue' || m.name === 'taxi_sign') {
                    used = m.clone();
                    state.lamps[m.name] = used;
                }
                materials.set(m, used);
                return used;
            }
            model.traverse((node) => {
                if (/^wheel_(FL|FR|RL|RR)$/.test(node.name)) state.wheels.push(node);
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
            }
            original.forEach((o) => group.remove(o));
            group.add(model);
            group.userData.modelState = state;
        } catch (error) {
            console.warn('UBR could not load ' + name, error.message);
        }
    }
    function poseVehicle(group, spin, steer, pulse) {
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
    return { attach, poseVehicle, posePerson };
};
