"""Where everything is, worked out from this file's own place."""
import os
HERE=os.path.dirname(os.path.abspath(__file__))+'/';ROOT=os.path.normpath(HERE+'../..')+'/'
WORK=HERE+'work/';TEX=HERE+'tex/';GAME=ROOT+'game/assets/';MODELS=ROOT+'sources/models/';MH=ROOT+'sources/makehuman/';CLOTH=ROOT+'sources/textures/cloth/'
for d in (WORK,TEX):os.makedirs(d,exist_ok=True)
