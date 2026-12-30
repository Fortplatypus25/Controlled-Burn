"""The vehicles of Tallow County, 1994. Front = +z, left (driver) = +x, wheels stand at y = 0. usage: python3 cars.py [names]  -> work/<name>.npz"""
import sys,time
from common import *

def sedan(D,kind='sedan'):
    """full-size family car of the late eighties; also as estate car and as the sheriff's car"""
    two=kind=='sheriff';wag=kind=='wagon';F,R=1.46,-1.46;z1,z0=2.45,-2.66;ym=curve((-2.66,.865),(-1.4,.888),(.9,.878),(1.3,.872,.3),(2.45,.778))
    y5=lambda z:ym(z)+.036;y5.keys=[];hc=lambda z:np.interp(z,[1.15,2.45],[.985,.842]);RH=-2.36 if wag else -.98;RB=-2.55 if wag else -1.43
    if wag: x6=[(-2.66,.86),(1.08,.862),(1.14,.62),(2.45,.58)];yy6=[(-2.66,.925),(1.08,.925),(1.14,.955),(2.45,.822)];x7=[(-2.66,.84),(RB,.80),(RH,.660),(-.4,.642),(.36,.632,.2),(1.09,.80),(1.15,.32),(2.45,.30)];yy7=[(-2.66,.94),(RB,.955),(RH,1.345,.05),(-1.6,1.377,.6),(-.3,1.388,.6),(.36,1.365,.12),(1.09,.948,.015),(1.15,.975),(2.45,.838)];yc=[(-2.66,.955),(RB+.02,.975),(RH+.02,1.395,.07),(-1.6,1.425,.6),(-.4,1.436,.6),(.34,1.408,.14),(1.06,.985,.02),(1.15,.985),(2.45,.845)]
    else: x6=[(-2.66,.56),(-1.50,.60),(-1.44,.865),(1.08,.862),(1.14,.62),(2.45,.58)];yy6=[(-2.66,.905),(-1.50,.955),(-1.44,.928),(1.08,.925),(1.14,.955),(2.45,.822)];x7=[(-2.66,.28),(-1.50,.32),(-1.43,.80),(-.98,.655,.1),(-.4,.642),(.36,.632,.2),(1.09,.80),(1.15,.32),(2.45,.30)];yy7=[(-2.66,.918),(-1.50,.975),(-1.43,.955,.015),(-.98,1.345,.10),(-.45,1.386,.45),(-.0,1.386,.4),(.36,1.365,.12),(1.09,.948,.015),(1.15,.975),(2.45,.838)];yc=[(-2.66,.925),(-1.47,.988,.02),(-1.40,1.0,.01),(-.96,1.398,.12),(-.45,1.434,.45),(-.0,1.434,.4),(.34,1.408,.14),(1.06,.985,.02),(1.15,.985),(2.45,.845)]
    pts=[dict(x=.70,y=[(-2.66,.33),(-1.9,.25,.1),(-1.0,.225),(1.0,.225),(1.9,.26,.1),(2.45,.30)]),dict(x=[(-2.66,.84),(-2.0,.862),(2.0,.862),(2.45,.84)],y=[(-2.66,.345),(-1.9,.262,.1),(-1.0,.235),(1.0,.235),(1.9,.272,.1),(2.45,.312)],r=.022),dict(x=.948,y=.455,r=.012,b=.004),dict(x=.966,y=.655,r=.16),dict(x=[(-2.66,.925),(-1.2,.938),(1.2,.938),(2.45,.925)],y=ym,r=.022),dict(x=.897,y=y5,r=.018),dict(x=x6,y=yy6,r=[(-1.50,.01 if wag else .6),(-1.44,.010),(1.08,.010),(1.15,.6)],b=[(-1.50,.0),(-1.44,.010),(1.08,.010),(1.15,0)]),dict(x=x7,y=yy7,r=[(RB-.04,.03 if wag else .6),(RB,.03),(RH,.055),(.36,.055),(1.09,.028),(1.15,.6)],b=.004),dict(x=0,y=yc,r=.5)]
    kf=curve((0,0),(.36,.07,.2),(1.1,.10,.2),(2.45,.05));kr=curve((-2.66,.05),(-1.4,.07,.2),(-.98,.05,.2),(-.2,0)) if not wag else curve((-2.66,.05),(-2.3,.045),(-1.2,0));aR,rR=.392,.380
    def bend(x,y,z):
        s=np.clip((z-(z1-.09))/.09,0,1)**2+np.clip(((z0+.09)-z)/.09,0,1)**2;fl=0
        for c,r in((F,aR),(R,rR)): d=np.hypot(z-c,(y-.335)*np.where((y>.335)&(c<0),1/.95,1))-r;fl=fl+.011*np.exp(-(d/.040)**2)*(y<.80)
        return x*(1-.022*s)+fl*(x>.5),y-.014*s*(y>.6),z+(np.where(z>0,kf(z),0)-np.where(z<0,kr(z),0))*(1-np.minimum(1,(x/.93)**2))
    zA=line(1.09,.948,.36,1.365);g=.952;W=[dict(poly=rr([[-.175,g],[zA(g)-.115,g],[zA(1.322)-.088,1.318],[-.175,1.330]],[.012,.03,.03,.012]),part='doorL')]
    if wag: W+=[dict(poly=rr([[-.985,g],[-.255,g],[-.255,1.330],[-.985,1.330]],[.02,.012,.012,.02]),part='doorL2'),dict(poly=rr([[-2.34,g],[-1.08,g],[-1.08,1.328],[-2.19,1.316]],[.04,.02,.02,.05]))]
    else: W+=[dict(poly=rr([[-1.055,g],[-.255,g],[-.255,1.330],[-.865,1.320]],[.03,.012,.012,.04]),part='doorL2')]
    arc=lambda r,a0,a1,n=9:[[R+r*np.cos(np.radians(t)),.335+r*np.sin(np.radians(t))] for t in np.linspace(a0,a1,n)]
    doors=[dict(poly=rr([[-.212,.275],[1.012,.275],[1.030,.93],[zA(1.352)+.0,1.352],[-.212,1.372]],[.02,.05,.10,.03,.02]),part='doorL'),dict(poly=rr([[-.222,.275],[-.222,1.372],*([[-1.035,1.366],[-1.045,.90]] if wag else [[-.935,1.350],[-1.13,.93]]),*arc(rR+.045,58,9)[::1],[-1.005,.275]][::-1],[.03]+[.004]*9+[.06,.03,.02,.02]),part='doorL2')]
    if two: [d.update(look=('paint','b')) for d in doors]
    lids=[dict(poly=rr([[-.815,1.165],[.815,1.165],[.800,2.6],[-.800,2.6]],.03),top=.70,part='hood')]+([] if wag else [dict(poly=rr([[-.80,-2.9],[.80,-2.9],[.80,-1.535],[-.80,-1.535]],.04),top=.60,part='trunk')])
    scr=[dict(z=(1.09,.36),y=(.985-.012,1.41),x=(.80-.050,.632-.045),t=(.045,.93),r=.05)]+([dict(z=(RB,RH),y=(.965,1.395),x=(.745,.60),t=(.06,.90),r=.05)] if wag else [dict(z=(-1.43,-.98),y=(.985,1.395),x=(.75,.60),t=(.06,.90),r=.06)])
    look=(lambda L,Q:np.where((L>=6)&(Q[:,0]<1.10)&(Q[:,0]>-1.44),1,0)) if two else (lambda L,Q:np.where((L<=1),1,0)) if kind!='wood' else None
    if wag: look=lambda L,Q:np.where((Q[:,1]>.50)&(Q[:,1]<.838)&(L<4),1,0)
    a=Auto(D,dict(pts=pts,ends=(z0,z1),bend=bend,flat=[1,3,3,3,1,4,4,7],side=W,screens=scr,doors=doors,lids=lids,arches=[dict(poly=circle(F,.335,aR),c=(F,.335)),dict(poly=circle(R,.335,rR,flat=.05),c=(R,.335))],look=look,looks=[('paint','a'),('paint','b')] if two else [('paint','a'),('trim','own') if not wag else ('wood','own')],marks=[lambda M:M.Q[:,0]-1.10,lambda M:M.Q[:,0]+1.44] if two else [lambda M:M.Q[:,1]-.50,lambda M:M.Q[:,1]-.838] if wag else [],cabin=(-2.5 if wag else -1.52,1.30),floor=.28,belt=.95,capF=('trim','own'),capB=('paint','a'),extra=[-.17,-.25,1.03])).build();b=a.b
    # floor, bulkheads, seats
    b.box(-.72,.19,-2.45,.72,.235,2.2,'under',rd=.02)
    if D:
        b.box(-.84,.255,-2.4 if wag else -1.42,.84,.285,1.16,'cloth','dgrey',rd=0,skip='D');b.box(-.80,.28,1.14,.80,.95,1.17,'vinyl','black',rd=0);b.box(-.09,.28,-1.35,.09,.40,1.15,'cloth','dgrey',rd=.03);bench(b,-.34,.545,1.46,.54,.56,15,'c');bench(b,-1.13,.55,1.40,.50,.52,18,'c',rest=False);dash(b,.60,.915,1.60,.25,.46,'c');helm(b,.38,.825,.40)
        if wag: b.box(-.80,.50,-2.42,.80,.53,-1.30,'cloth','dgrey',rd=0)
        else: b.box(-.80,.28,-1.46,.80,.94,-1.43,'vinyl','black',rd=0);b.box(-.78,.935,-1.45,.78,.955,-1.16,'cloth','c',rd=.01)
        for s in(-1,1): b.part='doorL' if s>0 else 'doorR';b.soft(s*.865,.66,-.12,s*.79,.725,.55,'vinyl','c',rd=.025,puff=.004,n=3);b.part='body'
        (Q,),(N_,)=a.on(.44,x=0.);b.box(-.13,Q[1]-.10,Q[2]-.10,.13,Q[1]-.045,Q[2]-.085,'trim',rd=.01);b.box(-.12,Q[1]-.095,Q[2]-.104,.12,Q[1]-.05,Q[2]-.101,'mirror',rd=0)
    b.info['seats']=[[.38,.545,-.12],[-.38,.545,-.12],[.38,.55,-.92],[-.38,.55,-.92]]
    # front
    zf=z1+.012;hp=.688
    if D: b.box(-.90,.560,z1-.03,.90,.590,z1+.030,'paint','a',rd=.010);b.box(-.885,.789,z1-.04,.885,.822,z1+.014,'paint','a',rd=.010)
    grille(b,-.385,.385,.598,.786,zf+.030,26 if not two else 40,4,'chrome',bar=.004,deep=.035)
    for s in(1,-1):
        if D: b.box(s*.395,.598,z1-.01,s*.845,.786,z1+.012,'chrome',rd=.006)
        lamp(b,s*.507,hp,zf+.012,.200,.142);lamp(b,s*.727,hp,zf+.010,.200,.142)
        # corner lamp wraps round the wing
        q,_=a.on(np.linspace(z1-.20,z1-.012,[2,3,7][D]),y=.69);q=q+[.005,0,0];q[:,1]=0;x9=q[-1,0];c=np.vstack([q,[[x9-.004,0,z1+.010],[x9-.018,0,z1+.018],[.850,0,z1+.020]] if D else [[.85,0,z1+.02]]]);c=c*[s,1,1];c=c if s>0 else c[::-1];b.sweep([[0,.600],[.008,.606],[.008,.780],[0,.786]],c,'amber',closed=False)
        if D: b.sweep([[0,.590],[.012,.590],[.012,.600],[0,.600]],c,'chrome',closed=True);b.sweep([[0,.786],[.012,.786],[.012,.796],[0,.796]],c,'chrome',closed=True)
    bumper(b,z1+.085,.470,.985,.150,.085,.34,pad='trim',bow=.05);bumper(b,z0-.085,.480,.985,.150,.085,.36,front=False,pad='trim',bow=.05)
    for s in(-1,1):
        if D: b.box(s*.50,.44,z1-.05,s*.58,.50,z1+.10,'under',rd=0);b.box(s*.50,.44,z0+.05,s*.58,.50,z0-.10,'under',rd=0)
        if D and not wag: b.soft(s*.30,.415,z1+.150,s*.35,.56,z1+.190,'trim',rd=.012,puff=.002,n=3)
    # back
    ty0,ty1=(.60,.80) if not wag else (.60,.90)
    for s in(1,-1):
        x0,x1=(.40,.895) if not wag else (.77,.915)
        if not wag:
            lamp(b,s*.755,.700,z0-.012,.270,.180,'tail',.010,.015,ay=180,puff=.004);lamp(b,s*.555,.700,z0-.012,.105,.180,'white',.010,.010,ay=180,puff=.004);lamp(b,s*.445,.700,z0-.012,.095,.180,'tail',.010,.010,ay=180,puff=.004)
        else: lamp(b,s*.845,.72,z0-.012,.125,.20,'tail',.010,.012,ay=180,puff=.004);lamp(b,s*.845,.595,z0-.012,.125,.045,'white',.008,.010,ay=180,puff=.003)
    if D and not wag: b.box(-.36,.60,z0-.008,.36,.80,z0+.01,'trim',rd=.01)
    plate_(b,0,.70,z0-.020,True)
    if D==2: b.cyl([0,.835,z0-.012],[0,.835,z0+.01],.014,12,'chrome')
    if D: b.tube([[.58,.27,-1.6],[.60,.25,-2.2],[.60,.255,-2.72]],.024,10,'under');b.cyl([.60,.255,-2.70],[.60,.255,-2.73],.0255,12,'chrome',cap=0)
    if wag:
        for x in(-.52,.52):
            if D: P,_=a.on(np.linspace(-2.15,.05,[2,5,12][D]),x=abs(x));P[:,0]=x;b.sweep([[-.012,.030],[.012,.030],[.010,.052],[-.010,.052]],P,'chrome',closed=True);[b.box(x-.016,q[1]-.005,q[2]-.03,x+.016,q[1]+.035,q[2]+.03,'trim',rd=.006) for q in P[[0,len(P)//2,-1]]]
        for z in(-1.75,-.45):
            if D: (q,),_=a.on(z,x=.52);b.box(-.52,q[1]+.030,z-.02,.52,q[1]+.046,z+.02,'chrome',rd=.005)
    # sides
    if D:
        for za,zb,p in((-.20,1.00,'doorL'),(-1.00,-.23,'doorL2'),(1.90,2.40,None),(-2.60,-1.88,None)): a.strip(.555,za,zb,.030,.012,'trim',n=8,part=p)
        for za,zb,p in((-.20,1.00,'doorL'),(-1.00,-.23,'doorL2')): a.strip(.571,za,zb,.006,.0135,'chrome',n=6,part=p)
        u=6.80;zz=np.concatenate([np.linspace(1.06,.36,[2,4,8][D]),np.linspace(.30,-2.34 if wag else -1.0,[2,4,10][D]),[] if wag else np.linspace(-1.06,-1.40,[1,2,5][D])]);P=a.Sh.at(zz,np.full(len(zz),u))[0]
        for s in(1,-1): Q=P*[s,1,1];Q=Q if s<0 else Q[::-1];b.sweep([[-.003,-.006],[.011,-.003],[.012,.004],[-.003,.006]],Q,'chrome' if not two else 'trim',closed=True)
    if wag and D:
        for y in(.50,.838):
            for za,zb,p in((-.205,1.005,'doorL'),(-1.02 if y>.6 else -.96,-.228,'doorL2'),(1.045 if y>.6 else 1.87,2.40,None),(-2.60,-1.06 if y>.6 else -1.87,None)): a.strip(y,za,zb,.022,.010,'wood','cream',n=12,part=p)
    handle(a,-.08,.800 if not wag else .775,'doorL');handle(a,-.90 if wag else -.94,.800 if not wag else .775,'doorL2')
    a.pair(lambda s:mirror(b,.885,.955,.93)) if D else None;wipers(a,1.10,(.10,.62),.46)
    if D==2: (q,),_=a.on(1.62,x=.80);b.tube([[-q[0],q[1]-.01,q[2]],[-q[0]-.02,q[1]+.40,q[2]-.03],[-q[0]-.04,q[1]+.80,q[2]-.08]],.0022,5,'chrome');a.pair(lambda s:b.box(.955,.70,-1.75,.972,.83,-1.61,'paint','a',rd=.004) if s<0 and not two else None)
    engine(b,1.75,.82)
    if two:
        # light bar, spot lamp, star, push bar
        (q,),_=a.on(-.02,x=0.);y=q[1]+.05
        for s in(1,-1):
            b.soft(s*.10,y,-.15,s*.60,y+.125,.13,'beacon' if s>0 else 'beacon2',rd=.030,puff=.003,n=4,part='bulb1' if s>0 else 'bulb2')
            if D: b.box(s*.40,y-.055,-.06,s*.46,y,.04,'trim',rd=.006)
        b.box(-.62,y-.018,-.16,.62,y+.004,.14,'chrome',rd=.006);b.soft(-.10,y,-.15,.10,y+.125,.13,'chrome','silver',rd=.02,puff=.002,n=3)
        if D:
            b.cyl([.97,1.00,1.10],[.97,1.00,1.21],.075,18,'chrome');round_lamp(b,.97,1.00,1.212,.070,'white','chrome',.006,.012);b.tube([[.97,1.0,1.10],[.90,.97,1.02]],.009,6,'chrome')
            for x in(-.33,.33): b.box(x-.03,.34,z1+.17,x+.03,.86,z1+.21,'trim',rd=.015)
            for y_ in(.40,.62,.82): b.box(-.33,y_-.03,z1+.175,.33,y_+.03,z1+.205,'trim',rd=.012)
        for s in(1,-1):
            (q,),(n,)=a.on(.38,y=.70);b.part='doorL' if s>0 else 'doorR';b.sign('star',s*(q[0]+.006),.690,.40,.42,.42,ay=90*s,ax=0);b.part='body';(q,),_=a.on(-.60,y=.70);b.part='doorL2' if s>0 else 'doorR2';b.sign('d_sheriff',s*(q[0]+.007),.700,-.60,.62,.147,ay=90*s);b.part='body'
        b.sign('d_sheriff',0,.855,z0-.012,.34,.080,ay=180) if D else None
    b.info.update(wheels=[[.785,.335,F,'police' if two else 'sedan',1],[.785,.335,R,'police' if two else 'sedan',0]],box=[.95,.22,-2.72,1.42,2.60],hinge=dict(hood=[0,.99,1.17],trunk=[0,.97,-1.53],doorL=[.93,.8,1.02],doorL2=[.93,.8,-.225]),mass=1750,lamps=dict(head=[[.507,hp,2.52],[.727,hp,2.52]],tail=[.75,.70,-2.72]),smoke=[0,.9,1.8],tank=[0,.35,-2.1],kind='car');return b

def oldtruck(D):
    """the hero's: a big-hearted American pickup of the late sixties, chrome grille, round lamps, wooden bed"""
    F,R=1.47,-1.47;z1,z0=2.17,-.665;zc0,zc1=1.14,.60;yb=1.10 # cowl, header
    ysh=curve((-.665,1.055),(1.0,1.052),(2.17,1.000));hood=[(1.18,1.135),(2.17,1.055)]
    pts=[dict(x=.74,y=.40),dict(x=.90,y=[(-.665,.415),(1.9,.42),(2.17,.45)],r=.03),dict(x=.968,y=.555,r=.05,b=.004),dict(x=[(-.665,.985),(1.3,.988),(2.17,.978)],y=.800,r=.014,b=.006),dict(x=[(-.665,.952),(1.3,.955),(2.17,.945)],y=ysh,r=.045),dict(x=[(-.665,.915),(1.14,.915),(1.20,.86),(2.17,.83)],y=[(-.665,1.092),(1.14,1.092),(1.20,1.095),(2.17,1.020)],r=.022),
        dict(x=[(-.665,.885),(1.13,.880),(1.19,.58),(2.17,.56)],y=[(-.665,1.105),(1.13,1.102),(1.19,1.125),(2.17,1.045)],r=[(1.13,.012),(1.2,.5)],b=[(1.13,.012),(1.2,0)]),dict(x=[(-.665,.735),(.60,.725),(1.135,.835),(1.19,.30),(2.17,.29)],y=[(-.665,1.665),(-.52,1.705,.08),(-.2,1.728,.3),(.25,1.728,.3),(.60,1.700,.10),(1.135,1.118,.015),(1.19,1.140),(2.17,1.062)],r=[(-.6,.075),(.60,.075),(1.13,.035),(1.2,.5)]),dict(x=0,y=[(-.665,1.70),(-.50,1.764,.10),(-.2,1.788,.3),(.22,1.788,.3),(.585,1.750,.13),(1.10,1.150,.015),(1.18,1.150),(2.17,1.070)],r=.6)]
    aR=.435;arch=lambda c:rr([[c+aR*1.00,.1],[c+aR*1.0,.62],[c+aR*.55,.80],[c-aR*.60,.80],[c-aR*1.04,.60],[c-aR*1.04,.1]],[.02,.24,.12,.12,.24,.02],6)
    def bend(x,y,z):
        s=np.clip((z-(z1-.10))/.10,0,1)**2;fl=0;P=arch(F);d=np.abs(sdf(P,z,y)) if len(z) else 0;fl=.016*np.exp(-(d/.045)**2)*(y<.95);kf=np.interp(z,[0,.6,1.15,2.17],[0,.055,.085,.045]);return x*(1-.020*s)+fl*(x>.5),y-.020*s*(y>.9),z+kf*(1-np.minimum(1,(x/.95)**2))
    zA=line(zc0,1.118,.60,1.700);g=1.112
    W=[dict(poly=rr([[-.40,g],[.585,g],[.585,1.655],[-.40,1.655]],[.03,.012,.03,.06]),part='doorL',trim=('chrome','own')),dict(poly=rr([[.635,g],[zA(g)-.090,g],[.640,1.640]],[.012,.035,.02]),part='doorL',trim=('chrome','own'))]
    a=Auto(D,dict(pts=pts,ends=(z0,z1),bend=bend,flat=[1,2,3,3,1,4,4,6],side=W,screens=[dict(z=(1.13,.595),y=(1.140,1.748),x=(.835-.055,.725-.055),t=(.035,.925),r=.07,trim=('chrome','own'))],doors=[dict(poly=rr([[-.475,.475],[1.005,.475],[1.040,1.085],[.655,1.690],[-.475,1.705]],[.05,.10,.10,.04,.05]),part='doorL')],lids=[dict(poly=rr([[-.785,1.20],[.785,1.20],[.775,2.4],[-.775,2.4]],.03),top=1.0,part='hood')],arches=[dict(poly=arch(F),c=(F,.36),lip=.016,low=.36,x0=.42)],
        look=lambda L,Q:np.where((L>=6)&(Q[:,0]<1.12)|(L==5)&(Q[:,0]<1.12)&(Q[:,1]>1.1),1,0),looks=[('paint','a'),('paint','b')],cabin=(-.64,1.30),floor=.45,belt=1.10,capF=('paint','a'),capB=None,extra=[.61],marks=[lambda M:M.Q[:,0]-1.12])).build();b=a.b
    face(a,z0,[rr([[-.60,1.17],[.60,1.17],[.57,1.60],[-.57,1.60]],.05)],-1,lambda y:('paint','b') if y>1.09 else ('paint','a'))
    # chassis, running board, inside
    b.box(-.46,.34,-2.40,-.36,.45,2.10,'under',rd=.01);b.box(.36,.34,-2.40,.46,.45,2.10,'under',rd=.01);b.box(-.88,.40,z0,.88,.44,1.10,'under',rd=0);b.info['seats']=[[.37,.86,-.10],[-.37,.86,-.10]]
    if D:
        b.cyl([-.72,.36,F],[.72,.36,F],.035,8,'under');b.cyl([-.72,.36,R],[.72,.36,R],.045,8,'under');b.lathe([[.045,-.16],[.13,-.09],[.15,0],[.13,.09],[.045,.16]],14,'under') if False else b.soft(-.14,.22,R-.15,.14,.50,R+.15,'under',rd=.1,puff=0,n=4);b.cyl([0,.40,.6],[0,.38,R+.1],.035,8,'under')
        b.box(-.86,.455,-.60,.86,.47,1.12,'trim','black',rd=0,skip='D');b.box(-.80,.46,1.10,.80,1.10,1.13,'paint','a',rd=0);b.box(-.12,.46,.10,.12,.60,1.12,'trim','black',rd=.05);bench(b,-.36,.86,1.52,.50,.58,12,'c',rest=False,mat='vinyl');b.box(-.74,.47,-.34,.74,.70,.10,'under',rd=.02)
        # painted steel dashboard with a round-cornered instrument panel, radio and the police scanner
        b.soft(-.84,.93,.72,.84,1.125,1.12,'paint','a',rd=.035,puff=.002,n=5);b.soft(-.82,1.115,.74,.82,1.145,1.12,'vinyl','black',rd=.013,puff=.001,n=4)
        with b.at(.38,1.035,.712,ay=180): b.box(-.215,-.070,-.006,.215,.070,.004,'chrome',rd=.006);b.add([[-.205,-.062,.005],[.205,-.062,.005],[.205,.062,.005],[-.205,.062,.005]],np.tile([0,0,1.],(4,1)),[[0,1,2],[0,2,3]],'gauge',uv=[[0,0],[1,0],[1,1],[0,1]])
        b.box(-.10,.985,.700,.10,1.050,.74,'chrome',rd=.004);b.box(-.065,1.000,.696,.065,1.036,.71,'gauge',rd=0)
        for x in(-.082,.082): b.cyl([x,1.018,.680],[x,1.018,.702],.011,10,'chrome')
        b.box(-.52,.965,.708,-.20,1.075,.73,'paint','a',rd=.008);b.cyl([-.36,1.060,.700],[-.36,1.060,.715],.011,10,'chrome');helm(b,.37,1.06,.44,.205,34,'black',2);b.tube([[0,.47,.55],[-.005,.72,.42],[-.02,.90,.36]],.009,6,'chrome');b.soft(-.045,.885,.335,.005,.935,.385,'trim','black',rd=.022,puff=0,n=4)
        b.box(-.17,1.150,.80,.15,1.262,.98,'iron','dgrey',rd=.010);b.sign('scanner',-.01,1.206,.7985,.31,.105,ay=180);b.tube([[.13,1.26,.96],[.135,1.36,.965],[.14,1.44,.97]],.0025,5,'chrome')
        for i,(x,y) in enumerate(((-.68,.62),(.60,.62),(.30,.60),(.18,.60))): i and b.box(x-.03,y-.04,1.04,x+.03,y+.04,1.06,'trim','black',rd=.006);
        for s in(-1,1): b.part='doorL' if s>0 else 'doorR';b.soft(s*.900,.90,-.18,s*.835,.955,.28,'vinyl','c',rd=.024,puff=.003,n=3);b.cyl([s*.875,.80,.40],[s*.850,.80,.40],.018,10,'chrome');b.bar([s*.850,.80,.40],[s*.850,.74,.46],.012,.010,'chrome');b.part='body'
        (Q,),_=a.on(.68,x=0.);b.box(-.11,Q[1]-.13,Q[2]-.12,.11,Q[1]-.075,Q[2]-.105,'chrome',rd=.008);b.box(-.105,Q[1]-.125,Q[2]-.124,.105,Q[1]-.08,Q[2]-.121,'mirror',rd=0)
        for s in(-1,1): b.box(s*.10,Q[1]-.030,Q[2]-.22,s*.60,Q[1]-.018,Q[2]-.05,'vinyl','cream',rd=.004)
        # rifle rack in the back window
        for s in(-1,1): b.tube([[s*.40,1.20,z0+.07],[s*.40,1.36,z0+.07],[s*.40,1.56,z0+.07]],.007,6,'trim','black');[b.tube([[s*.40,y,z0+.07],[s*.40,y-.02,z0+.115],[s*.40,y+.03,z0+.135]],.007,6,'trim','black') for y in(1.28,1.45)]
    # ---- front: full-width bright grille with the lamps in it
    zf=z1+.02;yy=.865;b.box(-.905,.690,z1-.04,.905,.735,zf+.018,'paint','a',rd=.012);b.box(-.905,.985,z1-.05,.905,1.010,zf+.012,'paint','a',rd=.010)
    if D:
        o=rr([[-.895,.735],[.895,.735],[.895,.990],[-.895,.990]],.055);b.sweep([[-.010,-.012],[.010,-.012],[.012,.012],[-.012,.012]],np.vstack([np.column_stack([o,np.full(len(o),zf+.018)]),[[*o[0],zf+.018]]]),'chrome',up=(0,0,1),closed=True,caps=False);b.box(-.89,.74,zf-.03,.89,.985,z1+.004,'mesh',rd=0,skip='BLRUD')
        for i in range([0,3,6][D]): y=.762+i*.2/([0,2,5][D]);b.box(-.555,y-.006,zf-.02,.555,y+.006,zf+.012,'chrome',rd=.003)
        b.box(-.56,.852,zf-.01,.56,.878,zf+.024,'chrome',rd=.006)
        for x in np.linspace(-.52,.52,[0,5,9][D]): b.box(x-.005,.745,zf-.03,x+.005,.98,zf+.002,'chrome',rd=.002)
        b.box(-.115,.838,zf+.02,.115,.892,zf+.030,'chrome',rd=.005)
    else: b.box(-.55,.745,zf-.02,.55,.985,zf,'mesh',rd=0)
    for s in(1,-1):
        if D: b.box(s*.565,.745,zf-.02,s*.885,.985,zf+.002,'chrome','silver',rd=.010)
        round_lamp(b,s*.725,yy,zf+.006,.089,'head','chrome',.030,.024);lamp(b,s*.70,.640,z1+.010,.15,.052,'amber',.008,.022)
    b.box(-.88,.52,z1-.05,.88,.70,z1-.005,'paint','a',rd=.02);bumper(b,z1+.075,.545,.975,.175,.075,.22,bow=.045,rc=.16);bumper(b,-2.60,.545,.955,.165,.070,.10,front=False,bow=.02,rc=.07)
    for s in(-1,1):
        if D: b.bar([s*.40,.42,2.05],[s*.40,.53,z1+.09],.05,.05,'under');b.bar([s*.40,.42,-2.3],[s*.40,.53,-2.60],.05,.05,'under')
    plate_(b,0,.545,-2.685,True)
    # ---- the bed: double-walled sides with the same waist line, wooden floor between steel strips
    bz0,bz1=-2.545,-.705;bed(b,dict(z=(bz0,bz1),ar=arch(R),c=(R,.36),bp=[dict(x=.83,y=.50),dict(x=.93,y=.505,r=.02),dict(x=.968,y=.575,r=.05,b=.004),dict(x=.985,y=.800,r=.014,b=.006),dict(x=.952,y=1.052,r=.030),dict(x=.930,y=1.098,r=.018),dict(x=.872,y=1.098,r=.012),dict(x=.862,y=1.072,r=.004),dict(x=.862,y=.700,r=0),dict(x=.8615,y=.695)],xi=.862,xo=.955,xw=.60,floor=.60,top=1.09,wood=1))
    for sg in(1,-1):
        lamp(b,sg*.895,.86,bz0-.008,.088,.200,'tail',.008,.012,ay=180,puff=.006);lamp(b,sg*.895,.735,bz0-.008,.088,.036,'white',.006,.008,ay=180,puff=.003)
        if D:
            for za,zb in((-.38,.94),(1.92,2.13)):
                (P_,N_)=a.on(np.linspace(za,zb,[2,3,8][D]),y=.792);b.sweep(WAIST,P_*[sg,1,1] if sg>0 else (P_*[sg,1,1])[::-1],'chrome',closed=True,part=('doorL' if sg>0 else 'doorR') if za<0 else None)
            for za,zb in((bz0+.02,-1.94),(-.99,bz1-.01)): b.sweep(WAIST,[[sg*.985,.792,za],[sg*.985,.792,zb]] if sg>0 else [[sg*.985,.792,zb],[sg*.985,.792,za]],'chrome',closed=True)
            for z in np.linspace(bz0+.25,bz1-.2,4): b.box(sg*.868,1.085,z-.035,sg*.905,1.101,z+.035,'gap',rd=0)
    b.part='trunk';b.box(-.828,.555,bz0-.012,.828,1.085,bz0+.028,'paint','a',rd=.012)
    if D: b.box(-.70,.640,bz0-.017,.70,.98,bz0-.010,'paint','a',rd=.010);b.box(-.09,1.010,bz0-.022,.09,1.045,bz0-.010,'chrome',rd=.005)
    b.part='body'
    # ---- small things
    handle(a,-.355,1.005,'doorL',.15);wipers(a,1.15,(.06,.60),.42)
    if D:
        for s in(1,-1):
            b.part='doorL' if s>0 else 'doorR';b.tube([[s*.955,1.02,.66],[s*1.10,1.06,.70],[s*1.17,1.20,.70],[s*1.17,1.42,.70],[s*1.06,1.47,.68],[s*.93,1.30,.66]],.0075,7,'chrome');b.soft(s*1.095,1.17,.690,s*1.245,1.42,.735,'chrome',rd=.018,puff=.004,n=4);b.box(s*1.105,1.185,.684,s*1.235,1.405,.691,'mirror',rd=0);b.part='body'
        u=6.86;zz=np.concatenate([np.linspace(1.10,.62,[2,3,7][D]),np.linspace(.55,-.62,[2,4,9][D])]);P=a.Sh.at(zz,np.full(len(zz),u))[0]
        for s in(1,-1): Q=P*[s,1,1];Q=Q if s<0 else Q[::-1];b.sweep([[-.003,-.007],[.016,-.003],[.017,.005],[-.003,.007]],Q,'paint','b',closed=True)
        (q,),_=a.on(1.30,x=.78);b.tube([[-q[0],q[1]-.01,q[2]],[-q[0]-.03,q[1]+.45,q[2]-.03],[-q[0]-.05,q[1]+.95,q[2]-.10]],.0025,5,'chrome');b.tube([[-.52,.36,-.4],[-.56,.34,-1.0],[-.60,.33,-2.0],[-.62,.33,-2.60]],.024,9,'rust')
        # whip aerial of the scanner on the bed rail
        b.tube([[-.90,1.09,-.80],[-.905,1.6,-.82],[-.92,2.25,-.95]],.003,5,'trim','black');b.cyl([-.90,1.09,-.80],[-.90,1.15,-.80],.016,8,'chrome')
        # cargo: spare wheel, toolbox, rope
        b.box(-.62,.605,-.92,.62,.86,-.74,'iron','dgrey',rd=.012);b.box(-.63,.86,-.925,.63,.885,-.735,'iron','dgrey',rd=.010);[b.box(x-.03,.80,-.932,x+.03,.86,-.918,'chrome',rd=.004) for x in(-.3,.3)]
    engine(b,1.38,1.00,1.0);b.info.update(wheels=[[.790,.365,F,'old',1],[.790,.365,R,'old',0]],box=[.97,.34,-2.66,1.79,2.28],hinge=dict(hood=[0,1.15,1.20],trunk=[0,.56,-2.53],doorL=[.95,1.0,1.02]),mass=1900,lamps=dict(head=[[.725,yy,2.24]],tail=[.895,.86,-2.58]),smoke=[0,1.1,1.7],tank=[0,.6,-.6],bed=[.60,.60,-2.5,-.95],kind='pickup');return b
from cars2 import *
ALL=dict(sedan=sedan,wagon=lambda D:sedan(D,'wagon'),sheriff=lambda D:sedan(D,'sheriff'),oldtruck=oldtruck,pickup=pickup,compact=compact,van=van,truck=truck,bus=bus,semi=semi,trailer=trailer,tractor=tractor,firetruck=firetruck)
WHEELS='sedan police compact truck old big duals farmF farmR'.split()
UVM=[MAT[m] for m in 'tyre head tail amber white sign gauge beacon beacon2 plate'.split()]
def mend(P,N,T):
    """where a rounded corner collapses to a point its normal comes from the triangles that meet there (by place, not by index)"""
    z=np.linalg.norm(N,axis=1)<.5
    if not z.any(): return N
    f=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]);_,at=np.unique(np.round(P*2000).astype(int),axis=0,return_inverse=True);at=at.ravel();S=np.zeros((at.max()+1,3))
    for k in range(3): np.add.at(S,at[T[:,k]],f)
    l=np.linalg.norm(S,axis=1,keepdims=True);S=np.where(l>1e-12,S/np.maximum(l,1e-12),[0,1,0]);N=N.copy();N[z]=S[at[z]];return N
def raw(n,o):
    """the same for the simplifier: a line of json, then plain numbers"""
    H=[];B=[];at=0
    for k in sorted({q[:-1] for q in o}):
        P,N,T,U,A=[o[k+q] for q in 'PNTUA'];N=mend(P,N,T);U=np.where(np.isin(A[:,:1],UVM),U,0);F=np.hstack([P,N,U]).astype('<f4').tobytes();I=T.astype('<u4').tobytes();a=A[:,:3].astype('u1');a=np.hstack([a,a[:,:1]*0]).tobytes();H.append(dict(k=k,nv=len(P),ni=T.size,at=at));B+=[F,I,a];at+=len(F)+len(I)+len(a)
    h=json.dumps(H).encode();h+=b' '*(-(len(h)+4)%4);open(HERE+'work/'+n+'.raw','wb').write(len(h).to_bytes(4,'little')+h+b''.join(B))
def save(n,f):
    t=time.time();o={};info=None
    for D in(2,1,0):
        b=f(D);r=b.done()
        if D==2:info=b.info
        for k in('main','glass'):
            if r[k]: 
                for q,a in zip('PNTUA',r[k]): o[f'{k}{D}{q}']=a
    np.savez(HERE+'work/'+n,info=json.dumps(info),**o);raw(n,o);print(n,[len(o[f'main{D}T']) for D in(2,1,0)],[len(o[f'glass{D}T']) if f'glass{D}T' in o else 0 for D in(2,1,0)],round(time.time()-t,1),'s',flush=True)
if __name__=='__main__':
    os.makedirs(HERE+'work',exist_ok=True)
    for n in sys.argv[1:] or [*ALL,*['w_'+w for w in WHEELS]]: save(n,(lambda D,n=n:wheel(n[2:],D)) if n[:2]=='w_' else ALL[n])
