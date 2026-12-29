// Camera and controller checks with made-up controllers: node test/pad.cjs
const {open}=require('./lib.cjs');
(async()=>{const {p,b,errs}=await open(480,270,`localStorage.setItem('ashwalker.opts',JSON.stringify({q:'low',vf:'off'}))`);
const R=await p.evaluate(()=>{const out={},P=()=>G.player;let pads=[];Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pads});M.start('roam');
 const mk=(id,mapping,axes,n)=>({id,mapping,connected:true,index:0,timestamp:1,axes:[...axes],buttons:Array.from({length:n},()=>({pressed:false,value:0,touched:false}))});
 const RAW=()=>mk('Wireless Controller (Vendor: 054c Product: 05c4)','',[0,0,0,-1,-1,0,0,0,0,1.2857],14),STD=()=>mk('Xbox 360 Controller (XInput STANDARD GAMEPAD)','standard',[0,0,0,0],17);
 const mouse=(x,y)=>{In.inp.locked=true;dispatchEvent(new MouseEvent('mousemove',{movementX:x,movementY:y}))};
 const go=(sec,f)=>{for(let i=0;i<sec*60;i++){f?.(i);M.step(1/60)}};const reset=(pad,use=true)=>{pads=[];go(.1);In.inp.lostPad=false;if(In.menu.open)M.show(null);pads=pad?[pad]:[];P().camP=0;go(.3);if(pad&&use){const i=pad.mapping?16:12;for(let k=0;k<2;k++){set(pad,i,1);go(.1);set(pad,i,0);go(.3)}}P().camP=0};const r=v=>+v.toFixed(2);
 const set=(g,i,v)=>{g.buttons[i]={pressed:v>.3,value:v,touched:v>0}};
 let g;
 reset(null);go(1.5,()=>mouse(0,14));out.mouseDown=r(P().camP);go(1.5,()=>mouse(0,-14));out.mouseUp=r(P().camP);
 reset(g=RAW(),false);go(2);out.rawIdle=r(P().camP);go(2,()=>mouse(0,8));out.rawMouseDown=r(P().camP);
 reset(g=RAW());g.axes[5]=1;go(1);out.rawStickDown=r(P().camP);g.axes[5]=-1;go(1.5);out.rawStickUp=r(P().camP);g.axes[5]=0;const y0=P().camYaw;g.axes[2]=1;go(.5);out.rawStickRight=r(P().camYaw-y0);g.axes[2]=0;P().camP=0;g.axes[3]=.8;set(g,6,.9);go(.5);out.rawTriggerMovesCamera=r(P().camP);g.axes[3]=-1;set(g,6,0);go(.3);
 set(g,1,1);In.inp.p.jump=false;M.step(1/60);out.rawCrossJumps=In.inp.p.jump;set(g,1,0);go(.6);g.axes[9]=-1;M.step(1/60);out.rawDpadUpNova=In.inp.h.ult;g.axes[9]=1.2857;go(.3);
 reset(g=STD());g.axes[3]=1;go(1);out.stdStickDown=r(P().camP);g.axes[3]=-1;go(1.5);out.stdStickUp=r(P().camP);g.axes[3]=0;g.axes[1]=-1;M.step(1/60);out.stdForward=r(In.inp.ly);g.axes[1]=0;
 g=STD();g.id='USB Receiver';g.axes[3]=-1;reset(g);go(1);out.stuckIdle=r(P().camP);go(2,()=>mouse(0,8));out.stuckMouseDown=r(P().camP);
 reset(g=STD());g.axes[3]=.4;go(.2);g.axes[3]=-.7;go(.2);go(4,()=>mouse(0,8));out.sticksLaterMouseDown=r(P().camP);g.axes[3]=0;go(.2);g.axes[3]=-1;go(1);out.stickWorksAgain=r(P().camP);g.axes[3]=0;
 reset(g=STD());g.axes[2]=1;const y1=P().camYaw;go(4);out.heldFullTurn=r(P().camYaw-y1);g.axes[2]=0;
 reset(null);go(1.5,i=>{mouse(0,14);if(i%6===5)mouse(0,-160)});out.jumpBackMouseDown=r(P().camP);
 return out});console.log(JSON.stringify(R));console.log('errors',errs.length);await b.close()})()
