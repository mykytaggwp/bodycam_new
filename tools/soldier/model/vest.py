from gear import *
from jacket import S0,E0,W0,L1,L2,SEND
j=np.load('jacket.npz'); JV,JT=j['v'],j['t']; p=np.load('pants.npz'); PV,PT_=p['v'],p['t']; JM=trimesh.Trimesh(JV,JT,process=False); PM=trimesh.Trimesh(PV,PT_,process=False)
VC=(100,88,64); VW=(86,75,54); PC=(110,96,70); PF=(101,88,63); BLK=(38,39,37)
Q={k:[] for k in('vest','web','pouch','flap','tab','buckle','strap','radio','pack','patch')}
FM=Base([(JV,JT)],(0,-150,1325),(0,1,0),(1,0,0),(0,0,1),170,160,step=10,sig=2.6,close=9); BM=Base([(JV,JT)],(0,110,1332),(0,-1,0),(-1,0,0),(0,0,1),170,165,step=10,sig=2.8,close=9)
TH=25.; DO=4.
half=[(0,-134),(70,-134),(128,-130),(143,-116),(144,10),(136,36),(121,68),(120,126),(78,134),(50,122),(0,114)]
def mirror(h): return h+[(-a,b) for a,b in h[::-1] if a>0]
OF=poly(mirror(half),9,5); hb=[(a,b+(14 if b>60 else 0)) for a,b in half]; OB=poly(mirror(hb),9,5)
quilt=lambda uv:.9*noise(np.c_[uv,uv[:,:1]*0],40,81)
Q['vest']+=[pillow(FM,OF,TH,7,dome=DO,rings=12,bump=quilt,deep=12),pillow(BM,OB,TH,7,dome=DO,rings=12,bump=quilt,deep=12)]
def lift(O): 
    c=O.mean(0); R_=np.linalg.norm(O-c,axis=1).max(); return lambda uv:TH+DO*(1-np.clip(np.linalg.norm(uv-c,axis=1)/R_,0,1)**2)
lF,lB=lift(OF),lift(OB)
class On:   # та же карта, поднятая на толщину панели
    def __init__(s,m,l): s.m,s.l=m,l
    def __call__(s,q): P,N=s.m(q); return P+N*s.l(q)[:,None],N
F1,B1=On(FM,lF),On(BM,lB)
def row_(mp,v0,u0,u1,w=25,pitch=38,c='web'):
    n=max(6,int(abs(u1-u0)/6.3)); u=np.linspace(u0,u1,n); P,N=mp(np.c_[u,np.full(n,v0)]); Q[c].append(band(P,N,w,1.9,bot=-6.5,re=.8,wave=1.5*np.abs(np.sin(np.pi*(u-u0)/pitch))))
for v0 in(14,): row_(F1,v0,-137,137)
for v0,a in((52,126),(92,114)): row_(F1,v0,-a,-82); row_(F1,v0,82,a)
for v0,a in((-108,136),(-70,137),(-32,137),(6,137)): row_(B1,v0,-a,a)
def pouch(mp,c,w,h,th,fh,pc='pouch',tab=1,seed=1):
    c=np.array(c,float); bp=lambda uv:1.2*noise(np.c_[uv,uv[:,:1]*0+seed*50],26,82)+.9*np.sin((uv[:,1]-c[1])/8+seed)*np.exp(-((uv[:,1]-c[1]+h*.12)/(h*.25))**2)
    Q[pc].append(pillow(mp,rr(w,h,9)+c,th,6,bump=bp,rings=7,dome=2.5)); 
    if fh: Q['flap'].append(pillow(mp,poly([(-w/2-2,h/2+3),(w/2+2,h/2+3),(w/2+2,h/2-fh*.72),(w/2-9,h/2-fh),(-w/2+9,h/2-fh),(-w/2-2,h/2-fh*.72)],5,2)+c,th+4.6,2.2,rings=5,dome=2.5))
    for k in range(tab): 
        x=(k-(tab-1)/2)*w*.55; Q['tab'].append(pillow(mp,rr(22,h*.44,3)+c+[x,h*.13],th+6.6,.9,rings=4,dome=2.2))
# три одинаковых закрытых подсумка, сверху планшетка для карты и мелочей
for i,x in enumerate((-90,0,90)): pouch(F1,(x,-66),82,122,30,46,seed=i+1)
pouch(F1,(0,73),148,66,13,0,tab=0,seed=5); 
u=np.linspace(-66,66,22); P,N=F1(np.c_[u,np.full(22,97.)]); P=P+N*14.6; Q['buckle'].append(band(P,N,4,1.3,bot=-3,re=.6)); Q['patch'].append(pillow(F1,rr(118,34,3)+[0,68],17.6,.9,rings=4))
# спина: плоский рюкзачок-питьевая система, рация слева, ручка
pk=lambda uv:.8*noise(np.c_[uv,uv[:,:1]*0],45,83)
Q['pack'].append(pillow(B1,poly([(-62,-112),(118,-112),(122,-60),(120,60),(104,104),(60,118),(-4,118),(-48,104),(-64,60),(-66,-60)],8,4),46,14,bump=pk,rings=10,dome=5,deep=8)); PB=On(B1,lambda uv:46.6+5*(1-np.clip(np.linalg.norm(uv-[27,2],axis=1)/140,0,1)**2))
for v0 in(-84,-46,-8,30): row_(PB,v0,-50,108,c='web')
u=np.linspace(-44,100,24); P,N=PB(np.c_[u,np.full(24,72.)]); Q['buckle'].append(band(P,N,4,1.6,bot=-4,re=.7)); Q['patch'].append(pillow(PB,rr(92,34,3)+[28,54],2.2,.9,rings=4))
pouch(B1,(-102,-50),58,120,34,0,tab=0,seed=7); Q['radio'].append(pillow(B1,rr(50,128,7)+[-102,-32],30,5,dome=1)); P,N=B1(np.array([[-102.,34.]])); a0=P[0]+N[0]*15
for (du,dn,r0,h0) in((-13,0,6.5,16),(9,0,5.5,11)): q_=a0+[-du*-1.,0,0]; q_=a0+np.array([-du,0,0]); Q['radio'].append(tube(np.array([q_+[0,0,-8],q_+[0,0,h0*.5],q_+[0,0,h0]]),r0,16))
ant=a0+[13,0,0]; zz=np.linspace(0,1,22); AN=ant+np.c_[zz**2*16,zz**2*26,14+zz*235]; Q['radio'].append(tube(AN,np.interp(zz,[0,.12,.13,1],[5.2,4.6,3.1,2.3]),14))
Q['strap'].append((lambda x,y:band(x,y,24,3.2,bot=-2.2,re=1.4))(*(lambda t_:(np.c_[-46*np.cos(t_)*1.,np.zeros(20),np.zeros(20)]+B1(np.array([[0.,134.]]))[0]+np.c_[np.zeros(20),np.sin(t_)*20+2,np.sin(t_)*24-6],np.c_[np.zeros(20),np.sin(t_)*.7+.3,np.sin(t_)*.7+.2]))(np.linspace(0,np.pi,20))))   # ручка на спине
# плечевые лямки по поверхности кителя
SJ=Surf(JV,JT)
for s_ in(1,-1):
    yy=np.linspace(-80,66,17); h=JM.ray.intersects_location(np.c_[np.full(17,s_*104.),yy,np.full(17,1800.)],np.tile([0,0,-1.],(17,1)),multiple_hits=False); top=h[0][np.argsort(h[1])]; top=top[top[:,2]>1455]
    pf=F1(np.array([[s_*98.,56],[s_*99.,86],[s_*100.,112]]))[0]; pb=B1(np.array([[-s_*100.,118],[-s_*99.,90],[-s_*98.,60]]))[0]; Pp=np.vstack([pf,top+[0,0,5],pb]); Pp=resample(Pp,9,False,12); _,N=SJ.snap(Pp); c0=np.array([s_*70,-5,1330.]); N=(Pp-c0)*[0,1,1]; N/=np.linalg.norm(N,axis=1,keepdims=True); Q['strap'].append(band(Pp,N,56,8.5,bot=-9,re=3.4))
    mid=len(Pp)//2; rwp=Pp[4:-4]+N[4:-4]*8.6; Q['web'].append(band(rwp,N[4:-4],26,1.9,bot=-6,re=.8,wave=1.3*np.abs(np.sin(np.arange(len(rwp))*9/38*np.pi))))
    k=5; Q['buckle'].append(band(Pp[k:k+4]+N[k:k+4]*10,N[k:k+4],38,4.5,bot=-3,re=1.8))
# боковины
def ringpath(M,z,a0,a1,n,r0=240,off=0.,cy_=-20.,cx_=0.):
    a=np.linspace(a0,a1,n); d_=np.c_[np.cos(a),np.sin(a),0*a]; h=M.ray.intersects_location(np.array([cx_,cy_,z])+d_*r0,-d_,multiple_hits=False); P=np.full((n,3),np.nan); P[h[1]]=h[0]; ok=~np.isnan(P[:,0]); r=np.interp(a,a[ok],np.linalg.norm(P[ok]-[cx_,cy_,z],axis=1)); return a,r,d_
def sideband(z,w,th,off,k,a=(-66,66)):
    for s_ in(1,-1):
        rs=[ringpath(JM,z+dz,np.radians(a[0]),np.radians(a[1]),46) for dz in(-w/2.6,0,w/2.6)] if s_>0 else [ringpath(JM,z+dz,np.radians(180+a[0]),np.radians(180+a[1]),46) for dz in(-w/2.6,0,w/2.6)]
        r=np.max([q[1] for q in rs],0); r=gaussian_filter1d(r,2.5,mode='nearest'); d_=rs[1][2]; P=np.array([0,-20,z])+d_*(r+off)[:,None]; yield P,d_
for P,d_ in sideband(1250,132,8,5,0): Q['vest'].append(band(P,d_,132,8,bot=-9,re=3.2)); SB=P
for z in(1208,1250,1292):
    for P,d_ in sideband(1250,132,8,5,0): P=P[4:-4]+[0,0,z-1250]; Q['web'].append(band(P+d_[4:-4]*8.1,d_[4:-4],23,1.8,bot=-6,re=.8,wave=1.3*np.abs(np.sin(np.arange(len(P))*7/38*np.pi))))
VS=join(Q['vest']); RM=Base([VS],(-190,-14,1246),(1,0,0),(0,1,0),(0,0,1),75,80,step=8,sig=2,close=5); pouch(RM,(0,0),104,112,36,42,tab=2,seed=9)
LMp=Base([VS],(190,-14,1246),(-1,0,0),(0,-1,0),(0,0,1),75,80,step=8,sig=2,close=5); pouch(LMp,(0,4),84,96,30,36,tab=1,seed=11)
if __name__=='__main__':
    G=lambda k,n,c,**a:P_(k,n,*join(Q[k.split('_')[-1]]),c,**a)
    G('vest','Бронежилет, чехол',VC,**COR); G('vest_web','Стропы бронежилета',VW,mat='Nylon webbing fabric',dens=900,made='sew'); G('vest_pouch','Подсумки закрытые',PC,**COR); G('vest_flap','Клапаны подсумков',PF,**COR); G('vest_tab','Язычки клапанов',VW,mat='Nylon webbing fabric',dens=900,made='sew'); G('vest_strap','Лямки бронежилета',(94,82,59),**COR); G('vest_buckle','Молнии и пряжки',BLK,**PLA); G('vest_radio','Рация',(46,48,44),**PLA); G('vest_pack','Питьевая система',PC,**COR); G('vest_patch','Липучки без знаков',(74,68,50),mat='Matte felt',dens=400,made='sew')
    pickle.dump(PARTS,open('p_vest.pkl','wb')); A=[(JV,JT,rgb(hexc(BASE)),.05,None),(PV,PT_,rgb(hexc(BASE)),.05,None)]; B_=A+scene(); row([shot(B_,a_k,6,(0,0,1300),620,620,640) for a_k in(0,40,95,180)]).save('v1.png'); print(sum(len(p['T']) for p in PARTS.values()))
