# Stage E: full PBR sets (albedo sRGB, normal GL, ORM = occlusion/roughness/metalness) for every part of the hero
import sys,numpy as np
from PIL import Image
from scipy import ndimage as nd
from paths import *
W=WORK;C=CLOTH;OUT=TEX
import os;os.makedirs(OUT,exist_ok=True);rng=np.random.default_rng(5)
J={'LArm':(.166,.038,1.503),'LFore':(.310,.060,1.258),'LHand':(.450,-.031,1.069)}
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1));g=nd.gaussian_filter
def noise(n,s,seed,wrap=True):r=np.random.default_rng(seed).standard_normal((n,n)).astype('f4');r=g(r,s,mode='wrap');return r/r.std()
def up(a,n):
    a=a.astype('f4');return a if a.shape[0]==n else np.stack([nd.zoom(a[...,i],n/a.shape[0],order=1) for i in range(a.shape[2])],-1)
def load(f,n=None):
    I=Image.open(f).convert('RGB');I=I if not n else I.resize((n,n),Image.LANCZOS);return np.asarray(I).astype('f4')[::-1]/255
def out(name,a,srgb=False,q=88):
    a=np.clip(a,0,1);a=a**(1/2.2) if srgb else a;Image.fromarray((a[::-1]*255+.5).astype('u1')).save(OUT+name+'.webp',quality=q,method=5)
def tile(a,n,k):# sample tiling image a at k tiles across n texels
    i=(np.arange(n)*k*a.shape[0]/n);x=i%a.shape[0];i0=x.astype(int);f=(x-i0)[:,None];b=np.stack([nd.uniform_filter1d(a[...,c],max(1,int(k*a.shape[0]/n)),axis=0,mode='wrap') for c in range(a.shape[2])],-1);b=np.stack([nd.uniform_filter1d(b[...,c],max(1,int(k*a.shape[0]/n)),axis=1,mode='wrap') for c in range(a.shape[2])],-1);return b[np.ix_(i0,i0)]
def slopes(H,P): # height in metres -> tangent-space slopes with the local texel size
    du=np.linalg.norm(np.gradient(P,axis=1),axis=-1);dv=np.linalg.norm(np.gradient(P,axis=0),axis=-1);m=np.median(du[du>0]);du=np.clip(du,m*.3,m*3);dv=np.clip(dv,m*.3,m*3);return -np.gradient(H,axis=1)/du,-np.gradient(H,axis=0)/dv
def nrm(sx,sy):l=np.sqrt(sx*sx+sy*sy+1);return np.stack([sx/l,sy/l,1/l],-1)*.5+.5
def sl(n):n=n*2-1;z=np.clip(n[...,2],.2,1);return n[...,0]/z,n[...,1]/z
def groove(d,w,dep):return -dep*np.exp(-(d/w)**2)
def stitch(d,s,off,pitch=.0045,w=.0009,h=.0007):# rows of thread each side of a seam
    H=0;M=0
    for o in off:
        on=ss(.12,.22,np.abs(((s/pitch)%1)-.5)*-1+.5+.0);r=np.exp(-((d-o)/w)**2)*on;H=H+h*r-.0003*np.exp(-((d-o)/(w*2))**2);M=np.maximum(M,r)
    return H,M
def garment(name):
    P=np.load(W+name+'_pos.npy');R=P.shape[0];ao=up(np.load(W+name+'_ao.npy'),R)[...,0];ao=g(ao,1.2);x,y,z=P[...,0],P[...,1],P[...,2];ax=np.abs(x);sg=np.where(x>0,1,-1)
    H=np.zeros((R,R),'f4');T=np.zeros((R,R),'f4');seam=np.zeros((R,R),'f4');lim=np.ones((R,R),bool)
    def add(d,s,where,off=(-.0042,.0042),dep=.0010,w=.0011):
        nonlocal H,T,seam
        h,m=stitch(d,s,off);k=where.astype('f4');H=H+k*(groove(d,w,dep)+h)*(np.abs(d)<.02);T=np.maximum(T,m*k);seam=np.maximum(seam,k*np.exp(-(d/.006)**2))
    if name=='jacket':
        A,F,Hn=[np.array(J[k]) for k in('LArm','LFore','LHand')];Q=np.stack([ax,y,z],-1);d1=(F-A)/np.linalg.norm(F-A);d2=(Hn-F)/np.linalg.norm(Hn-F);t1=(Q-A)@d1;t2=(Q-F)@d2;sl1=(ax>.13)&(t1>-.02);sleeve=(t1>.045)&(ax>.155)|((t1>.012)&(ax>.18))
        r1=Q-A-t1[...,None]*d1;ang=np.arctan2(r1[...,1],r1[...,2])*.065;add(t1-.018,ang,sl1&(ax>.145)&(z>1.30),off=(.0045,))
        body=~sleeve
        add(z-(1.405+.012*np.cos(x*9)),x,body&(y>.0),off=(.0045,-.0045));add(x,z,body&(y>.03)&(z<1.405)&(z>1.02),off=(-.0042,.0042))
        add(ax-(.108-.02*ss(1.1,1.4,z)+.03*ss(1.12,1.0,z)),z,body&(y>.03)&(z<1.405)&(z>1.02),off=(.0042,));add(z-(1.420-.05*(ax-.09)),x,body&(y<-.01)&(ax<.19)&(ax>.10),off=(-.0045,))
        add(y-.018,z,body&(z<1.27)&(z>1.02)&(ax>.12),off=(-.004,.004))
        r2=Q-F-t2[...,None]*d2;a2=np.arctan2(r2[...,1],r2[...,0]);add((a2+.4)*.055,t2,sleeve&(t2>.0)&(t2<.20),off=(.004,))
        # ribbed elbow panels
        e=np.where(t2>0,t2,t1-np.linalg.norm(F-A));rib=(e>-.055)&(e<.060)&sleeve&(r2[...,1]>-.012);k=ss(-.055,-.047,e)*ss(.060,.052,e)*ss(-.012,.002,r2[...,1])*rib;H+=k*.0016*np.abs(np.sin(np.pi*e/.0115))**.7;add(e+.055,ang,rib,off=(-.004,));add(e-.060,ang,rib,off=(.004,))
    if name=='pants':
        lx=np.interp(z,[.126,.567,1.02],[.152,.125,.095]);ly=np.interp(z,[.126,.567,1.02],[.042,-.001,-.007]);rx=(ax-lx);ry=y-ly;out_=(rx>0)&(np.abs(ry)<.03);add(ry,z,out_&(z<1.0),off=(-.0045,));add(ry,z,(rx<0)&(np.abs(ry)<.03)&(z<.86),off=(.004,-.004))
        add(x,z,(y<0)&(z>.90)&(z<1.03),off=(.0045,));add(x-.032*np.sqrt(np.clip((z-.915)/.1,0,1)),z,(y<-.02)&(z>.915)&(z<1.03)&(x>.008),off=(-.0035,.0035),dep=.0002);add(x,z,(y>0)&(z<1.05),off=(-.0042,.0042))
        add(z-(.985-.10*(.0)+.02*np.abs(x)),x,(y>.02)&(ax<.16),off=(-.004,.004))
        bx=np.maximum(np.abs(ax-.088)-.046,np.abs(z-.905)-.062);add(bx,x+z,(y>.02)&(np.abs(bx)<.012),off=(-.004,-.0085),dep=.0014)
        dsl=((ax-.105)*.90+(z-1.0)*.44)/1.0;add(dsl,z,(y<.0)&(z<1.02)&(z>.88)&(ax>.09),off=(.0045,.0085),dep=.0014)
        for zz in(.655,.485):add(z-zz-.0*ry,ry,(ry<.01)&(np.abs(z-zz)<.02),off=(.004,-.004))
    if name=='boots':
        lx=np.interp(z,[.03,.126,.18,.3],[.152,.152,.148,.143]);rx=ax-lx;add(np.where(z<.095,y+.128+.9*rx*rx/.05,9),rx,z<.095,off=(-.004,-.0075,));add(np.where(y>-.02,(y-.058)+.35*(z-.05)-.0,9),z,(z<.135)&(y>.0),off=(-.004,.0035))
        eye=np.abs(rx)-(.034-.004*ss(.12,.2,z));add(np.where((y<.02)&(z>.085),eye,9),z,(y<.02)&(z>.085)&(z<.28),off=(.004,.0075));add(rx,z,(y>.05)&(z>.10)&(z<.27),off=(-.010,.010),dep=.0003);add(z-.135-.25*np.clip(y+.02,0,.2),y,(y>-.03)&(np.abs(rx)>.02),off=(.004,-.004))
    sx,sy=slopes(H,P)
    if os.path.exists(W+name+'_normal.npy'):
        bx_,by_=sl(np.load(W+name+'_normal.npy').astype('f4'));sx+=bx_;sy+=by_
    else:bx_=by_=np.zeros((R,R),'f4')
    met={'jacket':1.405,'pants':1.444,'boots':.801}[name]
    cur=-(np.gradient(g(bx_,1.5),axis=1)+np.gradient(g(by_,1.5),axis=0));cur=g(cur,2);cur/=np.abs(cur).std()+1e-6;edge=ss(.6,2.6,cur);cav=ss(.5,2.6,-cur)
    big=noise(1024,40,3);big=nd.zoom(big,R/1024,order=1) if R!=1024 else big;mid=noise(1024,7,4);mid=nd.zoom(mid,R/1024,order=1) if R!=1024 else mid
    if name in('jacket','boots'):
        k=met/.20;n=tile(load(C+'leather_red_02_nor.jpg'),R,k);r=tile(load(C+'leather_red_02_rough.jpg'),R,k)[...,0];dx,dy=sl(n);amp=1.0 if name=='jacket' else .8;sx+=dx*amp;sy+=dy*amp;gr=(r-r.mean())/(r.std()+1e-6)
        crease=np.abs(noise(R,9,8));cr=np.exp(-(crease/.035)**2)*ss(-.3,1.2,big);sx-=np.gradient(g(cr,.8),axis=1)*.5;sy-=np.gradient(g(cr,.8),axis=0)*.5
        wear=np.clip(edge*.75+ss(.6,3.,noise(1024,2,40).repeat(R//1024,0).repeat(R//1024,1)*.7+.8*big)*.20+cr*.35,0,1)
        if name=='jacket':alb=np.stack([.0165+.002*gr,.0150+.0018*gr,.0145+.0017*gr],-1)*(1+.18*big[...,None]*.5)+wear[...,None]*np.array([.040,.032,.027]);rough=.43+.035*gr+.05*big-.10*edge+.16*wear*ss(.4,1,wear)+.12*cav
        else:
            toe=ss(-.10,-.19,y)*ss(.10,.03,z);wear=np.clip(wear+.5*toe*ss(-.4,1.2,mid),0,1);alb=np.array([.150,.066,.028])*(1+.10*gr+.16*big)[...,None]*(1-.35*cav[...,None]);alb=alb*(1-wear[...,None]*.6)+wear[...,None]*.6*np.array([.30,.165,.085]);mud=ss(.075,.02,z+.012*mid)[...,None];alb=alb*(1-.55*mud)+.55*mud*np.array([.060,.048,.036]);rough=.46+.04*gr+.05*big+.14*wear+.30*mud[...,0]
        alb=alb*(1-.55*seam[...,None])+T[...,None]*(np.array([.045,.042,.040]) if name=='jacket' else np.array([.42,.30,.16]))*.9
        rough=rough+.22*T
    else:
        rn,ro,ra=rip(1024);k=met/.05;n=tile(rn,R,k/2);dx,dy=sl(n);sx+=dx*.6;sy+=dy*.6;al=tile(ra,R,k/2)[...,0];fade=np.clip(edge*.8+ss(.6,2.2,mid*.6+big*.6)*.25,0,1);alb=np.stack([.0190+0*al,.0195+0*al,.0212+0*al],-1)*(al*1.0)[...,None]*(1+.12*big)[...,None]+fade[...,None]*np.array([.022,.022,.023]);dust=ss(.42,.30,z+.02*mid)[...,None];alb=alb*(1-.3*dust)+.3*dust*np.array([.055,.048,.040]);alb=alb*(1-.4*seam[...,None])+T[...,None]*np.array([.040,.040,.043]);rough=.86-.05*fade+.03*big
    out(name+'_c',alb,True);out(name+'_n',nrm(sx,sy),q=90);out(name+'_orm',np.stack([ao*(1-.35*seam)*(1-.3*cav),np.clip(rough,.05,1),0*ao],-1));print(name)
def weave(n,cells,rng_=1):
    i=np.arange(n)*cells/n;X,Y=np.meshgrid(i,i);ov=((np.floor(X)+np.floor(Y))%2)>0;fx,fy=X%1-.5,Y%1-.5;hw=np.sqrt(np.clip(1-(fy*2)**2*.95,0,1))*(.6+.4*np.cos(fx*np.pi));hf=np.sqrt(np.clip(1-(fx*2)**2*.95,0,1))*(.6+.4*np.cos(fy*np.pi));return np.where(ov,hw,hf),ov
def rip(n):# ripstop: fine weave with a raised grid; tile = 100 mm
    h,ov=weave(n,128);i=np.arange(n)*16/n;X,Y=np.meshgrid(i,i);gx=np.exp(-(((X%1)-.5)/.075)**2);gy=np.exp(-(((Y%1)-.5)/.075)**2);r=np.maximum(gx,gy);H=h*.55+r*1.3+.10*noise(n,1,2);sx,sy=-np.gradient(H,axis=1)*.8,-np.gradient(H,axis=0)*.8
    v=1+.10*noise(n,2,6);a=(.55+.5*h)*v*(1+.35*r);return nrm(sx,sy),np.stack([.6+.4*h,.85-.05*r,0*h],-1),np.repeat(a[...,None],3,-1)
def tiles():
    n=512
    def put(nm,alb,N,orm):out(nm+'_c',alb,True);out(nm+'_n',N,q=90);out(nm+'_orm',orm)
    ln=load(C+'leather_red_02_nor.jpg',n);lr=load(C+'leather_red_02_rough.jpg',n)[...,0];gr=(lr-lr.mean())/lr.std();b=noise(n,24,1);w=ss(.6,2.8,noise(n,1.6,2)*.8+.7*b)*.45
    sx,sy=sl(ln);put('leather',np.stack([.0165+.002*gr,.0150+.0018*gr,.0145+.0017*gr],-1)+w[...,None]*.6*np.array([.040,.032,.027]),nrm(sx*1.1,sy*1.1),np.stack([np.clip(.95+.05*gr,0,1),np.clip(.42+.035*gr+.04*b+.08*w,0,1),0*b],-1))
    put('bootleather',np.array([.150,.066,.028])*(1+.10*gr+.14*b)[...,None]+w[...,None]*.5*np.array([.12,.075,.04]),nrm(sx,sy),np.stack([np.clip(.95+.05*gr,0,1),np.clip(.46+.04*gr+.05*b+.1*w,0,1),0*b],-1))
    a,o,c=rip(1024);z=lambda q:np.asarray(Image.fromarray((np.clip(q,0,1)*255).astype('u1')).resize((n,n),Image.LANCZOS)).astype('f4')/255
    put('ripstop',z(np.clip(c*.5,0,1))*2*np.array([.0190,.0195,.0212])*(1+.1*b)[...,None],a[::2,::2]*.5+z(a)*.5,z(o))
    jn=load(C+'cotton_jersey_nor.jpg',n);jr=load(C+'cotton_jersey_rough.jpg',n)[...,0];jd=load(C+'cotton_jersey_diff.jpg',n).mean(-1);sx,sy=sl(jn);v=jd/g(jd,20,mode='wrap');put('jersey',np.array([.0155,.0155,.0165])*(v**3)[...,None]*(1+.08*b)[...,None],nrm(sx*2.2,sy*2.2),np.stack([np.clip(v,0,1),np.clip(.88+.3*(jr-jr.mean()),0,1),0*b],-1))
    sc=np.zeros((n,n),'f4');r=np.random.default_rng(3)
    for _ in range(260):
        x0,y0,a,l=r.uniform(0,n),r.uniform(0,n),r.uniform(0,6.28),int(r.uniform(20,160));t=np.arange(l);sc[(y0+t*np.sin(a)).astype(int)%n,(x0+t*np.cos(a)).astype(int)%n]+=r.uniform(.2,1)
    sc=g(sc,.6,mode='wrap');m=noise(n,3,5);dark=.6*ss(.0,2.6,noise(n,5,9)*.6+noise(n,20,10)*.8);H=-sc*.8+.05*m;put('metal',np.array([.50,.485,.46])*(1-.45*dark)[...,None]*(1+.05*m)[...,None],nrm(-np.gradient(H,axis=1),-np.gradient(H,axis=0)),np.stack([1-.4*dark,np.clip(.27+.22*dark+.25*sc+.02*m,.1,1),1-.25*dark],-1))
    i=np.arange(n)*32/n;X,Y=np.meshgrid(i,i);dm=np.clip(np.abs(((X+Y)/2%1)-.5)+np.abs(((X-Y)/2%1)-.5),0,.7);H=g(np.minimum(dm*4,1.4),1.2,mode='wrap')+.12*noise(n,1.2,7);put('rubber',np.array([.0125,.0125,.0130])*(1+.15*b)[...,None]+w[...,None]*.018,nrm(-np.gradient(H,axis=1)*.45,-np.gradient(H,axis=0)*.45),np.stack([np.clip(.55+.4*H/1.4,0,1),np.clip(.66+.05*b+.1*w,0,1),0*b],-1))
    i=np.arange(n)*48/n;X,Y=np.meshgrid(i,i);tw=np.abs(np.sin(np.pi*(X+Y*.5)))*.7+np.abs(np.sin(np.pi*Y))*.5;H=tw+.15*noise(n,1,8);put('webbing',np.array([.022,.0215,.021])*(.5+.7*tw)[...,None],nrm(-np.gradient(H,axis=1)*.7,-np.gradient(H,axis=0)*.7),np.stack([np.clip(.5+.5*tw,0,1),.82-.06*tw,0*b],-1));print('tiles')
def head(): # photo skin (CC0) + stubble, pores, creases and a scalp under the hair
    R=2048;a=load(W+'head_src.png',R)**2.2;P=up(np.load(W+'head_pos.npy'),R);ao=g(up(np.load(W+'head_ao.npy'),R)[...,0],3);x,y,z=P[...,0],P[...,1],P[...,2];ok=(np.abs(P).sum(-1)>.1).astype('f4');ix=nd.distance_transform_edt(a.sum(-1)<.02,return_indices=True)[1];a=a[ix[0],ix[1]];ax=np.abs(x);front=ss(.0,-.05,y)
    lum=a.mean(-1,keepdims=True);lo=np.stack([g(a[...,c],26) for c in range(3)],-1);hi=np.clip(a/np.maximum(lo,1e-3),.3,2);flat=lo.mean(-1)[...,None];med=np.median(a[(z>1.66)&(z<1.72)&(y<-.07)&(ax<.06)&(ax>.02)],axis=0);a=lo**.90*med**.10*hi**1.45 # stronger local detail
    lum=a.mean(-1,keepdims=True);a=lum+(a-lum)*.80;a*=np.array([.80,.83,.85])
    mo=noise(R,9,11);mf=noise(R,1.7,12);a*=(1+.030*mo+.022*mf)[...,None]
    red=(np.exp(-((ax-.044)/.017)**2-((z-1.684)/.016)**2)*.9+np.exp(-(x/.014)**2-((z-1.684)/.014)**2)+.7*ss(.066,.076,ax)*ss(.02,.0,np.abs(y)))*ok;a*=1-np.clip(red,0,1)[...,None]*np.array([.0,.055,.05])
    fr=g((noise(R,1.6,13)>3.2).astype('f4'),1.1)*np.exp(-((z-1.695)/.03)**2)*front;a*=1-np.clip(fr*1.1,0,.30)[...,None]*np.array([.6,.9,1.1])
    bd=ss(1.672,1.655,z+np.clip(ax-.035,0,1)*-.55)*ss(1.585,1.606,z)*ss(.035,.005,y);lipm=np.exp(-((z-1.6525)/.0085)**2-((x)/.026)**2)*front;bd=np.clip(bd*(1-1.3*lipm),0,1);bd*=.55+.45*np.maximum(np.exp(-((z-1.665)/.006)**2-(x/.03)**2),np.exp(-((z-1.625)/.016)**2-(x/.028)**2))
    n1=noise(R,.95,15);st=ss(.9,2.2,n1)*bd;a*=1-bd[...,None]*np.array([.20,.165,.125]);a*=1-.58*st[...,None]
    az=np.abs(np.arctan2(x,-(y+.022)));hl=np.interp(az,[0,.35,.65,.90,1.06,1.15,1.30,1.38,1.6,1.80,1.95,2.1,2.5,3.15],[1.789,1.790,1.789,1.778,1.754,1.722,1.714,1.734,1.738,1.731,1.710,1.691,1.664,1.650]);sc=ss(-.004,.016,z-hl+.0030*mo+.0022*mf)*(.62+.38*ss(.006,.030,z-hl));part=.20*np.exp(-((x-.0011*np.sin(y*95)-.0006*np.sin(y*260))/.0006)**2)*(y<.05)*(z>1.77);sc=np.clip(sc*(1-part),0,1);hs=np.array([.050,.030,.019])*(1+.3*mf[...,None]);a=a*(1-.93*sc[...,None])+.93*sc[...,None]*hs
    br=np.exp(-((z-(1.7315+.10*(ax-.028)*(ax<.04)-.35*np.clip(ax-.040,0,1)))/.0035)**2)*ss(.010,.018,ax)*ss(.058,.046,ax)*front;a*=1-.16*br[...,None]
    p1=noise(R,1.25,21);p2=noise(R,2.4,22);p3=noise(R,5,24);nose=np.exp(-(x/.022)**2-((z-1.685)/.02)**2)*front;pore=(np.minimum(p1+.6,0)*.9+np.minimum(p2+.5,0)*.8)*(.55+.6*nose+.35*np.exp(-((ax-.03)/.02)**2-((z-1.685)/.022)**2));L=g(a.mean(-1),.8);dt=(L-g(L,7))/np.maximum(g(L,7),.02)
    H=pore*3.0e-5*(1-lipm)+dt*1.1e-4*(1-sc)*(1-st)+p3*1.2e-5+lipm*noise(R,1.1,23)*1.6e-5+st*3.5e-5+sc*mf*6e-5
    for zc,am,wd in((1.752,.00012,.0011),(1.7605,.00010,.0012),(1.769,.00008,.0012)):H-=am*np.exp(-((z-zc-.0025*np.sin(x*60)-.0008*mo)/wd)**2)*ss(.048,.02,ax)*front # faint forehead lines
    sx,sy=slopes(H*ok,P);oil=np.maximum(nose,np.exp(-(x/.03)**2-((z-1.765)/.02)**2)*front);rough=.52-.10*oil-.17*lipm+.035*mo*.5+.05*np.clip(-pore,0,1)+.2*sc+.08*bd
    out('head_c',a,True,92);out('head_n',nrm(np.clip(sx,-1,1),np.clip(sy,-1,1)),q=90)
    out('head_orm',np.stack([.35+.65*ao,np.clip(rough,.2,1),np.clip(ss(.070,.079,ax)*ss(1.655,1.665,z)*ss(1.75,1.742,z)+.35*np.exp(-((ax-.016)/.006)**2-((z-1.682)/.008)**2)*front,0,1)],-1));np.save(W+'tone.npy',np.median(a[(z<1.60)&(z>1.57)&(ax<.05)],axis=0));print('head',np.load(W+'tone.npy'))
def hands():
    R=1024;P=np.load(W+'hands_pos.npy');ao=g(up(np.load(W+'hands_ao.npy'),R)[...,0],1.5);n=load(MODELS+'body_normal.png',R) if os.path.exists(MODELS+'body_normal.png') else load(W+'hand_n.png',R);Image.fromarray((n[::-1]*255).astype('u1')).save(W+'hand_n.png')
    tone=np.array([.52,.335,.262]);ax,y,z=np.abs(P[...,0]),P[...,1],P[...,2];Hn=np.array(J['LHand']);d=np.linalg.norm(np.stack([ax,y,z],-1)-Hn,axis=-1);tip=ss(.13,.19,d);kn=np.exp(-((d-.095)/.012)**2)*.6+np.exp(-((d-.128)/.008)**2)*.4;mo=noise(R,7,31);mf=noise(R,1.6,32);a=tone*(1+.05*mo+.03*mf)[...,None]*(1-(tip*.22+kn*.20)[...,None]*np.array([.0,.9,.8]))*(.62+.38*ao)[...,None]
    ve=np.exp(-(noise(R,16,33)/.05)**2)*ss(.02,.05,d)*ss(.11,.08,d);a=a*(1-.12*ve[...,None]*np.array([1,.5,.2]));H=np.minimum(noise(R,1.3,34),0)*4e-5+np.abs(noise(R,3,35))*-2e-5+ve*2e-4;sx,sy=slopes(H,P);bx,by=sl(n);out('hands_c',a,True,90);out('hands_n',nrm(bx*1.1+np.clip(sx,-.6,.6),by*1.1+np.clip(sy,-.6,.6)),q=90);out('hands_orm',np.stack([.3+.7*ao,np.clip(.54+.03*mo-.10*tip,0,1),0*ao],-1));print('hands')
def eye():
    from PIL import Image as I
    M=I.open(MH+'eyes_brown.png').convert('RGBA').resize((1024,1024));m=np.asarray(M).astype('f4')[::-1]/255;c=m[...,:3]**2.2;al=m[...,3];R=1024
    sat=(c.max(-1)-c.min(-1))/(c.max(-1)+1e-3);ir=np.zeros((R,R),'f4');yy,xx=np.mgrid[0:R,0:R];cy=1-yy/R;cx=xx/R
    for u,v in((.708,.2975),(.2905,.711)):
        r=np.hypot(cx-u,cy-v)/.1165;ir=np.maximum(ir,ss(1.02,.95,r));L=c.mean(-1)*ss(1.03,.9,r);k=ss(1.02,.93,r);fib=np.clip(c.mean(-1)/.045,0,2.2)*ss(.33,.40,r);am=np.exp(-((r-.52)/.16)**2);iris=(np.array([.085,.042,.020])+am[...,None]*np.array([.105,.055,.018]))*fib[...,None]*(1-.75*ss(.78,1.,r))[...,None];c=c*(1-k[...,None])+iris*k[...,None]
        rr=r*.1165;c=np.where((r>1)[...,None]&(rr<.29)[...,None],c*np.array([.80,.76,.73])*(1-.25*ss(.13,.27,rr))[...,None],c)
    H=g(c.mean(-1),1)*ir*14;I.fromarray((np.dstack([np.clip(c,0,1)**(1/2.2),al])[::-1]*255+.5).astype('u1'),'RGBA').save(OUT+'eye_c.webp',quality=92,method=5);out('eye_n',nrm(-np.gradient(H,axis=1),-np.gradient(H,axis=0)));out('eye_orm',np.stack([al*0+1,.30-.05*ir,0*al],-1))
    for n,f in(('lash','eyelashes_eyelashes01'),('brow','eyebrows_eyebrow012')):
        m=np.asarray(I.open(MH+f+'.png').convert('RGBA')).astype('f4')[::-1]/255;al=m[...,3];R=al.shape[0];c=np.zeros((R,R,3),'f4')+(np.array([.012,.008,.006]) if n=='lash' else np.array([.055,.030,.017]))*(.7+.6*noise(R,1.2,3)[...,None]*.3);H=g(al,.8)*2.2;I.fromarray((np.dstack([np.clip(c,0,1)**(1/2.2),al])[::-1]*255+.5).astype('u1'),'RGBA').save(OUT+n+'_c.webp',quality=90,method=5);out(n+'_n',nrm(-np.gradient(H,axis=1),-np.gradient(H,axis=0)));out(n+'_orm',np.stack([al*0+1,al*0+.55,0*al],-1))
    print('eye lash brow')
def hair():
    for a,b in(('hair','hair_c'),('hair_n','hair_n'),('hair_orm','hair_orm')):Image.open(W+a+'.png').save(OUT+b+'.webp',quality=90,method=5,alpha_quality=95)
    print('hair')
for w in sys.argv[1:]:
    garment(w) if w in('jacket','pants','boots') else globals()[w]()
