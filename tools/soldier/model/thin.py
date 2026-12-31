import numpy as np
from kit import bedges,clean
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
def thin(V,T,cell=26.):   # нижняя, спрятанная сторона накладки крупными гранями; сетка остаётся замкнутой
    m=len(V)//2; top=(T<m).all(1); bot=(T>=m).all(1); side=T[~top&~bot]; K=T[bot]-m; E=np.unique(np.sort(np.vstack([K[:,[0,1]],K[:,[1,2]],K[:,[2,0]]]),1),axis=0); B=V[m:]; w=np.linalg.norm(B[E[:,0]]-B[E[:,1]],axis=1)+1e-6; bd=np.unique(bedges(K)); isb=np.zeros(m,bool); isb[bd]=True
    inn=~(isb[E[:,0]]|isb[E[:,1]]); G=coo_matrix((np.r_[w[inn],w[inn]],(np.r_[E[inn,0],E[inn,1]],np.r_[E[inn,1],E[inn,0]])),shape=(m,m)).tocsr(); rs=np.random.RandomState(1); left=~isb; mp=np.arange(m); used=np.zeros(m,bool); used[np.unique(K)]=True; order=rs.permutation(np.where(left&used)[0]); taken=np.zeros(m,bool); seeds=[]
    from scipy.spatial import cKDTree
    kt=cKDTree(B); 
    for q in order:
        if not taken[q]: seeds.append(q); taken[kt.query_ball_point(B[q],cell)]=True
    if seeds: d,_,src=dijkstra(G,indices=seeds,min_only=True,return_predecessors=True); ok=np.isfinite(d)&left; mp[ok]=src[ok]
    K2=mp[K]; K2=K2[(K2[:,0]!=K2[:,1])&(K2[:,1]!=K2[:,2])&(K2[:,0]!=K2[:,2])]; r=np.argmin(K2,1); R=np.stack([K2[np.arange(len(K2)),(r+i)%3] for i in range(3)],1); s=np.where(R[:,1]<R[:,2],1,-1); S=np.sort(R,1); u,inv=np.unique(S,axis=0,return_inverse=True); inv=inv.ravel(); net=np.bincount(inv,weights=s); keep=np.abs(net)>0; U=u[keep].copy(); neg=net[keep]<0; U[neg]=U[neg][:,[0,2,1]]
    T2=np.vstack([T[top],U+m,side]); e=np.sort(np.vstack([T2[:,[0,1]],T2[:,[1,2]],T2[:,[2,0]]]),1); c=np.unique(e,axis=0,return_counts=True)[1]; bad=(c!=2).sum()
    a,b,_=clean(V,T2); return a,b,bad
