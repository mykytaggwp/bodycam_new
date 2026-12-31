import pickle,numpy as np,trimesh
from kit import *; from view import *; from meas import cut
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, gaussian_filter1d
d=pickle.load(open('body.pkl','rb')); LIFT=22; V=d['V']+[0,0,LIFT]; J={k:v+np.array([0,0,LIFT]) for k,v in d['J'].items()}; o=d['o']; W=d['W']; names=d['names']; T=np.vstack([o['tri']['Skin'],o['tri']['Briefs']])
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
arm=[i for i,n in enumerate(names) if n[:-2] in('upperarm01','upperarm02','lowerarm01','lowerarm02','wrist') or n.startswith(('finger','metac'))]; wa=W[:,arm].sum(1)
HEM=1010; WAIST=1085   # низ футболки и верх пояса
tor=T[(wa[T]<.55).all(1)]; Zs=np.arange(930,1571,10.); Th=np.linspace(-np.pi,np.pi,144,endpoint=False); cy=-8.; Rb=np.full((len(Zs),len(Th)),np.nan)
from scipy.spatial import ConvexHull
for i,z in enumerate(Zs):
    try: P=cut(V,tor,np.array([0,0,z]),np.array([0,0,1.]))
    except Exception: continue
    if len(P)<20: continue
    P=P[:,:2]-[0,cy]; h=P[ConvexHull(P).vertices]; h=np.vstack([h,h[:1]])
    for j,t in enumerate(Th):
        u=np.array([np.cos(t),np.sin(t)]); a,b=h[:-1],h[1:]; e=b-a; den=u[0]*e[:,1]-u[1]*e[:,0]; r=(a[:,0]*e[:,1]-a[:,1]*e[:,0])/np.where(np.abs(den)<1e-9,1e-9,den); s=(a[:,0]*u[1]-a[:,1]*u[0])/np.where(np.abs(den)<1e-9,1e-9,den); k=(s>=-1e-6)&(s<=1+1e-6)&(r>0); 
        if k.any(): Rb[i,j]=r[k].max()
per=lambda R:np.linalg.norm(np.diff(np.c_[R*np.cos(Th),R*np.sin(Th)],axis=0,append=[[R[0]*np.cos(Th[0]),R[0]*np.sin(Th[0])]]),axis=1).sum()
for z in(1010,1085,1130,1200,1300,1350,1400): i=np.argmin(np.abs(Zs-z)); print(z,'обхват тела',np.round(per(Rb[i])/10,1) if not np.isnan(Rb[i]).any() else None,'ширина',np.round((Rb[i][72]+Rb[i][0])/10,1))
print('плечо',J['upperarm01.L'],'локоть',J['lowerarm01.L'],'шея',J['neck01'])
def tidy(v,t,k=3,fix=None):
    k=max(k,6)
    for l in loops(t):
        for _ in range(k): v[l]=.5*v[l]+.25*(v[np.roll(l,1)]+v[np.roll(l,-1)])
        if fix is not None: v[l]=fix(v[l])
    A=adj(t,len(v)); dg=np.asarray(A.sum(1)).ravel(); bd=np.zeros(len(v)); bd[np.unique(bedges(t))]=1; m1=np.minimum(1,A@bd); m2=np.minimum(1,A@m1); w=np.where(bd>0,0,.7*m1+.3*m2)
    for _ in range(6): v=v+(np.minimum(w,.7)*.6)[:,None]*((A@v)/dg[:,None]-v)
    return soften(v,t,lim=20,it=140,frozen=bd>0)
def soften(V,T,lim=25,it=60,frozen=None):
    V=V.copy(); A=adj(T,len(V)); dg=np.asarray(A.sum(1)).ravel()
    for k in range(it):
        q,e=dihed(V,T); b=np.unique(e[q>lim])
        if frozen is not None: b=b[~frozen[b]]
        if len(b)==0: break
        m=np.zeros(len(V)); m[b]=1; m=np.maximum(m,.5*np.minimum(1,A@m)); m=m if frozen is None else np.where(frozen,0,m); V+=(m*.35)[:,None]*((A@V)/dg[:,None]-V)
    return V
P_=lambda k,n,V,T,c,**a: part(k,n,V,T,c if isinstance(c,str) else hexc(c),**a)
if __name__=='__main__': np.savez('tor.npz',Rb=Rb,Zs=Zs,Th=Th)
def contour(V,T,f,ok=None):   # линии уровня f=0 на сетке; ok - где линия нужна
    if ok is not None: T=T[ok[T].all(1)]
    s=f>0; seg={}; 
    for t in T[(s[T].sum(1)%3)>0]:
        k=[i for i in range(3) if s[t[i]]!=s[t[(i+1)%3]] and s[t[i]]!=s[t[(i+2)%3]]][0]; a=t[k]; e=[tuple(sorted((a,t[(k+1)%3]))),tuple(sorted((a,t[(k+2)%3])))]; seg.setdefault(e[0],[]).append(e[1]); seg.setdefault(e[1],[]).append(e[0])
    P=lambda e:(V[e[0]]*f[e[1]]-V[e[1]]*f[e[0]])/(f[e[1]]-f[e[0]]); out=[]; seen=set()
    for st in sorted(seg,key=lambda e:len(seg[e])):
        if st in seen: continue
        l=[st]; seen.add(st); c=st
        while True:
            n=[q for q in seg[c] if q not in seen]
            if not n: break
            c=n[0]; seen.add(c); l.append(c)
        out.append((np.array([P(e) for e in l]),len(seg[l[-1]])==2 and l[0] in seg[l[-1]] and len(l)>2))
    return sorted(out,key=lambda x:-len(x[0]))
def resample(P,step,closed,it=6):
    for _ in range(it): P=(.5*P+.25*(np.roll(P,1,0)+np.roll(P,-1,0))) if closed else np.vstack([P[:1],.5*P[1:-1]+.25*(P[:-2]+P[2:]),P[-1:]])
    Q=np.vstack([P,P[:1]]) if closed else P; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]; n=max(8,int(s[-1]/step)); t=np.linspace(0,s[-1],n+1); 
    if closed: t=t[:-1]
    return np.stack([np.interp(t,s,Q[:,k]) for k in range(3)],1)
class Surf:
    def __init__(s,V,T): s.V,s.T=V,T; s.N=normals(V,T); s.k=cKDTree(V); s.m=trimesh.Trimesh(V,T,process=False); 
    def snap(s,P):
        from trimesh.proximity import closest_point
        q,_,_=closest_point(s.m,P); dd,i=s.k.query(q,k=4); w=1/(dd+.5); n=(s.N[i]*w[...,None]).sum(1); return q,n/np.linalg.norm(n,axis=1,keepdims=True)
    def seam(s,P,w,h,step=5,closed=False,deep=1.4): P=resample(P,step,closed); q,n=s.snap(P); 
    def seam(s,P,w,h,step=5,closed=False,deep=1.4,up=0): P=resample(P,step,closed); q,n=s.snap(P); return ribbon(q+n*up,n,w,h,deep,closed)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
if __name__=='__main__':
    P_=lambda k,n,V,T,c,**a: part(k,n,V,T,c if isinstance(c,str) else hexc(c),**a)
    fz=np.interp(Zs,[930,1010,1085,1130,1200,1300,1350,1450],[1.0,1.03,1.10,1.155,1.13,1.045,1.035,1.03]); ok=~np.isnan(Rb).any(1); Rb=Rb[ok]; Z=Zs[ok]; B=Rb*fz[ok][:,None]; g=np.array([per(r) for r in B])
    print('тело в одежде: грудь %.1f талия %.1f бёдра %.1f'%(np.interp(1390,Z,g)/10,g[(Z>1080)&(Z<1200)].min()/10,np.interp(1010,Z,g)/10))
    np.savez('torso_body.npz',B=B,Z=Z,Th=Th,cy=cy)
    want=np.interp(Z,[1000,1060,1130,1210,1300,1390,1450],[1085,1068,1062,1090,1150,1178,1178]); R=B.copy()
    for i in range(len(Z)):
        if Z[i]<=1455: R[i]+= (want[i]-g[i])/(2*np.pi)*(1+.05*np.cos(2*Th))   # запас чуть больше по бокам
    R=gaussian_filter1d(gaussian_filter1d(R,5,axis=1,mode='wrap'),2.2,axis=0)
    st=5.; gx=np.arange(-335,336,st); gy=np.arange(-225,180,st); gz=np.arange(985,1626,st); X,Y,ZZ=np.meshgrid(gx,gy,gz,indexing='ij'); P=np.stack([X,Y,ZZ],-1).reshape(-1,3)
    rho=np.hypot(P[:,0],P[:,1]-cy); th=np.arctan2(P[:,1]-cy,P[:,0]); from scipy.ndimage import map_coordinates
    r=map_coordinates(np.c_[R,R[:,:1]],[np.clip((P[:,2]-Z[0])/10,0,len(Z)-1),((th+np.pi)/(2*np.pi)*144)%144],order=1); dt=(rho-r)*.95; dt=np.maximum(dt,(P[:,2]-1452)*.8)
    up=T[(V[T][:,:,2].min(1)>1330)&(V[T][:,:,2].max(1)<1660)&(wa[T]<.9).all(1)]; uv,ut=weldc(V,up,3); un=normals(uv,ut); m=P[:,2]>1330; db=np.full(len(P),60.); q=P[m]; dd,i=cKDTree(uv).query(q); sgn=((q-uv[i])*un[i]).sum(1); d_=np.where(sgn<0,-dd,dd); be=np.zeros(len(uv),bool); be[np.unique(bedges(ut))]=True; be=np.minimum(1,adj(ut,len(uv))@be.astype(float))>0; d_=np.where(be[i],60.,d_); db[m]=d_-7.5; db=np.maximum(db,(1375-P[:,2])*.6)
    D=smin(dt,db,26); LN=121
    aa=J['lowerarm01.L']-J['upperarm01.L']; aa/=np.linalg.norm(aa); c_=cut(V,T[(wa[T]>.5).all(1)&(V[T][:,:,0]>0).all(1)],J['upperarm01.L']+aa*110,aa); c_=c_[np.linalg.norm(c_-J['upperarm01.L']-aa*110,axis=1)<90]; oc=(c_.max(0)+c_.min(0))/2-J['upperarm01.L']-aa*110; oc-=aa*(oc@aa); print('смещение руки в рукаве',oc.round(1))
    for sg in(1,-1):
        S=J['upperarm01.L']*[sg,1,1]; a=(J['lowerarm01.L']-J['upperarm01.L'])*[sg,1,1]; a/=np.linalg.norm(a); q=P-S; t=q@a; c=np.outer(np.clip(t,-30,220),a)+np.outer(ss(-10,60,t),oc*[sg,1,1])+np.outer(np.clip(t,0,150)/150*3,[0,0,-1.]); rr=q-c; ds=np.linalg.norm(rr,axis=1)-np.interp(t,[-30,20,70,140,220],[62,67,61,57.5,57]); D=smin(D,ds,15)
    F=gaussian_filter(D.reshape(X.shape),1.1); v,t,_,_=marching_cubes(F,0,spacing=(st,)*3); v+=[gx[0],gy[0],gz[0]]; t=t[:,::-1] if vol(v,t)<0 else t; c=comps(t,len(v)); b=np.bincount(c[t[:,0]]).argmax(); v,t,_=clean(v,t[c[t[:,0]]==b]); v=smooth(v,t,8); v=smooth(v,t,40,mask=ss(1415,1450,v[:,2]))
    # складки
    n=normals(v,t); sg=np.sign(v[:,0]); SL=J['upperarm01.L']; a=J['lowerarm01.L']-SL; a/=np.linalg.norm(a); av=np.abs(v[:,0]); vm=np.c_[av,v[:,1:]]; ta=(vm-SL)@a; torso=ss(12,-22,ta-20); 
    pit=np.array([150,-10,1405.]); dy,dz=(v[:,1]*0),v[:,2]-pit[2]; ux=pit[0]-av; rp=np.hypot(ux,dz); psi=np.arctan2(-dz,ux+1e-6); nz1=noise(v,85,31); f1=np.sin(psi*8.5+2.2*nz1+sg*.8+(v[:,1]>0)*1.7)*np.exp(-((rp-95)/75)**2)*ss(-.35,.25,psi)*torso*ss(6,62,av)
    low=np.exp(-((v[:,2]-1068)/52)**2); f2=np.sin((v[:,2]+.30*np.sqrt(av**2+40**2)*np.where(v[:,1]<0,1,-.7)+26*noise(v,95,32)+sg*9)/7.6)*low*(.55+.45*noise(v,120,33)); side=np.exp(-((av-150)/45)**2); f3=np.sin((v[:,2]*.8+20*noise(v,70,34)+av*.5)/8.5)*side*ss(1390,1330,v[:,2])*ss(1090,1150,v[:,2])*(.5+.5*noise(v,100,35))
    slv=ss(5,35,ta); f4=np.sin((ta+ .55*(vm-SL)[:,2]*0+14*noise(v,45,36)+.35*v[:,1])/6.6)*slv*(.6+.4*noise(v,60,37))*ss(LN+8,LN-18,ta)
    f5=noise(v,60,38)*1.6+noise(v,150,39)*2.5; disp=2.9*f1+2.7*f2+2.2*f3+1.9*f4*ss(LN-4,LN-30,ta)+f5*ss(1500,1440,v[:,2]); v=v+n*disp[:,None]; v=smooth(v,t,3)
    np.savez('shirt0.npz',v=v,t=t); print('ткань',len(t))
    row([shot([(v,t,(.35,.34,.32),.02,None)],a_,0,(0,0,1290),700,640,640) for a_ in(0,45,90,180)]).save('s1.png')

    # раскрой: ворот, рукава, низ
    ta=(np.c_[np.abs(v[:,0]),v[:,1:]]-SL)@a; far=np.abs(v[:,0])>150
    def armc(V): q=np.c_[np.abs(V[:,0]),V[:,1:]]-SL; tt=q@a; return tt,np.linalg.norm(q-np.outer(tt,a),axis=1)
    def fs_(V): tt,pp=armc(V); return np.where((np.abs(V[:,0])>np.interp(V[:,2],Z,R[:,0])+9)&(pp<98),tt-LN,-50.)
    fh=lambda V:(HEM+2.5*noise(V,130,41))-V[:,2]
    ta_=np.radians(13); eu=np.array([0,-np.sin(ta_),np.cos(ta_)]); ev_=np.array([0,np.cos(ta_),np.sin(ta_)]); NC=np.array([0,-26.,1535]); RN=(99.,96.,112.)   # ворот: наклонный овал вокруг шеи
    def fn_(V,k=0): q=V-NC; yy=q@ev_; rr=np.sqrt((V[:,0]/RN[0])**2+(yy/np.where(yy<0,RN[1],RN[2]))**2); f1_=(1-rr)*98; f2_=(V[:,2]-(1502+(V[:,1]+92)*.39))*1.05; return np.where(V[:,2]>1430,smin(f1_,f2_,30)-k,-90.)
    v,t=clip(v,t,fs_(v)); v,t=clip(v,t,fh(v)); bandV,bandT=clip(v,t,fn_(v,15.5)); bandV,bandT=clip(bandV,bandT,-fn_(bandV,-1.)); c=comps(bandT,len(bandV)); b=np.bincount(c[bandT[:,0]]).argmax(); bandV,bandT,_=clean(bandV,bandT[c[bandT[:,0]]==b]); v,t=clip(v,t,fn_(v,1.5)); 
    c=comps(t,len(v)); b=np.bincount(c[t[:,0]]).argmax(); v,t,_=clean(v,t[c[t[:,0]]==b]); print('обхват рукава',end=' ')
    S0=Surf(v,t); full=(v.copy(),t.copy())
    for l in loops(t):
        L_=np.linalg.norm(np.diff(v[np.r_[l,l[0]]],axis=0),axis=1).sum()/10; print('край %.1f см, z %.0f..%.0f, ширина %.1f'%(L_,v[l][:,2].min(),v[l][:,2].max(),np.ptp(v[l][:,0])/10),end=' | ')
    print(); v,t=dec(v,t,6800); v,t=slim(v,t,2.2)
    def fx(p):   # край ровно по линии кроя
        if p[:,2].mean()<HEM+30: p=p.copy(); p[:,2]=HEM+1.5*noise(p,130,41)
        elif np.abs(p[:,0]).mean()>150: sg=np.sign(p[:,0].mean()); a_=a*[sg,1,1]; tt=(p-SL*[sg,1,1])@a_; p=p+np.outer(LN-tt,a_)
        return p
    v=tidy(v,t,6,fx); n=normals(v,t); O_=shell(v,t,1.5,seg=8,N=n); frz=np.arange(len(O_[0]))>=2*len(v); frz[np.unique(bedges(t))]=True; frz[np.unique(bedges(t))+len(v)]=True; Os=soften(*O_,lim=26,it=60,frozen=frz); v=Os[:len(v)].copy(); n=normals(v,t); P_('shirt','Футболка',Os,O_[1],(88,86,82),mat='Cotton jersey',dens=600,made='sew')
    # изнанка у краёв, светлее лицевой на 12 %
    def near(V): return np.maximum(np.maximum(fs_(V)+24,fh(V)+18),fn_(V,1.5)+15)
    iv,it_=clip(v,t,-near(v)); N2=normals(v,t)[cKDTree(v).query(iv)[1]]; b_=[l for l in loops(it_)]; iv=iv-N2*1.7
    L_=shell(iv,it_,1.1,seg=8,N=N2); P_('lining','Футболка, изнанка',soften(*L_,lim=26,it=20),L_[1],(100,98,94),mat='Cotton jersey',dens=600,made='sew')
    # ворот: рибана 17 мм
    bandV,bandT=slim(*dec(bandV,bandT,900),2.0); bandV=tidy(bandV,bandT,12); C_=shell(bandV,bandT,2.0,seg=8,up=.9); P_('collar','Ворот, рибана',soften(*C_,lim=26,it=80),C_[1],(80,78,74),mat='Cotton jersey',dens=600,made='sew'); print('ворот z спереди/сзади',bandV[bandV[:,1]<-60][:,2].min(),bandV[bandV[:,1]<-60][:,2].max(),bandV[bandV[:,1]>10][:,2].max(),'ширина',np.ptp(bandV[:,0]))
    # строчки и швы
    fv,ft=v,t; S0=Surf(v,t); K=[]
    tA,pA=armc(fv); okS=(np.abs(fv[:,0])>np.interp(fv[:,2],Z,R[:,0])+9)&(pA<96)
    for f_,ok_ in((fs_(fv)+20,okS),(fs_(fv)+14,okS),(fh(fv)+22,fv[:,2]<1100),(fh(fv)+16,fv[:,2]<1100),(fn_(fv,-6.5),(fv[:,2]>1440)&(np.abs(fv[:,0])<130)),(np.abs(fv[:,0])-174-(fv[:,2]-1468)*.12,(fv[:,2]>1386)&(np.abs(fv[:,0])>130))):
        for P,cl in contour(fv,ft,f_,ok_):
            if not cl: P=P[1:-1]
            if len(P)>(10 if cl else 9): K.append(S0.seam(P,2.4,.42,16,cl))
    for sg in(1,-1):
        zz=np.linspace(HEM+6,1392,60); P=np.c_[np.full(60,sg*230.),np.full(60,-6.),zz]; hit_=S0.m.ray.intersects_location(P,np.tile([-sg,0,0.],(60,1)),multiple_hits=False); o_=np.argsort(hit_[1]); K.append(S0.seam(hit_[0][o_],3.0,.5,16))
        xx=np.linspace(106,190,24); P=np.c_[sg*xx,np.full(24,-16.),np.full(24,1700.)]; hit_=S0.m.ray.intersects_location(P,np.tile([0,0,-1.],(24,1)),multiple_hits=False); o_=np.argsort(hit_[1]); K.append(S0.seam(hit_[0][o_],3.0,.5,16))
    P_('shirt_seams','Футболка, швы и строчка',*join(K),(76,74,70),mat='Cotton jersey',dens=600,made='sew')
    # пятна: пот и грязь темнее, потёртости светлее
    dv,dt_,dn=refine(v,t,n,10.); print('сетка пятен',len(dt_))
    sweat=lambda V:1.0*np.exp(-(((np.abs(V[:,0])-150)/42)**2+((V[:,2]-1372)/48)**2))+.9*np.exp(-((V[:,0]/52)**2+((V[:,2]-1440)/60)**2))+.85*np.exp(-(((V[:,0]-60)/60)**2+((V[:,2]-1120)/42)**2))*(V[:,1]<0)+.8*np.exp(-(((V[:,0]+90)/45)**2+((V[:,2]-1225)/40)**2))*(V[:,1]<0)+.8*np.exp(-((V[:,0]/60)**2+((V[:,2]-1300)/90)**2))*(V[:,1]>0)
    for i,(c_,th_) in enumerate((((85,83,79),.50),((81,78,74),.82))): s=sweat(dv)+.36*noise(dv,48,43)+.10*noise(dv,26,44)-th_; s=np.where(s<0,s*2.4,s); P_(f'dirt{i+1}',f'Футболка, пот и грязь {i+1}',*lens(dv,dt_,dn,s,.9,(.22,.32)[i],margin=.6,th=1.1,minf=30,sl=.42),c_,mat='Cotton jersey',dens=600,made='sew')
    wear=lambda V:1.0*np.exp(-(((np.abs(V[:,0])-150)/46)**2+((V[:,2]-1520)/30)**2))+.7*np.exp(-(((V[:,0]+40)/70)**2+((V[:,2]-1330)/50)**2))*(V[:,1]<0)
    s=wear(dv)+.36*noise(dv,44,45)+.10*noise(dv,24,46)-.62; s=np.where(s<0,s*2.4,s); P_('wear','Футболка, потёртости',*lens(dv,dt_,dn,s,.9,.22,margin=.6,th=1.1,minf=30,sl=.42),(92,90,86),mat='Cotton jersey',dens=600,made='sew')
    pickle.dump(PARTS,open('p_shirt.pkl','wb')); print(sum(len(p['T']) for p in PARTS.values()))
    H=pickle.load(open('p_head1.pkl','rb')); sk=[(V,T[(V[T][:,:,2].max(1)<1500)&(np.abs(V[T][:,:,0]).min(1)>150)],(.77,.55,.44),.05,None)]; B=scene()+[(p['V'],p['T'],rgb(p['color']),p['gloss'],None) for p in H.values()]+sk
    row([shot(B,a_,e_,(0,0,1400),920,640,800) for a_,e_ in((0,0),(40,5),(90,0),(180,0))]).save('s2.png'); row([shot(B,0,0,(0,-60,1560),300,700,640),shot(B,60,-18,(230,0,1400),330,700,640),shot(B,150,10,(0,0,1560),340,700,640)]).save('s3.png')
