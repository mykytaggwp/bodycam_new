import json,struct,numpy as np,io,sys
from PIL import Image
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(fn):
    b=open(fn,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
    def view(i): v=j['bufferViews'][i]; return B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']],v.get('byteStride')
    def acc(i):
        a=j['accessors'][i]; t=np.dtype(CT[a['componentType']]); c=NC[a['type']]
        if 'bufferView' in a:
            d,s=view(a['bufferView']); d=d[a.get('byteOffset',0):]; sz=t.itemsize*c
            if s and s!=sz: r=np.lib.stride_tricks.as_strided(np.frombuffer(d,np.uint8),(a['count'],sz),(s,1)).copy().view(t).reshape(-1,c)
            else: r=np.frombuffer(d,t,a['count']*c).reshape(-1,c).copy()
        else: r=np.zeros((a['count'],c),t)
        if 'sparse' in a:
            s=a['sparse']; d,_=view(s['indices']['bufferView']); ix=np.frombuffer(d[s['indices'].get('byteOffset',0):],CT[s['indices']['componentType']],s['count']); d,_=view(s['values']['bufferView']); r[ix]=np.frombuffer(d[s['values'].get('byteOffset',0):],t,s['count']*c).reshape(-1,c)
        if a.get('normalized'): r=r.astype(np.float32)/np.iinfo(t).max
        return r
    m=j['meshes'][0]; P=m['primitives']; p0=P[0]; A=p0['attributes']; o={'V':acc(A['POSITION']),'UV':acc(A['TEXCOORD_0']),'J':acc(A['JOINTS_0']),'W':acc(A['WEIGHTS_0'])}
    o['tri']={}
    for p in P: k=j['materials'][p['material']]['name']; t=acc(p['indices']).reshape(-1,3).astype(int); o['tri'][k]=np.vstack([o['tri'][k],t]) if k in o['tri'] else t
    names=m['extras']['targetNames']; o['morph']={k:acc(p0['targets'][i]['POSITION']) for i,k in enumerate(names)}
    sk=j['skins'][0]; o['ibm']=acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1); N=j['nodes']; par={c:i for i,x in enumerate(N) for c in x.get('children',[])}
    def L(x):
        M=np.eye(4)
        if 'matrix' in x: return np.array(x['matrix']).reshape(4,4).T
        q=x.get('rotation',[0,0,0,1]); X,Y,Z,Wq=q; R=np.array([[1-2*(Y*Y+Z*Z),2*(X*Y-Z*Wq),2*(X*Z+Y*Wq)],[2*(X*Y+Z*Wq),1-2*(X*X+Z*Z),2*(Y*Z-X*Wq)],[2*(X*Z-Y*Wq),2*(Y*Z+X*Wq),1-2*(X*X+Y*Y)]])
        M[:3,:3]=R*np.array(x.get('scale',[1,1,1])); M[:3,3]=x.get('translation',[0,0,0]); return M
    jn=sk['joints']; o['jname']=[N[i]['name'] for i in jn]; o['jpar']=[jn.index(par[i]) if par.get(i) in jn else -1 for i in jn]; o['jloc']=np.array([L(N[i]) for i in jn])
    G={}
    def W(i): 
        if i not in G: G[i]=(W(par[i]) if i in par else np.eye(4))@L(N[i])
        return G[i]
    o['jw']=np.array([W(i) for i in jn]); o['img']={}
    for mm in j['materials']:
        t=mm.get('pbrMetallicRoughness',{}).get('baseColorTexture')
        if t is not None: im=j['images'][j['textures'][t['index']]['source']]; o['img'][mm['name']]=np.array(Image.open(io.BytesIO(view(im['bufferView'])[0])).convert('RGBA'))
        o.setdefault('mat',{})[mm['name']]=mm
    return o
if __name__=='__main__':
    o=load(sys.argv[1]); V=o['V']; print(V.min(0),V.max(0)); print({k:v.shape for k,v in o['img'].items()}); print(o['jname'])
    d=np.abs(o['morph']['jawOpen']); print('jaw',d.max()); print({k:v.get('pbrMetallicRoughness',{}).get('baseColorFactor') for k,v in o['mat'].items()})
