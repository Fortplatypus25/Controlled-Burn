"""From the description of a car body to its finished panels: cuts windows, wheel arches, doors and lids, gives the sheet a thickness and a lining."""
import numpy as np
from parts import *
DEPTH=.045
def circle(z,y,R,n=22,flat=0.):
    """wheel arch: half a circle on straight legs"""
    w=np.linspace(0,np.pi,n);return np.vstack([[z+R,-.3],np.stack([z+R*np.cos(w),y+R*np.sin(w)*(1-flat)],1),[z-R,-.3]])
class _Q:
    def __init__(s,Q): s.Q=Q;s.P=Q
def corners(poly):
    """the rounded corners of an outline"""
    p=np.asarray(poly);e=norm(np.roll(p,-1,0)-p);return p[(np.roll(e,1,0)*e).sum(1)<.9985]
def near(poly): c=corners(poly);return lambda x,y:np.min(np.hypot(x[:,None]-c[None,:,0],y[:,None]-c[None,:,1]),1)
class Auto:
    def __init__(s,D,sp):
        s.D=D;s.b=Build(D);s.sp=sp;s.Sh=Shell(sp['pts'],sp.get('bend'));s.K=len(sp['pts']);s.z0,s.z1=sp['ends'];s.thick=0;s.info=s.b.info;s.fine=np.linspace(0,s.K-1,60*(s.K-1)+1)
    # ----- places on the finished surface
    def on(s,z,y=None,x=None):
        """place and normal on the left side at height y, or on top at x"""
        z=np.atleast_1d(np.asarray(z,float));P=[];N=[];y_=np.broadcast_to(np.nan if y is None else y,len(z));x_=np.broadcast_to(np.nan if x is None else x,len(z));e=2e-3
        for q,yy,xx in zip(z,y_,x_):
            o=s.Sh.raw(np.full(len(s.fine),q),s.fine);
            if y is not None: d=o[:,1]-yy;i=np.nonzero((d[:-1]<=0)&(d[1:]>0))[0];i=i[0] if len(i) else np.argmin(np.abs(d))
            else: d=o[:,0]-xx;i=np.nonzero((d[:-1]>=0)&(d[1:]<0))[0];i=i[-1] if len(i) else len(d)-1
            j=min(i+1,len(d)-1);t=np.clip(-d[i]/(d[j]-d[i]),0,1) if d[j]!=d[i] else 0;u=s.fine[i]*(1-t)+s.fine[j]*t;A=lambda a,b:s.Sh.at(np.array([a]),np.array([np.clip(b,0,s.K-1)]))[0][0];P.append(A(q,u));N.append(norm(np.cross(A(q,u+e)-A(q,u-e),A(q+e,u)-A(q-e,u))))
        return np.array(P),np.array(N)
    # ----- cutting
    def split(s,F,g):
        """cuts the outline F (function of the mesh) as a gap g wide out of the body: returns masks (inside, gap)"""
        M=s.M
        if s.D==0: f=s.cut(F);return side(M,f)<0,np.zeros(len(M.T),bool)
        s.cut(F);s.cut(lambda M:F(M)+g/2);s.cut(lambda M:F(M)-g/2);f=F(M)[M.T].mean(1);return f<-g/2+1e-5,np.abs(f)<g/2-1e-5
    def cut(s,F):
        """cuts along F = 0 and puts the new corners exactly on the curved sheet"""
        M=s.M;n=len(M.P)
        def root(ia,ib,t,f):
            a,b=M.Q[ia],M.Q[ib];lo=np.zeros(len(ia));hi=np.ones(len(ia));sa=np.sign(f[ia])
            for k in range(13):
                m=t if k==0 else (lo+hi)/2;v=np.sign(s.field(F,a+(b-a)*m[:,None]));up=v==sa;lo=np.where(up,m,lo);hi=np.where(up,hi,m)
            return (lo+hi)/2
        f=cut(M,F(M),root=root if s.D else None);s.fit(n);return f
    def fit(s,n):
        """moves the vertices from number n on to the curved sheet"""
        M=s.M
        if len(M.P)>n: P,N,o=s.Sh.ev(M.Q[n:,0],M.Q[n:,3]);M.P[n:]=P;M.N[n:]=N;M.Q[n:,1]=o[:,1];M.Q[n:,2]=o[:,0]
    def field(s,F,Q): o=s.Sh.raw(Q[:,0],Q[:,3]);q=Q.copy();q[:,1]=o[:,1];q[:,2]=o[:,0];return F(_Q(q))
    def finer(s,F,small,far=.5):
        """smaller triangles along the outline F = 0: edges no longer than `small` on it, growing with the distance"""
        if s.D<2: return
        M=s.M
        for _ in range(4):
            n=len(M.P)
            def want(ia,ib): L=np.linalg.norm(M.P[ia]-M.P[ib],axis=1);d=np.abs(s.field(F,(M.Q[ia]+M.Q[ib])/2));return L>np.maximum(small,d*1.2+small*.6)
            if not halve(M,want): break
            s.fit(n)
    def edge(s,M,E,k):
        """turns the sheet round the edge: the normals of the rim lean over"""
        a,b=E[:,0],E[:,1];o=norm(np.cross(M.P[b]-M.P[a],M.N[a]));A=np.zeros_like(M.N);np.add.at(A,a,o);np.add.at(A,b,o);i=np.unique(E);M.N[i]=norm(M.N[i]+k*norm(A[i]))
    def walls(s,M,E,depth,lab,start=0.):
        n0=M.D if s.thick else M.N.copy();w=wall(M.P-n0*start,M.P-n0*depth,E,lab);a,b=E[:,0],E[:,1];o=np.cross(M.P[b]-M.P[a],n0[a]).mean(0)
        k=np.arange(len(E));d=norm(np.cross(M.P[b]-M.P[a],n0[a]));return w if (w.N[:len(E)]*d).sum()>0 else w.flip()
    def build(s):
        sp,D=s.sp,s.D;K=s.K;cv=[c[k] for c in s.Sh.C for k in 'xyr'];step=sp.get('step',[.36,.16,.075]);step=step[D] if hasattr(step,'__len__') else step;zs=stations(s.z0,s.z1,step,*cv,n=[1,2,4][D],extra=sp.get('extra',()) if D else ());us=places(K,[0,2,4][D],[1,[max(1,(q+1)//2) for q in sp['flat']],sp['flat']][D])
        s.M=M=s.Sh.mesh(zs,us);b=s.b;out=[] # (mesh, mat, tint, part)
        look=sp.get('look',lambda L,Q:np.zeros(len(L),int));looks=sp.get('looks',[('paint','a')])
        for m in sp.get('marks',[]): s.cut(m)
        # wheel arches
        for A in sp.get('arches',[]):
            F=lambda M:sdf(A['poly'],M.Q[:,0],M.Q[:,1])+(M.Q[:,2]<A.get('xmin',.3))*9.
            s.finer(F,.040);f=s.cut(F);inn=side(M,f)<0
            if A.get('ribs',D==2):
                for q in(.014,.032,.058,.095): s.cut(lambda M,q=q:F(M)-q)
                inn=F(M)[M.T].mean(1)<0
            E=rim(M,~inn);W=M.copy();
            if len(E):
                if D==2:s.edge(M,E,.5)
                if D:
                    c=np.array(A['c']);P0=W.P;r=W.Q[:,:2]-c;L=np.maximum(np.linalg.norm(r,axis=1),1e-6);dr=np.zeros_like(P0);dr[:,1]=r[:,1]/L;dr[:,2]=r[:,0]/L;lip=A.get('lip',.012)
                    rows=[(0,0),(.35,.12),(1,.6),(1,1.6),(.2,2.2)] if D==2 else [(0,0),(.8,1.4)];prev=P0
                    for i,(q0,q1) in enumerate(rows[1:]): nx=P0.copy();nx+=dr*(q0*lip*.8);nx[:,0]-=q1*lip;w=wall(prev,nx,E,0);w=w if (w.N*np.concatenate([-dr[E[:,0]],-dr[E[:,1]],-dr[E[:,1]],-dr[E[:,0]]])).sum()+w.N[:,0].sum()*.6>0 else w.flip();out.append((w,*A.get('liplook',looks[0]),'body'));prev=nx
                    nx=prev.copy();nx+=dr*.03;w=wall(prev,nx,E,0);out.append((w if w.N[:,0].sum()<0 else w.flip(),'under','own','body'))
            s.M=M=M.pick(~inn)
            # the dark tub behind the wheel
            q=np.asarray(A['poly']);top=q[q[:,1]>=A['c'][1]-.02];top=top[np.argsort(-np.arctan2(top[:,1]-A['c'][1],top[:,0]-A['c'][0]))];top=np.vstack([[top[0][0],A.get('low',.25)],top,[top[-1][0],A.get('low',.25)]]);c=np.array(A['c']);top=c+(top-c)*1.045;x0=A.get('x0',.45);x1=np.interp(top[:,0],zs,s.Sh.raw(zs,np.full(len(zs),2.))[:,0])-.035;b.part='body'
            if D==0: top=top[::4] if len(top)>12 else top;x1=np.interp(top[:,0],zs,s.Sh.raw(zs,np.full(len(zs),2.))[:,0])-.035
            n=len(top);P=np.vstack([np.column_stack([np.full(n,x0),top[:,1],top[:,0]]),np.column_stack([x1,top[:,1],top[:,0]])]);d=np.gradient(top,axis=0);nn=np.column_stack([np.zeros(n),-d[:,0],d[:,1]]);nn=norm(np.where(((P[:n]*[0,1,1]-[0,c[1],c[0]])*nn).sum(1,keepdims=True)>0,-nn,nn));i=np.arange(n-1);T=np.vstack([np.stack([i,i+n,i+1],1),np.stack([i+1,i+n,i+n+1],1)]);fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]);T=T if (fn*np.vstack([nn,nn])[T[:,0]]).sum()>0 else T[:,::-1];cap=Mesh(P,np.vstack([nn,nn]),None,T);out.append((cap,'under','own','body'))
            m=len(top);P=np.vstack([[x0,c[1],c[0]],np.column_stack([np.full(m,x0),top[:,1],top[:,0]])]);i=np.arange(1,m);out.append((Mesh(P,np.tile([1.,0,0],(m+1,1)),None,np.stack([np.zeros(m-1,int),i,i+1],1)),'under','own','body'));w=out[-1][0];fn=np.cross(P[w.T[0,1]]-P[w.T[0,0]],P[w.T[0,2]]-P[w.T[0,0]]);w.T=w.T if fn[0]>0 else w.T[:,::-1]
        # windows
        def window(F,part,wide=.013,trim=('trim','own'),deep=.007,glass='own'):
            nonlocal M
            s.cut(F)
            if D and wide: s.cut(lambda M:F(M)-wide)
            f=F(M)[M.T].mean(1);inn=f<0;band=(f>=0)&(f<wide-1e-5) if D and wide else np.zeros(len(f),bool)
            if not inn.any(): return
            E=rim(M,inn);
            s.thick=1
            if D:
                w=s.walls(M,E,deep,0);w.flip();out.append((w,*trim,part))
                if D==2 and part!='none': w=s.walls(M,E,DEPTH,0,deep);w.flip();out.append((w,'trim','own',part))
            s.thick=0;G=M.pick(inn);G.P-=G.D*(deep if D else 0);
            if D: out.append((G,'glass',glass,part)); H=G.copy()
            else: out.append((G,'gauge' if False else 'mirror',glass,part))
            if band.any(): out.append((M.pick(band),*trim,part));
            if D and band.any(): s.lining.append((M.pick(band),part))
            s.M=M=M.pick(~inn&~band)
        s.lining=[];sideF=[lambda M,w=w:sdf(w['poly'],M.Q[:,0],M.Q[:,1])+(M.Q[:,2]<w.get('xmin',.2))*9. for w in sp.get('side',[])];scrF=[];scrP={}
        for w in sp.get('screens',[]):
            za,zb=w['z'];ya,yb=w['y'];xa,xb=w['x'];L=np.hypot(zb-za,yb-ya);t0,t1=w.get('t',(.03,.94));xw=lambda t:xa+(xb-xa)*t;P=ring([[-xw(t0),t0*L],[xw(t0),t0*L],[xw(t1),t1*L],[-xw(t1),t1*L]],w.get('r',.05),5)
            scrF.append(lambda M,P=P,za=za,zb=zb,ya=ya,yb=yb,L=L,w=w:sdf(P,M.Q[:,2],((M.Q[:,0]-za)*(zb-za)+(M.Q[:,1]-ya)*(yb-ya))/L)+np.maximum(0,np.abs(((M.Q[:,0]-za)*(yb-ya)-(M.Q[:,1]-ya)*(zb-za))/L)-w.get('thick',.07))*4);scrP[id(scrF[-1])]=(P,lambda M,za=za,zb=zb,ya=ya,yb=yb,L=L:(M.Q[:,2],((M.Q[:,0]-za)*(zb-za)+(M.Q[:,1]-ya)*(yb-ya))/L))
        # one direction of thickness round all side windows and one round each screen, so that neighbouring frames meet
        grp=([np.min([f(M) for f in sideF],0)] if sideF else [])+[f(M) for f in scrF]
        if grp:
            W=np.zeros(len(M.P));S=np.zeros((len(M.P),3))
            for sd in grp:
                i=np.nonzero(sd<0)[0]
                if not len(i): continue
                t=np.clip(1-sd/.10,0,1);t=t*t*(3-2*t);W+=t;S+=norm(M.N[i].mean(0))*t[:,None]
            M.D=norm(M.N*np.clip(1-W,0,1)[:,None]+S)
        for w in sp.get('side',[]): c_=near(w['poly']);s.finer(lambda M:c_(M.Q[:,0],M.Q[:,1])+(M.Q[:,2]<w.get('xmin',.2))*9.,.010)
        for w,G_ in zip(sp.get('screens',[]),scrF):
            c_=near(scrP[id(G_)][0]);s.finer(lambda M:c_(*scrP[id(G_)][1](M))+np.maximum(0,G_(M)-.05),.012)
        for w in sp.get('side',[]): window(lambda M,w=w:sdf(w['poly'],M.Q[:,0],M.Q[:,1])+(M.Q[:,2]<w.get('xmin',.2))*9.,w.get('part','body'),w.get('wide',.013),w.get('trim',('trim','own')),glass=w.get('glass','own'))
        for w in sp.get('screens',[]):
            window(scrF.pop(0),'body',w.get('wide',.02),w.get('trim',('trim','own')),glass=w.get('glass','own'))
        # doors and lids
        for d in sp.get('doors',[])+sp.get('lids',[]):
            top='top' in d;P=np.asarray(d['poly'])
            if top: F=lambda M,P=P,d=d:np.maximum(sdf(P,M.Q[:,2],M.Q[:,0]),d['top']-M.Q[:,1])
            else: F=lambda M,P=P,d=d:sdf(P,M.Q[:,0],M.Q[:,1])+(M.Q[:,2]<d.get('xmin',.2))*9.
            c_=near(P);s.finer((lambda M:c_(M.Q[:,2],M.Q[:,0])+np.maximum(0,d['top']-M.Q[:,1])) if top else (lambda M:c_(M.Q[:,0],M.Q[:,1])+(M.Q[:,2]<d.get('xmin',.2))*9.),.014);inn,gap=s.split(F,d.get('gap',.006) if D==2 else d.get('gap',.006)*1.35);part=d.get('part','body')
            if D==2:
                E1=rim(M,inn);E2=rim(M,~inn&~gap);s.edge(M,E1,.55);s.edge(M,E2,.55);dp=d.get('deep',.022);wl=s.walls(M,E1,dp,0);out.append((wl,*looks[0],part));wl=s.walls(M,E2,dp,0);out.append((wl,*looks[0],'body'));G=M.pick(gap);G.P-=G.N*(dp-.002);out.append((G,'gap','own','body'))
            elif gap.any(): out.append((M.pick(gap),'gap','own','body'))
            I=M.pick(inn);l=look(I.L,I.Q[I.T].mean(1))
            for i in np.unique(l): out.append((I.pick(l==i),*(d.get('look') or looks[i]),part))
            if D and not top: s.lining.append((I,part))
            s.M=M=M.pick(~inn&~gap)
        l=look(M.L,M.Q[M.T].mean(1))
        for i in np.unique(l): out.append((M.pick(l==i),*looks[i],'body'))
        s.lining.append((M,'body'))
        # the lining: what one sees through the windows
        if D and 'cabin' in sp:
            a,c=sp['cabin'];yb=sp.get('belt',.95)
            for m,part in s.lining:
                q=m.Q[m.T].mean(1);k=(q[:,0]>a)&(q[:,0]<c)&(q[:,1]>sp.get('floor',.3));m=m.pick(k)
                if not len(m.T): continue
                m.P=m.P-m.D*DEPTH;m.P[:,0]=np.maximum(m.P[:,0],0);m.flip();hi=m.Q[m.T].mean(1)[:,1]>yb
                for u,mt in((hi,sp.get('head',('canvas','cream'))),(~hi,sp.get('panel',('vinyl','c')))):
                    if u.any(): out.append((m.pick(u),*mt,part))
        # both sides
        swap={'doorL':'doorR','doorL2':'doorR2'}
        for m,mat,tint,part in out:
            if not len(m.T): continue
            b.mesh(m,mat,tint,part);b.mesh(m.mirror(),mat,tint,swap.get(part,part))
        # ends
        for z,sg,mt in((s.z1,1,sp.get('capF',('trim','own'))),(s.z0,-1,sp.get('capB',looks[0]))):
            if mt is None: continue
            u=us;P,_=s.Sh.at(np.full(len(u),z),u);n=len(P);Q=P.copy();Q[:,0]*=-1;V=np.vstack([P,Q]);i=np.arange(n-1);T=np.vstack([np.stack([i,i+1,i+n],1),np.stack([i+1,i+n+1,i+n],1)]);nn=np.tile([0,0,float(sg)],(2*n,1));fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]);T=T if (fn*nn[T[:,0]]).sum()>0 else T[:,::-1];ok=np.linalg.norm(np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]),axis=1)>1e-9;b.add(V,nn,T[ok],*mt)
        return s
    # ----- things along the body
    def strip(s,y,za,zb,h,out,mat,tint='own',n=10,prof=None,part=None,both=True):
        """moulding on the side at height y (number or curve)"""
        n=max(2,int(n*[.3,.6,1][s.D]));z=np.linspace(za,zb,n);P,N=s.on(z,y=as_curve(y)(z));pr=prof or ([[-.002,-h/2],[out*.7,-h/2],[out,-h*.28],[out,h*.28],[out*.7,h/2],[-.002,h/2]] if s.D==2 else [[0,-h/2],[out,-h/2],[out,h/2],[0,h/2]])
        for sg in((1,-1) if both else(1,)): p=P*[sg,1,1];p=p if sg>0 else p[::-1];s.b.sweep(pr,p,mat,tint,closed=True,part=part if sg>0 or not part else {'doorL':'doorR','doorL2':'doorR2'}.get(part,part))
        return s
    def pair(s,fn):
        """something on the left side and its mirror picture on the right"""
        fn(1)
        with _Mat(s.b,np.diag([-1.,1,1]),[0,0,0]): p=s.b.part;s.b.part={'doorL':'doorR','doorL2':'doorR2'}.get(p,p);fn(-1);s.b.part=p
        return s
from parts import _Mat
