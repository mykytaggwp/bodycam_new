from gear import *
from scipy.ndimage import map_coordinates
TB=np.load('torso_body.npz'); B,Z=TB['B'],TB['Z']; g=np.array([per(r) for r in B]); S0=J['upperarm01.L']; E0=J['lowerarm01.L']; W0=J['wrist.L']
# ось руки: центры и радиусы сечений
def axis():
    armT=T[(wa[T]>.35).all(1)&(V[T][:,:,0]>0).all(1)]; L1=np.linalg.norm(E0-S0); L2=np.linalg.norm(W0-E0); st=[];ce=[];ra=[]
    for s in np.arange(70,L1+L2+20,22):
        if s<L1: p=S0+(E0-S0)*s/L1; d_=(E0-S0)/L1
        else: p=E0+(W0-E0)*(s-L1)/L2; d_=(W0-E0)/L2
        k=np.clip((s-L1+60)/120,0,1); d_=(E0-S0)/L1*(1-k)+(W0-E0)/L2*k; d_/=np.linalg.norm(d_); C=cut(V,armT,p,d_); C=C[np.linalg.norm(C-p,axis=1)<85]; 
        if len(C)<12: continue
        u=np.cross(d_,[0,1,.01]); u/=np.linalg.norm(u); w=np.cross(d_,u); Q=np.c_[(C-p)@u,(C-p)@w]; h=ConvexHull(Q); m=Q[h.vertices]; c_=(m.max(0)+m.min(0))/2; st.append(s); ce.append(p+u*c_[0]+w*c_[1]); ra.append(h.area/(2*np.pi))
    ce=np.array(ce); ra=np.array(ra); st=np.array(st); ce=np.vstack([S0+[-18,0,-6],S0+(E0-S0)*.13,ce]); ra=np.r_[62,60,ra]; st=np.r_[-20,34,st]; ce=gaussian_filter1d(ce,1.0,axis=0,mode='nearest'); ra=gaussian_filter1d(ra,1.,mode='nearest'); return st,ce,ra,L1,L2
ST,CE,RA,L1,L2=axis(); SEND=L1+L2-8
if __name__=='__main__':
    print('рука',L1.round(),L2.round(),np.c_[ST,RA].round(0).tolist()[::4]); 
    ease=np.interp(ST,[0,120,L1-40,L1,L1+60,SEND-70,SEND-40,SEND],[8,9.5,10,10,11.5,12.5,8,7.5])
    want=np.interp(Z,[1000,1062,1088,1106,1125,1150,1210,1300,1390,1450],[890,903,915,975,1030,1065,1085,1118,1150,1158]); R=B.copy()
    for i in range(len(Z)):
        if Z[i]<=1455: R[i]+=(want[i]-g[i])/(2*np.pi)
    R=gaussian_filter1d(gaussian_filter1d(R,4,axis=1,mode='wrap'),1.0,axis=0); np.savez('jr.npz',R=R)
    st=5.; gx=np.arange(-5,560,st); gy=np.arange(-225,180,st); gz=np.arange(1040,1626,st); X,Y,ZZ=np.meshgrid(gx,gy,gz,indexing='ij'); P=np.stack([X,Y,ZZ],-1).reshape(-1,3)
    rho=np.hypot(P[:,0],P[:,1]-cy); th=np.arctan2(P[:,1]-cy,P[:,0]); r=map_coordinates(np.c_[R,R[:,:1]],[np.clip((P[:,2]-Z[0])/10,0,len(Z)-1),((th+np.pi)/(2*np.pi)*144)%144],order=1); dt=np.maximum((rho-r)*.95,(P[:,2]-1452)*.8)
    up=T[(V[T][:,:,2].min(1)>1330)&(V[T][:,:,2].max(1)<1660)&(wa[T]<.9).all(1)]; uv,ut=weldc(V,up,3); un=normals(uv,ut); m=(P[:,2]>1330)&(P[:,0]<260); db=np.full(len(P),60.); q=P[m]; dd,i=cKDTree(uv).query(q); sgn=((q-uv[i])*un[i]).sum(1); d_=np.where(sgn<0,-dd,dd); be=np.zeros(len(uv),bool); be[np.unique(bedges(ut))]=True; be=np.minimum(1,adj(ut,len(uv))@be.astype(float))>0; d_=np.where(be[i],60.,d_); db[m]=d_-8; db=np.maximum(db,(1375-P[:,2])*.6)
    D=smin(dt,db,26); far=P[:,0]>95; q=P[far]; best=np.full(len(q),1e9)
    for k in range(len(CE)-1):
        a_,b_=CE[k],CE[k+1]; e=b_-a_; l=e@e; tt=(q-a_)@e/l; tt=np.clip(tt,0,1.6 if k==len(CE)-2 else 1); dl=np.linalg.norm(q-a_-np.outer(tt,e),axis=1)-(RA[k]+ease[k]+(RA[k+1]+ease[k+1]-RA[k]-ease[k])*np.clip(tt,0,1)); best=np.minimum(best,dl)
    Df=np.full(len(P),90.); Df[far]=best; D=smin(D,Df,17)
    F=gaussian_filter(D.reshape(X.shape),1.0); F=np.concatenate([F[::-1][:-3],F[1:]],0) if False else F
    # зеркально: считаем половину и отражаем
    k0=np.argmin(np.abs(gx)); F=np.concatenate([F[k0+1:][::-1],F[k0:]],0); gx0=-gx[-1]
    v,t,_,_=marching_cubes(F,0,spacing=(st,)*3); v+=[gx0,gy[0],gz[0]]; t=t[:,::-1] if vol(v,t)<0 else t; c=comps(t,len(v)); v,t,_=clean(v,t[c[t[:,0]]==np.bincount(c[t[:,0]]).argmax()]); v=smooth(v,t,8); n=normals(v,t); print('ткань',len(t))
    # координата вдоль рукава
    def armco(V):
        vm=np.c_[np.abs(V[:,0]),V[:,1:]]; dd,i=cKDTree(np.vstack([CE[k]+(CE[k+1]-CE[k])*f for k in range(len(CE)-1) for f in np.linspace(0,1,8,endpoint=False)])).query(vm); s_=np.interp(i/8,np.arange(len(ST)),ST); k=np.minimum(i//8,len(CE)-2); e=CE[k+1]-CE[k]; e/=np.linalg.norm(e,axis=1,keepdims=True); base=np.array([CE[a]+(CE[a+1]-CE[a])*f for a in range(len(CE)-1) for f in np.linspace(0,1,8,endpoint=False)])[i]; s_=s_+((vm-base)*e).sum(1); return s_,vm-base,dd
    sa,ra_,da=armco(v); sg=np.sign(v[:,0]); av=np.abs(v[:,0]); onarm=ss(40,95,sa)*ss(140,185,av)
    inner=ss(-.3,.7,(ra_@np.array([-.55,-.55,-.62]))/(da+1e-6))   # сгиб локтя
    f1=np.sin((sa+14*noise(v,48,41)+.45*ra_[:,1])/6.8)*onarm*np.exp(-((sa-L1)/62)**2)*(.45+.95*inner)
    f2=np.sin((sa+12*noise(v,42,42)+.5*ra_[:,2]*sg)/6.2)*onarm*np.exp(-((sa-(SEND-78))/40)**2)*(.6+.5*noise(v,40,43))
    f3=np.sin((sa*.75+.9*ra_[:,1]+22*noise(v,70,44))/8.2)*onarm*np.exp(-((sa-150)/80)**2)*(.5+.5*noise(v,60,45))
    pit=np.array([150,-10,1405.]); dz=v[:,2]-pit[2]; ux=pit[0]-av; rp=np.hypot(ux,dz); psi=np.arctan2(-dz,ux+1e-6); f4=np.sin(psi*8.5+2.2*noise(v,85,31)+sg*.8+(v[:,1]>0)*1.7)*np.exp(-((rp-95)/75)**2)*ss(-.35,.25,psi)*(1-onarm)*ss(6,62,av)
    f5=np.sin((v[:,2]*.35+av*np.where(np.abs(v[:,1])>90,1,.4)+30*noise(v,60,46)+sg*7)/7.4)*np.exp(-((v[:,2]-1128)/34)**2)*(.6+.4*noise(v,70,47)); f6=np.sin((v[:,2]+22*noise(v,70,34)+av*.3)/8.3)*ss(1390,1330,v[:,2])*ss(1130,1170,v[:,2])*(.5+.5*noise(v,90,35))*(1-onarm)
    disp=5.6*f1+3.9*f2+3.2*f3+3.0*f4+3.0*f5+2.2*f6+noise(v,60,38)*1.5+noise(v,28,48)*.7; disp*=ss(SEND+4,SEND-46,sa)*onarm+(1-onarm); v=v+n*disp[:,None]; v=smooth(v,t,3)
    ta_=np.radians(13); eu=np.array([0,-np.sin(ta_),np.cos(ta_)]); ev_=np.array([0,np.cos(ta_),np.sin(ta_)]); NC=np.array([0,-26.,1535]); RN=(94.,92.,106.)
    def fn_(V,k=0): q=V-NC; yy=q@ev_; rr_=np.sqrt((V[:,0]/RN[0])**2+(yy/np.where(yy<0,RN[1],RN[2]))**2); f1_=(1-rr_)*94; f2_=(V[:,2]-(1512+(V[:,1]+92)*.36))*1.05; return np.where(V[:,2]>1430,smin(f1_,f2_,30)-k,-90.)
    aw=(W0-E0)/np.linalg.norm(W0-E0); pw=E0+aw*(SEND-L1)
    fw=lambda V:np.where(np.abs(V[:,0])>400,(np.c_[np.abs(V[:,0]),V[:,1:]]-pw)@aw,-50.); fh=lambda V:1066-V[:,2]
    v,t=clip(v,t,fw(v)); v,t=clip(v,t,fh(v)); v,t=clip(v,t,fn_(v,1.5)); c=comps(t,len(v)); v,t,_=clean(v,t[c[t[:,0]]==np.bincount(c[t[:,0]]).argmax()])
    for l in loops(t): print('край %.1f'%(np.linalg.norm(np.diff(v[np.r_[l,l[0]]],axis=0),axis=1).sum()/10),v[l].mean(0).round().tolist(),end=' | ')
    v,t=dec(v,t,13000); v,t=slim(v,t,2.2)
    def fx(p):
        m=p.mean(0)
        if m[2]<1075 and abs(m[0])<100: p=p.copy(); p[:,2]=1066
        elif abs(m[0])>400: a_=aw*[np.sign(m[0]),1,1]; p=p+np.outer((pw*[np.sign(m[0]),1,1]-p)@a_,a_)
        return p
    v=tidy(v,t,6,fx); n=normals(v,t); O_=shell(v,t,1.6,seg=8,N=n); frz=np.arange(len(O_[0]))>=2*len(v); be=np.unique(bedges(t)); frz[be]=True; frz[be+len(v)]=True; Os=soften(*O_,lim=26,it=60,frozen=frz); v=Os[:len(v)].copy(); n=normals(v,t); P_('jacket','Китель',Os,O_[1],BASE,**FAB); np.savez('jacket.npz',v=v,t=t)
    under=lambda V:(np.abs(V[:,0])<128)&(V[:,2]>1190)&(V[:,2]<1425)
    camo('jacket','Китель',v,t,n,skip=under)
    # швы: манжета, плечо, рукав; нашивки-липучки без знаков; карман на рукаве
    S1=Surf(v,t); K=[]; sa,ra_,da=armco(v)
    for off in(-34,-30): 
        for P,cl in contour(v,t,np.where(np.abs(v[:,0])>380,sa-(SEND+off),-50.),np.abs(v[:,0])>380): 
            if len(P)>12: K.append(S1.seam(P,1.9,.45,12,cl))
    for P,cl in contour(v,t,np.abs(v[:,0])-178-(v[:,2]-1468)*.12,(v[:,2]>1386)&(np.abs(v[:,0])>130)):
        if len(P)>12: K.append(S1.seam(P,2.4,.5,14,cl))
    P_('jacket_seams','Китель, швы',*join(K),(80,78,58),**FAB)
    PT=[];PF=[];VL=[]
    for sg in(1,-1):
        a_=(E0-S0)*[sg,1,1]/L1; out=np.cross(a_,[0,1,0])*sg; out/=np.linalg.norm(out); out=out if out[2]>0 else -out; out=out*.80+np.array([0,-.15,0])+np.array([sg*.35,0,0]); out-=a_*(out@a_); out/=np.linalg.norm(out); u=np.cross(out,a_); u/=np.linalg.norm(u); c0=S0*[sg,1,1]+a_*128
        mp=Base([(v,t)],c0,-out,u,-a_,75,105,step=7,sig=1.6,close=3,far=150); PT.append(pillow(mp,rr(102,128,9),4.2,2.2)); PF.append(pillow(mp,rr(108,34,6)+[0,54],6.6,2.0)); VL.append(pillow(mp,rr(74,62,4)+[0,-12],5.9,.9,rings=4))
    P_('sleeve_pockets','Карманы на рукавах',*join(PT),(94,92,69),**FAB); P_('sleeve_flaps','Клапаны карманов',*join(PF),(88,86,64),**FAB); P_('velcro','Липучки под нашивки',*join(VL),(70,70,52),mat='Matte felt',dens=400,made='sew')
    pickle.dump(PARTS,open('p_jacket.pkl','wb')); B_=scene(); row([shot(B_,a_k,0,(0,0,1330),900,760,620) for a_k in(0,45,180)]).save('j1.png'); print(sum(len(p['T']) for p in PARTS.values()))
