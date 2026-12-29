"""Puts the finished sounds into the game folder with one index for all of them.
usage: pack.py rendered_dir echo_dir game/assets/snd"""
import sys,json,shutil;from dsp import *
src,echo,out=sys.argv[1:4];os.makedirs(out,exist_ok=True);ix=json.load(open(src+'/index.json'));mus=json.load(open(src+'/music.json'));bufs={}
def peak(x):
    """seconds from the start of a sound to its loudest instant"""
    w=max(1,int(.008*SR));e=np.convolve(x**2,np.ones(w)/w,'same');return float(np.argmax(e)/SR)
for f in ix['files']:
    x=load(f'{src}/{f}.mp3');k=int(np.argmax(np.abs(x[:int(.2*SR)])));bufs[f]=(x,k/SR-.05-1/SR);shutil.copy(f'{src}/{f}.mp3',out)
for n,v in ix['one'].items():
    x,s=bufs[v[0]]
    for t in v[1:]:a=int((t[0]+s)*SR);t[:]=[*t[:3],round(peak(x[a:a+int(t[1]*SR)]),3)]
for n,t in mus['one'].items():ix['one'][n]=['music',[*t,0]]
for n,t in mus['loop'].items():ix['loop'][n]=['music',t]
shutil.copy(src+'/music.mp3',out);ix['files'].append('music');ix['click']=round(.05+1/SR,7)
for r in ('street','roof'):shutil.copy(f'{echo}/ir_{r}.wav',out)
json.dump(ix,open(out+'/index.json','w'),separators=(',',':'))
print({n:[t[3] for t in v[1:]] for n,v in ix['one'].items()});print(round(sum(os.path.getsize(out+'/'+f) for f in os.listdir(out))/1e6,2),'MB in',len(os.listdir(out)),'files')
