from gear import *
from jacket import S0,E0,W0,L1,L2,SEND
import trimesh.proximity
p=np.load('pants.npz'); PV,PT_=p['v'],p['t']; PM=trimesh.Trimesh(p['fv'],p['ft'],process=False); lg=np.load('legs.npz'); j=np.load('jacket.npz'); JV,JT=j['v'],j['t']
BLK=(38,39,37); VW=(86,75,54); PC=(110,96,70); PF=(101,88,63); Q={}
add=lambda k,m:Q.setdefault(k,[]).append(m)
# --- ремень
def ring(M,z,n,r0=300,c=(0,-20)):
    a=np.linspace(-np.pi,np.pi,n,endpoint=False); d_=np.c_[np.cos(a),np.sin(a),0*a]; h=M.ray.intersects_location(np.array([c[0],c[1],z])+d_*r0,-d_,multiple_hits=False); r=np.full(n,np.nan); r[h[1]]=np.linalg.norm(h[0]-[c[0],c[1],z],axis=1); ok=~np.isnan(r); r=np.interp(a,a[ok],r[ok]); return a,r,d_
a,_,d_=ring(PM,1062,132); r=np.max([ring(PM,z,132)[1] for z in(1042,1062,1080)],0); r=gaussian_filter1d(r,2.5,mode='wrap'); BP=np.array([0,-20,1062.])+d_*(r+2)[:,None]
add('belt',band(BP,d_,52,5.5,bot=-6,re=2.2,closed=True)); add('belt_web',band(BP+d_*5.6,d_,40,2.2,bot=-6,re=.9,closed=True,wave=1.1*np.abs(np.sin(np.arange(132)*7/38*np.pi))))
BM_=[Q['belt'][0]]; 
FB=Base(BM_,(0,-160,1062),(0,1,0),(1,0,0),(0,0,1),60,30,step=6,sig=1.5,close=3); add('hard',pillow(FB,rr(62,44,7),13,2.6,rings=4)); add('hard',pillow(FB,rr(30,30,4),16,1.6,rings=3))
bump=lambda c,s:(lambda uv:1.2*noise(np.c_[uv,uv[:,:1]*0+s*50],26,82))
def hang(c,d,u,w,h,th,fh,seed,tabs=1,dz=-28):
    M=Base([Q['belt'][0],(PV,PT_)],c,d,u,(0,0,1),w/2+16,h/2+16,step=8,sig=2.,close=7); O=rr(w,h,10); add('pouch',pillow(M,O,th,6.5,bump=bump(0,seed),rings=7,dome=3)); add('flap',pillow(M,poly([(-w/2-2,h/2+3),(w/2+2,h/2+3),(w/2+2,h/2-fh*.72),(w/2-9,h/2-fh),(-w/2+9,h/2-fh),(-w/2-2,h/2-fh*.72)],5,2),th+5,2.2,rings=5,dome=3))
    for k in range(tabs): add('tab',pillow(M,rr(22,h*.42,3)+[(k-(tabs-1)/2)*w*.5,h*.12],th+7.2,.9,rings=4,dome=2.4))
hang((150,60,1034),(-.86,-.5,0),(.5,-.86,0),104,118,44,42,3,2); hang((-150,58,1036),(.86,-.52,0),(-.52,-.86,0),112,112,38,40,4,2); hang((-165,-52,1040),(.9,.42,0),(.42,-.9,0),62,96,28,34,5,1); hang((165,-52,1040),(-.9,.42,0),(.42,.9,0),62,96,28,34,6,1)
# --- наколенники
ip=lambda z,q:np.interp(z,lg['Zc'][::-1],lg[q][::-1] if q!='C' else 0)
Cx=lambda z:np.interp(z,lg['Zc'][::-1],lg['C'][::-1,0]); Cy=lambda z:np.interp(z,lg['Zc'][::-1],lg['C'][::-1,1])
PL=trimesh.Trimesh(PV[:],PT_[(PV[PT_][:,:,0]>-2).all(1)],process=False)
KBs=[]; 
KO=poly([(-60,-92),(60,-92),(74,-60),(76,40),(66,84),(40,98),(-40,98),(-66,84),(-76,40),(-74,-60)],8,3); KC=poly([(-42,-74),(42,-74),(56,-44),(58,28),(46,66),(22,80),(-22,80),(-46,66),(-58,28),(-56,-44)],7,3)
cx=float(Cx(552)); KM=Base([(PV,PT_)],(cx,-70,552),(0,1,0),(1,0,0),(0,0,1),96,112,step=8,sig=2.4,close=9); mirx=lambda m:(m[0]*[-1,1,1],m[1][:,::-1])
rib=lambda uv:-2.2*np.exp(-((np.abs(uv[:,1]-2)-26)/3.2)**2)*ss(50,40,np.abs(uv[:,0]))
kp=pillow(KM,KO,13,5.5,bump=bump(0,8),rings=9,dome=5); kc=pillow(KM,KC,21,4.5,bump=rib,rings=26,dome=6)
for m in(kp,mirx(kp)): add('knee',m)
for m in(kc,mirx(kc)): add('kneecap',m)
for z in(610,498):
    a,r,d_=ring(PL,z,48,r0=200,c=(float(Cx(z)),float(Cy(z)))); r=gaussian_filter1d(r,2.,mode='wrap'); P=np.array([float(Cx(z)),float(Cy(z)),z])+d_*(r+.8)[:,None]; m=band(P,d_,27,2.6,bot=-6,re=1.1,closed=True); add('kstrap',m); add('kstrap',mirx(m)); 
    i=int(48*.98)%48; k=np.arange(i-2,i+2)%48; b_=band(P[k]+d_[k]*2.4,d_[k],34,5,bot=-3,re=1.6); add('hard',b_); add('hard',mirx(b_))
# --- перчатки поверх готовых кистей
ar=pickle.load(open('p_arms.pkl','rb'))['arms']; av,at=ar['V'],ar['T']; m=av[:,0]>0; at=at[m[at].all(1)]; av,at,_=clean(av,at); aw=(W0-E0)/np.linalg.norm(W0-E0); pw=E0+aw*(SEND-L1); gv,gt=clip(av,at,-(((av-pw)@aw)+30)); c=comps(gt,len(gv)); gv,gt,_=clean(gv,gt[c[gt[:,0]]==np.bincount(c[gt[:,0]]).argmax()]); gn=normals(gv,gt); th=1.7+.5*noise(gv,13,84); gv=gv+gn*th[:,None]; gv=smooth(gv,gt,3); 
gv,gt=dec(gv,gt,9000); gv=soften(gv,gt,lim=26,it=60,frozen=np.isin(np.arange(len(gv)),np.unique(bedges(gt)))); G1=(gv,gt)
w=W0; ax_=J['finger3-1.L']-w; ax_/=np.linalg.norm(ax_); si=J['finger2-1.L']-J['finger5-1.L']; si/=np.linalg.norm(si); d3=J['finger3-3.L']-J['finger3-2.L']; dors=np.cross(ax_,si); dors*=-np.sign(dors@(d3-ax_*(d3@ax_))); dors/=np.linalg.norm(dors); si=np.cross(dors,ax_); si=si if si@(J['finger2-1.L']-J['finger5-1.L'])>0 else -si
mc=(J['finger2-1.L']+J['finger5-1.L']+J['finger3-1.L']+J['finger4-1.L'])/4; HB=Base([(gv,gt)],mc+dors*20-ax_*4,-dors,si,ax_,48,60,step=4,sig=1.6,close=3,far=60); 
kn=lambda uv:2.1*np.cos((uv[:,0]+1)/20*2*np.pi)*np.exp(-((uv[:,1]-2)/14)**2)
g2=[pillow(HB,poly([(-37,-14),(36,-12),(38,4),(30,13),(8,17),(-14,14),(-35,4)],4,2),5.2,2.2,bump=kn,rings=9,dome=1.5,deep=6)]; g2.append(pillow(HB,rr(52,26,6)+[0,-33],2.6,1.1,rings=5,deep=6))
for f in(2,3,4,5):
    a0_,b0_=J[f'finger{f}-1.L'],J[f'finger{f}-2.L']; e=(b0_-a0_)/np.linalg.norm(b0_-a0_); nd=dors-e*(dors@e); nd/=np.linalg.norm(nd); FBm=Base([(gv,gt)],(a0_+b0_)/2+nd*8+e*3,-nd,np.cross(nd,e),e,9,16,step=2.5,sig=1.2,close=0,far=40); g2.append(pillow(FBm,rr(11,20,4),2.8,1.3,rings=4,deep=5))
s_=SEND-L1+14; a,r_,_=0,0,0
def wrist(q,w_,th_,up):   # полоса вокруг запястья
    c0=E0+aw*q; C_=cut(gv,gt,c0,aw); C_=C_[np.linalg.norm(C_-c0,axis=1)<60]; u=np.cross(aw,[0,1,0]); u/=np.linalg.norm(u); v_=np.cross(aw,u); cc=C_.mean(0); an=np.arctan2((C_-cc)@v_,(C_-cc)@u); rr_=np.linalg.norm(C_-cc,axis=1); A_=np.linspace(-np.pi,np.pi,48,endpoint=False); o_=np.argsort(an); r1=np.interp(A_,an[o_],rr_[o_],period=2*np.pi); r1=gaussian_filter1d(r1,2,mode='wrap'); d1=np.outer(np.cos(A_),u)+np.outer(np.sin(A_),v_); return band(cc+d1*(r1+up)[:,None],d1,w_,th_,bot=-4,re=1.,closed=True)
WR=wrist(s_,24,2.4,.4)
for m in(G1,): add('gloves',m); add('gloves',mirx(m))
for m in g2: add('gpad',m); add('gpad',mirx(m))
add('gpad',WR); add('gpad',mirx(WR))
if __name__=='__main__':
    G=lambda k,q,n,c,**a:P_(k,n,*join(Q[q]),c,**a); NY=dict(mat='Nylon webbing fabric',dens=900,made='sew')
    G('belt','belt','Ремень, основа',(80,70,50),**COR); G('belt_web','belt_web','Ремень, стропа',VW,**NY); G('hard','hard','Пряжки',BLK,**PLA); G('belt_pouch','pouch','Поясные сумки',PC,**COR); G('belt_flap','flap','Клапаны сумок',PF,**COR); G('belt_tab','tab','Язычки сумок',VW,**NY)
    G('knee_pad','knee','Наколенники, основа',(84,80,58),**COR); G('knee_cap','kneecap','Наколенники, накладка',(62,62,50),mat='Matte rubber',dens=1150); G('knee_strap','kstrap','Наколенники, ремешки',(74,70,50),**NY); G('gloves','gloves','Перчатки',(92,80,58),mat='Suede leather',dens=700,made='sew'); G('glove_pads','gpad','Перчатки, накладки',(48,48,42),mat='Matte rubber',dens=1100)
    pickle.dump(PARTS,open('p_gear2.pkl','wb')); H=pickle.load(open('p_vest.pkl','rb')); A=[(JV,JT,rgb(hexc(BASE)),.05,None),(PV,PT_,rgb(hexc(BASE)),.05,None)]+[(q['V'],q['T'],rgb(q['color']),q['gloss'],None) for q in H.values()]; B_=A+scene()
    row([shot(B_,0,0,(0,0,1200),760,620,640),shot(B_,40,8,(0,0,1200),760,620,640),shot(B_,180,0,(0,0,1200),760,620,640),shot(B_,20,8,(0,0,560),460,560,640),shot(B_,60,0,(560,-80,1000),260,560,640)]).save('g1.png'); print(sum(len(q_['T']) for q_ in PARTS.values()))
