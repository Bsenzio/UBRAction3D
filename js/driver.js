'use strict';

window.createUbrDriver = function ({ THREE, scene, camera, hud, car, carGroup, models, career,
    saveCareer, gameLang, insideBuilding, renderedFloor, getShift, toast, casino, vendors }) {
    const copy = {
        en: ['Cockpit', 'Chase', 'Exit car', 'Enter car', 'Nearby', 'Stop the ORA first', 'Walk up to the driver’s door', 'Wallet', 'Street stall', 'Higher', 'Lower', 'Play again', 'Close', 'Free practice chips', 'Insufficient game balance', 'Purchased', 'Stop on level ground with a clear door', 'Walk closer', 'Choose whether the next card is higher or lower', 'Food and cards', 'Draw', 'Won', 'Lost'],
        es: ['Al volante', 'Vista exterior', 'Bajar', 'Subir', 'Cerca de mí', 'Detén primero el ORA', 'Acércate a la puerta del conductor', 'Cartera', 'Puesto callejero', 'Mayor', 'Menor', 'Otra ronda', 'Cerrar', 'Fichas de práctica gratis', 'Saldo del juego insuficiente', 'Compra realizada', 'Busca piso firme y espacio junto a la puerta', 'Acércate a pie', 'Adivina si la siguiente carta será mayor o menor', 'Comida y cartas', 'Empate', 'Ganaste', 'Perdiste'],
        ja: ['運転席', '後方視点', '降りる', '乗る', '周辺', '車を止めてください', '運転席のドアに近づいてください', '財布', '屋台', '高い', '低い', 'もう一度', '閉じる', '無料の練習チップ', 'ゲーム内残高が不足しています', '購入しました', '安全な平地に停車してください', '歩いて近づいてください', '次のカードの大小を予想', '屋台とカード', '引き分け', '勝ち', '負け'],
    };
    const label = n => copy[gameLang()][n];
    const tools = document.createElement('nav');
    tools.className = 'ubr-driver-tools';
    const dialog = document.createElement('dialog');
    dialog.className = 'ubr-street-dialog';
    hud.append(tools, dialog);
    function button(parent, text, fn) {
        const el = document.createElement('button');
        el.type = 'button'; el.textContent = text;
        el.onclick = () => { el.blur(); fn(); };
        parent.append(el);
        return el;
    }
    const viewBtn = button(tools, label(0) + ' V', changeCamera);
    const seatBtn = button(tools, label(2) + ' F', changeSeat);
    button(tools, label(4) + ' E', interact);
    let cockpit = false, actor, walking = false, yaw = 0, stride = 0, moving = false, transition = null;
    let chips = 12, card = 1, result = '';
    const foods = { puesto_pastor: [['Taco al pastor',18],['Agua de jamaica',16]],
        puesto_guisado: [['Taco de guisado',22],['Agua de horchata',18]] };
    function controls() {
        document.documentElement.classList.toggle('ubr-on-foot',walking);
        seatBtn.textContent = label(walking ? 3 : 2) + ' F';
        viewBtn.textContent = label(cockpit ? 1 : 0) + ' V';
        viewBtn.disabled = walking;
        viewBtn.setAttribute('aria-pressed', String(cockpit && !walking));
    }
    const cabin = new THREE.Group();
    camera.add(cabin);
    if (!camera.parent) scene.add(camera);
    const dash = new THREE.MeshStandardMaterial({ color: 0x344449, roughness: .86 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xafc9bc, roughness: .48 });
    function part(parent, geometry, material, x, y, z) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x,y,z); parent.add(mesh); return mesh;
    }
    part(cabin,new THREE.BoxGeometry(2.5,.12,.38),dash,0,-.36,-.79);
    part(cabin,new THREE.BoxGeometry(2.4,.024,.1),trim,0,-.29,-.70);
    const wheel = new THREE.Group();
    wheel.position.set(-.10,-.176,-.80);
    cabin.add(wheel);
    part(wheel,new THREE.TorusGeometry(.135,.016,12,48),dash,0,0,0);
    part(wheel,new THREE.BoxGeometry(.22,.024,.025),trim,0,0,0);
    part(wheel,new THREE.BoxGeometry(.033,.12,.023),trim,0,-.063,0);
    part(wheel,new THREE.SphereGeometry(.055,16,10),dash,0,0,.016).scale.set(1,.7,.6);
    cabin.visible = false;
    function changeCamera() { if (!walking) { cockpit = !cockpit; controls(); } }
    function atDoor(side, offset) {
        return { x: car.x + Math.sin(car.th) * side + Math.cos(car.th) * offset,
            z: car.z + Math.cos(car.th) * side - Math.sin(car.th) * offset };
    }
    function changeSeat() {
        if (transition || getShift().gameOver) return;
        if (Math.abs(car.v) > .18) return toast(label(5));
        if (walking) {
            const door = atDoor(-1.25,.2);
            if (Math.hypot(actor.position.x-door.x,actor.position.z-door.z)>2.7) return toast(label(6));
            transition = { enter: true, x: actor.position.x, z: actor.position.z, to: door, t: 0 };
        } else {
            const door = atDoor(-1.05,.2), out = atDoor(-1.85,.2);
            for (const p of [door,out]) if (insideBuilding(p.x,p.z) || Math.abs(renderedFloor(p.x,p.z,car.y) - car.y) > .85) return toast(label(16));
            if (!actor) {
                actor = new THREE.Group(); scene.add(actor); models.queue(actor,'ubraction');
            }
            actor.visible = true; actor.position.set(door.x,car.y,door.z);
            car.v = 0; walking = true; yaw = car.th + Math.PI / 2;
            transition = { enter: false, ...door, to:out, t:0 };
        }
        controls();
    }
    function walk(dt,keys,touch,pad) {
        if (transition) {
            const p = transition;
            p.t = Math.min(1,p.t + dt / .5);
            actor.position.x = p.x + (p.to.x-p.x)*p.t;
            actor.position.z = p.z + (p.to.z-p.z)*p.t;
            moving = true; stride += dt;
            if (p.t === 1) {
                if (p.enter) { walking = actor.visible = false; }
                transition = null; controls();
            }
            return;
        }
        const turn = (keys.KeyA || keys.ArrowLeft || touch.left ? 1 : 0) - (keys.KeyD || keys.ArrowRight || touch.right ? 1 : 0);
        yaw += (turn || pad.steer || 0) * dt * 2.8;
        const forward = (keys.KeyW || keys.ArrowUp || touch.gas ? 1 : pad.thr) - (keys.KeyS || keys.ArrowDown || touch.brake ? 1 : pad.brake);
        const step = dt * (keys.ShiftLeft ? 3.9 : 1.7) * forward;
        const p = actor.position, x = p.x + Math.cos(yaw)*step, z = p.z - Math.sin(yaw)*step;
        const y = renderedFloor(x,z,p.y);
        const dx=x-car.x, dz=z-car.z;
        const inCar = Math.abs(dx*Math.cos(car.th)-dz*Math.sin(car.th))<2.25 && Math.abs(dx*Math.sin(car.th)+dz*Math.cos(car.th))<1.03;
        moving = Math.abs(step)>.0001 && !insideBuilding(x,z) && !inCar && Math.abs(y-p.y)<.45;
        if (moving) { p.set(x,y,z); stride += Math.abs(step)*.78; }
    }
    function reset() {
        transition = null; walking = false; cockpit = false;
        if (actor) actor.visible = false;
        if (dialog.open) dialog.close();
        controls();
    }
    function pose(playing,time) {
        const first = playing && cockpit && !walking;
        if (first !== cabin.visible) {
            cabin.visible = first;
            camera.near = first ? .08 : .5; camera.updateProjectionMatrix();
            document.documentElement.classList.toggle('ubr-cockpit',first);
        }
        // Hide exterior geometry only while rendering from the seat. Lights stay on their vehicle.
        if (first || carGroup.userData.wasCockpit) carGroup.traverse(node => {
            if (node.isMesh) node.layers.set(first ? 2 : 0);
        });
        carGroup.userData.wasCockpit = first;
        if (first) {
            const eye = atDoor(-.38,.04), slope = carGroup.rotation.z;
            camera.position.set(eye.x,carGroup.position.y + 1.23,eye.z);
            camera.lookAt(eye.x+Math.cos(car.th)*30,camera.position.y+30*Math.tan(slope-.028),eye.z-Math.sin(car.th)*30);
            wheel.rotation.z = (car.steer || 0)*8;
        } else if (playing && walking) {
            const p=actor.position;
            p.y=renderedFloor(p.x,p.z,p.y);
            actor.rotation.y=yaw;
            models.posePerson(actor,moving,moving ? stride : time*.7);
            camera.position.set(p.x-3.7*Math.cos(yaw),p.y+2.2,p.z+3.7*Math.sin(yaw));
            camera.lookAt(p.x+.5*Math.cos(yaw),p.y+1.25,p.z-.5*Math.sin(yaw));
        }
    }
    function line(text) {
        const p=document.createElement('p'); p.textContent=text; dialog.append(p);
    }
    const dist = (p,x,z) => Math.hypot(p.x-x,p.z-z);
    function interact() {
        if (dialog.open || getShift().gameOver) return;
        if (!walking && Math.abs(car.v)>.18) return toast(label(5));
        result=''; card=1 + Math.floor(Math.random()*13);
        showMenu(); dialog.showModal();
    }
    function showMenu() {
        dialog.replaceChildren();
        const heading=document.createElement('h2'); heading.textContent=label(19); dialog.append(heading);
        line(label(7)+' · '+career.balance+' MXN ('+({es:'simulados',en:'in-game',ja:'ゲーム内'}[gameLang()])+')');
        const p = walking ? actor.position : car;
        const shops=vendors().sort((a,b)=>dist(p,a.x,a.z)-dist(p,b.x,b.z));
        const shop=shops[0];
        if (shop) {
            const d=dist(p,shop.x,shop.z);
            const bearing=Math.atan2(shop.x-p.x,p.z-shop.z)*180/Math.PI;
            const direction=['N','NE','E','SE','S','SO','O','NO'][(Math.round(bearing/45)+8)%8];
            line(label(8)+' · '+(shop.kind==='puesto_pastor'?'Al pastor':'Guisados')+' · '+Math.round(d)+' m '+direction);
            if (d<=4 && walking) for (const [name,price] of foods[shop.kind]) {
                button(dialog,name+' · $'+price,()=>{
                    if (career.balance<price) { result=label(14); }
                    else { career.balance-=price; saveCareer(); result=label(15)+' · '+name; }
                    showMenu();
                });
            } else line(label(17));
        }
        const distance=dist(p,casino.doorX,casino.doorZ);
        line(casino.name+' · '+(distance>=1000?(distance/1000).toFixed(1)+' km':Math.round(distance)+' m'));
        if (walking && distance<=12) {
            const face = n => ['A','2','3','4','5','6','7','8','9','10','J','Q','K'][n-1];
            line(label(13)+' · '+chips);
            line(label(18)+' · '+face(card));
            for (const higher of [true,false]) button(dialog,label(higher?9:10),()=>{
                const next=1+Math.floor(Math.random()*13), tie=next===card, win=higher?next>card:next<card;
                chips += tie?0:win?1:-1;
                result=face(card)+' → '+face(next)+' · '+label(tie?20:win?21:22);
                if (chips===0) chips=12;
                card=next; showMenu();
            });
        }
        if (result) line(result);
        button(dialog,label(12),()=>dialog.close());
    }
    controls();
    return { changeCamera, changeSeat, walk, pose, reset, interact, get walking(){return walking;},
        get footPosition(){return walking ? actor.position : null;}, get menuOpen(){return dialog.open;} };
};
