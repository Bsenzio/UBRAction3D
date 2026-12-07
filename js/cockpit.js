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
    const media = dash.querySelector('.ubr-screen');
    const clock = media.querySelector('.ubr-screen-time');
    let night = false;
    const pixels = Object.assign(document.createElement('canvas'), {width:768,height:248});
    const drawing = pixels.getContext('2d');
    const screenMap = new THREE.CanvasTexture(pixels);
    screenMap.encoding = THREE.sRGBEncoding;
    screenMap.minFilter = THREE.LinearFilter;
    screenMap.generateMipmaps = false;
    const display = new THREE.Mesh(new THREE.PlaneGeometry(.355,.125),
        new THREE.MeshBasicMaterial({map:screenMap,toneMapped:false}));
    display.position.set(-.134,-.081,-.791);
    root.add(display);
    function instruments(speed, gear, battery, range, limit) {
        if (!root.visible) return;
        const g = drawing;
        const ink = night ? '#dfebef' : '#172431';
        const muted = night ? '#9cafb9' : '#506374';
        const bg = g.createLinearGradient(0,0,0,248);
        bg.addColorStop(0,night?'#192835':'#b9d2e5');
        bg.addColorStop(.35,night?'#14202e':'#eff5f7');
        bg.addColorStop(1,night?'#0c1521':'#dbe0e5');
        g.fillStyle=bg; g.fillRect(0,0,768,248);
        g.beginPath(); g.moveTo(0,53);g.bezierCurveTo(140,25,206,94,375,55);
        g.bezierCurveTo(516,14,591,75,768,44);g.lineTo(768,98);g.lineTo(0,98);
        const haze=g.createLinearGradient(0,38,0,98);
        haze.addColorStop(0,night?'#304556':'#c6d5e5');haze.addColorStop(1,'rgba(160,179,197,0)');
        g.fillStyle=haze;g.fill();
        function text(value,x,y,size,color,weight=500) {
            g.font=weight+' '+size+'px system-ui';g.fillStyle=color;g.fillText(value,x,y);
        }
        g.textAlign='left';
        text('READY',222,69,17,night?'#70d5af':'#187759',700);
        text(String(Math.round(speed)),216,154,86,ink,400);
        text('km/h',225,182,21,muted);
        text('NORMAL',294,29,17,muted);
        text(gear,410,30,27,gear==='P'?'#bb3d49':ink,700);
        text(clock.textContent,475,29,19,ink);
        const pct=parseInt(battery.replace(/[^0-9]/g,''),10)||0;
        g.strokeStyle=muted;g.lineWidth=2;g.strokeRect(56,209,36,13);
        g.fillStyle=muted;g.fillRect(93,213,3,5);
        g.fillStyle=pct<20?'#cf7847':'#459b88';g.fillRect(59,212,30*pct/100,7);
        text(battery+'   '+range,107,222,20,ink);
        if(limit){
            g.beginPath();g.arc(413,158,26,0,Math.PI*2);g.fillStyle='#f5f4ef';g.fill();
            g.lineWidth=4;g.strokeStyle='#c1454c';g.stroke();g.textAlign='center';
            text(limit,413,166,23,'#233343',650);
        }
        // Vehicle status graphic inside the lane guidance pane.
        g.fillStyle=night?'#223444':'#c7cfda';g.fillRect(534,64,174,158);
        g.strokeStyle=night?'#608092':'#e5ebee';g.lineWidth=3;
        for (const x of [560,682]) { g.beginPath();g.moveTo(x,209);g.lineTo(621+(x-621)*.53,78);g.stroke(); }
        g.save();g.translate(621,145);g.shadowColor='#64717a';g.shadowBlur=6;
        g.fillStyle='#f4f3ef';g.beginPath();g.roundRect(-18,-39,36,78,13);g.fill();g.shadowBlur=0;
        g.fillStyle='#243139';g.beginPath();g.roundRect(-15,-24,30,48,9);g.fill();
        g.fillStyle='#50616a';g.fillRect(-12,-18,24,6);
        g.fillStyle='#b63b48';g.fillRect(-13,28,26,3);g.restore();
        screenMap.needsUpdate=true;
    }
    const roadFov = camera.fov;
    models.placeScenery(root,'ora-cockpit',0,0,0,0,model => {
        wheel = model.getObjectByName('SteeringWheel');
        wheel.scale.setScalar(1.03);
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
        const width = document.body.clientWidth, height = document.body.clientHeight;
        const key = width+'x'+height;
        if (key === previousLayout) return;
        previousLayout = key;
        camera.fov = Math.max(56, THREE.MathUtils.radToDeg(2*Math.atan(.57 / camera.aspect)));
        camera.updateProjectionMatrix();
        const focal = height / (2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
        root.position.z = -.105;
        const pixels = focal / (.791-root.position.z);
        // On a narrow viewport bring both displays inside the driver's field of view.
        root.position.x = camera.aspect < 1 ? .015 : 0;
        root.position.y = camera.aspect < 1 ? -.035 : .027;
        media.style.setProperty('--panel-x', (width/2+(root.position.x+.265-.1775)*pixels)+'px');
        media.style.setProperty('--panel-y', (height/2-(root.position.y-.081+.0625)*pixels)+'px');
        media.style.setProperty('--panel-scale',String(.355*pixels/300));
    }
    function setVisible(value) {
        root.visible=value;
        body.classList.toggle('ubr-cockpit',value);
        if (!value) body.classList.remove('ubr-cabin-night');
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
        night = daylight < .16;
        body.classList.toggle('ubr-cabin-night',night);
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
