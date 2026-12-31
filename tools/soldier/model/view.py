import numpy as np,ctypes,os
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__)); R=ctypes.CDLL(D+'/rast.so'); f=np.ctypeslib.ndpointer(np.float32,flags='C'); I=np.ctypeslib.ndpointer(np.int32,flags='C'); R.rast.argtypes=[ctypes.c_int,ctypes.c_int,f,f,f,f,f,f,I,ctypes.c_int,f,ctypes.c_int]
def normals(V,T):
    a,b,c=V[T[:,0]],V[T[:,1]],V[T[:,2]]; n=np.cross(b-a,c-a); N=np.zeros_like(V); [np.add.at(N,T[:,i],n) for i in range(3)]; return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def weld(V,T,d=3):
    u,i,inv=np.unique(np.round(V,d),axis=0,return_index=True,return_inverse=True); return V[i],inv.ravel()[T],i,inv.ravel()
def shot(B,az=0,el=0,at=(0,0,900),span=1900,W=600,H=900,ss=2,light=(-.35,.55,.75),bg=.93):
    """B: список (V,T,color(3 или nx3, sRGB 0..1),gloss,N|None); az от -Y по часовой к +X"""
    W2,H2=W*ss,H*ss; img=np.full((H2,W2,3),bg**2.2,np.float32); z=np.full((H2,W2),1e9,np.float32); a,e=np.radians(az),np.radians(el); fw=np.array([-np.sin(a)*np.cos(e),np.cos(a)*np.cos(e),-np.sin(e)]); rt=np.array([np.cos(a),np.sin(a),0]); up=np.cross(rt,fw); M=np.stack([rt,up,-fw]); s=H2/span; L=np.array(light,np.float32); L/=np.linalg.norm(L)
    for V,T,c,g,N in B:
        if len(T)==0: continue
        N=normals(V,T) if N is None else N; p=(V-np.array(at))@M.T; P=np.stack([W2/2+p[:,0]*s,H2/2-p[:,1]*s,-p[:,2]],1).astype(np.float32); C=np.broadcast_to(np.asarray(c,float),V.shape)**2.2
        R.rast(W2,H2,img,z,P,(N@M.T).astype(np.float32).copy(),C.astype(np.float32).copy(),np.full(len(V),g,np.float32),T.astype(np.int32).copy(),len(T),L,0)
    im=np.clip(img,0,1)**(1/2.2)*255; return Image.fromarray(im.astype(np.uint8)).resize((W,H),Image.LANCZOS)
def row(ims): 
    W=sum(i.width for i in ims); o=Image.new('RGB',(W,max(i.height for i in ims))); x=0
    for i in ims: o.paste(i,(x,0)); x+=i.width
    return o
