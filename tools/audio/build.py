"""Renders every sound, sets its loudness and packs everything into a few MP3 files plus an index.
usage: build.py out_dir [only this file]      needs ffmpeg, numpy, scipy and the recordings (see src.py)"""
import sys,json,inspect,subprocess,time;from multiprocessing import Pool
import loops as L,rural as RU;from parts import *
# name: (file, takes, loudness in LUFS as heard from about five metres)
ONE=dict(cast=('fire',4,-19),bigcast=('fire',2,-16),burst=('fire',4,-17),boom=('fire',3,-11),nova=('fire',1,-7.5),novaup=('fire',1,-15),geyser=('fire',2,-13.5),dash=('fire',3,-20),stepout=('fire',2,-20),stepin=('fire',2,-19),ignite=('fire',4,-21),fist=('fire',6,-26),heavyfist=('fire',3,-21.5),feet=('fire',3,-20),wingopen=('fire',1,-17),wingbeat=('fire',3,-19),lash=('fire',2,-22),lashhit=('fire',3,-17.5),deadlighter=('fire',3,-27),ember=('fire',6,-33),ready=('fire',1,-21),
 punch=('body',6,-18.5),smash=('body',4,-14.5),slam=('body',3,-12),hurt=('body',3,-16),foot=('body',14,-33),walk=('body',6,-35),land=('body',3,-27),landhard=('body',3,-20),cloth=('body',6,-37),shot=('body',8,-15),bullet=('body',3,-23),chip=('body',4,-26),ricochet=('body',3,-27),casing=('body',5,-38),bolt=('body',3,-28),clang=('body',4,-18.5),drop=('body',3,-25),swing=('body',4,-26),bigswing=('body',2,-21),gear=('body',4,-39),bigstep=('body',3,-25),wood=('body',5,-25),drum=('body',4,-22),smashwood=('body',3,-17.5),shrapnel=('body',2,-22),
 page=('body',5,-29),tick=('body',4,-33),strike=('body',3,-28),brand=('body',1,-19),lesson=('body',1,-23),level=('body',1,-16),
 tuut=('motor',4,-13),airhorn=('motor',2,-9),fieldsiren=('motor',1,-7),cardoor=('motor',3,-23),dooropen=('motor',3,-32),starter=('motor',2,-20),engineoff=('motor',1,-25),backfire=('motor',2,-14),bump=('motor',3,-19),shifter=('motor',2,-36),scanner=('motor',6,-27),paging=('motor',1,-29),
 bark=('rural',6,-19),rooster=('rural',4,-17),cow=('rural',5,-16),hen=('rural',4,-26),caw=('rural',5,-20),snort=('rural',3,-25),robin=('rural',3,-25),cardinal=('rural',2,-24),chirp=('rural',4,-28),starling=('rural',2,-27),lark=('rural',3,-24),jay=('rural',3,-21),coo=('rural',2,-29),hawk=('rural',2,-20),honk=('rural',3,-20),dee=('rural',3,-28),thrush=('rural',6,-26),flutter=('rural',3,-29),owl=('rural',2,-24),coyote=('rural',2,-14),
 bell=('rural',1,-8),train=('rural',2,-38),hinge=('rural',5,-33),windpump=('rural',3,-33),chimes=('rural',3,-33),flap=('rural',4,-31),screendoor=('rural',3,-25),alarm=('rural',1,-24),bedcreak=('rural',3,-33),housedoor=('rural',3,-31),doorshut=('rural',3,-26),coins=('rural',3,-32),register=('rural',2,-24),shopbell=('rural',1,-28),bite=('rural',3,-33),gulp=('rural',3,-34),canopen=('rural',3,-29),rustle=('rural',4,-35),zipbag=('rural',2,-33),stepgrass=('rural',10,-33),stepgravel=('rural',8,-31),stepwood=('rural',6,-31),stepwade=('rural',4,-30),splash=('rural',3,-20),rollthunder=('rural',2,-35))
LOOP=dict(smallfire=('loops',1,-25),bigfire=('loops',1,-20),bodyfire=('loops',1,-24),flame=('loops',1,-16.5),jet=('loops',1,-19.5),wings=('loops',1,-20),wind=('loops',1,-19),slide=('loops',1,-19),absorb=('loops',1,-20.5),charge=('loops',1,-23),heart=('loops',1,-24),hum=('loops',1,-44),
 v8a=('motor',1,-27),v8b=('motor',1,-22),v8c=('motor',1,-18),v8d=('motor',1,-15.5),foura=('motor',1,-31),fourb=('motor',1,-25),fourc=('motor',1,-20),diesela=('motor',1,-24),dieselb=('motor',1,-20),dieselc=('motor',1,-17),road=('motor',1,-25),gravel=('motor',1,-23),turf=('motor',1,-26),skid=('motor',1,-17),wail=('motor',1,-9),static=('motor',1,-40),
 crickets=('rural',2,-40),hopper=('rural',1,-44),frogs=('rural',1,-36),flies=('rural',1,-42),leaves=('rural',1,-40),corn=('rural',1,-36),plain=('rural',1,-42),creek=('rural',1,-29),rails=('rural',1,-46),pumprun=('rural',1,-32),hose=('rural',1,-24),tick=('rural',1,-40),tock=('rural',1,-38),tune=('rural',1,-34))
PACKS=(('fire',128),('body',128),('loops',128),('motor',112),('rural',88))
spec_={**ONE,**LOOP}
def make(a):
    n,i,lufs,lp_=a;f=getattr(RU if spec_[n][0] in('motor','rural') and n!='rollthunder' else L,n);seed(sum(map(ord,n))*31+i);x=f(i) if len(inspect.signature(f).parameters) else f();x=np.asarray(x,'f8');x=x-x.mean()
    if not lp_:x=trim(x,-58,0,.03);x=fade(x,.0004,min(.12,len(x)/SR*.2))
    pk=np.abs(x).max();l=loud(x);want=lufs-l;room=-1.5-20*np.log10(pk) # store as loud as fits, soften lone spikes a little, keep the rest as playback gain
    push=min(max(room,min(want,room+7)),room+4) if want>room else room;y=limit(x*db(push),-1.5) if push>room else x*db(push);return n,i,y.astype('f4'),lufs-loud(y),USED.copy()
def pack(fn,items,out,rate):
    """silence, one sharp click to measure the decoder's delay by, then the sounds with gaps between them"""
    gap=int(.14*SR);click=np.zeros(int(.35*SR));c=int(.05*SR);click[c:c+3]=(.45,.9,.45);parts=[click];pos=len(click);ix=[]
    for n,i,x,g,lo in items:
        if lo:k=int(.09*SR);x2=np.concatenate([x[-k:],x,x[:k]]);ix.append((n,i,(pos+k)/SR,(pos+k+len(x))/SR,g));x=x2
        else:ix.append((n,i,pos/SR,len(x)/SR,g))
        parts+=[x,np.zeros(gap)];pos+=len(x)+gap
    y=np.concatenate(parts).astype('<f4');p=f'{out}/{fn}.mp3';subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-c:a','libmp3lame','-b:a',f'{rate}k','-compression_level','0',p],input=y.tobytes(),check=True)
    z=load(p);k=int(np.argmax(np.abs(z[:int(.2*SR)])));print(f'{fn}: {len(items)} sounds, {len(y)/SR:.1f} s, {os.path.getsize(p)/1e6:.2f} MB, decoder shift here {k-c-1} samples, peak after decoding {20*np.log10(np.abs(z).max()):.1f} dB');return ix
if __name__=='__main__':
    out=sys.argv[1];only=sys.argv[2] if len(sys.argv)>2 else None;os.makedirs(out,exist_ok=True);t0=time.time();jobs=[(n,i,l,k) for D,k in((ONE,0),(LOOP,1)) for n,(f,c,l) in D.items() for i in range(c) if not only or f==only]
    with Pool(4) as P:R_=P.map(make,jobs,chunksize=2)
    used=set().union(*[r[4] for r in R_]);idx={'one':{},'loop':{},'files':[]};spec={**ONE,**LOOP}
    old=f'{out}/index.json'
    if only and os.path.exists(old):idx=json.load(open(old))
    for fn,rate in PACKS:
        if only and fn!=only:continue
        if fn not in idx['files']:idx['files'].append(fn)
        for n,i,a,b,g in pack(fn,[(n,i,x,g,n in LOOP) for n,i,x,g,_ in R_ if spec[n][0]==fn],out,rate):
            D=idx['loop' if n in LOOP else 'one'];
            if i==0:D[n]=[fn]
            D[n].append([round(a,5),round(b,5),round(float(g),2)])
    json.dump(idx,open(old,'w'),separators=(',',':'))
    hot=[(n,i,round(float(g),1)) for n,i,x,g,_ in R_ if g>6];print('needs a lot of playback gain:',hot);print(round(time.time()-t0,1),'s')
