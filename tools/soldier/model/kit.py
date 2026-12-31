import numpy as np, networkx as nx, base64, os, struct
from scipy.spatial import cKDTree
from view import normals, weld
import fast_simplification as fs
def clean(V,T):
    T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]; u,i=np.unique(np.sort(T,1),axis=0,return_index=True); T=T[np.sort(i)]; u,inv=np.unique(T,return_inverse=True); return V[u],inv.reshape(-1,3),u
def weldc(V,T,d=3): V,T,_,_=weld(V,T,d); V,T,_=clean(V,T); return V,T
def bedges(T):
    E=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); s=np.sort(E,1); u,inv,c=np.unique(s,axis=0,return_inverse=True,return_counts=True); return E[c[inv.ravel()]==1]
def loops(T):
    nxt={}; 
    for a,b in bedges(T): nxt.setdefault(a,[]).append(b)
    out=[]
    while nxt:
        s=next(iter(nxt)); l=[s]; c=s
        while True:
            n=nxt[c].pop(); 
            if not nxt[c]: del nxt[c]
            if n==s: break
            l.append(n); c=n
            if c not in nxt: break
        out.append(np.array(l))
    return out
def dihed(V,T):
    N=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12; E=np.sort(np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1); f=np.tile(np.arange(len(T)),3); o=np.lexsort((E[:,1],E[:,0])); E,f=E[o],f[o]; m=(E[1:]==E[:-1]).all(1); a=np.degrees(np.arccos(np.clip((N[f[1:][m]]*N[f[:-1][m]]).sum(1),-1,1))); return a,E[1:][m]
def dec(V,T,n):
    if len(T)<=n: return V,T
    a,b=fs.simplify(V.astype(np.float32),T.astype(np.int32),1-n/len(T),agg=5); a,b,_=clean(a.astype(float),b.astype(int)); n0=len(loops(T)); return a,b
def adj(T,n):
    from scipy.sparse import coo_matrix
    E=np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); E=np.vstack([E,E[:,::-1]]); A=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(n,n)).tocsr(); A.data[:]=1; return A
def smooth(V,T,it=5,l=.5,mask=None,mu=-.53,keep=True):
    A=adj(T,len(V)); d=np.asarray(A.sum(1)).ravel(); d[d==0]=1; b=np.zeros(len(V),bool); 
    if keep: b[np.unique(bedges(T))]=True
    w=np.ones(len(V)) if mask is None else mask; w=np.where(b,0,w)[:,None]; V=V.copy()
    for _ in range(it):
        for k in (l,mu): V+=w*k*((A@V)/d[:,None]-V)
    return V
def sm(f,T,it=3):
    A=adj(T,len(f)); d=np.asarray(A.sum(1)).ravel(); d[d==0]=1
    for _ in range(it): f=.5*f+.5*(A@f)/d
    return f
def clip(V,T,f):   # оставить f<0, рёбра режутся ровно по f=0
    f=np.where(np.abs(f)<1e-6,-1e-6,f); neg=f<0; c=neg[T].sum(1); keep=[T[c==3]]; new=[]; add=[]; cache={}; n=len(V)
    def cutp(a,b):
        k=(min(a,b),max(a,b))
        if k not in cache: t=f[a]/(f[a]-f[b]); cache[k]=n+len(add); add.append(V[a]+(V[b]-V[a])*t)
        return cache[k]
    for t in T[(c==1)|(c==2)]:
        i=[k for k in range(3) if neg[t[k]]]
        if len(i)==1: a,b,d=t[i[0]],t[(i[0]+1)%3],t[(i[0]+2)%3]; new.append((a,cutp(a,b),cutp(a,d)))
        else: j=[k for k in range(3) if not neg[t[k]]][0]; a,b,d=t[j],t[(j+1)%3],t[(j+2)%3]; p,q=cutp(a,b),cutp(a,d); new+=[(p,b,d),(p,d,q)]
    VV=np.vstack([V]+([np.array(add)] if add else [])); TT=np.vstack(keep+([np.array(new)] if new else [])).astype(int); VV,TT,_=clean(VV,TT); return VV,TT
def slim(V,T,tol=.35):   # короткие рёбра и тонкие треугольники у среза стянуть к краю
    b=np.unique(bedges(T)); isb=np.zeros(len(V),bool); isb[b]=True; k=cKDTree(V[b]); m=np.arange(len(V))
    for i,j in sorted(k.query_pairs(tol)): 
        x,y=b[i],b[j]
        while m[x]!=x: x=m[x]
        while m[y]!=y: y=m[y]
        if x!=y: m[y]=x
    E=np.unique(np.sort(np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1),axis=0); q=isb[E[:,0]]!=isb[E[:,1]]; E=E[q]; L=np.linalg.norm(V[E[:,0]]-V[E[:,1]],axis=1); E=E[L<tol*1.6]
    for x,y in E:
        bi,ii=(x,y) if isb[x] else (y,x)
        if m[ii]==ii: m[ii]=bi
    for _ in range(12): m=m[m]
    V,T,_=clean(V,m[T])
    for _ in range(4):   # узлы, где край касается сам себя
        q=np.bincount(bedges(T)[:,0],minlength=len(V))>1
        if not q.any(): break
        T=T[~q[T].any(1)]; V,T,_=clean(V,T)
    c=comps(T,len(V)); fc=np.bincount(c[T[:,0]]); T=T[fc[c[T[:,0]]]>30]; V,T,_=clean(V,T); return V,T
def shell(V,T,th,seg=8,N=None,up=0.0,bulge=1.0):   # замкнутая ткань со скруглённым краем: снаружи V+up, внутри V-th
    N=normals(V,T) if N is None else N; th=np.broadcast_to(np.asarray(th,float),len(V)); O=V+N*up; I=V-N*th[:,None]; n=len(V); VV=[O,I]; TT=[T,T[:,::-1]+n]; base=2*n
    for l in loops(T):
        P=V[l]; e=np.roll(P,-1,0)-np.roll(P,1,0); e/=np.linalg.norm(e,axis=1,keepdims=True)+1e-9; t=np.cross(e,N[l]); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9; m=len(l); r=(th[l]+up)/2; C=(O[l]+I[l])/2; ids=[l]
        for s in range(1,seg): a=np.pi*s/seg; VV.append(C+N[l]*(np.cos(a)*r)[:,None]+t*(np.sin(a)*r*bulge)[:,None]); ids.append(np.arange(base,base+m)); base+=m
        ids.append(l+n)
        for A,B in zip(ids[:-1],ids[1:]): a2,b2=np.roll(A,-1),np.roll(B,-1); TT+=[np.c_[A,B,a2],np.c_[a2,B,b2]]
    return np.vstack(VV),np.vstack(TT)
def layer(V,T,N,h,deep=1.0,lo=None):   # накладка: выступает на h над основой, где h<0 уходит под неё
    lo=-deep*.6 if lo is None else lo; hh=np.maximum(h,lo); k=(h[T]>lo).any(1); T=T[k]
    if len(T)==0: return np.zeros((0,3)),np.zeros((0,3),int)
    u,inv=np.unique(T,return_inverse=True); T=inv.reshape(-1,3); A=V[u]+N[u]*hh[u,None]; B=V[u]-N[u]*(deep+.4); n=len(u); b=bedges(T); return np.vstack([A,B]),np.vstack([T,T[:,::-1]+n,np.c_[b[:,1],b[:,0],b[:,0]+n],np.c_[b[:,1],b[:,0]+n,b[:,1]+n]])
def comps(T,n):
    from scipy.sparse.csgraph import connected_components
    return connected_components(adj(T,n),directed=False)[1]
def lens(V,T,N,s,rate,mx,deep=8.,R=9.,minf=16,sl=.75,iw=.55,**_):   # цветная накладка: за контуром плавно уходит вглубь на deep мм, кромка спрятана
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    # мелкие островки убрать
    ins=s>0; TI=T[ins[T].any(1)]
    if len(TI)==0: return np.zeros((0,3)),np.zeros((0,3),int)
    c=comps(TI,len(V)); fc=np.bincount(c[TI[:,0]],minlength=len(V)); s=np.where(ins&(fc[c]<minf),-.05,s); ins=s>0
    E=np.unique(np.sort(np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1),axis=0); L=np.linalg.norm(V[E[:,0]]-V[E[:,1]],axis=1); n=len(V); i,j=E.T
    def dist(sd):   # расстояние от контура s=0 по поверхности для точек стороны sd
        x=sd[i]!=sd[j]; o_=np.where(sd[i],i,j)[x]; q_=np.where(sd[i],j,i)[x]; fr=np.clip(np.abs(s[o_])/(np.abs(s[q_])+np.abs(s[o_])+1e-9),.04,1)*L[x]; both=sd[i]&sd[j]; mn=np.full(n,np.inf); np.minimum.at(mn,o_,fr); k=np.where(np.isfinite(mn))[0]
        G=coo_matrix((np.r_[L[both],L[both],mn[k]],(np.r_[i[both],j[both],np.full(len(k),n)],np.r_[j[both],i[both],k])),shape=(n+1,n+1)).tocsr(); return dijkstra(G,indices=n)[:n]
    d=dist(~ins); d=np.where(ins,0,d); k=(sl-.04)*R; pr=np.where(d<k,d*d/(2*R)+d*.04,k*k/(2*R)+k*.04+(d-k)*sl); din=dist(ins); q=np.clip(np.where(ins,din,0)/(iw*R),0,1); h=np.where(ins,mx*q*(2-q),-pr) if rate<50 else np.where(ins,np.minimum(s*rate,mx),-pr); hs=sm(np.maximum(h,-deep),T,1); h=np.where(ins,h,np.where(d>R*.4,hs,h)); h=np.maximum(h,-deep)
    K=T[(h[T]>-deep*.98).any(1)]; u,inv=np.unique(K,return_inverse=True); K=inv.reshape(-1,3); A=V[u]+N[u]*h[u,None]; B=V[u]-N[u]*(deep+1.); m=len(u); b=bedges(K); return np.vstack([A,B]),np.vstack([K,K[:,::-1]+m,np.c_[b[:,1],b[:,0],b[:,0]+m],np.c_[b[:,1],b[:,0]+m,b[:,1]+m]])
def refine(V,T,N,L=9.,it=30):   # длинные рёбра делить пополам, сетка остаётся цельной
    V=list(V); N=list(N); T=np.asarray(T)
    for _ in range(it):
        A=np.array(V); E=np.sort(np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1); u,inv=np.unique(E,axis=0,return_inverse=True); inv=inv.ravel(); l=np.linalg.norm(A[u[:,0]]-A[u[:,1]],axis=1)
        if l.max()<=L: break
        m=len(T); fe=np.c_[inv[:m],inv[m:2*m],inv[2*m:]]; big=fe[np.arange(m),l[fe].argmax(1)]; cnt=np.bincount(big,minlength=len(u)); deg=np.bincount(inv,minlength=len(u)); sp=(cnt==deg)&(l>L); nid=np.full(len(u),-1); w=np.where(sp)[0]; 
        if len(w)==0: break
        nid[w]=len(V)+np.arange(len(w)); q=np.array(N); mid=(A[u[w,0]]+A[u[w,1]])/2; nn=q[u[w,0]]+q[u[w,1]]; nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9; V+=list(mid); N+=list(nn); s=nid[big]>=0; R=[T[~s]]; c=l[fe].argmax(1)[s]; Ts=T[s]; r=np.arange(len(Ts)); a,b,d=Ts[r,c],Ts[r,(c+1)%3],Ts[r,(c+2)%3]; x=nid[big][s]; R+=[np.c_[a,x,d],np.c_[x,b,d]]; T=np.vstack(R)
    return np.array(V),T,np.array(N)
def tube(P,r,sides=14,cap=True,flat=None,up=None):   # трубка по точкам; r число или список; кончики скруглены
    P=np.asarray(P,float); n=len(P); r=np.broadcast_to(np.asarray(r,float),n).copy(); t=np.gradient(P,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9; u=np.array(up if up is not None else ([0,0,1.] if abs(t[0][2])<.9 else [1.,0,0])); a=np.linspace(0,2*np.pi,sides,endpoint=False); R=[]
    for i in range(n):
        u=u-t[i]*(u@t[i]); u/=np.linalg.norm(u)+1e-9; w=np.cross(t[i],u); R.append(P[i]+r[i]*(np.outer(np.cos(a)*(flat or 1),u)+np.outer(np.sin(a),w)))
    V=np.vstack(R); T=[]
    for i in range(n-1):
        A=np.arange(sides)+i*sides; B=A+sides; T+=[np.c_[A,np.roll(A,-1),B],np.c_[np.roll(A,-1),np.roll(B,-1),B]]
    if cap:
        for i,s in((0,-1),(n-1,1)):
            prev=np.arange(sides)+i*sides
            for q in(1,2,3): ang=np.pi/2*q/4; ring=P[i]+s*t[i]*r[i]*np.sin(ang)*.8+(V[i*sides:(i+1)*sides]-P[i])*np.cos(ang); b=len(V); V=np.vstack([V,ring]); cur=np.arange(sides)+b; f=[np.c_[prev,np.roll(prev,-1),cur],np.c_[np.roll(prev,-1),np.roll(cur,-1),cur]]; T+= f if s>0 else [x[:,::-1] for x in f]; prev=cur
            V=np.vstack([V,P[i]+s*t[i]*r[i]*.8]); c=len(V)-1; f=np.c_[prev,np.roll(prev,-1),np.full(sides,c)]; T.append(f if s>0 else f[:,::-1])
    return V,np.vstack(T)
def join(L):
    V,T,n=[],[],0
    for v,t in L: V.append(v); T.append(t+n); n+=len(v)
    return np.vstack(V),np.vstack(T)
def _prof(a,b,m=15):   # овал, у которого соседние грани повёрнуты ровно на 360/m градусов
    f=(np.arange(m)+.5)*2*np.pi/m; h=np.sqrt((a*np.cos(f))**2+(b*np.sin(f))**2); n=np.c_[np.cos(f),np.sin(f)]; P=[]
    for i in range(m): j=(i+1)%m; P.append(np.linalg.solve(np.array([n[i],n[j]]),np.array([h[i],h[j]])))
    return np.array(P)
def ribbon(P,N,w,h,deep=1.2,closed=False):   # строчка: гладкий шнурок, наполовину утопленный в ткань, без острых рёбер
    P=np.asarray(P,float); n=len(P); t=(np.roll(P,-1,0)-np.roll(P,1,0)) if closed else np.gradient(P,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9; N=N-t*(N*t).sum(1,keepdims=True); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9; s=np.cross(N,t); b=.85; pr=_prof(w/2,b); c=P+N*(h-b); V=(c[:,None]+s[:,None]*pr[None,:,:1]+N[:,None]*pr[None,:,1:]); m=len(pr)
    if closed: V=V.reshape(-1,3); k=n
    else:   # концы сходят на нет под ткань
        e=[]
        for i,d in((0,-1),(n-1,1)): e.append([c[i]+d*t[i]*b*np.sin(q)*1.1-N[i]*(1-np.cos(q))*.5+(V[i]-c[i])*np.cos(q) for q in np.radians((25,50,75))])
        V=np.concatenate([np.array(e[0][::-1]),V,np.array(e[1])]); k=n+6; V=V.reshape(-1,3)
    T=[]
    for i in range(k if closed else k-1): A=np.arange(m)+i*m; B=np.arange(m)+((i+1)%k)*m; T+=[np.c_[A,np.roll(A,-1),B],np.c_[np.roll(A,-1),np.roll(B,-1),B]]
    if not closed:
        for i,f in((0,1),(k-1,0)): r=np.arange(m)+i*m; V=np.vstack([V,V[r].mean(0)]); z=np.full(m,len(V)-1); T.append(np.c_[r,z,np.roll(r,-1)] if f else np.c_[r,np.roll(r,-1),z])
    T=np.vstack(T); return (V,T) if vol(V,T)>0 else (V,T[:,::-1])
def heal(V,T,mx=16):   # мелкие дырки после упрощения закрыть
    for l in loops(T):
        if len(l)<=mx: V=np.vstack([V,V[l].mean(0)]); T=np.vstack([T,np.c_[np.roll(l,-1),l,np.full(len(l),len(V)-1)]])
    return V,T
_r=np.random.RandomState(5); _G=_r.rand(64,64,64)
def noise(P,s,o=0):   # гладкий шум -1..1 с шагом s мм
    p=P/s+o*17.3+1000; i=np.floor(p).astype(int); f=p-i; f=f*f*(3-2*f); v=0
    for a in(0,1):
        for b in(0,1):
            for c in(0,1): v=v+_G[(i[:,0]+a)%64,(i[:,1]+b)%64,(i[:,2]+c)%64]*(f[:,0] if a else 1-f[:,0])*(f[:,1] if b else 1-f[:,1])*(f[:,2] if c else 1-f[:,2])
    return v*2-1
def sub(V,T,N,F,k=1):   # деление пополам без изменения формы
    for _ in range(k):
        E=np.sort(np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1); u,inv=np.unique(E,axis=0,return_inverse=True); inv=inv.ravel(); n=len(V); m=len(T); a,b,c=n+inv[:m],n+inv[m:2*m],n+inv[2*m:]; V=np.vstack([V,(V[u[:,0]]+V[u[:,1]])/2]); q=N[u[:,0]]+N[u[:,1]]; N=np.vstack([N,q/np.linalg.norm(q,axis=1,keepdims=True)]); F=[np.r_[g,(g[u[:,0]]+g[u[:,1]])/2] for g in F]; T=np.vstack([np.c_[T[:,0],a,c],np.c_[a,T[:,1],b],np.c_[c,b,T[:,2]],np.c_[a,b,c]])
    return V,T,N,F
def vol(V,T): return (V[T[:,0]]*np.cross(V[T[:,1]],V[T[:,2]])).sum()/6
def stl(V,T):
    a=V[T].astype('<f4'); n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12; r=np.zeros(len(T),dtype=[('n','<f4',3),('v','<f4',(3,3)),('a','<u2')]); r['n']=n; r['v']=a; return b'\0'*80+struct.pack('<I',len(T))+r.tobytes()
PARTS={}
def part(key,name,V,T,color,mat='Silicone rubber',dens=1100,gloss=.05,made='mold',chk=True):
    V,T,_=clean(V,T); 
    if vol(V,T)<0: T=T[:,::-1]
    PARTS[key]=dict(name=name,V=V,T=T,color=color,mat=mat,dens=dens,gloss=gloss,made=made)
    if chk:
        b=len(bedges(T)); a,_=dihed(V,T); print(f'{key:14s} {len(T):6d} тр.  открытых рёбер {b}  переломов >28°: {(a>28).sum()}')
hexc=lambda c:'#%02x%02x%02x'%tuple(int(round(np.clip(x,0,255))) for x in c)
rgb=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)])/255
def scene(keys=None,skip=()): return [(p['V'],p['T'],rgb(p['color']),p['gloss'],None) for k,p in PARTS.items() if (keys is None or k in keys) and k not in skip]
