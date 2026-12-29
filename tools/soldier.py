"""The Wardens' body: the sample soldier, repacked without the gaps in the file."""
import json,struct,os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
b=open(ROOT+'sources/models/Soldier.glb','rb').read();l=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+l]);b=b[28+l:];o=b'';V=[]
for v in j['bufferViews']:
    at=v.get('byteOffset',0);o+=b'\0'*(-len(o)%4);V.append(dict(v,buffer=0,byteOffset=len(o)));o+=b[at:at+v['byteLength']]
o+=b'\0'*(-len(o)%4);j['bufferViews']=V;j['buffers']=[{'byteLength':len(o)}];s=json.dumps(j,separators=(',',':')).encode();s+=b' '*(-len(s)%4)
open(ROOT+'game/assets/soldier.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(o))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(o),b'BIN\0')+o)
