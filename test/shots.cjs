// Pictures of powers and moves. usage: node test/shots.cjs flame fly glide boom ... (the names are the keys of S below)
const {open}=require('./lib.cjs');
const S={
flame:`G.player.camP=.05;for(const e of G.enemies)e.dispose();G.enemies.length=0;G.queue=[];G.wave=1;for(const [k,x,z] of [['grunt',-1.5,8],['grunt',1,7],['brute',.3,5]]){const e=new En.Enemy(k,x,z,.0);e.cool=99;G.enemies.push(e)}G.player.p.set(0,0,13);run(.5);In.inp.h.x=1;const o=M;hold=['KeyF'];press();run(1.3)`,
fly:`Sk.unlockAll();G.god=1;hold=['Space'];press();run(.05);rel();run(.3);hold=['KeyV'];press();run(.05);rel();run(.2);hold=['KeyW','ShiftLeft'];press();run(1.6)`,
glide:`Sk.unlockAll();G.player.p.set(0,24,40);G.player.v.set(0,2,-12);G.player.ground=false;hold=['KeyB'];press();run(.05);rel();hold=['KeyW'];press();run(.75)`,
boom:`W.hooks;G.player.p.set(0,0,16);const e=new En.Enemy('grunt',2,8,0);G.enemies.push(e);run(.2);for(const p of W.props)if(p.kind=='barrel'&&p.m.position.distanceTo(new C.V3(-3,.5,21))>0&&p.m.position.length()<17){W.hurtProp(p,99);break}F.fx.explosion(new C.V3(2,.6,8),3);G.blast(new C.V3(2,.2,8),5,120,12);run(.22)`,
crate:`G.player.p.set(-7,0,13);G.player.camYaw=Math.PI+.5;W.props.filter(p=>p.kind=='crate').slice(0,3).forEach(p=>{p.heat=1.2;p.burn=.35});const e=new En.Enemy('grunt',-6,9.5,0);G.enemies.push(e);e.ignite(9);e.char=.5;run(1.6)`,
combo:`const e=new En.Enemy('grunt',0,11,0);G.enemies.push(e);e.cool=99;run(.3);for(let i=0;i<4;i++){hold=['mouse'];press();run(.03);rel();run(i<3?.27:.21)}`,
nova:`Sk.unlockAll();for(let i=0;i<5;i++){const e=new En.Enemy('grunt',Math.sin(i)*6,14+Math.cos(i)*6);G.enemies.push(e)}G.player.ult=100;run(.2);hold=['Digit1'];press();run(1.35)`,
wall:`Sk.unlockAll();G.player.p.set(-28.6,3,30);G.player.camYaw=Math.PI;G.player.v.set(-2,2,-12);G.player.ground=false;hold=['ShiftLeft','KeyW','KeyA'];press();run(.6)`,
side:`Sk.unlockAll();G.god=1;hold=['Space'];press();run(.05);rel();run(.3);hold=['KeyV'];press();run(.05);rel();run(.2);hold=['KeyW','ShiftLeft'];press();run(1.6);const q=G.player.p;C.camera.position.set(q.x+4,q.y+1.2,q.z+.5);C.camera.lookAt(q.x,q.y+1,q.z)`,
char:`G.player.p.set(8,0,16);G.queue=[];const e=new En.Enemy('grunt',1,12,0),f=new En.Enemy('brute',-1.2,12,0);G.enemies.push(e,f);e.cool=f.cool=99;e.char=.6;f.char=.35;e.ignite(5);run(.5);C.camera.position.set(0,1.7,15.6);C.camera.lookAt(0,1.1,12)`,
hero:`run(.6);const q=G.player.p,y=G.player.yaw;C.camera.position.set(q.x+Math.sin(y)*2.2+.5,1.6,q.z+Math.cos(y)*2.2);C.camera.lookAt(q.x,1.2,q.z)`,
last:`G.player.p.set(0,0,16);for(let i=0;i<3;i++){const e=new En.Enemy('grunt',i*2-2,8,0);G.enemies.push(e)}run(.2);G.blast(new C.V3(0,.2,10),7,150,13);run(1.1)`,
tree:`M.show('tree')`,
};
(async()=>{const {p,b}=await open(1000,580);for(const n of process.argv.slice(2)){try{await p.evaluate(`{let hold=[];const press=()=>{for(const k of hold)k==='mouse'?document.getElementById('view').dispatchEvent(new MouseEvent('mousedown',{button:0})):dispatchEvent(new KeyboardEvent('keydown',{code:k}))},rel=()=>{for(const k of hold)k==='mouse'?dispatchEvent(new MouseEvent('mouseup',{button:0})):dispatchEvent(new KeyboardEvent('keyup',{code:k}));hold=[]};window.hold=hold;M.start('fight');G.wave=1;run(.3);${S[n]};console.log(1)}`)}catch(e){console.log(n,e.message)}
console.log(n,await p.evaluate(()=>JSON.stringify({st:G.player.st,p:G.player.p.toArray().map(v=>+v.toFixed(1)),v:G.player.v.toArray().map(v=>+v.toFixed(1)),fly:G.player.fly,combo:G.combo,en:G.enemies.map(e=>e.kind[0]+e.st+Math.round(e.hp)),parts:F.fx.count()})));await p.shot('s_'+n);await p.evaluate(()=>dispatchEvent(new Event('blur')))}await b.close()})()
