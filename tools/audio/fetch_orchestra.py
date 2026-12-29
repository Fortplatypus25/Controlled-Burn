"""Downloads the instrument recordings used by music.py from VSCO 2 Community Edition (public domain, CC0): github.com/sgossner/VSCO-2-CE
About 430 MB into sources/orchestra, which git ignores. Files that are already there are kept. orchestra.txt lists them: size in bytes, path."""
import os,sys,subprocess,urllib.parse
from concurrent.futures import ThreadPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__));OUT=os.path.normpath(HERE+'/../../sources/orchestra');os.makedirs(OUT,exist_ok=True)
F=[(int(n),p) for n,p in (l.rstrip('\n').split(' ',1) for l in open(HERE+'/orchestra.txt'))]
def get(f):
    n,p=f;o=f'{OUT}/{os.path.basename(p)}'
    if os.path.exists(o) and os.path.getsize(o)==n:return
    r=subprocess.run(['curl','-sf','--retry','3','-m','90','-o',o,'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/'+urllib.parse.quote(p)])
    if r.returncode or os.path.getsize(o)!=n:return p
with ThreadPoolExecutor(12) as X:bad=[b for b in X.map(get,F) if b]
print(len(F),'recordings,',len(bad),'could not be downloaded',bad[:5]);sys.exit(bool(bad))
