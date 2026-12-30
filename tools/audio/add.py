"""Renders single packs again and puts them straight into the finished sound folder of the game.
usage: add.py game/assets/snd motor rural ..."""
import sys,json,tempfile;from build import *
from pack_peak import peak
if __name__=='__main__':
    out,names=sys.argv[1],sys.argv[2:];ix=json.load(open(out+'/index.json'));t0=time.time()
    with Pool(4) as P:R_=P.map(make,[(n,i,l,k) for D,k in((ONE,0),(LOOP,1)) for n,(f,c,l) in D.items() for i in range(c) if f in names],chunksize=2)
    for kind in('one','loop'):
        for n in[n for n,v in ix[kind].items() if v[0] not in('music',) and (n not in spec_ or v[0] in names)]:del ix[kind][n]
    ix['files']=[f for f in ix['files'] if f in dict(PACKS) or f=='music']
    for fn in names:
        if fn not in ix['files']:ix['files'].append(fn)
        L_=pack(fn,[(n,i,x,g,n in LOOP) for n,i,x,g,_ in R_ if spec_[n][0]==fn],out,dict(PACKS)[fn]);x=load(f'{out}/{fn}.mp3');k=int(np.argmax(np.abs(x[:int(.2*SR)])));s=k/SR-.05-1/SR
        for n,i,a,b,g in L_:
            D=ix['loop' if n in LOOP else 'one'];t=[round(a,5),round(b,5),round(float(g),2)]
            if n not in LOOP:q=int((a+s)*SR);t.append(round(peak(x[q:q+int(b*SR)]),3))
            if i==0:D[n]=[fn]
            D[n].append(t)
    json.dump(ix,open(out+'/index.json','w'),separators=(',',':'));used=sorted(set().union(*[r[4] for r in R_]));open('/tmp/used.txt','w').write('\n'.join(used)) if 0 else print('\n'.join('USED '+u for u in used))
    print('needs a lot of playback gain:',[(n,i,round(float(g),1)) for n,i,x,g,_ in R_ if g>8],round(time.time()-t0,1),'s')
