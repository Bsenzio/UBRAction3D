'use strict';

window.createOraCockpit = function (THREE, scene, camera, models, hud) {
    const root = new THREE.Group();
    root.name = 'ORA driver interior';
    root.visible = false;
    camera.add(root);
    let wheel;
    const upholstery = new Set();
    const hands = [], axis = new THREE.Vector3(0,0,1), up = new THREE.Vector3(0,1,0);
    const direction = new THREE.Vector3();
    const body = document.documentElement;
    const dash = hud.querySelector('.ubr-dash');
    const cluster = dash.querySelector('.ubr-cluster'), media = dash.querySelector('.ubr-screen');
    const gauge = cluster.querySelector('.ubr-gauge');
    const pixels = Object.assign(document.createElement('canvas'), {width:768,height:248});
    const drawing = pixels.getContext('2d');
    const screenMap = new THREE.CanvasTexture(pixels);
    screenMap.encoding = THREE.sRGBEncoding;
    screenMap.minFilter = THREE.LinearFilter;
    screenMap.generateMipmaps = false;
    const display = new THREE.Mesh(new THREE.PlaneGeometry(.293,.095),
        new THREE.MeshBasicMaterial({map:screenMap,toneMapped:false}));
    display.position.set(-.149,-.115,-.795);
    root.add(display);
    function instruments(speed, gear, battery, range, limit) {
        if (!root.visible) return;
        drawing.fillStyle='#0b1926';
        drawing.fillRect(0,0,768,248);
        drawing.drawImage(gauge,12,49,285,156);
        drawing.textAlign='left';
        drawing.fillStyle='#a5c0c8';
        drawing.font='600 23px system-ui';
        drawing.fillText('GWM  ORA 03',26,35);
        drawing.fillText('km/h',505,146);
        drawing.fillText(battery+'   '+range,420,221);
        drawing.fillStyle='#70ebd0';
        drawing.fillText(gear,698,35);
        drawing.fillRect(320,205,Math.max(0,parseInt(battery.replace(/[^0-9]/g,''),10)||0)*.82,8);
        drawing.textAlign='right';
        drawing.font='650 106px system-ui';
        drawing.fillStyle='#ecf8fa';
        drawing.fillText(String(Math.round(speed)),486,148);
        if(limit) {
            drawing.beginPath();drawing.arc(650,124,41,0,Math.PI*2);
            drawing.fillStyle='#f7f5ea';drawing.fill();drawing.lineWidth=7;drawing.strokeStyle='#c94742';drawing.stroke();
            drawing.fillStyle='#162431';drawing.font='700 34px system-ui';drawing.textAlign='center';drawing.fillText(String(limit),650,137);
        }
        screenMap.needsUpdate=true;
    }
    const roadFov = camera.fov;
    models.placeScenery(root,'ora-cockpit',0,0,0,0,model => {
        wheel = model.getObjectByName('SteeringWheel');
        // Set the adjustable column below the cluster sightline at the driver's eye point.
        wheel.position.y -= .042;
        wheel.scale.setScalar(.88);
        for (const [name,side] of [['Left',-1],['Right',1]]) {
            const grip = model.getObjectByName(name+'Grip');
            hands.push({grip, neutral:grip.position.clone(), wrist:model.getObjectByName(name+'Wrist'),
                sleeve:model.getObjectByName(name+'Sleeve'), elbow:new THREE.Vector3(-.137+side*.245,-.49,-.23)});
        }
        model.traverse(part => {
            if (!part.isMesh) return;
            part.castShadow = part.receiveShadow = false;
            for (const m of Array.isArray(part.material) ? part.material : [part.material]) upholstery.add(m);
        });
    });
    // A curved transparent windscreen catches light at its periphery.
    const geo = new THREE.PlaneGeometry(1.44,.57,28,8), vertices = geo.attributes.position;
    for (let i=0;i<vertices.count;i++) {
        const x=vertices.getX(i), y=vertices.getY(i);
        vertices.setXYZ(i,x,y+.047,-.75 + .62*y + x*x*.14);
    }
    geo.computeVertexNormals();
    const glass = new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
        vertexShader:'varying vec2 glassUv; void main(){glassUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader:`varying vec2 glassUv;void main(){float edge=pow(abs(glassUv.x*2.-1.),6.);
            float band=smoothstep(.82,1.,glassUv.y);gl_FragColor=vec4(.23,.43,.44,.012+.065*edge+.085*band);}`});
    root.add(new THREE.Mesh(geo,glass));
    // Fit the native radio controls to their eye-space touchscreen rectangle on resize.
    let previousLayout = '';
    function layout() {
        const width = innerWidth, height = innerHeight;
        const key = width+'x'+height;
        if (key === previousLayout) return;
        previousLayout = key;
        camera.fov = Math.max(56, THREE.MathUtils.radToDeg(2*Math.atan(.42 / camera.aspect)));
        camera.updateProjectionMatrix();
        const focal = height / (2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
        root.position.z = -.145;
        const pixels = focal / (.798-root.position.z);
        // On a narrow viewport bring both displays inside the driver's field of view.
        root.position.x = camera.aspect < 1 ? -.022 : 0;
        root.position.y = camera.aspect < 1 ? -.06 : .056;
        media.style.setProperty('--panel-x', (width/2+(root.position.x+.172-.147)*pixels)+'px');
        media.style.setProperty('--panel-y', (height/2-(root.position.y-.115+.048)*pixels)+'px');
        media.style.setProperty('--panel-scale',String(.294*pixels/300));
    }
    function setVisible(value) {
        root.visible=value;
        body.classList.toggle('ubr-cockpit',value);
        camera.near=value ? .055 : .5;
        camera.fov=roadFov;
        previousLayout='';
        camera.updateProjectionMatrix();
        if(value) layout();
    }
    function pose(steer, hour) {
        layout();
        if (!wheel) return;
        const sky = scene.userData.cabinReflection;
        const daylight = Math.max(0,Math.sin((hour-6)*Math.PI/12));
        if (sky) for (const material of upholstery) {
            if (material.envMap !== sky) {
                material.envMap = sky;
                material.needsUpdate = true;
            }
            material.envMapIntensity = .09 + .8*daylight;
        }
        const angle = steer*9.5;
        wheel.rotation.z=angle;
        // The wheel keeps turning after a hand reaches the end of its comfortable reach.
        for(const [i,hand] of hands.entries()) {
            const limit = i ? 1.20 : 1.05;
            const gripAngle = Math.abs(angle)<limit ? angle : Math.sign(angle)*limit*Math.cos((Math.abs(angle)-limit)*1.9);
            const slip = gripAngle-angle;
            hand.grip.position.copy(hand.neutral).applyAxisAngle(axis,slip);
            hand.grip.rotation.z=slip;
            hand.wrist.updateWorldMatrix(true,false);
            hand.wrist.getWorldPosition(hand.sleeve.position);
            root.worldToLocal(hand.sleeve.position);
            direction.subVectors(hand.elbow,hand.sleeve.position);
            hand.sleeve.scale.y=direction.length();
            hand.sleeve.quaternion.setFromUnitVectors(up,direction.normalize());
        }
    }
    return { setVisible,pose,instruments,get visible(){return root.visible;} };
};
