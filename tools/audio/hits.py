"""Recipes for fighting, guns, footsteps, props and menus"""
from fire import *
K=lambda n,i:f'{n}_00{i%5}'
def edge(x,ms=70):
    """where a hit really starts: the steepest rise near the front, so layers line up to the millisecond"""
    e=20*np.log10(envf(x[:int(ms*SR/1000)],1.5)+1e-7);k=int(.002*SR);u=e[k:]-e[:-k];u[e[k:]<e.max()-16]=-99;return max(0,int(np.argmax(u))-int(.0008*SR))
def one(n,p=1.,lo=40,d=None,l=-18,soft=False):x=trim(S(n),-46);x=hp(x if soft else x[edge(x):],lo);x=pitch(x,p);x=x[:int(d*SR)] if d else x;return norm(fade(x,.0006,.03),l)
def slap(p,d=.12):x=S('slap-1');x=x[edge(x):];return norm(fade(pitch(hp(x,300),p)[:int(d*SR)],.0005,.05),-17)
def punch(i):
    return sat(mix((one(K('impactPunch_medium',i),R(.88,1.04)),0,0),(one(K('impactPunch_heavy',i+1),R(1,1.15)),-3,.002),(slap(R(.62,.85)),-6,0),(one('028',R(.85,1.05),60),-4,0),(close(shape(norm(flare(i,.85,.42),-16),(0,-5),(.02,0),(.1,-7),(.42,-36)),[(0,9000),(.2,2500),(.42,900)]),-1,.004),(whump(130,62,.2,.5),-5,0),(tailpops(.4,30),-9,.03))*.8,1.35)
def smash(i):
    g=['ground_slam-1','ground_slam-4','ground_slam-3','ground_slam-5'][i%4];return sat(mix((one(K('impactPunch_heavy',i),.82),0,0),(one(g,.86,50),-2,0),(slap(.55,.18),-6,0),(sub(105,44,.34,10),-4,0),(whump(112,46,.36,.8),0,.004),(close(shape(norm(flare(i+1,.6,.85),-14),(0,-5),(.02,0),(.18,-6),(.85,-42)),[(0,12000),(.3,3200),(.85,700)]),1,.004),(tailpops(.8,40,.05),-4,.03),(bits(STONE,.4,14),-19,.05))*.7,1.5)
def slam(i):
    d=1.6;return fade(limit(sat(mix((one(['ground_slam-1','ground_slam-3','ground_slam-4'][i%3],.62,30),1,0),(one(K('impactMining',i),.6,30),-2,.004),(sub(88,30,.8,7),-1,0),(whump(100,36,.6,1),2,0),(crackt(i+1,.3,300),-7,0),(bits(STONE,1.3,30,1.7),-10,.04),(bits(STONE,1.4,14,1.5,(.42,.65)),-10,.07),(close(shape(norm(steady('leaves-1',1.2,p=.4),-20),(0,-20),(.06,0),(1.2,-40)),[(0,3000),(1.2,500)]),-4,.03))*.62,1.6),-1.2),.0005,.2)
def hurt(i):return sat(mix((one(K('impactSoft_heavy',i),.95),0,0),(one(K('impactPunch_heavy',i+2),.9),0,.003),(slap(.7,.1),-9,0),(one('dropLeather',1.05),-6,.02),(sub(92,48,.22,12),-6,0))*.8,1.4)
# footsteps: recorded boots on a hard street, each layered with a second quieter boot so no two are alike
RUN=[('esc50/5-51149-A-25',t,.1) for t in (.69,1.215,1.805,2.36,2.945,.575,1.7,2.265)]+[('esc50/4-198962-B-25',t,.26) for t in (.605,1.21,2.485,3.11,4.36)]+[('esc50/4-198962-A-25',2.35,.26)]
def contact(k,d=None):n,t,w=RUN[k%len(RUN)];x=S(n)[int((t-.012)*SR):][:int((w+.04)*SR)];x=hp(x[edge(x,40):],70);x=x[:int((d or w)*SR)];return norm(fade(x,.0008,min(.07,(d or w)*.5)),-20)
def foot(i):
    """one boot landing at a run: a recorded street step, sole detail from a second boot, a little leather"""
    return shape(mix((contact(i),0,0),(one('footstep0%d'%((i*3)%10),R(.84,1.),110,.13,-20),-7,.001),(contact(i+5,.09),-7,.004),(one(['handleSmallLeather','handleSmallLeather2','cloth4','cloth2'][i%4],R(.9,1.15),220,.2,-20,True),-15,.03)),(0,0),(.1,-2),(.26,-20))
def walk(i):
    t=(.575,1.12,1.7,2.265,2.84,3.3)[i%6];x=S('esc50/5-51149-A-25')[int((t-.012)*SR):][:int(.32*SR)];x=hp(x[edge(x,40):],75);return mix((norm(shape(fade(x,.0008,.08),(0,0),(.16,0),(.31,-20)),-21),0,0),(one('footstep0%d'%((i*7)%10),R(.9,1.05),140,.2,-21),-8,.0))
def land(i):return mix((foot(i),0,0),(foot(i+3),-1,R(.018,.04)),(one(['dropLeather','cloth3','cloth1'][i%3],.9),-7,.01),(one(K('impactSoft_heavy',i),.9),-5,0))
def landhard(i):return sat(mix((foot(i+1),0,0),(foot(i+4),0,.02),(one(['ground_slam-3','ground_slam-4','ground_slam-1'][i%3],.8,45),0,0),(sub(95,42,.26,11),-6,0),(one('dropLeather',.8),-5,.02),(bits(STONE,.7,16),-15,.04))*.8,1.4)
def cloth(i):n=['cloth1','cloth2','cloth3','cloth4','handleSmallLeather','handleSmallLeather2'][i%6];return one(n,R(.86,1.),130,None,-18,True)
GS=[('gunshot-2',0,.68),('gunshot-2',.69,.7),('gunshot-2',1.41,.7),('gunshot-2',2.12,.66),('gunshot-3',0,.68),('gunshot-3',.7,.7),('gunshot-4',0,.42),('gunshot-1',2.05,.7)]
def shot(i):
    n,t,d=GS[i%len(GS)];x=S(n)[int(max(0,t-.02)*SR):][:int(d*SR)];x=x[onset(x,-14):];x=pitch(fade(x,.0003,.2),R(.9,1.04));c=C('reload-3',.02,.13);return fade(limit(sat(mix((norm(x,-13),0,0),(crackt(i+2,.25,1200),-9,0),(sub(150,55,.16,18),-3,0),(whump(170,80,.16,.6),-4,0),(norm(c,-24),-8,.03))*.8,2.2),-1),.0003,.1)
def bullet(i):
    """a round passing close by: a snap, then torn air that drops in pitch"""
    n=int(.42*SR);t=np.arange(n)/SR;z=G.standard_normal(n);k=(t-.07)*38;fr=2600*(1-.42*np.tanh(k/2));w=np.zeros(n)
    for m,g in ((1,1),(1.9,.5),(3.1,.25)):
        ph=2*np.pi*np.cumsum(fr*m*(1+.05*sg.lfilter(*sg.butter(1,300/(SR/2)),z)/.12))/SR;w+=g*np.sin(ph)*sg.lfilter(*sg.butter(1,900/(SR/2)),G.standard_normal(n))/.2
    e=1/(1+np.abs(k)**1.7);return mix((norm(fade(w*e,.004,.05),-20),0,0),(norm(shape(hp(swish(4,1.5),500),(0,0)),-22),0,.02),(crackt(i,.05,2500),-14,.068))
def chip(i):return mix((one(K('impactMining',i),1.35,250,.25),0,0),(one(K('impactPlate_light',i),1.3,300,.2),-3,0),(bits(STONE,.35,26,3,(1,1.7)),-10,.02),(norm(shape(hp(steady('leaves-1',.3,p=.7),500),(0,0),(.3,-36)),-24),0,.005))
def ricochet(i):
    n=int(.7*SR);t=np.arange(n)/SR;f=[3100,2500,3700][i%3]*np.exp(-t*[1.3,1.0,1.7][i%3])*(1+.012*np.sin(2*np.pi*31*t));s=(np.sin(2*np.pi*np.cumsum(f)/SR)+.4*np.sin(2*np.pi*np.cumsum(f*1.52)/SR))*np.exp(-t*7)*(1+.5*np.sin(2*np.pi*27*t));return mix((chip(i),0,0),(norm(s,-27),0,.004),(one(K('impactMetal_light',i),1.25,500,.2),-8,0))
def casing(i):n,t=[('casing-1',.0),('casing-2',.3),('casing-1',.61),('casing-2',.67),('casing-1',1.27)][i%5];return norm(hp(C(n,t,.5,.001,.15),900),-24)
def bolt(i):return one(['reload-4','reload-1','reload-2'][i%3],[.92,.86,.9][i%3],150,.48)
def clang(i):
    c=pitch(hp(S(['clang-1','clang-2','clang-3'][i%3]),160),[1.25,1.5,1.1][i%3])[:int(.7*SR)];return mix((one(K('impactPlate_heavy',i),R(.9,1.1)),0,0),(one(K('impactMetal_heavy',i),R(.7,.95)),-2,0),(one('clang-4',R(.7,.95),200),-9,0),(norm(shape(c,(0,0),(.12,-6),(.7,-38)),-20),-6,0),(tailpops(.5,46),-6,.01),(whump(140,70,.16,.5),-6,0))
def drop(i):return mix((one('dropLeather',R(.7,.85)),0,0),(one(K('impactSoft_heavy',i),.8),-1,.01),(one(['cloth1','cloth3','cloth2'][i%3],.8),-4,.03),(one(['reload-3','chain-2','metalClick'][i%3],.8,300,.3),-19,.05),(foot(i+2),-7,.12))
def swing(i):return norm(swish([0,8,3,10][i%4],R(.72,.86)),-18)
def bigswing(i):return mix((norm(swish([1,3][i%2],.5),-16),0,0),(norm(swish(6+i,.55),-18),-3,.06),(one('cloth3',.7),-10,.05))
def gear(i):return mix((one(['cloth2','cloth4','handleSmallLeather2','cloth1'][i%4],R(.85,1.05),150,None,-18,True),0,0),(one(['metalClick','reload-3','beltHandle1'][i%3],R(.6,.75),400,.2),-15,.04))
def bigstep(i):return mix((foot(i),-2,0),(one(K('impactSoft_heavy',i),.72,30),1,0),(one(['ground_slam-3','ground_slam-4'][i%2],.7,35),-5,0),(gear(i),-9,.04))
def wood(i):return mix((one(K('impactWood_heavy',i),R(.85,1.05)),0,0),(one(K('impactPlank_medium',i),R(.85,1.05)),-2,.002),(one(['wood_chop-2','wood_chop-3','hammer-1'][i%3],.8,80,.2),-10,0))
def drum(i):
    x=pitch(hp(S(['metalPot1','metalPot2','metalPot3'][i%3]),70),R(.42,.55));return mix((norm(shape(x[:int(.8*SR)],(0,0),(.1,-5),(.8,-40)),-19),0,0),(one(K('impactMetal_heavy',i),R(.5,.65)),-3,0),(one(K('impactPlate_heavy',i),.8),0,0),(whump(120,70,.2,.6),-5,0))
def smashwood(i):return sat(mix((wood(i),0,0),(wood(i+2),-1,.03),(one(['wood_chop-4','wood_chop-5'][i%2],.75,60,.3),-3,0),(bits(WOOD,1.1,30,2.2),-3,.03),(one('twig_snap-%d'%(i%2+1),.6,120),-4,.01),(one(K('impactPlank_medium',i+1),.6),-2,.05))*.85,1.3)
def shrapnel(i):return mix((bits(METAL,2.,13,1.2,(.55,1.)),0,.25),(pad(norm(hp(S('car_crash-%d'%(i%2+1)),300),-22),1)*1.,-5,.05),(bits(STONE,1.6,14,1.4),-5,.2))
# ---- menus: paper, matches and a coal
PG=['page_turn-2','page_turn-4','013','015','page_turn-1']
def page(i):return norm(shape(one(PG[i%len(PG)],R(.92,1.04),160,.6,-18,True),(0,0),(.3,-1),(.6,-30)),-18)
def tick(i):x=S(['paper-1','paper-3','paper-5','paper-2'][i%4]);t=hits(x)[0] if hits(x) else 0;return norm(fade(hp(x[int(t*SR):][:int(.09*SR)],350),.001,.05),-20)
def strike(i):x=hp(S(['matchstick-4','matchstick-2','matchstick-1'][i%3]),140)[:int([.62,.7,.5][i%3]*SR)];return mix((norm(shape(pitch(x,.9),(0,0),(.25,-4),(.7,-34)),-18),0,0),(whump(120,58,.26,.6),-9,[.1,.22,0][i%3]))
def lesson():return mix((norm(shape(flare(1,.7,1.3),(0,-6),(.2,0),(1.3,-40)),-17),0,0),(whump(90,55,.7,.7),-1,.14),(tailpops(1.3,30,.2),-2,.2))
def level():return mix((brand(),-2,.0),(whump(76,40,1.2,1),2,0),(sub(70,38,.9,4),-6,0),(bigcast(1),-3,.02),(tailpops(2.2,40,.3),0,.2))
