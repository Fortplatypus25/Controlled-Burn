// Three pictures in a row of a moving scene with live fluid, to catch glitches between frames. usage: node test/motion-shots.cjs fire,run,jet,glide,wall,fight,hose,corner [hz] [low|high] [tag]
const {open,S}=require('./lib.cjs');const [,,names,hz='60',tier='low',tag='']=process.argv;
const K="const k=(t,...c)=>c.forEach(x=>dispatchEvent(new KeyboardEvent(t,{code:x})));const P=G.player;";
const R={
fire:[`for(let i=0;i<3;i++)F.groundFire(new C.V3(i*1.7-1.7,0,10),.9,20);P.p.set(0,0,14.5);V(1.5)`,`V(.05)`,`V(.05)`],
run:[`F.groundFire(new C.V3(0,0,9),1,20);P.p.set(-6,0,13);V(.6);k('keydown','KeyD','ShiftLeft');V(.5)`,`V(.05)`,`V(.05)`],
jet:[`P.p.set(0,0,24);k('keydown','Space');V(.15);k('keyup','Space');k('keydown','KeyV');V(.1);k('keyup','KeyV');k('keydown','KeyW','ShiftLeft');V(.9)`,`V(.1)`,`V(.4)`],
glide:[`P.p.set(0,24,40);P.v.set(0,2,-12);P.ground=false;V(.05);k('keydown','KeyB');V(.05);k('keyup','KeyB');k('keydown','KeyW');V(.5)`,`V(.3)`,`V(.4)`],
wall:[`P.p.set(29,0,-3);P.camYaw=1.57;k('keydown','KeyW','ShiftLeft');V(.7)`,`V(.3)`,`V(.5)`],
fight:[`M.start('fight');G.wave=2;for(const x of [-1.2,.6,2]){const e=new En.Enemy('grunt',x,11,0);e.spawn=0;e.cool=99;G.enemies.push(e)}P.p.set(0,0,13.5);V(.3);F.fx.explosion(new C.V3(.5,.6,10.6),2.5);G.enemies.forEach(e=>e.hit({dmg:999,kb:7,up:5,dir:new C.V3(0,0,-1),burn:3}));V(.25)`,`V(.7)`,`V(1.5)`],
hose:[`P.p.set(0,0,15);k('keydown','KeyF');V(.6)`,`V(.05)`,`k('keydown','KeyD');V(.4)`],
corner:[`P.p.set(30.5,0,8);P.camYaw=-1.57;V(.5)`,`P.camYaw=0;V(.4)`,`P.camP=.5;V(.4)`]};
(async()=>{const T0=Date.now();const {p,b}=await open(560,315);for(const n of names.split(',')){console.log(n,Date.now()-T0);let i=0;for(const s of R[n]){await p.evaluate(`{${K}const px=new Uint8Array(4),gl=C.renderer.getContext();const V=s=>{for(let i=0;i<Math.round(s*${hz});i++){M.step(1/${hz});if(i<Math.round(s*${hz})-1)VO.stepVolume(1/${hz});if(i%8==7)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)}M.drawFrame();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)};if(!${i}){Sk.unlockAll();M.start('roam');C.quality.auto=false;VO.setVolume(true,'${tier}');P.camYaw=Math.PI;document.getElementById('say').style.display='none';document.getElementById('tip').style.display='none'}${s}}`);await p.screenshot({path:S+`b_${n}${tag}${i++}.png`,timeout:60000})}await p.evaluate(()=>dispatchEvent(new Event('blur')))}await b.close()})()
