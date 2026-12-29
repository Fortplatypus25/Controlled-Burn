// Runs every check of the game, two at a time, and compares with what is expected.
// usage: npm test    or a few: npm test keys pad    npm test -- --save keeps this run as the expected result
const {spawn}=require('child_process'),fs=require('fs'),path=require('path');
const OUT=process.env.OUT||path.join(__dirname,'out'),EXP=path.join(__dirname,'expected.json'),args=process.argv.slice(2),save=args.includes('--save'),names=args.filter(a=>a[0]!=='-');fs.mkdirSync(OUT,{recursive:true});
const want=fs.existsSync(EXP)?JSON.parse(fs.readFileSync(EXP)):{},lines=t=>t.split('\n').filter(l=>l.trim());
// what matters in the output of each check; the rest (exact damage, for example) differs from run to run
const each=(t,f)=>Object.fromEntries(lines(t).filter(l=>/^\w+ \{/.test(l)).map(l=>[l.split(' ')[0],f(JSON.parse(l.slice(l.indexOf('{'))))]));
// equal, but numbers may be a little off when a check says so
const same=(a,b,near)=>near&&typeof a=='number'&&typeof b=='number'?Math.abs(a-b)<=Math.max(.6,Math.abs(b)*.25):near&&typeof a=='string'&&typeof b=='string'?a.replace(/[\d.-]+/g,'#')===b.replace(/[\d.-]+/g,'#'):a&&b&&typeof a=='object'&&typeof b=='object'?Object.keys({...a,...b}).every(k=>same(a[k],b[k],near)):a===b;
const S={
 keys:{run:['logic.cjs','keys'],see:t=>JSON.parse(lines(t).find(l=>l[0]==='{'))},                     // every button and key does its own thing
 pad:{run:['pad.cjs'],see:t=>JSON.parse(lines(t)[0])},                                                // camera and sticks with odd controllers
 mix:{run:['binds.cjs','mix'],see:lines},page:{run:['binds.cjs','page'],see:lines},setup:{run:['binds.cjs','setup'],see:lines}, // several devices at once, rebinding, setting up a controller
 combos:{run:['logic.cjs','combos'],see:t=>each(t,o=>({says:o.said.join(' + '),lands:o.combo>0}))},   // every combo
 move:{run:['logic.cjs','move','walk,sprint,fly,jet,wings,wingsG,geyser,slide,stepb,stepe,stepz,wall,dodge,rocket,flame,fireball,charged,nade,drain,ult,pads,tree,kb'],near:1,see:t=>each(t,o=>({ends:o.st,at:o.p,says:o.said.join(' + '),r:o.r}))}, // every power and way to move
 soak:{run:['logic.cjs','soak'],see:t=>({broken:lines(t).filter(l=>l[0]==='{').reduce((a,l)=>a+JSON.parse(l).bad,0)})}, // two minutes of random play
 learn:{run:['learn.cjs'],see:t=>({lessons:lines(t).filter(l=>/ \| .*of 15/.test(l)).length,end:lines(t).at(-1)})}, // the tutorial from start to end
 sound:{run:['sound.cjs','chaos','20'],see:t=>({enough:+(/(\d+) sounds started/.exec(t)||[])[1]>150})},                // random play with sound running
};
const todo=(names.length?names:Object.keys(S)).map(n=>[n,S[n]||(console.error('There is no check called '+n),process.exit(1))]),got={};let bad=0;
const one=([n,s])=>new Promise(ok=>{const t0=Date.now(),c=spawn(process.execPath,s.run.map((a,i)=>i?a:path.join(__dirname,a)),{env:process.env});let t='';c.stdout.on('data',d=>t+=d);c.stderr.on('data',d=>t+=d);const stop=setTimeout(()=>c.kill(),+process.env.LIMIT||4e5);
 c.on('close',code=>{clearTimeout(stop);fs.writeFileSync(path.join(OUT,n+'.txt'),t);let why='';try{got[n]=s.see(t)}catch(e){why='its output could not be read: '+e.message}if(code)why='it stopped with code '+code;else if(!/errors:? 0/.test(t))why='the game reported errors';else if(!why&&!save&&!same(got[n],want[n],s.near))why='different from expected';
  console.log(`${why?'FAIL':'ok  '} ${n} (${Math.round((Date.now()-t0)/1000)} s)${why?`: ${why}, see ${path.join(OUT,n+'.txt')}`:''}`);if(why){bad++;const a=got[n],b=want[n];if(a&&b)for(const k in {...a,...b})if(!same(a[k],b[k],s.near))console.log('     ',k,'is',JSON.stringify(a[k]),'expected',JSON.stringify(b[k]))}ok()})});
(async()=>{const go=async()=>{while(todo.length)await one(todo.shift())};await Promise.all(Array.from({length:+process.env.AT_ONCE||2},go));if(save){fs.writeFileSync(EXP,JSON.stringify({...want,...got},null,1)+'\n');console.log('Saved as the expected result.')}console.log(bad?`${bad} of the checks failed`:'All checks passed');process.exit(bad?1:0)})();
