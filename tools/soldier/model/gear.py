# общие кирпичики снаряжения: подушки, ленты, основа по поверхности
from shirt import *
from scipy.interpolate import RectBivariateSpline
from scipy.ndimage import grey_closing
BASE=(98,96,72); C1=(66,74,50); C2=(84,72,52); C3=(136,126,94); GEAR=(92,88,64); WEB=(80,77,56); DARK=(44,45,42)
FAB=dict(mat='Cotton twill',dens=650,made='sew'); COR=dict(mat='Cordura nylon fabric',dens=900,made='sew'); PLA=dict(mat='Matte polymer',dens=1150)
def rr(w,h,r,n=7):   # скруглённый прямоугольник против часовой
    P=[]; 
    for cx,cy_,a0 in((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for a in np.radians(np.linspace(a0,a0+90,n)): P.append((cx+r*np.cos(a),cy_+r*np.sin(a)))
    return even(np.array(P),max(3.,min(w,h)/9))
def even(P,step):
    Q=np.vstack([P,P[:1]]); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]; n=max(16,int(s[-1]/step)); t=np.linspace(0,s[-1],n+1)[:-1]; return np.stack([np.interp(t,s,Q[:,k]) for k in range(P.shape[1])],1)
def poly(P,step=8,it=10): P=even(np.array(P,float),step); return smooth2(P,it)
def smooth2(P,it):
    for _ in range(it): P=.5*P+.25*(np.roll(P,1,0)+np.roll(P,-1,0))
    return P
class Base:   # гладкая карта (u,v) -> точка и нормаль, снятая лучами с поверхностей
    def __init__(s,meshes,c,d,u,v,hu,hv,step=8.,sig=2.,close=5,far=260,fill=None):
        s.c,s.d,s.u,s.v=[np.array(q,float) for q in(c,d,u,v)]; s.d/=np.linalg.norm(s.d); U=np.arange(-hu,hu+step,step); W=np.arange(-hv,hv+step,step); G=np.array([s.c+a*s.u+b*s.v for a in U for b in W])-s.d*far; H=np.full(len(G),np.inf)
        for V_,T_ in meshes:
            m=trimesh.Trimesh(V_,T_,process=False); l,i,_=m.ray.intersects_location(G,np.tile(s.d,(len(G),1)),multiple_hits=False); np.minimum.at(H,i,((l-G[i])@s.d))
        H=H.reshape(len(U),len(W)); bad=~np.isfinite(H)|(H>far*2)
        if bad.any():
            from scipy.ndimage import distance_transform_edt as edt
            _,(a,b)=edt(bad,return_indices=True); H=H[a,b]
        H=far-H; 
        if close: H=grey_closing(H,size=(close,close),mode='nearest')
        H=gaussian_filter(H,sig,mode='nearest'); s.f=RectBivariateSpline(U,W,H,kx=3,ky=3)
    def __call__(s,Q):
        a,b=Q[:,0],Q[:,1]; h=s.f.ev(a,b); hu=s.f.ev(a,b,dx=1); hv=s.f.ev(a,b,dy=1); P=s.c+np.outer(a,s.u)+np.outer(b,s.v)-np.outer(h,s.d); N=-s.d-np.outer(hu,s.u)-np.outer(hv,s.v); return P,N/np.linalg.norm(N,axis=1,keepdims=True)
class Plane:
    def __init__(s,c,d,u,v): s.c,s.d,s.u,s.v=[np.array(q,float) for q in(c,d,u,v)]
    def __call__(s,Q): return s.c+np.outer(Q[:,0],s.u)+np.outer(Q[:,1],s.v),np.tile(-s.d,(len(Q),1))
def pillow(mp,O,th,re,lift=0.,deep=7.,rings=5,dome=0.,bump=None,seg=4):   # подушка по контуру O (u,v) на основе mp
    c=O.mean(0); e=np.roll(O,-1,0)-np.roll(O,1,0); e/=np.linalg.norm(e,axis=1,keepdims=True)+1e-9; nn=np.c_[e[:,1],-e[:,0]]; 
    if ((O-c)*nn).sum()<0: nn=-nn
    area=((O[:,0]*np.roll(O[:,1],-1))-(np.roll(O[:,0],-1)*O[:,1])).sum(); O=O if area>0 else O[::-1]; nn=nn if area>0 else nn[::-1]; n=len(O); L=[]   # кольца (uv,h) снизу вверх
    L.append((O,-deep)); 
    if th-re>-deep+1: L.append((O,th-re))
    for a in np.radians(np.linspace(90/seg,90,seg)): L.append((O-nn*re*(1-np.cos(a)),th-re+re*np.sin(a)))
    I=O-nn*re; 
    for k in range(1,rings): L.append((c+(I-c)*(1-k/rings),th))
    uv=np.vstack([l[0] for l in L]+[c[None]]); h=np.r_[np.repeat([l[1] for l in L],n),th]; top=h>=th-1e-6; r=np.linalg.norm((uv-c),axis=1)/np.linalg.norm(O-c,axis=1).max(); h=h+np.where(top,dome*(1-np.clip(r,0,1)**2),0); 
    if bump is not None: h=h+np.where(top,bump(uv),0)
    P,N=mp(uv); V=P+N*(h+lift)[:,None]; T=[]; m=len(L); q=np.arange(n)
    for k in range(m-1): A=q+k*n; B=A+n; T+=[np.c_[A,np.roll(A,-1),B],np.c_[np.roll(A,-1),np.roll(B,-1),B]]
    A=q+(m-1)*n; T.append(np.c_[A,np.roll(A,-1),np.full(n,m*n)]); 
    # дно
    b0=len(V); Pb,Nb=mp(np.vstack([c+(O-c)*.5,c[None]])); V=np.vstack([V,Pb+Nb*(lift-deep)]); B=q+b0; T+=[np.c_[np.roll(q,-1),q,B],np.c_[np.roll(q,-1),B,np.roll(B,-1)],np.c_[np.roll(B,-1),B,np.full(n,b0+n)]]; T=np.vstack(T); return (V,T) if vol(V,T)>0 else (V,T[:,::-1])
def band(P,N,w,th,bot=-6.,re=None,closed=False,wave=None):   # лента шириной w: сечение от bot до th, углы скруглены
    P=np.asarray(P,float); n=len(P); re=min(1.2,(th-bot)/2.05) if re is None else re; t=(np.roll(P,-1,0)-np.roll(P,1,0)) if closed else np.gradient(P,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9; N=N-t*(N*t).sum(1,keepdims=True); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9; s=np.cross(N,t); W=np.broadcast_to(np.asarray(w,float),n)/2; Q=[]
    for cx,cz,a0 in((1,th-re,0),(-1,th-re,90),(-1,bot+re,180),(1,bot+re,270)):
        for a in np.radians(np.linspace(a0,a0+90,5)): Q.append((cx,re*np.cos(a),cz+re*np.sin(a)))
        if a0==0: 
            for f in(.5,0,-.5): Q.append((f,0,th))
    Q=np.array(Q); m=len(Q); V=np.stack([P+s*(q[0]*(W-re)+q[1])[:,None]+N*q[2] for q in Q],1)
    if wave is not None: V[:,[k for k in range(m) if Q[k,2]>th-re]]+=(N*wave[:,None])[:,None]
    V=V.reshape(-1,3); T=[]
    for i in range(n if closed else n-1): A=np.arange(m)+i*m; B=np.arange(m)+((i+1)%n)*m; T+=[np.c_[A,np.roll(A,-1),B],np.c_[np.roll(A,-1),np.roll(B,-1),B]]
    if not closed:
        for i,f in((0,1),(n-1,0)): r=np.arange(m)+i*m; V=np.vstack([V,V[r].mean(0)]); z=np.full(m,len(V)-1); T.append(np.c_[r,z,np.roll(r,-1)] if f else np.c_[r,np.roll(r,-1),z])
    T=np.vstack(T); return (V,T) if vol(V,T)>0 else (V,T[:,::-1])
def camo(prefix,name,v,t,n,skip=None,sc=1.,L=19.,deep=7.,sl=.5,R=8.,k=(0,1,2),seed=0,cols=(C1,C2,C3),mat=None):   # крупные пятна трёх цветов
    a,b,c=refine(v,t,n,L); q=a*[1,1,1.35]; mat=mat or FAB; edge=np.ones(len(a)); 
    for i in k:
        s=noise(q,(64,52,40)[i]*sc,seed+91+7*i)+.42*noise(q,(27,23,19)[i]*sc,seed+92+7*i)-(.17,.30,.44)[i]
        if skip is not None: s=np.where(skip(a),-1.,s)
        P_(f'{prefix}_camo{i+1}',f'{name}, пятна {i+1}',*lens(a,b,c,s,1.,(.22,.36,.50)[i],deep=deep,R=R,minf=26,sl=sl,iw=.6),cols[i],**mat)
