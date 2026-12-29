"""Sounds that keep going: fire, jets, wind, the city. Each returns a perfect loop (its end runs into its start)."""
from hits import *
def loop(x,over=.6):return seam(x,over)
def smallfire():d=8.6;return loop(mix((norm(lick(hp(steady('esc50/4-181563-A-12',d,p=1.),60),9,1.4),-24),0,0),(roar(d,.7,8,3.4),-10,0),(crackle(d,13,.2),6,0),(norm(hp(steady('fireplace',d,t=.35),1200),-30),-6,0)))
def bigfire():d=9.6;return loop(sat(mix((roar(d,1.3,7,5),0,0),(roar(d,1.6,11,4),-2,0),(norm(lp(steady('esc50/5-186924-A-12',d,p=1.25),700),-20),-3,0),(crackle(d,26,.3),7,0),(hiss(d,.7),-15,0))*.6,1.15))
def bodyfire():
    """clothes on fire: fast flutter, as when a flag burns in the wind"""
    d=5.6;return loop(mix((close(norm(steady('matchstick-1',d,t=.1,p=.6)[:int(d*SR)],-18)*wob(int(d*SR),17,5.5),[(0,5200),(d,5200)]),0,0),(roar(d,1.1,15,6),0,0),(crackle(d,20,.12),2,0)))
def flame():
    """flamethrower: a hard jet of burning gas, deep and torn"""
    d=6.6;n=int(d*SR);a=norm(lick(hp(steady('matchstick-3',d,p=.5),130),19,5),-15);b=norm(lick(steady('campfire-1',d,p=1.5),16,5),-15);c=norm(lick(steady('wind-4',d,p=2.2),13,4),-17);h=norm(steady('spray-2',d,p=.42),-20)*wob(n,22,3)
    return loop(sat(mix((a,0,0),(b,1,0),(c,-1,0),(h,-7,0),(crackle(d,16,.2),-2,0))*wob(n,7,2.2)*.62,1.35))
def jet():
    """fire pushing from both palms and boots: tighter and higher than the flamethrower, with pressure underneath"""
    d=6.6;n=int(d*SR);a=norm(lick(hp(steady('matchstick-1',d,t=.12,p=.62),260),24,3.6),-16);b=norm(lick(steady('esc50/5-117773-A-16',d,p=2.6),14,3.4),-16);h=norm(steady('hiss-1',d,p=.5),-22)*wob(n,20,2.4);return loop(sat(mix((a,0,0),(b,2,0),(h,-7,0),(norm(rumble(n,58,.12),-20)*wob(n,9,2.4),-3,0))*.7,1.3))
def wings():
    """two sheets of flame dragging through air: slow billows with a rippling edge"""
    d=8.6;n=int(d*SR);a=norm(lick(steady('matchstick-3',d,p=.34),12,5.5),-16);b=norm(lp(steady('wind',d,p=2.4),700)*wob(n,5,5),-16);return loop(mix((a,0,0),(b,0,0),(norm(hp(steady('wind-4',d,p=1.6),300),-22)*wob(n,15,5),-3,0),(hiss(d,.8)*wob(n,14,4),-13,0),(crackle(d,9,.1),-1,0)))
def wind():d=9.;return loop(norm(lick(mix((norm(steady('esc50/5-117773-A-16',d,p=1.7),-20),0,0),(norm(hp(steady('wind',d,p=2.8),180),-22),1,0),(norm(close(steady('wind-4',d,p=1.3),[(0,2600),(d,2600)]),-24),-1,0)),4,3.4),-18))
def slide():
    """boots skidding over wet street on a sheet of fire: scrape, steam, flame"""
    d=5.2;n=int(d*SR);g=norm(hp(steady('leaves-1',d,p=.42),240),-19)*wob(n,28,4);s=norm(hp(steady('frying_sizzle-2',d,p=.86),1400),-20)*wob(n,12,3);f=norm(lick(steady('matchstick-3',d,p=.55),18,5),-16);return loop(mix((g,-3,0),(s,-4,0),(f,0,0),(roar(d,1.2,14,5),-3,0),(crackle(d,18),-2,0)))
def absorb():
    """fire drawn in: the same flames backwards, with a slow pulse"""
    d=5.6;n=int(d*SR);t=np.arange(n)/SR;x=mix((roar(d,1.4,12,6)[::-1],0,0),(norm(lick(hp(steady('matchstick-1',d,t=.1,p=.55),200),16,5),-16)[::-1],0,0),(crackle(d,22,.1)[::-1],0,0));return loop(x*db(2.6*np.sin(2*np.pi*t*3/ (d-.6))))
def charge():d=4.6;n=int(d*SR);return loop(mix((norm(lick(hp(steady('matchstick-3',d,p=.8),420),30,5),-17),0,0),(roar(d,1.2,22,5),-2,0),(norm(rumble(n,74,.1),-20)*wob(n,16,3),-5,0),(crackle(d,26,.05),-3,0)))
def heart():
    x=lp(S('heartbeat-1'),240);h=[t for t in hits(x)][:1] or [0];a=norm(fade(lp(S('heartbeat-1')[:int(.17*SR)],220),.004,.06),-16);b=norm(fade(lp(S('heartbeat-1')[int(.185*SR):int(.37*SR)],180),.004,.08),-18);o=np.zeros(int(1.05*SR));o[:len(a)]+=a;i=int(.3*SR);o[i:i+len(b)]+=b;return sat(o*2,1.6)
def hum():
    """ballast of a street lamp: twice the mains frequency, uneven, with a little arcing"""
    d=4.6;n=int(d*SR);t=np.arange(n)/SR;x=sum(np.sin(2*np.pi*120*k*t+k*k)*k**-1.25*(1+.15*wob(n,3,3)) for k in range(1,15));return loop(mix((norm(x,-24),0,0),(norm(hp(lp(G.standard_normal(n),3400),900)*np.maximum(0,np.sin(2*np.pi*60*t))**6,-24),-9,0)),.8)
# ---- the city
def bed(i):
    """far traffic heard from between buildings; two different takes sit left and right"""
    d=17.;a=norm(lp(hp(steady(['traffic-2','traffic-4'][i],d,p=.92),42),1500),-26);b=norm(lp(hp(steady(['traffic-3','traffic-5'][i],d,p=.8),40),700),-26);w=norm(lp(steady(['wind','esc50/5-117773-A-16'][i],d),500),-30);return loop(mix((a,0,0),(b,0,0),(w,-3,0),(norm(hp(lp(steady('stream',d,t=.1+.4*i),3200),400),-44),0,0)),1.6)
def far(x,f=1100,l=-26,wet=.5):
    """push a sound a few streets away: dull it and smear it with echoes off walls"""
    o=pad(x,len(x)+int(2.4*SR));y=np.zeros(len(o))
    for k in range(26):t=.05+R(0,1)**1.6*1.9;i=int(t*SR);g=np.exp(-t*2.6)*R(.3,1);y[i:]+=o[:len(o)-i]*g*(1 if G.random()<.5 else -1)
    return fade(norm(lp(hp(o+wet*lp(y,f*.7),120),f,2),l),.4,1.2)
def siren(i):n=['esc50/1-54084-A-42','esc50/3-51909-A-42','esc50/4-121532-A-42'][i%3];x=S(n);x=x[:int(5*SR)];return far(fade(x,1.2,1.6),900,-28,.8)
def horn(i):n=['esc50/2-125520-A-43','esc50/2-54086-A-43','esc50/4-175845-A-43','esc50/3-243726-A-43'][i%4];x=trim(S(n),-30);return far(fade(x[:int(1.6*SR)],.02,.2),1000,-28,.8)
def heli():d=9.;return far(fade(steady('helicopter-1',d,p=.86),3,4),620,-27,.4)
def gust(i):d=5.;x=steady(['wind-4','wind','esc50/5-117773-A-16'][i%3],d,p=[1.,2.1,1.5][i%3]);return norm(shape(hp(x,70),(0,-26),(1.7,0),(2.6,-3),(d,-40)),-24)
def creak(i):x=S(['gate-2','gate-3','creak1'][i%3]);return far(fade(pitch(hp(trim(x,-36)[:int(1.8*SR)],150),.7),.02,.3),1400,-30,.7)
def drip(i):x=S('drip-%d'%(i%4+1));h=hits(x);t=h[0] if h else 0;return norm(fade(hp(x[int(t*SR):][:int(.32*SR)],350),.0006,.1),-28)
def rollthunder(i):return norm(fade(lp(steady(['esc50/5-156999-D-19','esc50/5-156999-B-19'][i%2],4.8,t=0,p=.9),190),.9,2.4),-24)
