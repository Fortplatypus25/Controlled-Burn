"""Wheels, seats, dashboards, lamps, bumpers: the parts that many vehicles share."""
from body import *
rr=lambda p,r,n=5:ring(p,r,n)
def oval(w,h,r,n=4): return ring([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]],r,n)

# ---------- wheels: axle along x, outside at +x, middle at 0 ----------
def tyre(b,R,w,rim,white=0,tread='road'):
    D=b.D;h=w/2;s=R-rim;br=min(.02,s*.2) # profile from the inner bead over the tread to the outer bead: [radius, x]
    sw=[[rim-.004,-h*.80],[rim+.010,-h*.88],[rim+s*.30,-h*1.0],[rim+s*.55,-h*1.03],[rim+s*.80,-h*.98],[R-br*.55,-h*.88],[R-.003,-h*.74]];out=[[r,-x] for r,x in sw[::-1]]
    if D==2 and tread=='road':
        t=[];g=.009;W=h*.74
        for k,x in enumerate((-W*.62,-W*.21,W*.21,W*.62)): t+=[[R,x-.0045],[R-g,x-.0032],[R-g,x+.0032],[R,x+.0045]]
        pr=sw+t+out
    else: pr=sw+[[R,-h*.4],[R,h*.4]]+out
    pr=np.array(pr);b.lathe(pr[::-1] if False else pr,44,'tyre','own',part='body')
    if white:
        a,c=white;x=lambda r:np.interp(r,[p[0] for p in out[::-1]],[p[1] for p in out[::-1]])+.0012;b.lathe([[c,x(c)],[(a+c)/2,x((a+c)/2)],[a,x(a)]],44,'tyre','white')
    if tread=='lug': # farm tyre: slanting bars that meet in the middle
        n=[9,16,20][D]
        for i in range(n):
            for sg in(1,-1):
                a=(i+(0 if sg>0 else .5))/n*360
                with b.at(0,0,0,ax=a): b.bar([sg*.01,R-.012,-.02],[sg*h*.97,R-.045,.17*R/.8],.05,.075*R/.8,'tyre',rd=.008)
def disc(b,R,x0,prof,holes=(),mat='rim',tint='own',n=48):
    """pressed steel disc: profile x(r), with holes [(count, r, half length, half width, turn)]"""
    D=b.D
    if D<2: r=np.array([p[0] for p in prof]);b.lathe([[p[0],p[1]] for p in prof][::-1],n,mat,tint);return
    rs=np.array(sorted({0.,*[p[0] for p in prof],*np.linspace(0,R,18)}));w=np.linspace(0,2*np.pi,73);RR,WW=np.meshgrid(rs,w,indexing='ij');pr=np.array(sorted(prof));X=lambda r:np.interp(r,pr[:,0],pr[:,1]);r,a=RR.ravel(),WW.ravel();P=np.stack([X(r),r*np.cos(a),r*np.sin(a)],1);e=.004;sl=(X(np.minimum(r+e,R))-X(np.maximum(r-e,0)))/(np.minimum(r+e,R)-np.maximum(r-e,0));N=norm(np.stack([np.ones_like(r),-sl*np.cos(a),-sl*np.sin(a)],1));m=len(w);i=(np.arange(len(rs)-1)[:,None]*m+np.arange(m-1)).ravel();T=np.vstack([np.stack([i,i+m,i+m+1],1),np.stack([i,i+m+1,i+1],1)]);fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]);ok=np.linalg.norm(fn,axis=1)>1e-10;T=T[ok];T=T if fn[ok][:,0].sum()>0 else T[:,::-1]
    M=Mesh(P,N,np.stack([r,a,r],1),T)
    for cnt,rh,hl,hw,turn in holes:
        def F(M):
            y,z=M.P[:,1],M.P[:,2];an=np.arctan2(z,y);k=2*np.pi/cnt;q=(an-turn+k/2)%k-k/2;rr_=np.hypot(y,z);u=rr_*np.sin(q);v=rr_*np.cos(q)-rh;d=np.hypot(np.maximum(np.abs(u)-(hl-hw),0),v)-hw;return d
        f=cut(M,F(M));inn=side(M,f)<0;E=rim(M,~inn);P1=M.P-np.array([.012,0,0]);w1=wall(M.P,P1,E,0);c=M.P[E[:,0]];b.mesh(w1,mat,tint);b.mesh(w1.copy().flip(),mat,tint);M=M.pick(~inn)
    b.mesh(M,mat,tint)
def lugs(b,n,r,x,s=.010):
    if b.D==2:
        for i in range(n): a=i/n*2*np.pi;b.cyl([x,r*np.cos(a),r*np.sin(a)],[x+.016,r*np.cos(a),r*np.sin(a)],s,6,'chrome')
def rimwell(b,rim,w,mat='rim',tint='own',lip='rim'):
    """the ring that carries the tyre"""
    h=w/2*.86;b.lathe([[rim+.012,h+.004],[rim+.014,h+.010],[rim+.008,h+.012],[rim-.004,h+.004],[rim-.010,h-.012],[rim-.014,h*.45],[rim-.030,h*.2],[rim-.030,-h*.4]],40,mat,tint,mats=None);b.lathe([[rim-.02,-h*.4],[rim*.3,-h*.42]],24,'under');b.lathe([[rim-.03,-h*.40],[rim,-h*.75],[rim+.01,-h]],30,'under')
def drum(b,r,x): b.lathe([[r,x-.10],[r,x-.02],[r*.95,x],[0,x]][::-1],24,'under')
def wheel(kind,D):
    b=Build(D)
    if kind=='sedan': # whitewall, full wheel cover
        R,w,rim=.335,.205,.196;tyre(b,R,w,rim,(.262,.280));rimwell(b,rim,w,'chrome');x=.058
        b.lathe([[rim+.004,x+.018],[rim-.004,x+.030],[rim-.016,x+.030],[rim-.026,x+.016],[.150,x+.012],[.118,x+.020],[.100,x+.034],[.085,x+.040],[.066,x+.040],[.060,x+.048],[.045,x+.056],[.020,x+.060],[0,x+.061]],44,'chrome')
        if D==2:
            for i in range(30): a=i/30*2*np.pi;c,s=np.cos(a),np.sin(a);b.bar([x+.012,.120*c,.120*s],[x+.011,.166*c,.166*s],.0085,.013,'chrome',rd=.003,up=(1,0,0))
            b.lathe([[.152,x+.0128],[.119,x+.0208]],40,'gap')
    elif kind=='police': # black steel, small chrome cap
        R,w,rim=.335,.215,.196;tyre(b,R,w,rim);rimwell(b,rim,w,'rim','dgrey');disc(b,.186,0,[[0,.052],[.055,.052],[.062,.040],[.090,.040],[.115,.062],[.140,.066],[.160,.050],[.186,.020]],[(8,.140,.020,.0115,0)],'rim','dgrey');lugs(b,5,.076,.040);b.lathe([[.050,.050],[.052,.075],[.040,.084],[0,.088]],28,'chrome')
    elif kind=='compact':
        R,w,rim=.300,.180,.178;tyre(b,R,w,rim);rimwell(b,rim,w,'rim','silver');disc(b,.170,0,[[0,.062],[.040,.062],[.050,.052],[.075,.058],[.120,.060],[.150,.045],[.170,.022]],[(5,.118,.030,.013,0),(5,.090,.010,.007,.63)],'rim','silver');lugs(b,4,.052,.055,.008)
    elif kind=='truck': # late eighties: white-painted steel or argent with rally slots, trim ring
        R,w,rim=.372,.245,.198;tyre(b,R,w,rim);rimwell(b,rim,w,'chrome');disc(b,.188,0,[[0,.045],[.060,.045],[.070,.030],[.098,.030],[.125,.056],[.150,.060],[.170,.045],[.188,.018]],[(5,.146,.040,.0125,0)],'rim','silver');lugs(b,6,.084,.030);b.lathe([[.057,.040],[.058,.070],[.050,.092],[.030,.100],[0,.101]],28,'chrome')
        b.lathe([[rim+.012,.108],[rim+.002,.118],[rim-.012,.110],[rim-.024,.090]],40,'chrome')
    elif kind=='old': # hero's truck: red steel wheel, dog-dish hub cap, narrow whitewall
        R,w,rim=.365,.205,.202;tyre(b,R,w,rim,(.290,.306));rimwell(b,rim,w,'rim','a');disc(b,.194,0,[[0,.040],[.082,.040],[.094,.030],[.112,.034],[.140,.058],[.158,.058],[.180,.040],[.194,.014]],[(4,.148,.036,.012,.4)],'rim','a');lugs(b,5,.100,.030,.009)
        b.lathe([[.094,.034],[.097,.048],[.090,.060],[.070,.074],[.050,.080],[.046,.079],[.030,.086],[0,.088]],36,'chrome');b.lathe([[.0885,.0612],[.0705,.0752]],36,'rim','a') if D==2 else None
    elif kind in('big','duals'): # buses, lorries: white or yellow steel discs, hub, ten nuts
        R,w,rim=.505,.265,.290
        def one(o,out):
            with b.at(o,0,0): tyre(b,R,w,rim);rimwell(b,rim,w,'rim','white')
        if kind=='big':
            one(0,1);disc(b,.284,0,[[0,.10],[.10,.10],[.105,.070],[.175,.068],[.200,.095],[.240,.100],[.262,.080],[.284,.030]],[(8,.232,.034,.020,0)],'rim','white');lugs(b,10,.142,.068,.016);b.lathe([[.085,.095],[.088,.150],[.075,.175],[.045,.185],[0,.186]],24,'rim','white')
        else:
            one(.155,1);one(-.155,0);disc(b,.284,0,[[0,.045],[.115,.045],[.120,.015],[.178,.012],[.205,-.010],[.240,-.012],[.265,.060],[.284,.110]],[(8,.225,.034,.018,0)],'rim','white');lugs(b,10,.148,.012,.016);b.lathe([[.110,.02],[.112,.170],[.098,.205],[.060,.215],[0,.216]],24,'rim','white');lugs(b,8,.080,.205,.010)
    elif kind=='farmF':
        R,w,rim=.46,.22,.25;tyre(b,R,w,rim);rimwell(b,rim,w,'rim','b');disc(b,.244,0,[[0,.060],[.075,.060],[.085,.030],[.150,.030],[.190,.055],[.244,.020]],[(6,.180,.030,.018,0)],'rim','b');lugs(b,6,.112,.030,.012);b.lathe([[.060,.055],[.062,.110],[.050,.130],[0,.134]],20,'rim','b')
    elif kind=='farmR':
        R,w,rim=.86,.50,.50;tyre(b,R,w,rim,0,'lug');rimwell(b,rim,w,'rim','b');disc(b,.49,0,[[0,.03],[.14,.03],[.16,.0],[.24,.0],[.34,.06],[.42,.06],[.49,.0]],[(8,.40,.05,.030,0)],'rim','b');lugs(b,8,.20,.0,.018);b.lathe([[.10,.02],[.10,.16],[.085,.18],[0,.18]],20,'rim','b')
    b.info={'r':R,'w':w};return b

# ---------- lamps and grilles ----------
def lamp(b,x,y,z,w,h,mat='head',bezel=.012,rnd=.018,deep=.02,frame='chrome',puff=.008,ay=0):
    """rectangular lamp: frame, and a slightly curved lens. uv of the lens: -1..1"""
    with b.at(x,y,z,ay=ay):
        if b.D==2 and bezel:
            o=oval(w+2*bezel,h+2*bezel,rnd+bezel);i=oval(w,h,rnd);n=len(o);k=np.arange(n);j=(k+1)%n;P=np.vstack([np.column_stack([o,np.zeros(n)]),np.column_stack([(o+i*2)/3,np.full(n,.008)]),np.column_stack([i,np.full(n,-deep*.4)])]);T=np.vstack([np.stack([k,j,j+n],1),np.stack([k,j+n,k+n],1),np.stack([k+n,j+n,j+2*n],1),np.stack([k+n,j+2*n,k+2*n],1)]);v=np.column_stack([norm(o),np.zeros(n)]);N=np.vstack([norm(v+[0,0,.4]),norm(v*.1+[0,0,1]),norm(-v+[0,0,.5])]);b.add(P,N,T,frame)
        elif bezel and b.D: b.box(-w/2-bezel,-h/2-bezel,-.02,w/2+bezel,h/2+bezel,-.004,frame,rd=0)
        q=oval(w,h,rnd) if b.D else np.array([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]);m=[1,3,6][b.D];k=np.arange(1,m+1)/m;n=len(q);P=[[0,0,puff-deep*.2]];U=[[0,0]];
        for r in k: P+=[[*(p*r),puff*(1-r*r)-deep*.2] for p in q];U+=[[p[0]*r/(w/2),p[1]*r/(h/2)] for p in q]
        P=np.array(P);T=[[0,1+i,1+(i+1)%n] for i in range(n)]
        for a in range(m-1):
            for i in range(n): p0,p1=1+a*n+i,1+a*n+(i+1)%n;T+=[[p0,p0+n,p1+n],[p0,p1+n,p1]]
        N=norm(np.column_stack([P[:,0]*2*puff/(w/2)**2,P[:,1]*2*puff/(h/2)**2,np.ones(len(P))]));b.add(P,N,T,mat,uv=U)
def round_lamp(b,x,y,z,r,mat='head',frame='chrome',bez=.022,puff=.022):
    with b.at(x,y,z):
        if b.D: b.lathe([[r+bez,-.03],[r+bez,-.004],[r+bez*.7,.010],[r+bez*.3,.010],[r,-.004]],36,frame,axis='z')
        n=[8,16,28][b.D];m=[1,3,5][b.D];P=[[0,0,puff]];U=[[0,0]]
        for j in range(1,m+1):
            for i in range(n): a=i/n*2*np.pi;q=j/m;P.append([r*q*np.cos(a),r*q*np.sin(a),puff*(1-q*q)]);U.append([q*np.cos(a),q*np.sin(a)])
        T=[[0,1+i,1+(i+1)%n] for i in range(n)]
        for a in range(m-1):
            for i in range(n): p0,p1=1+a*n+i,1+a*n+(i+1)%n;T+=[[p0,p0+n,p1+n],[p0,p1+n,p1]]
        P=np.array(P);b.add(P,norm(np.column_stack([P[:,:2]*2*puff/r**2,np.ones(len(P))])),T,mat,uv=U)
def bumper(b,z,y,hw,h,out,wrap,mat='chrome',tint='own',front=True,bow=.05,pad=None,rc=.12):
    """bar round the front or back: z is its middle, hw half its width"""
    n=[2,4,8][b.D];m=[3,5,12][b.D];xs=np.linspace(hw-rc,0,m//2+1);top=[[hw,-wrap]]+[[hw-rc+rc*np.cos(t),-rc*(1-np.sin(t))-bow] for t in np.linspace(0,np.pi/2,n+1)]+[[x,-bow*(x/(hw-rc))**2] for x in xs[1:]];p=np.array(top);p=np.vstack([p,(p[:-1]*[-1,1])[::-1]]);P=np.column_stack([p[:,0],np.zeros(len(p)),p[:,1]])
    pr=np.array([[-.02,-.5],[.45,-.48],[.78,-.36],[.92,-.12],[1,.10],[.96,.30],[.70,.44],[.30,.50],[-.02,.50]] if b.D==2 else [[0,-.5],[.8,-.4],[1,.1],[.7,.45],[0,.5]] if b.D else [[0,-.5],[1,-.3],[1,.3],[0,.5]])*[out,h]
    with b.at(0,y,z,ay=0 if front else 180):
        b.sweep(pr,P,mat,tint,closed=True)
        if pad and b.D: q=np.array([[-.004,-.026],[.012,-.022],[.014,0],[.012,.022],[-.004,.026]]);b.sweep(q+[out*.985,.02],P[1:-1] if len(P)>4 else P,pad,closed=True)
def grille(b,x0,x1,y0,y1,z,nv,nh,mat='chrome',frame=.014,bar=.004,deep=.035,back='mesh'):
    if not b.D: return b.box(x0,y0,z-.01,x1,y1,z,back,rd=0)
    b.box(x0,y0,z-deep-.004,x1,y1,z-deep,back,rd=0,skip='BLRUD')
    for a,c,d,e in((x0,y0,x1,y0+frame),(x0,y1-frame,x1,y1),(x0,y0,x0+frame,y1),(x1-frame,y0,x1,y1)): b.box(a,c,z-deep,d,e,z+.006,mat,rd=.004)
    k=1 if b.D==2 else .5;nv=int(nv*k);nh=int(np.ceil(nh*k))
    for i in range(1,nv): x=x0+(x1-x0)*i/nv;b.box(x-bar/2,y0,z-deep,x+bar/2,y1,z-.004,mat,rd=.0012,skip='BUD')
    for i in range(1,nh): y=y0+(y1-y0)*i/nh;b.box(x0,y-bar*.6,z-deep,x1,y+bar*.6,z,mat,rd=.0015,skip='BLR')
# ---------- inside ----------
def bench(b,z,y,w,d=.52,h=.62,lean=14,tint='c',rest=True,split=False,mat='cloth',col=None):
    """bench seat: z of the front edge of the back, y height of the cushion"""
    D=b.D
    if not D: b.box(-w/2,y-.16,z,w/2,y,z+d,mat,tint,rd=0);b.box(-w/2,y,z-.13,w/2,y+h*.95,z,mat,tint,rd=0);return
    parts=[(-w/2,-.03),(.03,w/2)] if split else [(-w/2,w/2)]
    for x0,x1 in parts:
        b.soft(x0,y-.17,z-.02,x1,y,z+d,mat,tint,rd=.055,puff=.012,n=6,tuft=.125)
        with b.at(0,y-.03,z,ax=-lean):
            b.soft(x0,-.02,-.15,x1,h,0,mat,tint,rd=.055,puff=.012,n=6,tuft=.125)
            if rest: 
                for x in((x0+x1)/2-(.0 if split else (x1-x0)*.27),)+(() if split else ((x0+x1)/2+(x1-x0)*.27,)): b.soft(x-.13,h+.03,-.12,x+.13,h+.19,-.03,mat,tint,rd=.04,puff=.008,n=4);D==2 and [b.cyl([x+q,h-.03,-.075],[x+q,h+.05,-.075],.006,6,'chrome') for q in(-.05,.05)]
    b.box(-w/2+.03,y-.27,z+.02,w/2-.03,y-.16,z+d-.05,'trim',rd=.01)
def helm(b,x,y,z,R=.195,tilt=28,tint='black',spokes=2):
    """steering wheel; the column leans forward by tilt degrees from upright... its axis is stored for turning"""
    b.info['helm']=[x,y,z,tilt];p=b.part
    with b.at(x,y,z,ax=-(90-tilt)+90): # local z points to the driver's chest (back and up)
        with b.at(0,0,0,ay=180):
            b.part='steer';n=[10,20,36][b.D];w=np.arange(n)/n*2*np.pi;b.tube(np.column_stack([R*np.cos(w),R*np.sin(w),np.zeros(n)]),.0135,8,'trim',tint,closed=True)
            if b.D: 
                b.soft(-.075,-.055,-.035,.075,.045,.012,'trim',tint,rd=.022,puff=.006,n=4)
                for a in ([200,340] if spokes==2 else [90,210,330]): t=np.radians(a);b.bar([.05*np.cos(t),.05*np.sin(t),-.012],[R*np.cos(t),R*np.sin(t),0],.030,.012,'trim',tint,rd=.004,up=(0,0,1))
            b.part=p
            if b.D: b.cyl([0,0,-.03],[0,-.10,-.42],.030,10,'trim','black');b.cyl([.03,-.02,-.10],[.19,.03,-.09],.006,6,'chrome')
def dash(b,z,y,w,h=.26,deep=.36,tint='c',x=.37,radio=True,glow=True,glove=True,mat='vinyl'):
    """dashboard whose rear face (towards the seats) is at z, top at y"""
    if not b.D: b.box(-w/2,y-h,z,w/2,y,z+deep,mat,tint,rd=0);return
    b.soft(-w/2,y-h,z,w/2,y,z+deep,mat,tint,rd=.045,puff=.004,n=5);b.soft(x-.24,y-.035,z-.075,x+.24,y+.018,z+.14,mat,tint,rd=.022,puff=.003,n=5);b.box(x-.225,y-.175,z-.05,x+.225,y-.155,z+.02,mat,tint,rd=.008)
    for s in(-1,1): b.box(x+s*.232-.010,y-.17,z-.055,x+s*.232+.010,y-.02,z+.02,mat,tint,rd=.006)
    with b.at(x,y-.095,z-.018,ay=180,ax=12): b.add([[-.215,-.062,0],[.215,-.062,0],[.215,.062,0],[-.215,.062,0]],np.tile([0,0,1.],(4,1)),[[0,1,2],[0,2,3]],'gauge',uv=[[0,0],[1,0],[1,1],[0,1]])
    if radio:
        b.box(-.11,y-.16,z-.012,.11,y-.09,z+.02,'trim','black',rd=.004);b.box(-.055,y-.142,z-.016,.055,y-.112,z+.0,'gauge',rd=0)
        if b.D==2:
            for s in(-1,1): b.cyl([s*.082,y-.126,z-.030],[s*.082,y-.126,z-.010],.011,10,'chrome')
            for i in range(3): b.cyl([-.06+i*.06,y-.205,z-.022],[-.06+i*.06,y-.205,z+.01],.013,10,'trim','black')
    if glove and b.D==2: b.box(-w/2+.10,y-.20,z-.010,-.20,y-.075,z+.02,mat,tint,rd=.010);b.cyl([-.42,y-.095,z-.020],[-.42,y-.095,z],.010,10,'chrome')
def mirror(b,x,y,z,w=.17,h=.115,mat='trim',tint='own',part='doorL',arm=.07):
    p=b.part;b.part=part;b.soft(x+arm-.02,y,z-.035,x+arm+w,y+h,z+.045,mat,tint,rd=.030,puff=.006,n=5);b.bar([x-.03,y+h*.3,z],[x+arm+.02,y+h*.35,z+.005],.05,.045,mat,tint,rd=.012);b.box(x+arm+.004,y+.016,z-.041,x+arm+w-.018,y+h-.016,z-.034,'mirror',rd=0);b.part=p
def handle(a,z,y,part,l=.135,mat='chrome'):
    if a.D<1: return
    b=a.b;(P,),(N,)=a.on(z,y=y)
    def f(sg):
        p=b.part;b.part=part if sg>0 else {'doorL':'doorR','doorL2':'doorR2'}.get(part,part);b.box(P[0]-.006,y-.026,z-l/2-.012,P[0]+.003,y+.022,z+l/2+.012,'gap' if a.D==2 else mat,rd=.002);b.box(P[0]+.002,y-.001,z-l/2,P[0]+.020,y+.020,z+l/2,mat,rd=.006);
        if a.D==2: b.cyl([P[0]-.002,y-.055,z-l*.32],[P[0]+.005,y-.055,z-l*.32],.009,10,mat)
        b.part=p
    a.pair(f)
def wipers(a,z,xs,L,side=-1):
    """arms that lie at the foot of the windscreen"""
    if a.D<2: return
    b=a.b
    for x in xs:
        q=np.linspace(0,1,7);X=x+side*q*L;zz=z-.015-.055*q;P,N=a.on(zz,x=np.abs(X));P[:,0]=X;N=N*np.sign(np.where(X==0,1,X))[:,None]**[1,0,0];b.tube(P+N*.016,.0045,5,'trim','black');P2=P[2:];b.sweep([[-.004,.002],[.004,.002],[.0015,.014],[-.0015,.014]],P2,'trim','black',up=(0,1,.6),closed=True);b.cyl(P[0]-[0,.01,0],P[0]+[0,.018,0],.012,8,'trim','black')
def plate_(b,x,y,z,back=False,frame=True):
    with b.at(x,y,z,ay=180 if back else 0):
        if b.D: b.box(-.158,-.080,-.006,.158,.080,-.001,'chrome',rd=.003)
        b.sign('plate',0,0,.001,.305,.152)
def engine(b,z,y,k=1.):
    """what lies under an open bonnet"""
    if b.D<1: return
    b.box(-.24*k,y-.34,z-.36*k,.24*k,y-.05,z+.34*k,'iron','dgrey',rd=.03);b.lathe([[0,0],[.19*k,0],[.20*k,.01],[.20*k,.06],[.18*k,.075],[.03,.08],[.02,.10],[0,.10]][::-1],28,'iron','black',axis='y') if False else None
    with b.at(0,y-.04,z): b.lathe([[.20*k,0],[.205*k,.012],[.205*k,.062],[.185*k,.078],[.03,.082],[.02,.10],[0,.10]],28,'iron','black',axis='y')
    for s in(-1,1): b.box(s*.15*k,y-.10,z-.32*k,s*.27*k,y-.015,z+.30*k,'iron','orange',rd=.02)
    b.box(-.36*k,y-.42,z+.52*k,.36*k,y+.0,z+.58*k,'mesh',rd=.01);b.box(.42*k,y-.22,z+.22*k,.62*k,y-.03,z+.48*k,'trim','black',rd=.012);b.tube([[-.05,y-.06,z+.36*k],[-.02,y-.01,z+.44*k],[-.10,y-.02,z+.54*k]],.022,8,'trim','black')

def line(z0,y0,z1,y1): return lambda y:z0+(y-y0)*(z1-z0)/(y1-y0)
WAIST=[[-.002,-.012],[.007,-.010],[.009,0],[.007,.010],[-.002,.012]]
def flatcut(M,poly,D=2):
    """cuts an outline into a flat sheet standing in x, y"""
    F=lambda P:sdf(poly,P[:,0],P[:,1]);c=corners(poly);le=lambda ia,ib:np.linalg.norm(M.P[ia]-M.P[ib],axis=1);big=[.5,.25,.14][D]
    for _ in range(6):
        if not halve(M,lambda ia,ib:(le(ia,ib)>big)&(np.abs(F((M.P[ia]+M.P[ib])/2))<max(.3,big))): break
    if D==2 and len(c):
        for _ in range(4):
            def want(ia,ib): m=(M.P[ia]+M.P[ib])/2;d=np.min(np.hypot(m[:,None,0]-c[None,:,0],m[:,None,1]-c[None,:,1]),1);return le(ia,ib)>np.maximum(.012,d*1.2+.007)
            if not halve(M,want): break
    def root(ia,ib,t,f):
        a,b=M.P[ia],M.P[ib];lo=np.zeros(len(ia));hi=np.ones(len(ia));sa=np.sign(f[ia])
        for k in range(14): m=(lo+hi)/2;up=np.sign(F(a+(b-a)*m[:,None]))==sa;lo=np.where(up,m,lo);hi=np.where(up,hi,m)
        return (lo+hi)/2
    return cut(M,F(M.P),root=root)
def face(a,z,wins,sg=-1,look=lambda y:('paint','a'),u0=2.0,inner=('vinyl','c'),thick=.05,rub=.012,trim='trim',at=()):
    """flat end of a body with windows cut into it; look(y) -> material by height, at: heights where the colour changes"""
    b,D=a.b,a.D;n=[9,16,30][D];u=np.linspace(u0,a.K-1,n);P,_=a.Sh.at(np.full(n,float(z)),u);po=np.vstack([P[:,:2],(P[:-1,:2]*[-1,1])[::-1]]);t=ears(po);V=np.column_stack([po,np.full(len(po),float(z))]);t=t if np.cross(V[t[0,1]]-V[t[0,0]],V[t[0,2]]-V[t[0,0]])[2]*sg>0 else t[:,::-1];M=Mesh(V,np.tile([0,0,float(sg)],(len(V),1)),None,t);G=[]
    for w in wins: f=flatcut(M,w,D);inn=side(M,f)<0;G.append(M.pick(inn));M=M.pick(~inn)
    for y in at: cut(M,M.P[:,1]-y)
    c=M.P[M.T][:,:,1].mean(1);ks=[look(y) for y in c]
    for k in dict.fromkeys(ks): b.mesh(M.pick(np.array([q==k for q in ks])),*k)
    if inner and D: I=M.copy();I.P[:,2]-=sg*thick;I.flip();b.mesh(I,*inner)
    for w,g in zip(wins,G):
        if D: b.mesh(g,'glass');q=np.column_stack([w,np.full(len(w),float(z))]);q=q if sg<0 else q[::-1];b.sweep([[-rub,-rub/2],[rub,-rub/2],[rub*.8,rub/2],[-rub*.8,rub/2]],np.vstack([q,q[:1]]),trim,up=(0,0,sg),closed=True,caps=False)
        else: b.mesh(g,'mirror')
def bed(b,p):
    """load bed of a pickup: double-walled sides, wheel houses, posts, front wall, floor"""
    D=b.D;bz0,bz1=p['z'];ar=p['ar'];R,wy=p['c'];xi,xo,xw=p['xi'],p['xo'],p['xw'];fl=p['floor'];top=p['top']
    def bend2(x,y,z): d=np.abs(sdf(ar,z,y));return x+.016*np.exp(-(d/.045)**2)*(y<.95)*(x>.93),y,z
    fs=[1,1,3,3,1,1,1,3,1];e=Auto(D,dict(pts=p['bp'],ends=(bz0,bz1),bend=bend2,flat=fs));e.b=b;zs=stations(bz0,bz1,[.6,.2,.09][D]);us=places(len(p['bp']),[0,2,4][D],fs if D==2 else 1);M=e.Sh.mesh(zs,us);M=M.pick(M.L<len(p['bp'])-2);F_=lambda M:sdf(ar,M.Q[:,0],M.Q[:,1])+((M.Q[:,2]<xi+.038)&(M.Q[:,1]>.52))*9.;e.M=M;f=e.cut(F_);inn=side(M,f)<0
    if D==2: [e.cut(lambda M,q=q:F_(M)-q) for q in(.014,.032,.058,.095)];inn=F_(M)[M.T].mean(1)<0
    E=rim(M,~inn);P0=M.P
    if D==2:e.edge(M,E,.5)
    q=P0.copy();q[:,0]-=.03;w=wall(P0,q,E,0);M=M.pick(~inn);l=p.get('look');ls=[l(y) for y in M.Q[M.T][:,:,1].mean(1)] if l else None
    for sg in(1,-1):
        sd_=lambda m:m if sg>0 else m.mirror()
        if ls: [b.mesh(sd_(M.pick(np.array([q==k for q in ls]))),*k) for k in dict.fromkeys(ls)]
        else: b.mesh(sd_(M),'paint','a')
        for m in(w,w.copy().flip()): b.mesh(sd_(m),*(l(.5) if l else ('paint','a')))
        t=ar[ar[:,1]>.45];t=t[np.argsort(-t[:,0])];t=np.vstack([[t[0][0],.40],t,[t[-1][0],.40]]);t=t if D else t[::3];n=len(t);c=np.array([R,wy]);tt=c+(t-c)*1.03
        for x0,x1,ma,ti,fl_ in((xw,xo,'under','own',-1),(xw,xi+.003,'paint','a',1)):
            k=tt if fl_<0 else c+(tt-c)*1.03;P=np.vstack([np.column_stack([np.full(n,x0*sg),k[:,1],k[:,0]]),np.column_stack([np.full(n,x1*sg),k[:,1],k[:,0]])]);nn=np.column_stack([np.zeros(n),k-c])[:,[0,2,1]];nn=norm(nn)*fl_;i=np.arange(n-1);T=np.vstack([np.stack([i,i+n,i+1],1),np.stack([i+1,i+n,i+n+1],1)]);fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]);T=T if (fn*np.vstack([nn,nn])[T[:,0]]).sum()>0 else T[:,::-1];b.add(P,np.vstack([nn,nn]),T,ma,ti)
            P=np.vstack([[x0*sg,.40,R],np.column_stack([np.full(n,x0*sg),k[:,1],k[:,0]])]);i=np.arange(1,n);T=np.stack([np.zeros(n-1,int),i,i+1],1);nx=np.tile([-sg*fl_*1.,0,0],(n+1,1));fn=np.cross(P[T[0,1]]-P[T[0,0]],P[T[0,2]]-P[T[0,0]]);T=T if fn@nx[0]>0 else T[:,::-1];b.add(P,nx,T,ma,ti)
        b.box(sg*(xi-.027),.50,bz0-.001,sg*xo,top+.002,bz0+.035,'paint','a',rd=.010);b.box(sg*(xi-.027),.50,bz1-.03,sg*(xo-.005),top+.002,bz1,'paint','a',rd=.008)
        for za,zb in((bz0+.02,ar[:,0].min()-.02),(ar[:,0].max()+.02,bz1-.02)): b.box(sg*xw,fl-.035,za,sg*(xi+.008),fl,zb,'planks' if p.get('wood') else 'paint','own' if p.get('wood') else 'a',rd=0)
    b.box(-xi,.40,bz1-.035,xi,top-.005,bz1-.005,'paint','a',rd=.008);b.box(-xw-.01,fl-.035,bz0+.02,xw+.01,fl,bz1-.02,'planks' if p.get('wood') else 'paint','own' if p.get('wood') else 'a',rd=0)
    if D:
        for x in np.linspace(-xw+.05,xw-.05,[0,4,6 if p.get('wood') else 9][D]): b.box(x-.012 if p.get('wood') else x-.028,fl-.002,bz0+.02,x+(.012 if p.get('wood') else .028),fl+(.006 if p.get('wood') else .012),bz1-.03,'steel' if p.get('wood') else 'paint','own' if p.get('wood') else 'a',rd=.002 if p.get('wood') else .006)
        for z in np.linspace(bz0+.1,bz1-.1,6): b.box(-.80,fl-.10,z-.03,.80,fl-.035,z+.03,'under',rd=0)
