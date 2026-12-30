"""Turns recordings of the CMU motion capture database into the game's own poses: world rotations of 20 bones against a T-pose.
    python3 clips.py sheet out.png name[@t0-t1] ...     stick figures of a recording, to find the right part
    python3 clips.py build out.bin                      all clips of TABLE
Recordings (BVH) are read from $CMU (default sources/cmu/)."""
import os,sys,math,json,zlib
import numpy as np
SRC=os.environ.get('CMU',os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../sources/cmu/'))
B=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];BI={b:i for i,b in enumerate(B)};PAR=[-1,0,1,2,3,4,3,6,7,8,3,10,11,12,0,14,15,0,17,18]
FROM=['Hips','LowerBack','Spine','Spine1','Neck1','Head']+[s+n for s in('Left','Right') for n in('Shoulder','Arm','ForeArm','Hand')]+[s+n for s in('Left','Right') for n in('UpLeg','Leg','Foot')]
def bvh(name):
    t=open(SRC+name+'.bvh').read().split('MOTION');nm=[];par=[];off=[];st=[];end=False
    for l in t[0].split('\n'):
        w=l.split()
        if not w:continue
        if w[0] in('ROOT','JOINT'):nm.append(w[1]);par.append(st[-1] if st else -1);off.append(None);cur=len(nm)-1;end=False
        elif w[0]=='End':end=True
        elif w[0]=='{':st.append(cur if not end else -9)
        elif w[0]=='}':st.pop();end=False
        elif w[0]=='OFFSET' and not end:off[cur]=[float(x) for x in w[1:4]]
    L=t[1].strip().split('\n');D=np.array([l.split() for l in L[2:] if l.strip()],'f8');return nm,par,np.array(off),D[1:]
def rot(z,y,x):
    z,y,x=[np.radians(a) for a in(z,y,x)];cz,sz,cy,sy,cx,sx=np.cos(z),np.sin(z),np.cos(y),np.sin(y),np.cos(x),np.sin(x);R=np.empty(z.shape+(3,3));R[...,0,0]=cz*cy;R[...,0,1]=cz*sy*sx-sz*cx;R[...,0,2]=cz*sy*cx+sz*sx;R[...,1,0]=sz*cy;R[...,1,1]=sz*sy*sx+cz*cx;R[...,1,2]=sz*sy*cx-cz*sx;R[...,2,0]=-sy;R[...,2,1]=cy*sx;R[...,2,2]=cy*cx;return R
def world(name):
    nm,par,off,D=bvh(name);G=[];P=[]
    for i in range(len(nm)):
        R=rot(D[:,3+i*3],D[:,4+i*3],D[:,5+i*3])
        if par[i]<0:G.append(R);P.append(D[:,:3])
        else:G.append(G[par[i]]@R);P.append(P[par[i]]+np.einsum('nij,j->ni',G[par[i]],off[i]))
    return nm,off,np.stack(G,1),np.stack(P,1)
def between(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def quat(R): # n,3,3 -> n,4 (x,y,z,w)
    m=R.reshape(-1,3,3);t=m[:,0,0]+m[:,1,1]+m[:,2,2];q=np.empty((len(m),4))
    for k,(a) in enumerate(m):
        if t[k]>0:s=math.sqrt(t[k]+1)*2;q[k]=[(a[2,1]-a[1,2])/s,(a[0,2]-a[2,0])/s,(a[1,0]-a[0,1])/s,s/4]
        elif a[0,0]>a[1,1] and a[0,0]>a[2,2]:s=math.sqrt(1+a[0,0]-a[1,1]-a[2,2])*2;q[k]=[s/4,(a[0,1]+a[1,0])/s,(a[0,2]+a[2,0])/s,(a[2,1]-a[1,2])/s]
        elif a[1,1]>a[2,2]:s=math.sqrt(1+a[1,1]-a[0,0]-a[2,2])*2;q[k]=[(a[0,1]+a[1,0])/s,s/4,(a[1,2]+a[2,1])/s,(a[0,2]-a[2,0])/s]
        else:s=math.sqrt(1+a[2,2]-a[0,0]-a[1,1])*2;q[k]=[(a[0,2]+a[2,0])/s,(a[1,2]+a[2,1])/s,s/4,(a[1,0]-a[0,1])/s]
    return q.reshape(R.shape[:-2]+(4,))
def mat(q):
    x,y,z,w=np.moveaxis(q,-1,0);R=np.empty(q.shape[:-1]+(3,3));R[...,0,0]=1-2*(y*y+z*z);R[...,0,1]=2*(x*y-z*w);R[...,0,2]=2*(x*z+y*w);R[...,1,0]=2*(x*y+z*w);R[...,1,1]=1-2*(x*x+z*z);R[...,1,2]=2*(y*z-x*w);R[...,2,0]=2*(x*z-y*w);R[...,2,1]=2*(y*z+x*w);R[...,2,2]=1-2*(x*x+y*y);return R
# the game's own standard skeleton in hip heights (joint offsets from the parent in the T-pose), measured on the people of build.py
SK=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'skeleton.json')))
def fk(o,R):
    P=np.zeros(R.shape[:2]+(3,));P[:,0]=o+[0,1,0]
    for i in range(1,20):P[:,i]=P[:,PAR[i]]+np.einsum('nij,j->ni',R[:,PAR[i]],np.array(SK['off'][i]))
    return P
def poses(name):
    """R: frames x 20 rotation matrices against the T-pose, pos: hip place in hip heights (y above the floor), feet clearance"""
    nm,off,G,P=world(name);ix={n:i for i,n in enumerate(nm)};R=np.empty((len(G),20,3,3));T={'Arm':1,'ForeArm':1}
    kid={'LeftArm':'LeftForeArm','LeftForeArm':'LeftHand','RightArm':'RightForeArm','RightForeArm':'RightHand','LeftUpLeg':'LeftLeg','LeftLeg':'LeftFoot','RightUpLeg':'RightLeg','RightLeg':'RightFoot'}
    for i,(b,f) in enumerate(zip(B,FROM)):
        A=np.eye(3)
        if b in kid:td=np.array([1. if b[0]=='L' else -1.,0,0]) if 'Arm' in b else np.array([0,-1.,0]);A=between(td,off[ix[kid[b]]])
        R[:,i]=G[:,ix[f]]@A
    H=1.739+np.linalg.norm(off[ix['LeftLeg']])+np.linalg.norm(off[ix['LeftFoot']])
    # feet: lying flat while they stand
    fl=min(np.percentile(P[:,ix['LeftToeBase'],1],3),np.percentile(P[:,ix['RightToeBase'],1],3))
    for s,k in(('Left',16),('Right',19)):
        toe=P[:,ix[s+'ToeBase']];an=P[:,ix[s+'Foot']];v=np.r_[0,np.linalg.norm(np.diff(toe,axis=0),axis=1)];q=(v<np.percentile(v,30))&(toe[:,1]<fl+1.2)&(an[:,1]<np.percentile(an[:,1],45)+.4)
        if q.sum()<10:q=toe[:,1]<np.percentile(toe[:,1],15)
        d=np.einsum('nij,j->ni',G[q][:,ix[s+'Foot']],off[ix[s+'ToeBase']]);loc=np.einsum('nji,nj->ni',G[q][:,ix[s+'Foot']],np.stack([d[:,0],0*d[:,1],d[:,2]],1));m=np.median(loc/np.linalg.norm(loc,axis=1,keepdims=True),axis=0) # flat forward direction in the foot's own space
        up=np.median(np.einsum('nji,j->ni',G[q][:,ix[s+'Foot']],np.array([0,1.,0])),axis=0);m/=np.linalg.norm(m);up-=m*(m@up);up/=np.linalg.norm(up);yw=np.eye(3);A=np.stack([np.cross(up,m),up,m],1);R[:,k]=G[:,ix[s+'Foot']]@A
    pos=P[:,ix['Hips']]-[0,fl,0];h_an=np.percentile(np.minimum(P[:,ix['LeftFoot'],1],P[:,ix['RightFoot'],1]),5)-fl;H+=max(.3,h_an);low=np.minimum(P[:,ix['LeftToeBase'],1],P[:,ix['RightToeBase'],1])-fl;return R,pos/H,low/H
def yaw(R,frames=slice(None)): # facing of the hips
    f=R[frames,0][...,:,2].mean(0);return math.atan2(f[0],f[2])
def turn(R,pos,a):c,s=math.cos(-a),math.sin(-a);M=np.array([[c,0,s],[0,1,0],[-s,0,c]]);return M@R,pos@M.T
def sheet(out,items):
    import cv2
    rows=[]
    for it in items:
        n,_,rg=it.partition('@');R,pos,low=poses(n);t0,t1=[float(x) for x in rg.split('-')] if rg else(0,len(R)/120);step=max(.1,(t1-t0)/22);fr=[int(t*120) for t in np.arange(t0,t1,step)];fr=[f for f in fr if f<len(R)][:22];a=yaw(R,[fr[0]]);R,pos=turn(R,pos,a);o=pos-[0,1,0];o[:,[0,2]]-=o[fr[0],[0,2]];Q=fk(o[fr],R[fr]);im=np.full((206,56+len(fr)*58,3),255,'u1');cv2.putText(im,it,(4,16),0,.42,(0,0,0),1,cv2.LINE_AA);cv2.putText(im,'%.1fs'%(len(low)/120),(4,34),0,.42,(0,0,200),1,cv2.LINE_AA)
        for j,(f,p) in enumerate(zip(fr,Q)):
            for r,(u,w) in enumerate(((0,1),(2,1))): # front, side
                X=78+j*58+(p[:,u]-p[0,u])*48;Y=94+r*98-p[:,w]*48
                for i in range(1,20):
                    c=(200,80,0) if B[i].startswith('Left') else (0,80,220) if B[i].startswith('Right') else(40,40,40);cv2.line(im,(int(X[PAR[i]]),int(Y[PAR[i]])),(int(X[i]),int(Y[i])),c,2,cv2.LINE_AA)
                cv2.circle(im,(int(X[5]),int(Y[5]-5)),4,(40,40,40),1,cv2.LINE_AA)
            cv2.putText(im,'%.1f'%(f/120),(66+j*58,203),0,.32,(90,90,90),1,cv2.LINE_AA)
        rows.append(im)
    w=max(r.shape[1] for r in rows);cv2.imwrite(out,np.concatenate([np.pad(r,((0,4),(0,w-r.shape[1]),(0,0)),constant_values=230) for r in rows]))
if __name__=='__main__' and sys.argv[1]=='sheet':sheet(sys.argv[2],sys.argv[3:])
# ---------- the clips of the game ----------
# name: (recording, kind, from, to, options)   kind  gait: one stride, starts when the left foot lands / loop: repeats / once: plays one time
# options  fps, legs: take the standing legs of that recording (the actor stood oddly), face: seconds that define "forward", mirror, seam: length of the cross-fade
TABLE=dict(
    stand=('139_02','loop',.3,7.3,{}),stand_w=('113_21','loop',.4,10.4,{}),hips=('137_28','loop',17.9,22.9,dict(seam=.7)),wait_w=('137_23','loop',24.6,31.4,dict(seam=.8,face=(27,29))),strong=('137_41','loop',27.2,39.6,dict(seam=.8)),old=('137_32','loop',19.4,30.0,dict(seam=.8,mix=('139_02',.45))),
    walk=('07_01','gait',.2,2.5,{}),walk_b=('35_01','gait',.2,2.8,dict(half=1)),walk_w=('113_25','gait',.9,3.9,{}),walk_s=('137_42','gait',2.2,7.2,{}),walk_o=('137_33','gait',2.6,8.8,dict(mix=.5)),walk_x=('82_10','gait',1.7,4.4,{}),
    run=('09_01','gait',0,1.25,dict(half=1)),jog=('16_35','gait',0,1.38,{}),run_w=('113_07','gait',1.1,3.1,{}),flee=('127_06','gait',0,1.4,dict(half=1)),limp=('105_24','gait',6.4,14.5,{}),carry=('113_26','gait',6.3,9.2,{}),
    talk=('18_08','loop',9.3,16.9,dict(seam=.6)),story=('138_11','loop',1.5,3.6,dict(seam=.5,legs=1)),argue=('80_48','loop',1.4,8.2,dict(seam=.4)),laugh=('79_70','loop',.7,5.6,dict(seam=.4)),phone=('79_36','loop',1.95,2.95,dict(seam=.25,legs=1)),shrug=('113_16','once',.6,2.4,{}),
    sweep=('79_55','loop',1.3,4.3,dict(seam=.4)),rake=('79_87','loop',1.4,5.4,dict(seam=.4)),dig=('79_04','loop',1.15,6.1,dict(seam=.4,legs=.65)),potter=('79_27','loop',1.2,6.5,dict(seam=.4,legs=1)),wash=('79_44','loop',2.2,6.1,dict(seam=.4,legs=1)),chop=('79_01','loop',.35,3.95,dict(seam=.35)),
    coffee=('79_41','loop',1.4,8.2,dict(seam=.5,legs=1)),eat=('79_15','loop',1.1,6.2,dict(seam=.4,legs=1)),smoke=('80_28','loop',1.6,9.8,dict(seam=.5)),pay=('80_06','once',1.2,6.4,{}),pick=('137_27','once',5.0,7.3,dict(face=(5.6,6.4))),lift=('111_17','once',.2,2.9,{}),
    cry=('80_45','loop',1.9,11.4,dict(seam=.6)),cower=('79_73','loop',2.3,5.3,dict(seam=.4)),fright=('79_73','once',.35,2.4,{}),duck=('139_09','once',1.7,4.3,{}),low=('139_09','loop',2.35,3.15,dict(seam=.2)),dodge=('76_03','loop',1.0,8.3,dict(seam=.5)),
    signal=('13_26','loop',.6,11.4,dict(seam=.6,face=(5,7))),wave=('113_27','once',.3,2.2,dict(legs=1)),hail=('111_37','loop',.1,2.2,dict(seam=.25,legs=1)),
    seat=('111_09','loop',.1,2.5,dict(seam=.5)),seated=('113_15','loop',2.6,4.5,dict(seam=.4)),rise=('111_09','once',2.3,4.3,{}),drive=('79_76','loop',1.5,9.0,dict(seam=.5)),
    up_front=('139_16','once',.9,5.0,dict(face=(4.4,5.2))),up_back=('77_18','once',.9,6.9,dict(face=(5.6,6.9))),up_side=('114_02','once',3.9,11.4,dict(face=(10.5,11.5))),lie=('113_08','loop',6.3,8.6,dict(seam=.5,face=(0,.7))),
    bed=('114_11','once',8.6,20.6,dict(face=(20,21.2))),stretch=('113_23','once',.3,7.2,{}),
)
def nlerp(a,b,w):s=np.sign((a*b).sum(-1,keepdims=True));s[s==0]=1;q=a*(1-w)+b*s*w;return q/np.linalg.norm(q,axis=-1,keepdims=True)
_c={}
def get(n):
    if n not in _c:_c[n]=poses(n)
    return tuple(x.copy() for x in _c[n])
def strike(pos,name):
    """frames at which the left foot lands"""
    nm,off,G,P=world(name);ix={n:i for i,n in enumerate(nm)};rel=P[:,ix['LeftFoot']]-P[:,ix['Hips']];return rel
def gait(R,pos,low,t0,t1):
    a,b=int(t0*120),min(int(t1*120),len(R)-1);sub=slice(a,b);yw=np.unwrap([math.atan2(*(R[i,0][:,2][[0,2]])) for i in range(a,b)]);k=np.ones(61)/61;pad=np.pad(yw,30,mode='edge');sm=np.convolve(pad,k,'valid');RR=R[sub].copy();o=pos[sub].copy()
    vel=np.gradient(o,axis=0);d=o[-1]-o[0]
    for i in range(b-a):
        c,s=math.cos(-sm[i]),math.sin(-sm[i]);M=np.array([[c,0,s],[0,1,0],[-s,0,c]]);RR[i]=M@RR[i]
    Q=quat(RR);foot=np.einsum('nij,j->ni',RR[:,14],np.array([0,-.44,0]))+np.einsum('nij,j->ni',RR[:,15],np.array([0,-.45,0]));z=foot[:,2]
    best=None;N=len(Q);W=np.ones(20);W[[7,8,11,12]]=1.5;W[[14,15,17,18]]=4;W/=W.sum()
    for L in range(55,min(300,N-2)): # the lag after which the whole body looks the same again
        i=np.arange(0,N-L,2);x=np.abs((Q[i]*Q[i+L]).sum(-1));c=((1-x)*W).sum(1)+.15*np.abs(o[i,1]-o[i+L,1])+(z[i]*0);m=c.argmin();v=c[m]+L*4e-6
        amp=z[i[m]:i[m]+L];
        if np.ptp(amp)<.2:v+=.02
        if best is None or v<best[0]:best=(v,i[m],i[m]+L)
    e,i,j=best;n=j-i;path=np.linalg.norm(np.diff(o[i:j+1][:,[0,2]],axis=0),axis=1).sum();q=Q[i:j+1].copy();y=o[i:j+1,1].copy();l=low[a+i:a+j+1].copy();w=np.linspace(0,1,n+1)[:,None,None]
    # spread the difference between end and start over the cycle
    s=np.sign((q[0]*q[-1]).sum(-1,keepdims=True));dq=nlerp(q[-1],q[0]*s,.5)
    for f in range(n+1):
        u=f/n
        if u>.7:v=(u-.7)/.3;v=v*v*(3-2*v);src=max(i-(n-f),0);q[f]=nlerp(q[f],Q[src] if i-(n-f)>=0 else q[0],v if i-(n-f)>=0 else v);y[f]=y[f]*(1-v)+(o[src,1] if i-(n-f)>=0 else o[i,1])*v;l[f]=l[f]*(1-v)+(low[a+src] if i-(n-f)>=0 else low[a+i])*v
    # side to side of the hips against the straight path
    dirv=o[j]-o[i];dirv[1]=0;L=np.linalg.norm(dirv);dirv/=L;side=np.array([dirv[2],0,-dirv[0]]);sx=(o[i:j+1]-o[i])@side;sx-=np.linspace(0,sx[-1],n+1);sx-=sx.mean();off=np.stack([sx,y-1,0*y],1);q,off,l=q[:-1],off[:-1],l[:-1];f=np.einsum('nij,j->ni',mat(q[:,14]),np.array([0,-.44,0]))+np.einsum('nij,j->ni',mat(q[:,15]),np.array([0,-.45,0]));r=-int(f[:,2].argmax());return np.roll(q,r,0),np.roll(off,r,0),np.roll(l,r,0),n/120,path,e
MIR=[0,1,2,3,4,5,10,11,12,13,6,7,8,9,17,18,19,14,15,16]
def mirror(q):return q[...,MIR,:]*np.array([1,-1,-1,1])
def half(R,pos,low,t0,t1):
    """a stride made of one good step and its mirror image"""
    a,b=int(t0*120),min(int(t1*120),len(R)-1);yw=np.unwrap([math.atan2(*(R[i,0][:,2][[0,2]])) for i in range(a,b)]);k=np.ones(61)/61;sm=np.convolve(np.pad(yw,30,mode='edge'),k,'valid');RR=R[a:b].copy();o=pos[a:b].copy()
    for i in range(b-a):c,s=math.cos(-sm[i]),math.sin(-sm[i]);RR[i]=np.array([[c,0,s],[0,1,0],[-s,0,c]])@RR[i]
    Q=quat(RR);O=o-[0,1,0];O[:,[0,2]]=0;P=fk(O,RR);a0=1+sum(SK['off'][i][1] for i in (14,15,16));F=np.stack([np.stack([P[:,k]+np.einsum('nij,j->ni',RR[:,k],np.array([0,-a0,z])) for z in (-.035,.105)],1) for k in (16,19)],1);N=len(Q);y=F[...,1].reshape(N,4);m=y.argmin(1);fz=F[...,2].reshape(N,4);slip=-np.gradient(fz,axis=0)[np.arange(N),m]*120;W=np.ones(20);W[[7,8,11,12]]=1.5;W[[14,15,17,18]]=4;W/=W.sum();best=(9,);M=mirror(Q)
    for L in range(26,min(95,N-2)):
        for i in range(0,N-L,1):
            x=((1-np.abs((M[i]*Q[i+L]).sum(-1)))*W).sum()+((1-np.abs((M[min(i+3,N-1)]*Q[min(i+L+3,N-1)]).sum(-1)))*W).sum();g=y[i:i+L].min(1)-np.percentile(y,8);on=g<.02;v=slip[i:i+L][on]
            if on.sum()<8:continue
            c=x+.02*v.std()/max(v.mean(),.1)+(.05 if np.ptp(fz[i:i+L])<.3 else 0)
            if c<best[0]:best=(c,i,L)
    e,i,L=best;q=Q[i:i+L].copy();y1=o[i:i+L,1].copy();l=low[a+i:a+i+L].copy();dv=o[i+L]-o[i];dv[1]=0;path=np.linalg.norm(dv);dv/=path;side=np.array([dv[2],0,-dv[0]]);x=(o[i:i+L]-o[i])@side
    for f in range(L):
        u=f/L
        if u>.7 and i+f-L>=0:v=(u-.7)/.3;v=v*v*(3-2*v);q[f]=nlerp(q[f],M[i+f-L],v);y1[f]=y1[f]*(1-v)+o[i+f-L,1]*v;l[f]=l[f]*(1-v)+low[a+i+f-L]*v
        elif u>.7:v=(u-.7)/.3;v=v*v*(3-2*v);T=nlerp(M[i],Q[i+L],.5);q[f]=nlerp(q[f],nlerp(q[f],T,.5),v)
    x=x-np.linspace(x[0],x[-1],L);x-=x.mean();q=np.concatenate([q,mirror(q)]);off=np.stack([np.r_[x,-x],np.r_[y1,y1]-1,np.zeros(2*L)],1);l=np.r_[l,l];f=np.einsum('nij,j->ni',mat(q[:,14]),np.array([0,-.44,0]))+np.einsum('nij,j->ni',mat(q[:,15]),np.array([0,-.45,0]));r=-int(f[:,2].argmax());return np.roll(q,r,0),np.roll(off,r,0),np.roll(l,r,0),2*L/120,2*path,e
def resample(q,o,l,n,loop):
    m=len(q);t=np.arange(n)*(m/n if loop else (m-1)/(n-1));i=t.astype(int);f=(t-i);j=(i+1)%m if loop else np.minimum(i+1,m-1);return nlerp(q[i],q[j],f[:,None,None]),o[i]*(1-f[:,None])+o[j]*f[:,None],l[i]*(1-f)+l[j]*f
def make(n):
    rec,kind,t0,t1,k=TABLE[n];R,pos,low=get(rec);e=0;stride=0
    if 'face' in k:f0,f1=k['face'];a=yaw(R,slice(int(f0*120),int(f1*120)))
    else:a=yaw(R,slice(int(t0*120),int(t0*120)+30))
    if kind=='gait':
        q,o,l,d,stride,e=(half if k.get('half') else gait)(R,pos,low,t0,t1);fr=max(20,round(d*30));q,o,l=resample(q,o,l,fr,True)
        if 'mix' in k:q2,o2,l2,d2,s2,_=make('walk');q2,o2,l2=resample(q2,o2,l2,fr,True);w=1-k['mix'];q=nlerp(q,q2,w);o=o*(1-w)+o2*w;l=l*(1-w)+l2*w;d=d*(1-w)+d2*w;stride=stride*(1-w)+s2*w
        return q,o,l,d,stride,e
    R,pos=turn(R,pos,a);A,Z=int(t0*120),min(int(t1*120),len(R)-1);seam=int(min(k.get('seam',.4),(t1-t0)*.4)*120)
    if kind=='loop':
        qa=quat(R[max(0,A-60):Z+60]);b=(None,)
        for i in range(max(A-50,seam),A+51,5):
            for j in range(max(Z-50,i+int((t1-t0)*84)),min(Z+51,len(R)-1),5):
                x=np.abs((qa[min(i-max(0,A-60),len(qa)-1)]*qa[min(j-max(0,A-60),len(qa)-1)]).sum(-1));c=(1-x).mean()+.2*abs(pos[i,1]-pos[j,1])
                if b[0] is None or c<b[0]:b=(c,i,j)
        e,A,Z=b
    q=quat(R[A:Z+1]);o=pos[A:Z+1]-[0,1,0];l=low[A:Z+1].copy()
    if kind=='loop':
        c=o[:,[0,2]].mean(0);o[:,[0,2]]-=c;m=len(q)
        for f in range(seam):
            v=(f+1)/seam;v=v*v*(3-2*v);s=A-seam+f+1
            if s<0:continue
            i=m-seam+f;q[i]=nlerp(q[i],quat(R[s:s+1])[0],v);p=pos[s]-[0,1,0];p[[0,2]]-=c;o[i]=o[i]*(1-v)+p*v;l[i]=l[i]*(1-v)+low[s]*v
        q,o,l=q[:-1],o[:-1],l[:-1]
    else:o[:,[0,2]]-=o[-1 if n.startswith(('up','bed')) else 0,[0,2]]
    if 'legs' in k or 'mix' in k:
        S,sp,sl=get('139_02');S,sp=turn(S,sp,yaw(S,slice(40,80)));m=len(q);t=(np.arange(m)+36)%(len(S)-60);t=np.minimum(t,len(S)-1);sq=quat(S[36:37])[0]
        if 'legs' in k:
            w=float(k['legs']);sw=np.sin(np.arange(m)/m*2*np.pi)
            base=mat(sq);Rh=mat(q[:,0:1]);Rn=mat(nlerp(q[:,0:1],np.repeat(sq[None,0:1],m,0),w)) if w<1 else np.repeat(base[None,0:1],m,0);up=Rn@np.swapaxes(Rh,-1,-2)@mat(q[:,1:14]);q[:,1:14]=quat(up);q[:,0:1]=quat(Rn);q[:,14:]=nlerp(q[:,14:],np.repeat(sq[None,14:],m,0),w);so=sp[36]-[0,1,0];so[[0,2]]=0;o=o*(1-w)+so*w;l=l*(1-w)+sl[36]*w
        else:w=k['mix'][1];q=nlerp(q,np.repeat(sq[None],m,0),w);o[:,1]=o[:,1]*(1-w)+(sp[36,1]-1)*w
    fps=k.get('fps',15);d=len(q)/120;fr=max(6,round(d*fps));q,o,l=resample(q,o,l,fr,kind=='loop');return q,o,l,d,0,e
# The recorded people watched their feet and some stood turned aside. LOOK: how far up (degrees) a head points on the average; clips in KEEP stay as they were played.
LOOK=dict(sweep=-30,rake=-28,dig=-31,potter=-27,wash=-24,chop=-20,coffee=-10,eat=-14,smoke=-1,pay=-15,walk_x=-19,old=-6,walk_o=-6,carry=-6,drive=-3,run=-1,jog=-2,run_w=-2,laugh=2,strong=1,flee=-6,limp=-9)
KEEP={'pick','lift','duck','low','fright','cower','cry','up_front','up_back','up_side','lie','bed','stretch','rise','dodge'}
def straight(n,q,o):
    from scipy.spatial.transform import Rotation as Ro
    q=q.copy();o=o.copy();kind=TABLE[n][1];mean=lambda i:Ro.from_quat(q[:,i]).mean();head=lambda r:np.degrees(np.arctan2(*r.apply([0,0,1])[[0,2]]))
    if kind=='loop' and n not in('lie',):
        y=.5*(head(mean(0))+head(mean(3)));T=Ro.from_euler('y',-y,degrees=True);q=np.stack([(T*Ro.from_quat(q[:,i])).as_quat() for i in range(20)],1);o=T.apply(o)
    if n not in KEEP:
        c=mean(3);h=mean(5);k=mean(4);yw=head(c)+.2*(head(h)-head(c)) if kind!='gait' else 0;to=Ro.from_euler('YXZ',[yw,-LOOK.get(n,-3),0],degrees=True);C=to*h.inv();q[:,5]=(C*Ro.from_quat(q[:,5])).as_quat()
        half=Ro.concatenate([c,to]).mean(weights=[.45,.55]);D=half*k.inv();q[:,4]=(D*Ro.from_quat(q[:,4])).as_quat()
    return q,o
def ground(n,q,o,l,d,s):
    """gaits: the hips move a little faster and slower within every step so that the foot which carries the weight does not slide; returns the hips' place, the height of both feet in the air
    (running), the length of the stride and when each foot carries weight (from landing to toe-off, in parts of the stride; the end may lie beyond 1)"""
    kind=TABLE[n][1]
    if kind!='gait':return o,(l if n in KEEP else l*0),s,None
    N=len(q);R=mat(q);P=fk(o,R);a0=1+sum(SK['off'][i][1] for i in (14,15,16));dt=d/N;F=np.stack([np.stack([P[:,k]+np.einsum('nij,j->ni',R[:,k],np.array([0,-a0,z])) for z in (-.035,.105)],1) for k in (16,19)],1);Y=F[...,1];low=Y.min((1,2));vel=-(np.roll(F[...,2],-1,0)-np.roll(F[...,2],1,0))/(2*dt);air=n in('run','jog','flee','run_w');I=np.arange(N)
    y=Y.min(2);v=np.stack([vel[I,k,Y[:,k].argmin(1)] for k in (0,1)],1);base=np.percentile(low,30) if air else low;con=[];gap=.030 if air else .028
    for k in (0,1):
        c=(y[:,k]-base<gap)&(v[:,k]>.25*s/d);c=c|(np.roll(c,1)&np.roll(c,-1));best=(0,0);i=0
        while i<N:
            if c[i%N] and not c[(i-1)%N]:
                j=i
                while c[j%N] and j<i+N:j+=1
                if j-i>best[1]-best[0]:best=(i,j)
                i=j
            else:i+=1
        con.append(best)
    w=np.zeros((N,2))
    for k,(a,b) in enumerate(con):
        m=b-a
        for f in range(a,b):w[f%N,k]=max(w[f%N,k],min(1,(f-a+.5)/2,(b-f-.5+0)/3))
    on=w.sum(1)>0;vf=np.where(on,(w*v).sum(1)/np.maximum(w.sum(1),1e-6),0);t=np.arange(N);x=np.r_[t[on]-N,t[on],t[on]+N];vf=np.interp(t,x,np.r_[vf[on],vf[on],vf[on]]);lim=np.median(vf[on]);vf=np.clip(vf,.72*lim,1.35*lim);vf=(np.roll(vf,1)+2*vf+np.roll(vf,-1))/4;m=vf.mean();z=np.cumsum(vf-m)*dt;z-=z.mean();o=o.copy();o[:,2]=z
    if air:l=np.where(on,0,np.clip(low-base-.004,0,.07));l=(np.roll(l,1)+2*l+np.roll(l,-1))/4*np.where(on,0,1)
    else:l=l*0
    return o,l,m*d,[[round(a/N,3),round(b/N,3)] for a,b in con]
def build(out):
    H=dict(bones=B,clips={});body=[];at=0
    for n in TABLE:
        q,o,l,d,s,e=make(n);q,o=straight(n,q,o);s0=s;o,l,s,con=ground(n,q,o,l,d,s)
        for f in range(1,len(q)):sg=np.sign((q[f]*q[f-1]).sum(-1,keepdims=True));sg[sg==0]=1;q[f]*=sg
        A=np.concatenate([np.clip(np.rint(o*12000),-32767,32767),np.clip(np.rint(l[:,None]*12000),-32767,32767),np.rint(q.reshape(len(q),80)*32767)],1).astype('i2');D=A.copy();D[1:]=A[1:]-A[:-1];body.append(D.T.tobytes());H['clips'][n]=dict(n=len(q),d=round(d,3),k=TABLE[n][1],s=round(float(s),3),at=at);at+=len(q)*84
        if con:H['clips'][n]['c']=con
        print('%-9s %-7s %3d frames %.2f s  stride %.2f  seam %.4f  hip %.2f..%.2f'%(n,TABLE[n][0],len(q),d,s,e,o[:,1].min(),o[:,1].max()),con or '','air %.3f  hips +-%.3f  stride before %.2f'%(l.max(),np.ptp(o[:,2])/2,s0) if con else '')
    raw=b''.join(body);z=zlib.compress(raw,9);h=json.dumps(H,separators=(',',':')).encode();h+=b' '*(-len(h)%4);open(out,'wb').write(len(h).to_bytes(4,'little')+h+z);print(len(raw)>>10,'KB raw',(len(z)+len(h))>>10,'KB file')
def film(out,names):
    import cv2
    rows=[]
    for n in names:
        q,o,l,d,s,e=make(n);q,o=straight(n,q,o);R=mat(q);Q=fk(o,R);k=np.linspace(0,len(q)-1,min(20,len(q))).astype(int);im=np.full((206,56+len(k)*58,3),255,'u1');cv2.putText(im,n,(4,16),0,.42,(0,0,0),1,cv2.LINE_AA)
        for j,f in enumerate(k):
            p=Q[f]
            for r,u in enumerate((0,2)):
                X=78+j*58+(p[:,u])*48;Y=94+r*98-p[:,1]*48
                for i in range(1,20):cv2.line(im,(int(X[PAR[i]]),int(Y[PAR[i]])),(int(X[i]),int(Y[i])),(200,80,0) if B[i].startswith('Left') else (0,80,220) if B[i].startswith('Right') else(40,40,40),2,cv2.LINE_AA)
                cv2.circle(im,(int(X[5]),int(Y[5]-5)),4,(40,40,40),1,cv2.LINE_AA);cv2.line(im,(52+j*58,96+r*98),(106+j*58,96+r*98),(180,180,180),1)
        rows.append(im)
    w=max(r.shape[1] for r in rows);cv2.imwrite(out,np.concatenate([np.pad(r,((0,4),(0,w-r.shape[1]),(0,0)),constant_values=230) for r in rows]))
if __name__=='__main__':
    if sys.argv[1]=='build':build(sys.argv[2])
    if sys.argv[1]=='film':film(sys.argv[2],sys.argv[3:])
