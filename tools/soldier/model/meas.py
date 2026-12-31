import numpy as np
from scipy.spatial import ConvexHull
def cut(V,T,p,n):
    d=(V-p)@n; a=d[T]; s=(a>0).sum(1); T=T[(s>0)&(s<3)]; P=[]
    for i,k in((0,1),(1,2),(2,0)):
        x,y=d[T[:,i]],d[T[:,k]]; m=(x>0)!=(y>0); t=(x/(x-y+1e-12))[m,None]; P.append(V[T[m,i]]*(1-t)+V[T[m,k]]*t)
    return np.vstack(P)
def girth(V,T,p,n,mask=None,r=None):
    n=np.asarray(n,float); n/=np.linalg.norm(n); P=cut(V,T,np.asarray(p,float),n)
    if r: P=P[np.linalg.norm(P-p,axis=1)<r]
    u=np.cross(n,[0,1,0.01]); u/=np.linalg.norm(u); w=np.cross(n,u); Q=np.c_[P@u,P@w]; h=ConvexHull(Q); return h.area,np.ptp(Q,0)
def report(V,T,J,verb=True):
    j=lambda n:J[n]; R={}
    tor=T[(np.abs(V[T][:,:,0]).max(1)<230)]
    R['рост']=V[T].reshape(-1,3)[:,2].max()-V[T].reshape(-1,3)[:,2].min()
    top=V[T].reshape(-1,3)[:,2].max(); hd=V[np.unique(T)]; hd=hd[hd[:,2]>j('neck03')[2]]
    f=hd[(np.abs(hd[:,0])<12)]; chin=f[(f[:,1]<f[:,1].min()+60)&(f[:,2]<f[:,2].min()+120)]
    # подбородок: самая нижняя точка передней части
    mid=V[np.unique(T)]; mid=mid[np.abs(mid[:,0])<6]; fr=mid[mid[:,1]<j('head')[1]-60]; fr=fr[fr[:,2]>j('neck02')[2]]; ch=fr[fr[:,2].argmin()]; R['голова высота']=top-ch[2]; R['подбородок z']=ch[2]
    up=hd[hd[:,2]>ch[2]+120]; R['голова ширина']=np.ptp(up[:,0]); R['голова глубина']=np.ptp(up[:,1])
    a,b=j('neck01'),j('head'); R['шея']=girth(V,T,a*.45+b*.55,b-a,r=130)[0]
    R['плечи']=np.ptp(V[np.unique(T)][(V[np.unique(T)][:,2]>j('upperarm01.L')[2]-35)&(np.abs(V[np.unique(T)][:,0])<270)][:,0])
    zc=j('spine01')[2]; 
    def tors(z): P=cut(V,T,np.array([0,0,z]),np.array([0,0,1.])); lim=(j('upperarm01.L')[0]+12); P=P[np.abs(P[:,0])<lim]; h=ConvexHull(P[:,:2]); return h.area
    zs=np.arange(j('spine04')[2],j('upperarm01.L')[2]-60,10); g=[tors(z) for z in zs]; R['грудь']=max(g[len(g)//2:]); R['талия']=min(g[:len(g)*2//3]); R['талия z']=zs[int(np.argmin(g[:len(g)*2//3]))]
    def limb(a,b,t,r=110): A,B=j(a),j(b); return girth(V,T,A*(1-t)+B*t,B-A,r=r)[0]
    R['бицепс']=max(limb('upperarm01.L','lowerarm01.L',t) for t in(.45,.55,.65)); R['запястье']=limb('lowerarm01.L','wrist.L',.95,70)
    R['бедро']=limb('upperleg01.L','lowerleg01.L',.28,150); R['колено']=limb('upperleg01.L','lowerleg01.L',.97,120); R['щиколотка']=min(limb('lowerleg01.L','foot.L',t,90) for t in(.8,.85,.9))
    d=lambda a,b:np.linalg.norm(j(a)-j(b)); R['плечо кость']=d('upperarm01.L','lowerarm01.L'); R['предплечье кость']=d('lowerarm01.L','wrist.L')
    h=V[np.unique(T)]; w=j('wrist.L'); m=j('finger3-1.L'); ax=(m-w)/np.linalg.norm(m-w); hh=h[(h[:,0]>0)&((h-w)@ax>0)&(np.linalg.norm(h-w,axis=1)<260)]; tip=J['finger3-3.L']; R['кисть']=np.linalg.norm(m-w)+np.linalg.norm(J['finger3-2.L']-m)+np.linalg.norm(tip-J['finger3-2.L'])+ (np.linalg.norm(hh-tip,axis=1)[np.linalg.norm(hh-tip,axis=1)<45].max() if 1 else 0)*.0+24
    k2,k5=j('finger2-1.L'),j('finger5-1.L'); R['ладонь (кости 2-5)']=np.linalg.norm(k2-k5)
    ft=h[(h[:,2]<60)&(h[:,0]>0)]; R['стопа длина']=np.ptp(ft[:,1]); R['стопа ширина']=np.ptp(ft[:,0]); R['ступни между']=2*j('foot.L')[0]
    c=h[np.abs(h[:,0])<8]; c=c[(c[:,2]<j('upperleg01.L')[2]+60)&(c[:,2]>600)]; R['пах z']=c[:,2].min() if len(c) else 0
    if verb: print(' | '.join(f'{k} {v/10:.1f}' for k,v in R.items()))
    return R
def prep(o,H=None):
    V=o['V'].astype(float)*1000; V=np.c_[V[:,0],-V[:,2],V[:,1]]; J={n:np.array([m[0,3],-m[2,3],m[1,3]])*1000 for n,m in zip(o['jname'],o['jw'])}; return V,J
if __name__=='__main__':
    import sys; from load import load; o=load(sys.argv[1]); V,J=prep(o); T=o['tri']['Skin']; T=np.vstack([T,o['tri']['Briefs']]); report(V,T,J); print({k:J[k].round() for k in('neck01','head','upperarm01.L','lowerarm01.L','wrist.L','upperleg01.L','lowerleg01.L','foot.L','spine05','spine01','eye.L','jaw')})
