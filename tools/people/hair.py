"""Grows hair in strand cards, the way the hero's hair is made, on any head: styles of a farm county in 1994, beards, moustaches and brows.
Lengths in decimetres. A card is a row of points on the way of a lock; the game widens the cards when it draws fewer of them."""
import math,numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.spatial import ConvexHull
def ss(a,b,x):
    t=(x-a)/(b-a);t=0. if t<0 else 1. if t>1 else t;return t*t*(3-2*t)
HA=[0,.35,.70,.92,1.06,1.16,1.30,1.40,1.6,1.80,1.95,2.1,2.5,3.15];HZ=[.80,.80,.76,.66,.44,.10,-.06,.14,.20,.10,-.12,-.32,-.58,-.70]
class Scalp:
    def __init__(s,V,F,N,H,seed):
        s.H=H;s.r=np.random.default_rng(seed);s.k=(H.top-H.eye[1])/1.27;s.E=H.eye[1];s.C=Vector((0,s.E+.28*s.k,H.C[2]-.12));m=(V[F][:,:,1].min(1)>s.E-2.6)&(np.abs(V[F][:,:,0]).max(1)<1.3);s.F=F[m];s.V=V;s.T=BVHTree.FromPolygons(V.tolist(),s.F.tolist())
        P=H.P;P=P[~((np.abs(P[:,0])>.735)&(P[:,1]<s.E+.42))];h=ConvexHull(P);n=h.equations[:,:3];t=h.simplices.copy();c=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]]);fl=(c*n).sum(1)<0;t[fl]=t[fl][:,::-1];s.SH=BVHTree.FromPolygons(P.tolist(),t.tolist());s.ears=(np.abs(H.P[:,0]).max())
        c=V[s.F].mean(1);a=np.linalg.norm(np.cross(V[s.F[:,2]]-V[s.F[:,0]],V[s.F[:,3]]-V[s.F[:,1]]),axis=1)/2;s.fc,s.fa=c,a
        s.G=[];s.cards=[];s.kill=None;s.kind='';s.tie=None
    def ang(s,p):return abs(math.atan2(p[0],p[2]-s.C.z))
    def line(s,p,dz=0.):return (p[1]-s.E)/s.k-float(np.interp(s.ang(p),HA,HZ))-dz
    def skin(s,q):h=s.T.find_nearest(q);return h[0],h[1],(q-h[0]).dot(h[1])
    def shell(s,q):h=s.SH.find_nearest(q);n=(h[1]*.6+(q-s.C).normalized()*.4).normalized();return h[0],n,(q-h[0]).dot(h[1])
    def R(s,a,b):return float(s.r.uniform(a,b))
    def roots(s,n,keep,weight=None):
        """n points on the skin where keep(p) > 0"""
        ok=np.array([keep(p) for p in s.fc]);w=s.fa*(ok>-.05)*(weight(s.fc) if weight else 1);cum=np.cumsum(w)/max(w.sum(),1e-9);out=[];t=0
        while len(out)<n and t<n*12:
            t+=1;f=s.F[min(len(cum)-1,int(np.searchsorted(cum,s.r.random())))];q=s.r.dirichlet((1,1,1,1));p=Vector((s.V[f]*q[:,None]).sum(0))
            if keep(p)<s.R(-.02,.05) or s.kill and s.kill(p)<s.R(-.02,.06):continue
            h=s.T.find_nearest(p);out.append((h[0],h[1]))
        return out
    def grow(s,p,nr,L,field,lift,n,curl=(0,1),tight=.17,free=0.,up=.6,clump=None,shell=None):
        """follows the field over the skull; lift is the height above it; curl (radius, turns per dm)"""
        q=p+nr*.004;P=[p-nr*.02];st=L/(n*3);D=Vector(field(q,0.));d=(D.normalized()*(1-up*.5)+nr*up).normalized() if D.length>1e-6 else nr.copy();sh=(L>.5) if shell is None else shell;ph=s.R(0,6.28);cx=Vector((0,0,0));k=1-math.exp(-st/tight);fallen=0
        for i in range(1,n*3+1):
            t=i/(n*3);h,nn,dist=(s.shell if sh else s.skin)(q);F=Vector(field(q,t));low=q.y<s.E-.55*s.k or fallen
            if low and L>1.:
                fallen=1;d=(d*(1-k*.8)+F.normalized()*k*.8).normalized()
            else:
                F=F-nn*F.dot(nn);F=F.normalized() if F.length>.05 else d;d=d*(1-k)+F*k;want=lift*min(1,(t*3.2)**.8)*(1-.35*ss(.5,1,t));d=(d-nn*d.dot(nn)).normalized()+nn*max(-.9,min(1.,(want-dist)*4.5))
                d.normalize()
            q=q+d*st;h=s.T.find_nearest(q)
            if h[0] is not None:
                e=(q-h[0]).dot(h[1]);lo=.022 if L>.3 else .010
                if e<lo and (q-h[0]).length<.35:q=h[0]+h[1]*lo
            if i%3==0:
                w=q.copy()
                if curl[0]:sd=d.cross(nn).normalized();up_=sd.cross(d);a=ph+t*L*curl[1]*6.283;r=curl[0]*min(1,t*3.);w=q+sd*math.cos(a)*r+up_*(math.sin(a)*r+r*.7)
                P.append(w)
        for _ in range(2 if n>4 else 0): # no corners in a long lock
            P=[P[0]]+[P[i]*.5+(P[i-1]+P[i+1])*.25 for i in range(1,len(P)-1)]+[P[-1]]
        if n>4: # a chord between two points of a round head runs through it: lift the points again
            for i in range(1,len(P)):
                h=s.T.find_nearest(P[i])
                if h[0] is not None:
                    e=(P[i]-h[0]).dot(h[1]);lo=.020+.018*min(1.,i/2)
                    if e<lo and (P[i]-h[0]).length<.35:P[i]=P[i]+h[1]*(lo-e)
        return P
    def card(s,P,width,strip,occ=1.,group=0,wide=1.,taper=.4,tilt=0.,nm=None,hue=0.):
        """P: list of points; group: which moving part the lock hangs on"""
        n=len(P);out=[]
        for i,p in enumerate(P):
            t=i/(n-1);tg=(P[min(i+1,n-1)]-P[max(i-1,0)]);tg=tg.normalized() if tg.length>1e-7 else Vector((0,-1,0))
            if nm is None:_,nn,_=s.shell(p);o=(p-s.C);o.normalize();nn=(nn*.5+o*.5);nn=nn-tg*nn.dot(tg);nn=nn.normalized() if nn.length>1e-4 else o
            else:nn=Vector(nm);nn=(nn-tg*nn.dot(tg)).normalized()
            sd=nn.cross(tg).normalized()
            if tilt:c,q=math.cos(tilt),math.sin(tilt);sd=(sd*c+nn*q).normalized();nn=tg.cross(sd).normalized()
            w=width*.5*wide*(.55+.65*math.sin(min(1.,t*1.15+.1)*math.pi*.62))*(1-taper*max(0.,t-.6)/.4);out.append((p,sd,w,nn,tg,t,occ*(.55+.45*min(1.,t*2.2))))
        s.cards.append((out,strip,group,s.r.random(),hue))
def style(S,name,o):
    """fills S.cards for a hair style"""
    S.kind=name;k,E,C,R=S.k,S.E,S.C,S.R;rnd=lambda *a:int(S.r.choice(a));top=lambda q:ss(E+.62*k,E+1.02*k,q.y);bk=lambda q:ss(.25,-.45,q.z-C.z);fr=lambda q:ss(.35,.85,q.z-C.z);sg=lambda q:1. if q.x>=0 else -1.;jag=lambda p:.05*math.sin(p[0]*33+1)*math.sin(p[0]*11.9+p[2]*7)
    down=lambda q:Vector((-sg(q)*.05,-1,-.18*(1-bk(q))));hl=o.get('line',0.)
    recede=lambda p:(.22*o.get('recede',0)*ss(.2,.75,abs(p[0]))*ss(.3,.8,p[2]-C.z)) # hairline that has crept back at the temples
    keep=lambda p:S.line(p,hl)-jag(p)-recede(p)
    front=lambda c:1+1.6*(np.abs((c[:,1]-E)/k-np.interp(np.abs(np.arctan2(c[:,0],c[:,2]-C.z)),HA,HZ))<.14)
    if name in('crew','buzz'):
        z=.55 if name=='buzz' else 1.
        def f(q,t):u=top(q);return Vector((sg(q)*.30+.18*math.sin(q.z*13+q.x*7),.05,.16+.30*fr(q)))*u*(1-bk(q))+Vector((0,-.8,-.40))*u*bk(q)+down(q)*(1-u)
        for p,n in S.roots(int(o.get('n',1500)),keep,front):u=top(p);L=(.13+.11*u*(1-.4*bk(p)))*R(.8,1.2)*z*o.get('len',1);S.card(S.grow(p,n,L,f,.03*z+.16*u*z,3,up=.22+.95*u,tight=.16+.10*u,shell=False),.13*R(.8,1.2),rnd(0,1,1,2),1.,tilt=R(-.3,.3))
    elif name in('part','back','shaggy'):
        px=.40*k*o.get('side',1)
        def f(q,t):
            u=top(q);b=bk(q)
            if name=='back':T=Vector((sg(q)*.18,.0,-1.))
            elif name=='shaggy':T=Vector((q.x*.9+.25*math.sin(q.z*9+q.x*5),-.25*fr(q),.75*fr(q)-.85*(1-fr(q))))
            else:s=1. if (q.x-px)*px>0 else -1.;T=Vector((s*(1 if px>0 else -1)*(.95-.35*b),0,.22*fr(q)-.55-.7*b)) if s<0 else Vector(((1 if px>0 else -1)*.8,-.5,-.45))
            side=Vector((0,-.62,-.62))*(1-ss(.0,-.5,q.z-C.z))+Vector((-sg(q)*.14,-1,.05))*ss(.0,-.5,q.z-C.z);side=side if S.ang(q)<1.05 or S.ang(q)>1.42 else Vector((0,-1,-.12));return T*u+side*(1-u)
        for p,n in S.roots(int(o.get('n',1050)),keep,front):
            u=top(p);b=bk(p);L=((.78 if name!='shaggy' else .62)*(1-.35*b)*u+(.20+.22*ss(E+.25*k,E+.7*k,p.y))*(1-u))*R(.8,1.15)*o.get('len',1);S.card(S.grow(p,n,L,f,(.13+.07*fr(p))*u+.045,5 if L>.4 else 3,curl=(.02+.02*R(0,1),.9) if name=='shaggy' else (.008,.8),up=.75*u+.15,tight=.16),.16*R(.75,1.25),rnd(0,1,1,2,2,3,4),1.,tilt=R(-.25,.25))
    elif name=='ring': # bald on top, a ring of hair around
        kp=lambda p:min(keep(p),(.62+.10*math.sin(p[2]*7)-.10*bk(Vector(p)))-(p[1]-E)/k)
        def f(q,t):return Vector((0,-.75,-.55))*(1-bk(q))+Vector((-sg(q)*.1,-1,0))*bk(q)
        for p,n in S.roots(int(o.get('n',620)),kp):S.card(S.grow(p,n,R(.17,.30)*o.get('len',1),f,.05,3,up=.3,tight=.12),.14*R(.8,1.2),rnd(1,2,2,3,4),1.,tilt=R(-.3,.3))
        for p,n in S.roots(46,lambda p:(p[1]-E)/k-.80):S.card(S.grow(p,n,R(.35,.7),lambda q,t:Vector((.5,-.1,-.7)),.02,4,up=.1,shell=False),.10,rnd(6,7),1.,tilt=R(-.2,.2))
    elif name=='mullet':
        def f(q,t):
            u=top(q);b=bk(q);T=Vector((q.x*.6,0,-1.)) if fr(q)<.6 else Vector((q.x*.8+.1,.2,-.6));return T*u*(1-.4*b)+Vector((-q.x*.12*b,-1,-.45*(1-b)-.12*b))*(1-u*(1-.5*b))
        for p,n in S.roots(int(o.get('n',1150)),keep,front):
            u=top(p);b=bk(p);lowb=b*(1-u);L=(.52*u*(1-b)+.95*u*b+(.22+.12*R(0,1))*(1-u)*(1-b)+1.55*lowb)*R(.78,1.1);S.card(S.grow(p,n,L,f,.10*u+.06+.05*lowb,7 if L>.9 else 4,curl=(.022,.7),up=.7*u+.15,tight=.18,shell=L>.4),.17*R(.75,1.25),rnd(1,1,2,2,3,4),1.,group=1 if lowb>.35 else 0,tilt=R(-.25,.25))
    elif name in('pony','bun'):
        tie=S.tie=Vector((0,E+(.42 if name=='pony' else .30)*k,S.H.back-.10))
        def f(q,t):
            d=tie-q;v=Vector((0,0,0));u=top(q);return d+Vector((0,.35*u,0))
        for p,n in S.roots(int(o.get('n',1150)),keep,lambda c:front(c)*1.35):L=((tie-p).length*1.22+.05)*R(.92,1.02);ed=ss(.0,.32,S.line(p,hl));S.card(S.grow(p,n,L,f,.030+.030*L*(.55+.45*top(p)),9,curl=(.010,1),up=.06+.32*ed*top(p),tight=.22,shell=True),(.095+.07*ed)*R(.8,1.25),rnd(0,1,1,2,2,3) if ed>.4 else rnd(2,3,4,5),1.,tilt=R(-.18,.18))
        for p,n in S.roots(240,lambda p:min(.12-abs(S.line(p,hl)+.03),p[1]-E-.1)):S.card(S.grow(p,n,R(.14,.42),lambda q,t:Vector((sg(q)*.35,.25+.3*top(q),-.75)),.022,3,curl=(.012,1.5),up=.16,shell=False),.055,rnd(4,5,6,6,7),1.) # fine short hair along the hairline
        for i in range(26):
            s=1 if i%2 else -1;h=S.T.find_nearest(Vector((s*R(.45,.72),E+R(.35,.75)*k,C.z+R(.45,.8))));S.card(S.grow(h[0],h[1],R(.35,.95),lambda q,t:Vector((s*.10,-1,-.25+.2*t)),.05,5,curl=(.04,1.1),up=.3),.07,rnd(6,7),1.)
        if name=='pony':
            for i in range(150):
                a=R(0,6.28);r=.13*math.sqrt(R(0,1));p=tie+Vector((math.cos(a)*r,math.sin(a)*r,.02));L=R(1.7,2.7)*o.get('len',1);d=Vector((math.cos(a)*.25,.30+math.sin(a)*.2,-1.)).normalized();P=[p.copy()];q=p.copy();n=8
                for j in range(1,n+1):t=j/n;d=(d*.62+Vector((math.cos(a)*(.12-.1*t),-1.,-.10+.12*t))*.38).normalized();q=q+d*(L/n);w=math.sin(q.y*2.6+a*.3)*.05*t;P.append(q+Vector((w,0,w*.5))+Vector((math.cos(a),0,math.sin(a)*.6))*.10*math.sin(min(1,t*1.6)*math.pi*.5)*(1-.45*t))
                S.card(P,.17*R(.7,1.2),rnd(0,1,1,2,3,4),.72+.28*r/.13,group=1,tilt=R(-.5,.5),nm=(math.cos(a),0,-abs(math.sin(a))-.2))
        else:
            c=tie+Vector((0,.02,-.22));
            for i in range(170):
                a=R(0,6.28);lat=R(-1.2,1.2);r=.27+R(-.03,.03);P=[]
                for j in range(7):t=j/6;b=a+t*R(1.7,1.9);rr=r*(1-.12*math.sin(t*9+i));P.append(c+Vector((math.cos(b)*math.cos(lat),math.sin(b)*math.cos(lat),-math.sin(lat)*.72))*rr)
                m=(P[3]-c).normalized();S.card(P,.15*R(.8,1.2),rnd(0,1,1,2),.80+.2*R(0,1),tilt=R(-.2,.2),nm=m)
    elif name in('bob','long'):
        clear=lambda P:not any(abs(q.x)<(.50 if q.y>E-.9*k else .40)*k and E-1.1*k<q.y<E+.40*k and q.z>C.z+.50*k for q in P)
        px=.22*k*o.get('side',1);long=name=='long';wl=o.get('wave',.05)
        def f(q,t):
            u=top(q);s=1. if q.x>px else -1.;b=bk(q);T=Vector((s*.95*(1-b*.6),-.1,-.42-.5*b-(.30 if long else .0)*fr(q)))
            if q.y<E-.55*k:return Vector((-sg(q)*(.10 if long else .55*ss(E-.55*k,E-1.35*k,q.y)),-1,-.30*(1-b)-.05 if long else .06))
            return T*u+Vector((sg(q)*.10,-1,(-.30 if fr(q)>.2 else -.12)*(1-b)))*(1-u)
        for p,n in S.roots(int(o.get('n',1150)),keep,front):
            yb=E-(1.35*k if not long else 2.55*k)*o.get('len',1);L=((p.y-yb)*1.12+.45*top(p))*R(.86,1.03);L=max(.3,L);ed=ss(.0,.35,S.line(p,hl))*ss(.0,.22,abs(p.x-px)+(1-top(p)));Q=S.grow(p,n,L,f,(.05+(.12+.05*top(p))*ed)*o.get('vol',1),11 if long else 8,curl=(wl*R(.6,1.3),.55),up=.10+.45*ed,tight=.24,shell=True)
            if not clear(Q):continue
            S.card(Q,(.12+.08*ed)*R(.75,1.25),rnd(0,1,1,2,2,3,4),1.,group=1 if long and bk(p)<.5 else 2 if long else 0,tilt=R(-.25,.25))
        for p,n in S.roots(170,lambda p:min(.10-abs(p[0]-px),(p[1]-E)/k-.62,keep(p)+.02)): # both sides of the parting
            s=1. if p.x>px else -1.;S.card(S.grow(p,n,R(.32,.62),lambda q,t:Vector((s*(.8+.2*t),-.1,-.45)),.030,5,curl=(wl*.3,.6),up=.08,tight=.2,shell=True),.10*R(.8,1.2),rnd(1,2,3,4),1.,tilt=R(-.15,.15))
        if o.get('bangs'):
            for p,n in S.roots(170,lambda p:min(keep(p),.42-abs(p[0]),(p[2]-C.z)-.40)):S.card(S.grow(p,n,R(.46,.62),lambda q,t:Vector((q.x*.35,-.55-1.2*t,1.-1.0*t)),.13,6,curl=(.012,.8),up=.55,tight=.16),.15,rnd(1,2,2,3,4),1.,tilt=R(-.2,.2))
    elif name in('perm','afro'):
        a_=name=='afro'
        def f(q,t):u=top(q);return Vector((q.x*1.3,-.35-.65*(1-u),(q.z-C.z)*1.0-.1))
        for p,n in S.roots(int(o.get('n',980)),keep,front):L=R(.55,.95)*(.75 if a_ else 1)*o.get('len',1);S.card(S.grow(p,n,L,f,(.26+.10*top(p))*(.9 if a_ else 1)*o.get('vol',1),7,curl=(.055 if a_ else .085,(3.6 if a_ else 1.9)*R(.8,1.2)),up=1.1,tight=.35,shell=True),.13*R(.8,1.3),rnd(1,2,2,3,3,4),1.,tilt=R(-.9,.9))
def beard(S,kind,k=1.):
    """kind: moustache, goatee, beard, full; k: length. Placed by mouth, nose, chin and jaw of this very face"""
    E,C,R,M=S.E,S.C,S.R,S.M;rnd=lambda *a:int(S.r.choice(a));my,mx,ny,cy=M['mouth'],M['mx'],M['nose'],M['chin'];sg=lambda v:1. if v>=0 else -1.
    lip=lambda p:math.hypot(p[0]/(mx+.03),(p[1]-my+.035)/.115)-1.
    def mo(p):x=abs(p[0]);return min(mx+.10-x,(ny-.02-.30*max(0,x-.10))-p[1],p[1]-(my+.045-.75*max(0,x-mx+.10)),(p[2]-C.z)-.5) # upper lip, corners drop a little
    def ch(p):
        x=abs(p[0]);y=p[1]
        if kind=='goatee':return min((p[2]-C.z)-.35,max(min(.25-x,my-.135-y,y-cy+.10),min(x-mx+.02,mx+.13-x,my+.03-y,y-cy+.12)))
        cheek=my+.06+(E-.18-my)*ss(mx+.02,.70,x)**1.1;low=cy-.16+(.62)*ss(.25,.80,x);return min(cheek-y,y-low,(p[2]-C.z)-.02,max(my-.12-y,x-mx+.01))
    kp=lambda p:mo(p) if kind=='moustache' else min(max(mo(p),ch(p)),(lip(p))*.2)
    n=dict(moustache=340,goatee=760,beard=1250,full=1500)[kind];line=my+.022
    for layer in(0,1): # a short dense undercoat, then the hairs one sees
        for p,nr in S.roots(int(n*(.45 if layer==0 else .62)),lambda p:kp(p)*1.6-(.012 if layer==0 else 0),lambda c:1+1.9*np.array([mo(p)>0 for p in c])):
            up=mo(p)>0;l=(.12 if up else .16 if kind!='full' else .36)*k*(R(.45,.65) if layer==0 else R(.75,1.2));sx=sg(p[0]);e=min(1,max(.30,kp(p)*8));ax=min(1,abs(p[0])/.22);l*=.55+.45*e
            if up:l=max(.035,min(l,(p.y-line)/(.90-.35*ax)))
            f=(lambda q,t:Vector((sx*(.12+.95*ax),-.95+.30*ax,.10-.2*t))) if up else (lambda q,t:Vector((-q.x*(.10+.35*t),-1,.22-.30*t)))
            S.card(S.grow(p,nr,l,f,(.016 if layer==0 else .030)+(.035 if kind!='full' else .06)*k*e*(1 if layer else .5),3 if l<.3 else 4,curl=(.003,2.5),up=.34,tight=.08,shell=False),(.095 if layer==0 else .070)*R(.8,1.25),rnd(1,2,2,3) if layer==0 and e>.6 else rnd(3,4,5,5,6) if e<.75 else rnd(2,3,4,4,5),1.,group=3,tilt=R(-.6,.6),hue=.12)
def brows(S,male,k=1.,w=1.,high=0.,arch=.6,slant=0.,gap=0.):
    """k: length of the hairs, w: thickness, high/arch/slant/gap: the shape that makes a face its own"""
    R=S.R;rnd=lambda *a:int(S.r.choice(a));M=S.M;base=M['lid']+(.105 if male else .135)+high;x0=M['ex']-.185+gap;x1=M['ex']+(.27 if male else .25)
    for s in(1,-1):
        nb=int(84*(.55+.45*w))
        for i in range(nb):
            t=i/(nb-1);x=s*(x0+(x1-x0)*t);c=.045*arch*math.sin(min(1.,t*1.25)*math.pi*.72)+slant*t-.05*max(0,t-.68)/.32;th=.036*w*(1-.62*t)*(.55+.45*min(1,t*6));h=S.T.ray_cast(Vector((x,base+c+R(-1,1)*th,S.H.front+1.)),Vector((0,0,-1)))
            if h[0] is None:continue
            S.card(S.grow(h[0],h[1],R(.07,.115)*k,lambda q,u:Vector((s*(.45+.75*t),.70-1.15*t,0)),.012,2,up=.2,tight=.05,shell=False),.050,rnd(5,6,6,7),1.,group=3,hue=.10)
def mesh(S,bones):
    """numbers of all cards in a mixed order: any first part of them is a thinner version of the whole"""
    o=S.r.permutation(len(S.cards));P=[];SD=[];N=[];T=[];UV=[];X=[];F=[];cnt=[]
    for c in o:
        out,strip,g,h,hue=S.cards[c];b=len(P);u0=strip/8+.004;u1=(strip+1)/8-.004
        if h<.5:u0,u1=u1,u0
        for p,sd,w,nn,tg,t,oc in out:
            for q in(-1,1):P.append(p);SD.append(tuple(sd*q*w));N.append(tuple((nn+sd*q*.45).normalized()));T.append(tuple(tg));UV.append((u0 if q<0 else u1,min(.995,t)));X.append((oc,h,g,hue))
        n=len(out)
        for i in range(n-1):a=b+i*2;F+=[(a,a+1,a+3),(a,a+3,a+2)]
        cnt.append((n-1)*2)
    A=lambda a:np.array(a,'f4');return dict(P=A([tuple(p) for p in P]),S=A(SD),N=A(N),T=A(T),U=A(UV),X=A(X),F=np.array(F,'u4').reshape(-1,3),cards=np.array(cnt))
