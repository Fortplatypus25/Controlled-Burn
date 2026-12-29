"""Street, concrete, brick and wood: fits Poly Haven (CC0) scans to the game's material slots: colour graded for night, G=roughness, B=metalness."""
import os,numpy as np
from PIL import Image
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
L=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4);G=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,0,None)**(1/2.4)-.055)
for slot,src,mean,sat,tint,size in [('asphalt','asphalt_02',.017,.5,(1,1,1.04),2048),('concrete','concrete_wall_006',.115,.55,(1,1,1),1024),('brick','brick_wall_006',.036,.85,(1,.97,.95),2048),('wood','weathered_brown_planks',.05,1,(1,1,1),1024)]:
    im=lambda m,s:np.asarray(Image.open(f'{ROOT}sources/textures/{src}_{m}.jpg').convert('RGB').resize((s,s),3)).astype('f4')/255
    c=L(im('diff',size));g=c@[.2126,.7152,.0722];c=(g[...,None]+(c-g[...,None])*sat)*tint;c*=mean/g.mean();S=lambda a,n,q:Image.fromarray((a.clip(0,1)*255+.5).astype('uint8')).save(f'{ROOT}game/assets/{slot}_{n}.jpg',quality=q,optimize=True)
    S(G(c),'c',86);S(im('nor_gl',size),'n',84);r=im('rough',1024)[...,0];S(np.dstack([r*0+1,r.clip(.35,1),r*0]),'r',82)
