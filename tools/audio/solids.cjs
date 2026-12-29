// Writes the boxes of the game's buildings to a file, so rooms.py can trace echoes between them. usage: node solids.cjs out.json
const {open}=require('../../test/lib.cjs'),fs=require('fs');(async()=>{const {p,b}=await open(200,120,()=>localStorage.setItem('ashwalker.opts',JSON.stringify({q:'low',vf:'off'})));
const s=await p.evaluate(()=>W.solids.map(s=>[s.x0,s.y0,s.z0,s.x1,s.y1,s.z1]));fs.writeFileSync(process.argv[2],JSON.stringify({s}));console.log(s.length,'boxes');await b.close()})();
