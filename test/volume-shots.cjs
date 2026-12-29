// Pictures of the volumetric fire and smoke. usage: node test/volume-shots.cjs fire,boom,smoke [low|high]
const {open,S:OUT}=require('./lib.cjs');const tier=process.argv[3]||'low';
const S={boom2:`vrun(.25)`,boom3:`vrun(.7)`,fire:`for(let i=0;i<3;i++)F.groundFire(new C.V3(i*1.7-1.7,0,9.5),.8,20);G.player.p.set(0,0,14.5);vrun(1.6)`,
quick:`for(let i=0;i<3;i++)F.groundFire(new C.V3(i*1.7-1.7,0,10),.8,20);G.player.p.set(0,0,14.5);vrun(1)`,
boom:`G.player.p.set(0,0,20);vrun(.1);F.fx.explosion(new C.V3(0,.8,12.5),3);vrun(.15)`,
smoke:`G.player.p.set(0,0,20);vrun(.1);F.fx.explosion(new C.V3(0,.8,12.5),3);vrun(1.1)`,
ult:`G.player.p.set(0,0,14);G.player.ult=100;dispatchEvent(new KeyboardEvent("keydown",{code:"Digit1"}));vrun(1.0)`,ult2:`vrun(.12)`,ult3:`vrun(.25)`,ult4:`vrun(.3)`,fire2:`vrun(1.2)`,
hose:`G.player.p.set(0,0,15);dispatchEvent(new KeyboardEvent('keydown',{code:'KeyF'}));vrun(1.3)`};
(async()=>{const {p,b}=await open(720,420);for(const n of process.argv[2].split(',')){const t=Date.now();await p.evaluate(`{if(!/[234]$/.test('${n}')){Sk.unlockAll();M.start('roam');C.quality.auto=false;VO.setVolume(true,'${tier}')}document.getElementById('hud').style.display='none';${S[n]}}`);console.log(n,Date.now()-t,'ms',await p.evaluate(()=>C.renderer.getContext().getError()));await p.screenshot({path:OUT+`s_v${n}.png`});await p.evaluate(()=>dispatchEvent(new Event('blur')))}await b.close()})()
