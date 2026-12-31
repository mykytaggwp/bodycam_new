from gear import *
KN={s:J[f'lowerleg01.{s}'] for s in 'LR'}; TB=np.load('torso_body.npz'); B,Zb=TB['B'],TB['Z']; HEMJ=158.
leg=T[(V[T][:,:,2].max(1)<930)&(V[T][:,:,0].min(1)>-5)]; ez=np.array([0,0,1.]); Zc=np.array([870,800,700,620,565,500,400,300,240,200,170,145,130]); C=[]
for z in Zc:
    P=cut(V,leg,np.array([0,0,z*1.]),ez); P=P[P[:,1]>-90] if z<175 else P; lo,hi=P.min(0),P.max(0); h=ConvexHull(P[:,:2]); C.append([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(hi[0]-lo[0])/2,(hi[1]-lo[1])/2,h.area])
C=np.array(C); print('нога',dict(zip(Zc.tolist(),(C[:,4]/10).round(1))),C[-4:,:2].round())
want=np.interp(Zc,[130,158,172,195,230,300,400,500,565,620,700,800,870],[350,352,372,440,470,466,468,480,492,520,585,652,676])
a_,b_=[],[]
for c,w in zip(C,want): e=(w-c[4])/(2*np.pi); a_.append(c[2]+e); b_.append(c[3]+e)
a_=np.array(a_); b_=np.array(b_); lo=Zc<450; r=(a_[lo]+b_[lo])/2; a_[lo]=r*.97; b_[lo]=r*1.03
UB=pickle.load(open('p_boots.pkl','rb'))['boot_uppers']['V']; top=UB[(UB[:,2]>150)&(UB[:,0]>0)]; bc=(top.max(0)+top.min(0))/2; br=(top.max(0)-top.min(0))/2; print('верх ботинка центр',bc.round(),'полуоси',br.round())
for i,z_ in enumerate(Zc):
    if z_<=240: k=np.clip((240-z_)/60,0,1); C[i,0]=C[i,0]*(1-k)+bc[0]*k; C[i,1]=C[i,1]*(1-k)+bc[1]*k; a_[i]=max(a_[i],br[0]+5); b_[i]=max(b_[i],br[1]+5) if z_<200 else b_[i]
    if z_>=600:
        in_,ou=max(C[i,0]-a_[i],2.5),min(C[i,0]+a_[i],np.interp(z_,[620,700,870],[180,177,168])); C[i,0]=(in_+ou)/2; a_[i]=(ou-in_)/2; b_[i]=min(b_[i]+4,C[i,3]+17)
ip=lambda z,q:np.interp(z,Zc[::-1],np.asarray(q)[::-1]); np.savez('legs.npz',Zc=Zc,C=C,a=a_,b=b_)
if __name__=='__main__':
    st=5.; gx=np.arange(-250,251,st); gy=np.arange(-190,185,st); gz=np.arange(125,1121,st); X,Y,ZZ=np.meshgrid(gx,gy,gz,indexing='ij'); P=np.stack([X,Y,ZZ],-1).reshape(-1,3); D=np.full(len(P),80.)
    for sg in(1,-1):
        z=P[:,2]; zz=np.clip(z,130,900); cx=ip(zz,C[:,0])*sg; cyy=ip(zz,C[:,1]); A_,B_=ip(zz,a_),ip(zz,b_); q=np.hypot((P[:,0]-cx)/A_,(P[:,1]-cyy)/B_); dl=(q-1)*np.minimum(A_,B_); dl=dl+np.maximum(z-880,0)*.36; dl=np.maximum(dl,(z-960)*.7); D=dl if sg==1 else smin(D,dl,9)
    from scipy.ndimage import map_coordinates
    Rj=B+3.6; Rj=gaussian_filter1d(gaussian_filter1d(Rj,3,axis=1,mode='wrap'),1.2,axis=0); rho=np.hypot(P[:,0],P[:,1]-cy); th=np.arctan2(P[:,1]-cy,P[:,0]); r_=map_coordinates(np.c_[Rj,Rj[:,:1]],[np.clip((P[:,2]-Zb[0])/10,0,len(Zb)-1),((th+np.pi)/(2*np.pi)*144)%144],order=1); dp=(rho-r_)*.95; dp=np.maximum(dp,(868-P[:,2])*.50); D=smin(D,dp,34)
    F=gaussian_filter(D.reshape(X.shape),1.0); v,t,_,_=marching_cubes(F,0,spacing=(st,)*3); v+=[gx[0],gy[0],gz[0]]; t=t[:,::-1] if vol(v,t)<0 else t; c=comps(t,len(v)); v,t,_=clean(v,t[c[t[:,0]]==np.bincount(c[t[:,0]]).argmax()]); v=smooth(v,t,8); n=normals(v,t)
    x,y,z=v.T; av=np.abs(x); sg=np.sign(x); cxx=ip(np.clip(z,130,900),C[:,0]); lat=(av-cxx); fr=ss(20,-40,y); bk=1-fr; ang=np.arctan2(y,lat)
    f1=np.sin((z+15*np.cos(ang+sg*.9)+20*noise(v,50,51))/6.8)*ss(400,240,z)*ss(170,192,z)*(.55+.55*noise(v,55,52)+.3*fr)   # напуск над ботинком
    f0=np.sin(ang*13+3*noise(v,40,57))*ss(200,176,z)*.55   # сборка под резинкой
    f2=np.sin((z-.35*lat+12*noise(v,50,53))/7.4)*np.exp(-((z-552)/75)**2)*(.35+.9*bk)*(.7+.4*noise(v,70,54))
    ps=np.arctan2(z-900,av-20); rr_=np.hypot(z-900,av-20); f3=np.sin(ps*8+1.6*noise(v,60,55)+sg)*np.exp(-((rr_-80)/55)**2)*ss(.02,.4,ps)*ss(1.5,1.1,ps)*fr*ss(8,40,av)
    f4=np.sin((z*.55+lat*1.0*sg+26*noise(v,75,56))/8.6)*np.exp(-((z-720)/130)**2)*(.45+.55*noise(v,80,57)); f5=np.sin((z*.8+lat*.6+30*noise(v,80,59))/9)*np.exp(-((z-420)/70)**2)*(.5+.5*noise(v,70,60)); f6=noise(v,70,58)*1.5*ss(1040,980,z)+noise(v,26,61)*.8*ss(1040,980,z)
    disp=5.0*f1+2.2*f0+3.6*f2+2.6*f3+2.6*f4+2.4*f5+f6; v=v+n*disp[:,None]; v=smooth(v,t,3)
    fh=lambda V:HEMJ-V[:,2]; ft=lambda V:V[:,2]-1085.; v,t=clip(v,t,fh(v)); v,t=clip(v,t,ft(v)); full=(v.copy(),t.copy())
    for l in loops(t): print('край %.1f см z %.0f'%(np.linalg.norm(np.diff(v[np.r_[l,l[0]]],axis=0),axis=1).sum()/10,v[l][:,2].mean()),end=' | ')
    v,t=dec(v,t,13000); v,t=slim(v,t,2.4); fxj=lambda p:np.c_[p[:,:2],np.full(len(p),1085. if p[:,2].mean()>1050 else HEMJ)]; v=tidy(v,t,4,fxj); n=normals(v,t); O_=shell(v,t,1.8,seg=8,N=n); be=np.unique(bedges(t)); frz=np.arange(len(O_[0]))>=2*len(v); frz[be]=True; frz[be+len(v)]=True; Os=soften(*O_,lim=26,it=60,frozen=frz); v=Os[:len(v)].copy(); n=normals(v,t); P_('pants','Брюки',Os,O_[1],BASE,**FAB); np.savez('pants.npz',v=v,t=t,fv=full[0],ft=full[1])
    camo('pants','Брюки',v,t,n,skip=lambda V:V[:,2]>1040,seed=40)
    S=Surf(v,t); K=[]
    def ray_(P,d_): h=S.m.ray.intersects_location(P,np.tile(d_,(len(P),1)),multiple_hits=False); o_=np.argsort(h[1]); return h[0][o_]
    for s_ in(1,-1):
        zz=np.linspace(HEMJ+40,1042,80); yy=ip(np.clip(zz,130,900),C[:,1])+4
        for off in(0,-6): K.append(S.seam(ray_(np.c_[np.full(80,s_*265.),yy+off,zz],[-s_,0,0.]),2.0,.5,18))
        zz=np.linspace(HEMJ+40,730,60); yy=ip(zz,C[:,1])+4; K.append(S.seam(ray_(np.c_[np.zeros(60),yy,zz],[s_,0,0.]),2.4,.5,18))
        tt_=np.linspace(0,1,22); K.append(S.seam(ray_(np.c_[s_*(84+tt_*50),np.full(22,-300.),1040-74*tt_**1.3],[0,1.,0]),2.0,.5,9))   # косые карманы
        aa=np.linspace(-68,68,24); K.append(S.seam(ray_(np.c_[s_*122+aa,np.full(24,-300.),np.full(24,652.)],[0,1.,0]),2.0,.5,10)); K.append(S.seam(ray_(np.c_[s_*122+aa,np.full(24,-300.),np.full(24,452.)],[0,1.,0]),2.0,.5,10))   # усиление колена
    zz=np.linspace(1042,888,26); K.append(S.seam(ray_(np.c_[np.zeros(26),np.full(26,-300.),zz],[0,1.,0]),3.,.6,8)); K.append(S.seam(ray_(np.c_[np.zeros(26),np.full(26,300.),zz],[0,-1.,0]),3.,.6,8)); K.append(S.seam(ray_(np.c_[np.r_[np.full(16,32.),np.linspace(31,3,8)],np.full(24,-300.),np.r_[np.linspace(1042,940,16),np.linspace(934,918,8)]],[0,1.,0]),2.0,.5,8))
    P_('pants_seams','Брюки, швы',*join(K),(80,78,58),**FAB)
    # набедренные накладные карманы: мех, клапан, пуговицы-липучки
    PT=[];PF=[];TB_=[]
    for s_ in(1,-1):
        d_=np.array([-s_,.12,-.03]); u=np.cross(d_,[0,0,1.])*1.; u/=np.linalg.norm(u); mp=Base([(v,t)],(s_*150,-4,752),d_,u,(0,0,1.),105,130,step=8,sig=2.2,close=5,far=170)
        bp=lambda uv:1.8*np.sin(uv[:,1]/9+1.5*np.sin(uv[:,0]/40))*np.exp(-((uv[:,1]+20)/60)**2)+1.6*noise(np.c_[uv,uv[:,:1]*0],34,71)
        PT.append(pillow(mp,rr(160,184,13)+[0,-6],17,6,bump=bp,rings=9,dome=3)); PF.append(pillow(mp,poly([(-84,96),(84,96),(84,48),(70,36),(-70,36),(-84,48)],7,3),22.5,2.6,rings=6)); 
        for q in(-46,46): TB_.append(pillow(mp,rr(24,34,4)+[q,40],24.6,1.0,rings=3))
    P_('cargo','Карманы на бёдрах',*join(PT),(96,94,70),**FAB); P_('cargo_flaps','Клапаны на бёдрах',*join(PF),(88,86,64),**FAB); P_('cargo_tabs','Язычки клапанов',*join(TB_),(74,72,52),**FAB)
    pickle.dump(PARTS,open('p_pants.pkl','wb')); B_=scene(); row([shot(B_,a_k,0,(0,0,610),1040,560,820) for a_k in(0,45,90,180)]).save('j1.png'); print(sum(len(p['T']) for p in PARTS.values()))
