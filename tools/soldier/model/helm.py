from gear import *
H=pickle.load(open('p_head1.pkl','rb')); hV,hT=H['head']['V'],H['head']['T']; hhV,hhT=H['hair']['V'],H['hair']['T']; eC=np.load('eye.npz')['eC']; ez=eC[2]; BLK=(38,39,37); VW=(86,75,54); Q={}
add=lambda k,m:Q.setdefault(k,[]).append(m)
E_=hV[(np.abs(hV[:,0])>76)&(hV[:,2]>1660)&(hV[:,2]<1740)]; print('уши',E_.min(0).round(),E_.max(0).round()); EY=(E_[:,1].min()+E_[:,1].max())/2; EZ=(E_[:,2].min()+E_[:,2].max())/2
# --- шлем: сверхэллипсоид вокруг черепа с высоким вырезом над гарнитурой
C0=np.array([0,-50.,1748]); AX,AY,AZ=112.,131.,112.
def surf(az,s,off=0.):   # az от лица, s 0 край .. 1 макушка
    rim=np.interp(np.abs(az),np.radians([0,28,50,66,82,104,122,140,160,180]),[1757,1755,1750,1749,1751,1750,1731,1704,1693,1690]); z0=C0[2]; n=2.25; top=z0+AZ+off; ph=np.interp(s,[0,1],[0,1]); 
    # дуга от края к макушке: ниже z0 прямая стенка
    a0=np.where(rim>z0,np.arcsin(np.clip((rim-z0)/(AZ+off),0,1)),0); low=np.maximum(z0-rim,0); L=low+(np.pi/2-a0)*AZ; d=ph*L; ang=a0+np.maximum(d-low,0)/AZ; z=np.where(d<low,rim+d,z0+(AZ+off)*np.sin(ang)); k=np.where(d<low,1-.00045*(low-d)**1.35*(np.abs(az)>1.7),np.cos(ang)**.90)
    c,s_=np.cos(az),np.sin(az); r=1/((np.abs(s_)/(AX+off))**n+(np.abs(c)/(AY+off))**n)**(1/n); r=r*(1+.012*np.cos(az)*(z<1790)); return np.stack([r*k*s_,C0[1]-r*k*c,z],-1)
NA,NS=108,30; az=np.linspace(-np.pi,np.pi,NA,endpoint=False); S_=np.linspace(0,1,NS+1)[:-1]; G=np.array([surf(az,np.full(NA,s)) for s in S_]); 
for _ in range(3): G[0]=.5*G[0]+.25*(np.roll(G[0],1,0)+np.roll(G[0],-1,0))
hv=np.vstack([G.reshape(-1,3),[[0,C0[1],C0[2]+AZ]]]); q=np.arange(NA); T_=[]
for i in range(NS-1): A=q+i*NA; B=A+NA; T_+=[np.c_[A,np.roll(A,-1),B],np.c_[np.roll(A,-1),np.roll(B,-1),B]]
A=q+(NS-1)*NA; T_.append(np.c_[A,np.roll(A,-1),np.full(NA,len(hv)-1)]); ht=np.vstack(T_); hn=normals(hv,ht); 
if (hn*(hv-C0)).sum()<0: ht=ht[:,::-1]; hn=-hn
wr=.8*noise(hv,24,85)+1.0*np.sin(hv[:,0]/7+2*noise(hv,40,86))*np.exp(-((hv[:,2]-1770)/16)**2)*(np.abs(hv[:,0])<70)*.5; hv=smooth(hv+hn*wr[:,None],ht,2); hn=normals(hv,ht); HM=trimesh.Trimesh(hv,ht,process=False)
print('шлем',np.ptp(hv,0).round()); kt=cKDTree(hv); dd,i=kt.query(np.vstack([hV,hhV])[np.vstack([hV,hhV])[:,2]>1765]); pp=np.vstack([hV,hhV]); pp=pp[pp[:,2]>1765]; print('запас до черепа мм',(((hv[i]-pp)*hn[i]).sum(1)).min().round(1))
Oh=shell(hv,ht,9.,seg=8); P_('helmet','Шлем в чехле',soften(*Oh,lim=27,it=30),Oh[1],BASE,**FAB); camo('helmet','Чехол шлема',hv,ht,hn,seed=70,sc=.72,L=10.,deep=6.5,R=6.)
SH=Surf(hv,ht)
lv,lt=dec(hv-hn*10.4,ht,2600); lv=soften(lv,lt,lim=24,it=40); Ol=shell(lv,lt,5.,seg=8); P_('helmet_liner','Подвеска шлема',Ol[0],Ol[1],(40,41,38),mat='Matte foam rubber',dens=200)
rimP=resample(hv[:NA],7,True,2); rn=SH.snap(rimP)[1]; Q['trim']=[band(rimP-rn*3.6+[0,0,.5],rn,9,5.4,bot=-6.4,re=2.4,closed=True)]
def onh(azs,z,up=0.):   # точки шлема на высоте z по азимуту (градусы от лица)
    a=np.radians(azs); d=np.c_[np.sin(a),-np.cos(a),0*a]; z=np.broadcast_to(z,len(a)); o=np.c_[np.zeros(len(a)),np.full(len(a),C0[1]),z]; h=HM.ray.intersects_location(o+d*300,-d,multiple_hits=False); P=h[0][np.argsort(h[1])]; N=SH.snap(P)[1]; return P+N*up,N
# липучки по бокам и сверху, без знаков
for sx in(1,-1):
    M=Base([(hv,ht)],(sx*112,-22,1786),(-sx,0,-.25),(0,-sx,0),(0,0,1),50,34,step=6,sig=1.2,close=0); add('velcro',pillow(M,rr(74,40,6),1.7,.8,rings=5))
    P,N=onh(np.linspace(sx*62,sx*122,20),np.linspace(1762,1758,20)); add('hard',band(P,N,17,6.5,bot=-6,re=2.2))   # боковая планка-крепление гарнитуры
M=Base([(hv,ht)],(0,12,1838),(0,-.55,-.85),(1,0,0),(0,.85,-.55),44,30,step=6,sig=1.2,close=0); add('velcro',pillow(M,rr(64,36,6),1.7,.8,rings=5))
# --- очки-маска, подняты на шлем
GM=Base([(hv,ht)],(0,-182,1806),(0,.93,-.36),(1,0,0),(0,.36,.93),102,52,step=6,sig=2.,close=0)
go=poly([(-26,-24),(-12,-13),(0,-10),(12,-13),(26,-24),(58,-28),(82,-20),(90,2),(84,24),(58,33),(0,35),(-58,33),(-84,24),(-90,2),(-82,-20),(-58,-28)],6,3); gi=poly([(-26,-15),(-12,-5),(0,-2),(12,-5),(26,-15),(56,-19),(74,-13),(80,3),(75,17),(54,24),(0,26),(-54,24),(-75,17),(-80,3),(-74,-13),(-56,-19)],6,3)
add('gframe',pillow(GM,go,20,6,rings=7,dome=3,deep=8)); add('glens',pillow(GM,gi,23,2.2,rings=9,dome=5,deep=0))
for sx in(1,-1): P,N=onh(np.linspace(sx*46,sx*180.6,46),np.linspace(1803,1782,46)); add('gstrap',band(P,N,30,2.6,bot=-6,re=1.1)); add('hard',band(P[4:8]+N[4:8]*2.2,N[4:8],36,3.6,bot=-3,re=1.5))
# --- активная гарнитура
cups=[]
for sx in(1,-1):
    cc=np.array([sx*90.,EY+2,EZ-2]); PLN=Plane(cc,(-sx,0,0),(0,-sx,0),(0,0,1)); O=poly([(-26,-40),(26,-40),(34,-24),(35,18),(28,38),(12,46),(-12,46),(-28,38),(-35,18),(-34,-24)],5,4); add('seal',pillow(PLN,O*1.05,4,3.6,rings=4,deep=17)); add('cup',pillow(PLN,O,25,8,rings=7,dome=3,deep=2,seg=5)); add('hard',pillow(PLN,poly([(-15,-26),(15,-26),(19,16),(12,28),(-12,28),(-19,16)],5,3),29.5,2.2,rings=5,deep=2))
    ar=np.array([cc+[sx*20,-3,40],cc+[sx*25,-3,54],cc+[sx*26,-4,70]]); add('hard',tube(resample(ar,5,False,1),4.2,16)); add('hard',tube(np.array([cc+[sx*27,-20,-24],cc+[sx*31,-20,-24]]),4.5,16))
c1=np.array([90+18.,EY-20,EZ-26]); mouth=np.array([24.,-176,1650]); from scipy.interpolate import CubicSpline
bk=np.array([c1,[104,EY-52,EZ-36],[84,-128,1660],[52,-164,1651],mouth]); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(bk,axis=0),axis=1))]; bm=CubicSpline(s,bk)(np.linspace(0,s[-1],46)); FHd=trimesh.Trimesh(hV,hT,process=False); cp,dst,_=trimesh.proximity.closest_point(FHd,bm); ins=np.array([(b-c)@np.array([b[0]*.6,b[1]+60,0]) for b,c in zip(bm,cp)]); print('микрофон до лица мм',dst.min().round(1),dst[-8:].round(1)); add('hard',tube(bm,2.1,14)); add('foam',tube(resample(np.array([mouth+[9,5,0],mouth,mouth+[-10,-4,0]]),3,False,1),6.6,18))
# --- подбородочный ремешок
SHd=Surf(hV,hT); strapP=[]
def onface(P,up=1.2): q,n=SHd.snap(np.array(P,float)); return q+n*up,n
ch_=hV[(np.abs(hV[:,0])<5)&(hV[:,1]<-90)&(hV[:,2]<1640)]; 
for sx in(1,-1):
    jaw=np.array([sx*62.,-86,1624]); 
    for a_,b_ in((np.array([sx*88.,-92,1752]),jaw),(np.array([sx*86.,20,1722]),jaw),(jaw+[0,0,2],np.array([sx*5.,-140,1597]))):
        L_=np.linspace(0,1,26)[:,None]; P=a_*(1-L_)+b_*L_; q,n=onface(P,1.0); far=np.linalg.norm(q-P,axis=1)>14; k_=ss(16,6,np.linalg.norm(q-P,axis=1))[:,None]; Pp=q*k_+P*(1-k_); Pp=resample(Pp,5,False,14); _,n=SHd.snap(Pp); n=gaussian_filter1d(n,3,axis=0,mode='nearest'); add('chin',band(Pp,n,17,2.2,bot=-1.2,re=1.1))
    q,n=onface([jaw],1.2); M=Plane(q[0],-n[0],np.cross([0,0,1.],n[0])/np.linalg.norm(np.cross([0,0,1.],n[0])),np.array([0,0,1.])-n[0]*n[0][2]); add('hard',pillow(M,rr(24,24,5),5,1.8,rings=4,deep=4))
CM=Base([(hV,hT)],(0,-168,1606),(0,.82,.57),(1,0,0),(0,-.57,.82),40,26,step=5,sig=1.4,close=3,far=60); add('chincup',pillow(CM,poly([(-25,-12),(25,-12),(30,-1),(20,8),(-20,8),(-30,-1)],4,3),4.2,1.9,rings=5,dome=1.2,deep=5))
# --- шарф-труба на шее
ZT=np.arange(1506,1616,5.); AN=np.linspace(-np.pi,np.pi,120,endpoint=False); NR=[]; cyz=lambda z:-30-(z-1476)*.16
for z in ZT:
    P=cut(hV,hT,np.array([0,0,z]),np.array([0,0,1.])); c=np.array([0,cyz(z)]); P=P[np.linalg.norm(P[:,:2]-c,axis=1)<118]; a=np.arctan2(P[:,1]-c[1],P[:,0]); r=np.linalg.norm(P[:,:2]-c,axis=1); NR.append([(lambda m:r[m].max() if m.any() else np.nan)(np.abs((a-t_+np.pi)%(2*np.pi)-np.pi)<.12) for t_ in AN])
NR=np.array(NR); NR=np.where(np.isnan(NR),np.nanmedian(NR,1)[:,None],NR); fr_=np.clip((-np.sin(AN)-.2)/.5,0,1); NR=np.where((ZT[:,None]>1572)&(fr_[None]>0),np.minimum(NR,NR[np.argmin(np.abs(ZT-1572))][None]),NR); NR=np.minimum(NR,80+np.maximum(0,1530-ZT)[:,None]*.7); NR=gaussian_filter(NR,(1.5,4),mode=('nearest','wrap')); fN=RectBivariateSpline(ZT,np.r_[AN,np.pi],np.c_[NR,NR[:,:1]],kx=1,ky=1); XX=[]; NF=25; ZN=range(NF)
for i in range(NF):
    f=i/(NF-1); up_=.5+.5*np.sin(AN); z=(1484+80*f)*(1-up_)+(1528+78*f)*up_; r0=fN.ev(np.clip(z,1506,1612),AN); ph=f*19+1.9*noise(np.c_[np.cos(AN)*60,np.sin(AN)*60,np.full(120,f*90)],42,87)+np.sin(AN*2+1)*1.3; r=r0+5.5+6.5*np.sin(np.pi*np.clip(f*.96+.04,0,1))+3.6*np.sin(ph)*np.sin(np.pi*np.clip(f*.92+.08,0,1)); XX.append(np.c_[r*np.cos(AN),cyz(z)+r*np.sin(AN),z])
XX=np.array(XX); nv=XX.reshape(-1,3); q=np.arange(120); T_=[]
for i in range(len(ZN)-1): A=q+i*120; B=A+120; T_+=[np.c_[A,np.roll(A,-1),B],np.c_[np.roll(A,-1),np.roll(B,-1),B]]
nt=np.vstack(T_); nv=smooth(nv,nt,2); nv=soften(nv,nt,lim=24,it=40,frozen=np.isin(np.arange(len(nv)),np.unique(bedges(nt)))); On_=shell(nv,nt,2.2,seg=8); P_('scarf','Шарф-труба',soften(*On_,lim=27,it=30),On_[1],(118,106,78),mat='Knit cotton',dens=500,made='sew')
if __name__=='__main__':
    Gd=lambda k,q,n,c,**a:P_(k,n,*join(Q[q]),c,**a); NY=dict(mat='Nylon webbing fabric',dens=900,made='sew')
    Gd('helmet_trim','trim','Кант шлема',(52,52,42),mat='Matte rubber',dens=1100); Gd('helmet_velcro','velcro','Липучки шлема',(70,68,50),mat='Matte felt',dens=400,made='sew'); Gd('helmet_parts','hard','Крепления и гарнитура',BLK,**PLA); Gd('goggle_frame','gframe','Очки, оправа',(46,47,42),mat='Matte rubber',dens=1100); Gd('goggle_lens','glens','Очки, линза',(30,31,34),mat='Polished acrylic',dens=1180); Gd('goggle_strap','gstrap','Очки, ремень',(58,56,42),**NY); Gd('headset','cup','Гарнитура, чашки',(76,76,56),**PLA); Gd('headset_seal','seal','Гарнитура, амбушюры',(34,34,33),mat='Matte rubber',dens=1100); Gd('mic','foam','Микрофон',(30,30,30),mat='Matte foam rubber',dens=200); Gd('chin_strap','chin','Подбородочный ремешок',VW,**NY); Gd('chin_cup','chincup','Чашка ремешка',(92,80,58),**COR)
    pickle.dump(PARTS,open('p_helm.pkl','wb')); j=np.load('jacket.npz'); A=[(j['v'],j['t'],rgb(hexc(BASE)),.05,None)]+[(q_['V'],q_['T'],rgb(q_['color']),q_['gloss'],None) for f in('p_vest.pkl',) for q_ in pickle.load(open(f,'rb')).values()]
    A+=[(q_['V'],q_['T'],rgb(q_['color']),q_['gloss'],None) for k,q_ in H.items() if k!='cap']
    for s in(1,-1): So=trimesh.creation.icosphere(4,14.9); an=np.degrees(np.arccos(np.clip((So.vertices@np.array([0,-1,-.07]))/14.9,-1,1))); rr__=14.9*np.sin(np.radians(np.clip(an,0,90))); A.append((So.vertices+eC*[s,1,1],So.faces,np.where((rr__<1.8)[:,None],[.03,.03,.03],np.where((rr__<5.8)[:,None],[.45,.29,.17],[.92,.89,.86])),.6,None))
    B_=A+scene(); row([shot(B_,a_k,e_,(0,-50,1670),430,600,640) for a_k,e_ in((0,0),(42,4),(90,0),(180,6))]).save('h1.png'); print(sum(len(q_['T']) for q_ in PARTS.values()))
