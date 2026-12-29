"""Hats, masks, beards and gear for the people: shapes and pictures made here. Lengths in decimetres."""
import math,os
import numpy as np,cv2
from scipy.spatial import cKDTree
from PIL import Image,ImageDraw,ImageFont
FONTS=os.environ.get('FONTS') or os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../sources/signs/fonts'))+'/'
def text(c,s,x,y,size,col,font='BebasNeue-Regular.ttf',w=0):
    im=Image.fromarray((np.clip(c,0,1)*255).astype('u1'));d=ImageDraw.Draw(im);f=ImageFont.truetype(FONTS+font,size);d.text((x,y),s,font=f,fill=tuple(int(v*255) for v in col),anchor='mm',stroke_width=w,stroke_fill=tuple(int(v*255) for v in col));return np.asarray(im,'f4')/255
def make(kind,H,o,t):
    W,N,ss=t['weave'],t['noise'],t['ss'];ho=o.get('hatopt',{})
    if kind=='cap':
        parts=t['cap'](H,ho);txt=ho.get('text',('SORCH','FEED'));pc=ho.get('patch',(.93,.90,.80));ink=ho.get('ink',(.55,.10,.08))
        def paint(k,h,w):
            c=np.full((h,w,3),.90,'f4')*(1+.07*W(h,w,3))[...,None]
            if k=='crown':
                x=np.arange(w)/w
                for i in range(6):c*=(1-.30*np.exp(-((((x-i/6-1/12+.5)%1)-.5)*w/2.2)**2))[None,:,None]
                yy,xx=np.mgrid[0:h,0:w];m=(np.abs(xx-w/2)<w*.085)&(np.abs(yy-h*.63)<h*.19);c[m]=np.array(pc)/np.array(ho.get('col',(1,1,1)));c=text(c,txt[0],w/2,h*.56,int(h*.17),np.array(ink));c=text(c,txt[1],w/2,h*.72,int(h*.15),np.array(ink))
            else:
                y=np.arange(h)/h
                for q in(.08,.16,.24,.32):c*=(1-.14*np.exp(-((y-q)*h/1.4)**2))[:,None,None]
            g=N(h,w+16,40,5,4)[:,:w];f=np.clip(np.arange(w)/24,0,1);g=g*f+g[:,::-1]*(1-f);c*=(1-.16*ss(.5,.8,g)-.22*ss(.75,1.,np.linspace(1,0,h)[:,None]*np.ones(w))*(k=='crown'))[...,None];return c.astype('f4'),None
        return parts,paint,{'crown':4,'bill':4,'button':4},{'crown':.85,'bill':.8,'button':.85},{'crown':230,'bill':120,'button':12}
    if kind in('stetson','straw','fedora'):
        q=dict(stetson=dict(brim=1.02,curl=.55,h=1.15,dip=.26),straw=dict(brim=1.18,curl=.22,h=1.0,dip=.16),fedora=dict(brim=.62,curl=.16,h=1.0,dip=.24))[kind];parts=t['brimmed'](H,{**q,**ho})
        def paint(k,h,w):
            if k=='band':return np.full((h,w,3),.10 if kind!='straw' else .22,'f4')*np.array([1,.8,.62],'f4'),None
            yy,xx=np.mgrid[0:h,0:w]
            if kind=='straw':a=np.sin(xx*1.55)*np.sin(yy*1.55);c=(.80+.16*a*(((xx//2+yy//2)%2)*2-1)*.6)[...,None]*np.array([.83,.66,.38],'f4')
            else:c=np.repeat((.88*(1+.05*W(h,w,3)))[...,None],3,2)
            g=N(h,w,60,5,4);c=c*(1-.28*ss(.45,.8,g))[...,None]*np.array([1,.97,.92]);return c.astype('f4'),None
        T=0 if kind=='straw' else 4;return parts,paint,{'crown':T,'brim':T},{'crown':.88,'brim':.88,'band':.5},{'crown':170,'brim':190,'band':90}
    if kind=='helmet':
        parts=t['helmet'](H,ho)
        def paint(k,h,w):
            if k=='shield':c=np.zeros((h,w,3),'f4')+np.array([.62,.12,.08],'f4');c[int(h*.08):int(h*.92),int(w*.08):int(w*.92)]=(.05,.05,.05);c=text(c,'SORCHVILLE',w/2,h*.80,int(h*.13),(.92,.82,.5));c=text(c,'1',w/2,h*.48,int(h*.42),(.92,.82,.5));c=text(c,'F D',w/2,h*.18,int(h*.15),(.92,.82,.5));return c[::-1].copy() if ho.get('flip') else c,None
            c=np.zeros((h,w,3),'f4')+np.array([.07,.065,.06],'f4');g=N(h,w,30,8,4);c+=(.10*ss(.55,.8,g))[...,None]
            if k=='shell':
                x=np.arange(w)/w
                for i in range(8):
                    if i%2==0:pass
            return c,None
        return parts,paint,{},{'shell':.42,'shield':.5},{'shell':190,'shield':110}
def wrapuv(co,H):
    a=np.arctan2(co[:,0],co[:,2]-H.C[2]);y=co[:,1];return np.stack([a/(2*math.pi)+.5,(y-y.min())/(y.max()-y.min())],1)
def tent(co,F,body,H,n,ray,tris):
    """cloth over a face spans from nose to chin instead of showing every wrinkle: smoothed, but never inside the skin"""
    T=body[:,[[0,1,2],[0,2,3]]].reshape(-1,3,3);A=T[:,0].copy();E1=T[:,1]-T[:,0];E2=T[:,2]-T[:,0];ax=np.stack([np.zeros(len(co)),co[:,1],np.full(len(co),H.C[2]+.15)],1);d=co-ax;d[:,1]=0;l=np.linalg.norm(d,axis=1);d=d/np.maximum(l,1e-6)[:,None]
    r0=np.array([4.-ray(ax[i]+d[i]*4.,-d[i],A,E1,E2,4.) for i in range(len(co))]);r0=np.where(r0>.05,r0,l-.03);e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,3]],F[:,[3,0]]]);e=np.concatenate([e,e[:,::-1]]);m=len(co);k=np.bincount(e[:,0],minlength=m);rr=l.copy();cnt={}
    for q in np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,3]],F[:,[3,0]]]),1):cnt[tuple(q)]=cnt.get(tuple(q),0)+1
    edge=np.zeros(m,bool)
    for q,c in cnt.items():
        if c==1:edge[list(q)]=1
    an=np.abs(np.arctan2(d[:,0],d[:,2]));dy=co[:,1]-H.eye[1];free=~edge&(an<1.05)&(dy<-.10)&(dy>-1.75)
    if not free.any():return co
    for it in range(n):
        a=np.bincount(e[:,0],rr[e[:,1]],minlength=m)/np.maximum(k,1);rr=np.where(free,np.maximum(a,r0+.035),rr)
    return np.where(free[:,None],ax+d*rr[:,None],co)
def mask(kind,V,N,H,mh,t):
    ss=t['ss'];F=mh.FV;c=V[F].mean(1);n=N[F].mean(1);e=H.eye;b=(mh.REG[F]!=255).all(1);out=(n*(c-(H.C-[0,.6,0]))).sum(1)>-.05;y=c[:,1]-e[1];x=np.abs(c[:,0]);z=c[:,2];mo=e[1]-1.02
    def lips(v):return np.hypot(v[:,0]/.34,(v[:,1]-(e[1]-1.0))/.105)
    if kind=='balaclava':
        f=np.nonzero(b&(out|((x>.68)&(np.abs(y+.15)<.6)))&(y>-2.35)&(x<1.25)&~((z>e[2]-.3)&(np.hypot(x/.50,(y+.02)/.10)<1)))[0];off=np.full(len(V),.04);h,w=512,1024;c_=np.full((h,w,3),.80,'f4');yy,xx=np.mgrid[0:h,0:w];c_*=(1-.35*(np.sin(xx*1.05)*.5+.5)*(np.sin(yy*1.6+(xx//3%2)*3.14)*.5+.5))[...,None];c_*=(1+.05*t['weave'](h,w,2))[...,None]
        def edge(P):
            q=P-[0,e[1],0];s=((np.abs(q[...,0])/.60)**3.2+(np.abs(q[...,1]+.005)/.165)**3.2)**(1/3.2)-1;return np.where(q[...,2]>H.C[2]+.2,s*.20,1.)
        return f,off,c_,edge,4,.95,330
    if kind=='bandana':
        f=np.nonzero(b&out&(y<-.02)&(y>-2.6)&(x<1.05)&(z>H.C[2]-1.0)&~((x>.70)&(y>-.62)&(np.abs(z-H.C[2])<.55)))[0];off=.05+.10*np.exp(-(V[:,0]/.34)**2)*ss(e[1]-.55,e[1]-1.0,V[:,1])*(V[:,2]>H.C[2])+.12*ss(e[1]-1.15,e[1]-1.7,V[:,1])*(V[:,2]>H.C[2]);h,w=512,1024;r=np.random.default_rng(4);im=np.full((h,w,3),.86,'f4');im*=(1+.05*t['weave'](h,w,2))[...,None];q=(im*255).astype('u1').copy()
        for i in range(10):
            for k in range(26):
                p=(int((k+.5*(i%2))*w/26),int(i*h/10+20));a=(i*37+k*61)%360;cv2.ellipse(q,p,(11,6),a,0,300,(30,28,30),2,cv2.LINE_AA);cv2.circle(q,p,2,(30,28,30),-1,cv2.LINE_AA);cv2.circle(q,(p[0]+w//52,p[1]+h//20),2,(35,32,34),-1,cv2.LINE_AA)
        def edge(P):
            q=P-[0,e[1],0];a=np.abs(np.arctan2(q[...,0],q[...,2]-H.C[2]));up=-.30+.18*np.clip(a/1.4,0,1)**1.3-.05*np.exp(-(a/.16)**2);lo=-2.02+.62*np.clip(a/1.5,0,1)+.03*np.sin(a*21);return np.minimum(up-q[...,1],q[...,1]-lo)
        return f,off,q.astype('f4')/255,edge,4,.88,300
    raise KeyError(kind)
def surf(P,t,o,d):
    A,E1,E2=P;return t['ray'](np.asarray(o,'f8'),np.asarray(d,'f8'),A,E1,E2,30.)
def solid(ps,t):
    T=np.concatenate([q.co[t['tris'](q.F)] for q in ps]);return T[:,0].copy(),T[:,1]-T[:,0],T[:,2]-T[:,0]
def near(ps,co):
    A=np.concatenate([q.co for q in ps]);W=np.concatenate([q.W for q in ps]);d,i=cKDTree(A).query(co,k=4);w=1/(d+.05);return (W[i]*(w/w.sum(1,keepdims=True))[...,None]).sum(1).astype('f4')
def rbox(cx,cy,cz,a,w,h,d,r=.06,n=2):
    """box with round edges, turned about the upright axis"""
    P=[];F=[];S=[]
    m=4*(n+1)
    prof=[(r*(1-math.sin(i/n*math.pi/2)),r*(1-math.cos(i/n*math.pi/2))) for i in range(n+1)];rows=[(-h/2+q[1],q[0]) for q in prof[::-1][::-1]];rows=[(-h/2+r*(1-math.cos(i/n*math.pi/2)),r*(1-math.sin(i/n*math.pi/2))) for i in range(n+1)]+[(h/2-r*(1-math.cos(i/n*math.pi/2)),r*(1-math.sin(i/n*math.pi/2))) for i in range(n,-1,-1)]
    for y,ins in rows:
        for k,(sx,sz) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
            for i in range(n+1):
                b=(k+i/n)*math.pi/2;P.append([sx*(w/2-r)+math.cos(b)*(r-ins),y,sz*(d/2-r)+math.sin(b)*(r-ins)])
    R=len(rows)
    for j in range(R-1):
        for i in range(m):F.append([j*m+(i+1)%m,j*m+i,(j+1)*m+i,(j+1)*m+(i+1)%m])
    k=len(P);P+= [[0,-h/2,0],[0,h/2,0]]
    for i in range(m):F.append([i,(i+1)%m,k,k]);F.append([(R-1)*m+(i+1)%m,(R-1)*m+i,k+1,k+1])
    P=np.array(P);c,s=math.cos(a),math.sin(a);P=np.stack([P[:,0]*c+P[:,2]*s,P[:,1],-P[:,0]*s+P[:,2]*c],1)+[cx,cy,cz];return P,np.array(F)
def join(L):
    P=[];F=[];I=[];o=0
    for k,(p,f) in enumerate(L):P.append(p);F.append(f+o);I.append(np.full(len(p),k));o+=len(p)
    return np.concatenate(P),np.concatenate(F),np.concatenate(I)
def patchuv(co,I,n):
    """every part gets its own strip of the small picture"""
    uv=np.zeros((len(co),2));
    for k in range(n):m=I==k;q=co[m];d=q-q.min(0);s=max(1e-3,np.ptp(q,0).max());uv[m]=np.stack([(k+.1+.8*np.clip((d[:,0]+d[:,2])/(2*s),0,1))/n,.05+.9*np.clip(d[:,1]/s,0,1)],1)
    return uv
def extra(kind,V,H,mh,ps,t):
    ss=t['ss'];S=solid(ps,t);j=mh.joints(V);hip=(j['upperleg01.L____head']+j['upperleg01.R____head'])/2;chest=j['spine01____head'];wy=hip[1]+.95
    def ring(y,n=40,ax=None):
        c=np.array([0,y,hip[2]+.05]) if ax is None else ax;R=[]
        for i in range(n):
            a=i/n*2*math.pi;d=np.array([math.sin(a),0,math.cos(a)]);o=c+d*4.;R.append(4.-surf(S,t,o,-d))
        R=np.array(R);R=np.maximum(R,(np.roll(R,1)+np.roll(R,-1))/2);return c,.5*R+.25*(np.roll(R,1)+np.roll(R,-1))
    def band(y,h,off,n=40):
        c,R=ring(y,n);P=[];F=[]
        for y_,o_ in((-h/2,0.),(-h/2+.03,off),(h/2-.03,off),(h/2,0.)):
            for i in range(n):a=i/n*2*math.pi;P.append(c+np.array([math.sin(a)*(R[i]+o_+.01),y_,math.cos(a)*(R[i]+o_+.01)]))
        for k in range(3):
            for i in range(n):F.append([k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i])
        return np.array(P),np.array(F),c,R
    if kind=='dutybelt':
        P,F,c,R=band(wy,.42,.07);L=[(P,F)];n=len(R)
        def at(a,off):i=int(a/(2*math.pi)*n)%n;return c+np.array([math.sin(a)*(R[i]+off),0,math.cos(a)*(R[i]+off)])
        for a,w,h,d,dy in((-1.45,.36,1.25,.34,-.42),(-.75,.42,.62,.24,-.08),(.75,.42,.62,.24,-.08),(1.5,.50,.95,.30,-.2),(2.3,.40,.55,.22,-.05)):p=at(a,d/2+.05);L.append(rbox(p[0],p[1]+dy,p[2],a,w,h,d))
        p=at(-1.45,.26);L.append(rbox(p[0],p[1]+.32,p[2],-1.45,.22,.46,.26,.08));p=at(0,.09);L.append(rbox(p[0],p[1],p[2],0,.52,.40,.06,.02));co,F,I=join(L);uv=patchuv(co,I,len(L));h,w=64,64*len(L);c_=np.full((h,w,3),.045,'f4')+.04*t['noise'](h,w,10,3)[...,None];c_[:,-64:]=np.array([.62,.45,.18]);return co,F,F,uv,c_,None,0,.42,170,near(ps,co)
    if kind=='badge':
        y=chest[1]+.0;x=.78;z=4.-surf(S,t,(x,y,4.),(0,0,-1.));P=[[x,y,z+.075]];
        for i in range(10):a=i/10*2*math.pi;r=.20 if i%2==0 else .095;P.append([x+math.sin(a)*r,y+math.cos(a)*r,z+.045])
        F=[[0,(i+1)%10+1,i+1,i+1] for i in range(10)];co=np.array(P);F=np.array(F);uv=np.stack([(co[:,0]-x)/.4+.5,(co[:,1]-y)/.4+.5],1);return co,F,F,uv,np.full((16,16,3),1.,'f4')*np.array([.80,.60,.25],'f4'),None,0,.28,12,near(ps,co)
    if kind.startswith('apron'):
        nu,nv=18,26;y1=chest[1]+.25;y0=hip[1]-2.6;P=[];Z=np.zeros((nv+1,nu+1));X=np.zeros_like(Z);Y=np.zeros_like(Z)
        for j_ in range(nv+1):
            v=j_/nv;y=y1+(y0-y1)*v;hw=(.62+.10*v) if y>wy+.5 else .62+.95*ss(wy+.55,wy-.15,y)
            for i in range(nu+1):
                x=(i/nu*2-1)*hw;d=surf(S,t,(x,y,5.),(0,0,-1.));z=5.-d if d<29 else np.nan;X[j_,i],Y[j_,i],Z[j_,i]=x,y,z
        for j_ in range(nv+1):
            r=Z[j_];ok=~np.isnan(r);r[~ok]=np.interp(np.nonzero(~ok)[0],np.nonzero(ok)[0],r[ok]) if ok.any() else Z[j_-1];c=r.copy()
            for i in range(nu+1):c[i]=max(r[a]+(r[b]-r[a])*(i-a)/max(1,b-a) for a in range(i+1) for b in range(i,nu+1)) if Y[j_,0]<wy+.2 else r[i]
            Z[j_]=c
        for j_ in range(1,nv+1):
            if Y[j_,0]<hip[1]-.2:Z[j_]=np.maximum(Z[j_],Z[j_-1]*.97)
        raw=Z.copy();Z=cv2.dilate(Z.astype('f4'),np.ones((3,3),'u1'));Z=np.maximum(cv2.GaussianBlur(Z,(0,0),.9),raw+.02)+.085;co=np.stack([X,Y,Z],-1).reshape(-1,3);F=np.array([[j_*(nu+1)+i,(j_+1)*(nu+1)+i,(j_+1)*(nu+1)+i+1,j_*(nu+1)+i+1] for j_ in range(nv) for i in range(nu)]);co=np.concatenate([co,co-[0,0,.03]]);F=np.concatenate([F,F[:,::-1]+(nu+1)*(nv+1)]);uv=np.stack(np.meshgrid(np.linspace(0,1,nu+1),np.linspace(1,0,nv+1)),-1).reshape(-1,2);uv=np.concatenate([uv,uv]);b,Fb,_,_=band(wy,.22,.045);k=len(co);co=np.concatenate([co,b]);F=np.concatenate([F,Fb+k]);uv=np.concatenate([uv,np.stack([np.tile(np.linspace(.3,.7,40),4),np.repeat([.5,.52,.54,.56],40)],1)]);h,w=512,384;c=np.full((h,w,3),.90,'f4');c*=(1+.06*t['weave'](h,w,6))[...,None];g=t['noise'](h,w,60,11,4);c*=(1-.16*ss(.5,.75,g)*ss(.1,.5,np.linspace(0,1,h))[:,None])[...,None]*np.array([1,.96,.90]);yy,xx=np.mgrid[0:h,0:w];pk=((np.abs(xx-w/2)<w*.23)&(np.abs(yy-h*.60)<h*.085));ed=cv2.dilate(pk.astype('u1'),np.ones((5,5)))-pk.astype('u1');c[ed>0]*=.7;c[:,[3,4,w-5,w-4]]*=.75;return co,F,F,uv,c.astype('f4'),None,4,.9,250,near(ps,co)
    if kind=='glasses':
        L=[];ez=[]
        for s in(1,-1):
            c=j['eye.%s____head'%('L' if s>0 else 'R')];z=max(5.-surf(S,t,(c[0]*1.02+dx_,c[1]+dy_,5.),(0,0,-1.)) for dx_ in(-.12,0,.12) for dy_ in(.17,.21,-.20,-.24))+.05;ez.append(z);n=22;P=[];F=[]
            for i in range(n):
                a=i/n*2*math.pi;x=math.copysign(abs(math.cos(a))**.72,math.cos(a))*min(.245,abs(c[0])-.05);y=math.copysign(abs(math.sin(a))**.72,math.sin(a))*.185
                for k in range(4):b=k/4*2*math.pi;q=.019;P.append([c[0]*1.02+x*(1+math.cos(b)*q/.24),c[1]-.03+y*(1+math.cos(b)*q/.18),z+math.sin(b)*q-.10*(x/.245*s>0)*(x/.245)**2])
            for i in range(n):
                for k in range(4):F.append([i*4+k,i*4+(k+1)%4,((i+1)%n)*4+(k+1)%4,((i+1)%n)*4+k])
            L.append((np.array(P),np.array(F)));ear=j['head____head'];p0=np.array([c[0]*1.02+s*.245,c[1]+.02,z-.10]);p1=np.array([s*(H.rad(np.array([1,-.1,0.]))+.03),c[1]+.06,H.C[2]-.05]);T=[]
            for i in range(6):
                q=p0+(p1-p0)*(i/5);q[0]=s*max(abs(q[0]),(H.rad(np.array([1.,-.1,max(0,(q[2]-H.C[2]))]))*(1-.0*i)+.02) if i>1 else 0)
                for b in range(4):T.append(q+np.array([0,math.cos(b*math.pi/2)*.018,math.sin(b*math.pi/2)*.018*0]) +np.array([math.sin(b*math.pi/2)*.014,0,0]))
            L.append((np.array(T),np.array([[i*4+k,(i+1)*4+k,(i+1)*4+(k+1)%4,i*4+(k+1)%4] for i in range(5) for k in range(4)])))
        a=L[0][0].mean(0);b=L[2][0].mean(0);T=[]
        for i in range(4):
            q=np.array([.14*(1-2*i/3)*1.0,a[1]+.06,(a[2]+b[2])/2+.03])
            for k in range(4):T.append(q+[0,math.cos(k*math.pi/2)*.016,math.sin(k*math.pi/2)*.016])
        L.append((np.array(T),np.array([[i*4+k,i*4+(k+1)%4,(i+1)*4+(k+1)%4,(i+1)*4+k] for i in range(3) for k in range(4)])));co,F,I=join(L);return co,F,F,np.full((len(co),2),.5)+(co[:,:2]-co[:,:2].mean(0))*.05,np.full((8,8,3),1.,'f4')*np.array([.16,.10,.06],'f4'),None,0,.3,8,np.tile(t['HW'],(len(co),1))
    if kind=='airtank':
        y0,y1=chest[1]-3.0,chest[1]+.6;zb=min(-4.+surf(S,t,(x,y,-4.),(0,0,1.)) for x in(-.3,0,.3) for y in np.linspace(y0+.3,y1-.3,7));r=.78;P=[];F=[];n=18;pr=[(0,-.0),(.45,.02),(.72,.12),(.78,.35)]+[(.78,(y1-y0)*k) for k in(.3,.6,.85)]+[(.70,(y1-y0)*.93),(.42,(y1-y0)*.985),(.16,(y1-y0)*1.0),(.16,(y1-y0)*1.09),(0,(y1-y0)*1.09)]
        for rr,y in pr:
            for i in range(n):a=i/n*2*math.pi;P.append([rr*math.sin(a),y0+y,zb-r-.10+rr*math.cos(a)])
        for k in range(len(pr)-1):
            for i in range(n):F.append([k*n+i,k*n+(i+1)%n,(k+1)*n+(i+1)%n,(k+1)*n+i])
        L=[(np.array(P),np.array(F)),rbox(0,(y0+y1)/2-.2,zb-.08,0,1.7,3.0,.20,.08)];co,F,I=join(L);uv=patchuv(co,I,2);h,w=128,256;c=np.zeros((h,w,3),'f4')+np.array([.62,.50,.12],'f4');c[int(h*.30):int(h*.36)]=.1;c[int(h*.62):int(h*.68)]=.1;c[:,128:]=.05;W=np.zeros((len(co),ps[0].W.shape[1]),'f4');W[:,3]=1;return co,F,F,uv,c,None,0,.4,110,W
    raise KeyError(kind)
