"""Recipes for the fire powers. Every function returns one take; the number picks the variation."""
from parts import *
def shape(x,*pts):return x*curve(len(x),pts)
def tailpops(d,rate,start=0.):return crackle(d,rate,.15,env=lambda t:np.exp(-max(0,t-start)*2.6/d))
def cast(i):
    p=[.62,.5,.7,.55][i%4];f=close(shape(norm(flare(i,p,1.15),-15),(0,-7),(.03,0),(.15,-2),(.42,-13),(1.1,-44)),[(0,5000),(.1,9500),(.45,2200),(1.1,600)])
    r=close(shape(roar(1.15,1.6,16,5),(0,-26),(.05,0),(.22,-5),(1.1,-44)),[(0,1500),(.1,5000),(.6,700)])
    return mix((f,0,0),(norm(swish([1,2,0,3][i%4],.7),-17),-3,0),(whump(125,52,.32),-5,.012),(r,-1,0),(tailpops(1.1,20,.1),-6,.12))
def bigcast(i):
    f=close(shape(norm(flare(i+2,.36,1.9),-14),(0,-8),(.05,0),(.3,-2),(.8,-14),(1.9,-44)),[(0,3500),(.14,9000),(.8,1600),(1.9,400)])
    return mix((f,0,0),(norm(swish(i,.5),-15),-3,0),(whump(100,38,.6),-1,.015),(shape(roar(1.9,1.5,12,6),(0,-24),(.07,1),(.4,-4),(1.9,-44)),1,0),(tailpops(1.8,26,.2),-5,.15))
CR=[('esc50/2-117615-C-48',3.355),('esc50/2-117615-D-48',1.985),('esc50/2-117615-E-48',.955),('esc50/2-117615-D-48',3.485),('esc50/2-117615-B-48',4.15)]
def crackt(i,d=.5,f=500):n,t=CR[i%len(CR)];x=S(n)[int(t*SR):];x=x[onset(x[:int(.2*SR)]):][:int(d*SR)];return norm(hp(fade(x,.0005,.1),f),-12)
def burst(i):
    d=1.7;f=close(shape(norm(flare(i+1,[.5,.42,.56,.46][i%4],d),-13),(0,-3),(.02,0),(.25,-5),(d,-46)),[(0,14000),(.2,6000),(.8,1300),(d,400)])
    return sat(mix((crackt(i,.45),-3,0),(f,0,0),(whump(118,40,.55,.8),1,0),(sub(95,40,.5,9),-7,0),(shape(roar(d,1.3,13,6),(0,0),(.3,-4),(d,-42)),2,.01),(bits(STONE,.8,14),-17,.06),(tailpops(1.6,30,.15),-4,.08))*.55,1.25)
def boom(i):
    d=3.6;n,t,p=[('esc50/4-156993-A-19',.75,.8),('esc50/3-144891-B-19',.86,.86),('esc50/5-156999-A-19',1.16,.95)][i%3]
    b=pitch(fade(S(n)[int(t*SR):][:int(3.3*SR)],.001,.6),p)[:int(d*SR)];b=norm(close(shape(b,(0,0),(.5,-3),(1.4,-13),(d,-44)),[(0,12000),(.25,5200),(1,1100),(d,240)]),-11)
    fi=close(shape(roar(d,1.6,9,7),(0,-9),(.09,1),(.6,-3),(1.7,-14),(d,-48)),[(0,9000),(.5,3600),(1.6,900),(d,260)])
    x=mix((crackt(i,.6,350),-1,0),(b,0,.004),(sub(84,27,1.5,4.5),-2,0),(whump(105,33,.9,1),0,.01),(fi,4,0),(close(shape(norm(flare(i,.3,2.6),-14),(0,-10),(.08,0),(.6,-7),(2.6,-46)),[(0,10000),(.6,3000),(2.6,500)]),-2,.02),(bits(STONE,2.1,24,1.6),-15,.12),(bits(STONE,2.4,12,1.4,(.45,.7)),-14,.2),(tailpops(3,34,.4),-3,.2))
    return fade(limit(sat(x*.62,1.7),-1.2),.0005,.4)
def nova():
    d=6.4;b=norm(close(shape(pad(pitch(S('misc_cineboom')[int(1.62*SR):],.92),int(d*SR))[:int(d*SR)],(0,0),(2,-4),(d,-40)),[(0,11000),(1,3500),(d,250)]),-9);t=norm(shape(pad(pitch(fade(S('esc50/5-156999-A-19')[int(1.16*SR):],.001,1),.72),int(d*SR))[:int(d*SR)],(0,0),(1,-4),(4.6,-40),(d,-60)),-10)
    fi=close(shape(roar(d,1.7,8,8),(0,-6),(.12,2),(1.4,-1),(3.4,-13),(d,-50)),[(0,12000),(1.2,5500),(3,1200),(d,300)]);h=shape(hiss(d,.6),(0,-14),(.25,-3),(1.6,-12),(d,-55))
    x=mix((crackt(0,.8,250),1,0),(crackt(1,.8,250),-2,.03),(b,0,0),(t,-1,.01),(sub(72,22,2.8,2.6),1,0),(whump(90,28,1.6,1),1,.02),(fi,6,0),(h,-9,.05),(bits(STONE,3.4,30,.9),-13,.25),(bits(GLASS,2.6,16,1.),-22,.35),(tailpops(5.4,60,.8),-1,.3))
    return fade(limit(sat(x*.6,1.9),-1),.0005,.8)
def novaup():
    """fire pulled inward: flames played backwards, rising until the blast"""
    d=1.7;f=norm(shape(flare(2,.42,d)[::-1],(0,-34),(.9,-12),(d-.05,0)),-14);r=shape(roar(d,1.5,15,6)[::-1],(0,-32),(1,-8),(d,2));n=int(d*SR);t=np.arange(n)/SR;q=np.sin(2*np.pi*np.cumsum(34+70*(t/d)**2.2)/SR)*db(-30+24*(t/d));return fade(mix((lift(f,[(0,120),(d,700)]),0,0),(r,1,0),(sat(q*2,1.6)*.6,-6,0),(crackle(d,40,.1,env=lambda t:(t/d)**2),-3,0)),.05,.02)
def geyser(i):
    d=2.3;j=close(shape(norm(steady(['matchstick-1','matchstick-3'][i%2],d,p=[.4,.46][i%2]),-13)*wob(int(d*SR),13,3.5),(0,-10),(.05,0),(.75,-2),(1.3,-15),(d,-50)),[(0,2500),(.12,9000),(.9,4200),(d,500)])
    return sat(mix((crackt(i+2,.4,250),-7,0),(whump(110,36,.8,1),2,0),(sub(70,30,1,4),-3,0),(j,1,0),(shape(roar(d,1.6,14,7),(0,-6),(.06,2),(.8,0),(1.5,-14),(d,-46)),3,0),(bits(STONE,1.4,20,1.4),-14,.05),(tailpops(2,40,.6),-3,.2))*.6,1.4)
def dash(i):
    p=[.8,.7,.88][i%3];f=close(shape(norm(flare(i+1,.62,.62),-15)*wob(int(.62*SR),24,5),(0,-12),(.04,0),(.16,-3),(.6,-40)),[(0,3000),(.06,10000),(.3,2600),(.6,700)]);return mix((norm(swish(i,p),-16),0,0),(f,0,.01),(whump(130,60,.26,.6),-4,0),(tailpops(.6,24),-8,.08))
def stepout(i):
    f=norm(flare(i,.8,.3)[::-1],-16);return mix((shape(f,(0,-26),(.26,0)),0,0),(norm(swish(i+1,.85),-16),0,.16),(whump(150,60,.24,.4),-3,.24),(tailpops(.5,40),-3,.26))
def stepin(i):return mix((close(shape(norm(flare(i+1,.66,.8),-15),(0,-4),(.02,0),(.2,-6),(.8,-42)),[(0,9000),(.3,3000),(.8,700)]),0,0),(whump(120,48,.34,.7),-1,0),(crackt(i+1,.25,900),-15,0),(tailpops(.8,36,.1),-3,.03))
def ignite(i):
    d=1.25;f=close(shape(norm(flare([0,2,3,1][i%4],[.82,.7,.76,.66][i%4],d),-15),(0,-10),(.05,0),(.35,-6),(d,-40)),[(0,2500),(.09,9000),(.5,3000),(d,900)]);return mix((f,0,0),(whump(112,46,.42,.8),-1,.02),(shape(roar(d,1.3,14,5),(0,-20),(.08,0),(.4,-7),(d,-40)),0,0),(tailpops(1.2,24,.2),-3,.08))
def fist(i):return mix((norm(swish([5,7,9,6,11,13][i%6],R(.82,1.)),-17),0,0),(close(shape(norm(flare(i,.95,.34),-17)*wob(int(.34*SR),30,4),(0,-14),(.05,0),(.12,-3),(.34,-34)),[(0,3000),(.06,8000),(.34,1500)]),-3,.02),(whump(140,75,.16,.5),-12,.03))
def heavyfist(i):return mix((norm(swish([1,3,2][i%3],.62),-16),0,0),(close(shape(norm(flare(i+2,.55,.75),-15)*wob(int(.75*SR),20,5),(0,-16),(.12,0),(.25,-3),(.75,-38)),[(0,1500),(.12,7500),(.4,2200),(.75,700)]),0,.02),(whump(110,50,.4,.8),-5,.08),(tailpops(.7,24,.2),-8,.12))
def feet(i):
    d=.62;return mix((close(shape(norm(flare([3,0,1][i%3],.74,d),-15),(0,-3),(.02,0),(.12,-5),(d,-42)),[(0,8000),(.2,3000),(d,600)]),0,0),(whump(135,52,.34,.8),1,0),(norm(swish(i,.8),-19),-3,.01),(tailpops(.6,22),-8,.05))
def wingopen():
    d=1.7;return mix((norm(pitch(hp(S('wing_flap-1'),45),.8)[:int(.5*SR)],-16),0,0),(norm(pitch(S('wing_flap-2'),.5),-17),0,.03),(close(shape(norm(flare(2,.4,d),-15)*wob(int(d*SR),12,5),(0,-20),(.18,0),(.5,-3),(d,-40)),[(0,900),(.2,7000),(.8,2200),(d,500)]),0,0),(whump(95,40,.7,1),0,.08),(shape(roar(d,1.2,9,6),(0,-24),(.2,0),(.7,-6),(d,-42)),1,0),(tailpops(1.5,28,.2),-5,.15))
def wingbeat(i):
    d=.85;return mix((norm(pitch(S('wing_flap-2'),[.52,.46,.58][i%3]),-16),0,0),(norm(pitch(hp(S('wing_flap-1'),45)[:int(.4*SR)],.9),-18),0,.02),(close(shape(norm(flare(i,.5,d),-15)*wob(int(d*SR),15,5),(0,-22),(.12,0),(.3,-4),(d,-40)),[(0,900),(.13,6000),(.5,1500),(d,500)]),-1,0),(whump(100,45,.45,1),0,.05))
def lash(i):
    d=.7;return mix((norm(pitch(C('005',[.41,1.0][i%2],.36,.03,.1),.6),-17),0,0),(shape(norm(flare(i+1,.85,d),-16)*wob(int(d*SR),26,5),(0,-24),(.2,-2),(.34,0),(d,-36)),0,0),(whump(120,60,.3,.6),-9,.2))
def lashhit(i):
    w=S('whip-1');w=pitch(w[onset(w,-20):],[1,.86,1.12][i%3]);return mix((norm(fade(w,.0005,.15),-13),0,0),(crackt(i,.3,900),-8,0),(close(shape(norm(flare(i,.7,.8),-15),(0,-6),(.03,0),(.2,-6),(.8,-40)),[(0,9000),(.3,3000),(.8,800)]),-1,0),(whump(125,55,.28,.6),-4,0),(tailpops(.8,40),-2,.02))
def deadlighter(i):
    n,t,d=[('lighter-1',.0,.22),('lighter-1',.84,.25),('lighter-4',.0,.3)][i%3];x=hp(C(n,t,d,.002,.05),220);return mix((norm(x,-20),0,0),(shape(norm(hp(S('hiss-%d'%(i+1)),2500),-24)[:int(.3*SR)],(0,-20),(.04,-4),(.3,-40)),0,.03))
def ember(i):return crackle(.5,[14,22,30,18,26,40][i%6],.25,env=lambda t:np.exp(-t*5))
def ready():
    """Supernova is charged: a coal breathing up from glow to flame"""
    d=2.;return mix((shape(roar(d,1.1,6,4),(0,-34),(.7,0),(1.1,-4),(d,-46)),0,0),(whump(82,55,.9,.6),0,.55),(whump(82,55,.6,.6),-5,.95),(shape(norm(flare(0,.5,1.3),-17),(0,-20),(.12,0),(1.3,-44)),0,.55),(tailpops(1.4,30,.1),-3,.6))
def brand():
    """a skill burnt into the page: hot iron, then flame"""
    d=2.4;z=norm(hp(steady('frying_sizzle-2',d,p=.8),900),-15);return mix((shape(z,(0,-20),(.02,0),(.35,-6),(d,-50)),0,0),(whump(96,44,.6,.7),1,0),(close(shape(norm(flare(3,.6,1.6),-16),(0,-14),(.1,0),(.5,-9),(1.6,-46)),[(0,6000),(1.6,900)]),0,.05),(tailpops(1.8,30,.2),-3,.1))
