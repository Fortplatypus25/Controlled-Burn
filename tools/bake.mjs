// Bake Xbot mocap clips into rig-independent world-space deltas from T-pose
import * as T from 'three';import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';import fs from 'fs';
globalThis.self=globalThis;
const ROOT=new URL('..',import.meta.url),b=fs.readFileSync(new URL('sources/models/Xbot.glb',ROOT));const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
const N=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
const s=g.scene,B=N.map(n=>s.getObjectByName('mixamorig'+n));s.updateMatrixWorld(true);const q=o=>o.getWorldQuaternion(new T.Quaternion());
const R=B.map(o=>q(o).invert()),hp=B[0].getWorldPosition(new T.Vector3());const out={bones:N,clips:{}};const mx=new T.AnimationMixer(s);
for(const n of ['idle','walk','run']){const c=g.animations.find(a=>a.name==n);mx.stopAllAction();const a=mx.clipAction(c);a.reset().play();const F=Math.round(c.duration*30),fr=[];
for(let i=0;i<F;i++){mx.setTime(i/F*c.duration);s.updateMatrixWorld(true);const p=B[0].getWorldPosition(new T.Vector3()).sub(hp).divideScalar(hp.y);
fr.push([0,p.y,0].map(v=>+v.toFixed(4)).concat(B.flatMap((o,k)=>q(o).multiply(R[k]).toArray().map(v=>+v.toFixed(3)))))}
out.clips[n]={dur:c.duration,frames:fr};console.log(n,c.duration,F,fr[0].slice(0,3))}
fs.writeFileSync(new URL('game/assets/clips.json',ROOT),JSON.stringify(out))
