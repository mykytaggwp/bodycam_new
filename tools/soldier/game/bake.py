import pickle,ctypes,time,sys
from low import *
from gear import noise,C1,C2,C3,BASE,ss
from scipy.ndimage import distance_transform_edt as edt,gaussian_filter,zoom
from PIL import Image
C=ctypes.CDLL('./ras.so'); fp=lambda a:a.ctypes.data_as(ctypes.c_void_p); L=pickle.load(open('low.pkl','rb')); t0=time.time()
g_=A['gloves']; A['gloves']=dict(g_,T=g_['T'][:,::-1])
unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
ROUGH={'boot_uppers':.56,'boot_tongues':.60,'boot_soles':.85,'boot_laces':.85,'boot_eyelets':.42,'boot_stitch':.8,'goggle_lens':.12,'goggle_frame':.72,'helmet_parts':.55,'headset':.60,'headset_seal':.78,'mic':.95,'hard':.50,'vest_buckle':.50,'vest_radio':.55,'knee_cap':.72,'glove_pads':.70,'gloves':.86,'helmet_trim':.75,'helmet_liner':.95}
class Sc:   # дальность луча в единицах сцены
    def __init__(s,w): s.w=w
    def run(s,o,d,far,**k):
        q=s.w.scene.run(((o-s.w.origin)*s.w.scale).astype(np.float32),d.astype(np.float32),(far*s.w.scale).astype(np.float32),**k); return q
class Hi:   # подробные части одной группы в одном дереве лучей
    def __init__(s,ks):
        s.ks=ks; V=[];T=[];N=[];I=[];o=0
        for i,k in enumerate(ks): v,t=A[k]['V'],A[k]['T']; V.append(v); T.append(t+o); N.append(normals(v,t)); I.append(np.full(len(t),i)); o+=len(v)
        s.V=np.vstack(V).astype(np.float32); s.T=np.vstack(T); s.N=np.vstack(N); s.I=np.concatenate(I); s.r=ray_pyembree.RayMeshIntersector(trimesh.Trimesh(s.V,s.T,process=False)); s.sc=Sc(s.r._scene)
    def cast(s,o,d,far):
        q=s.sc.run(o.astype(np.float32),d.astype(np.float32),np.full(len(o),far,np.float32),query='INTERSECT',output=1); p=q['primID'].astype(int); ok=p>=0; return p,q['u'],q['v'],q['tfar'],ok
def occ(sc,P,N,n,far,seed=0):
    rs=np.random.RandomState(seed); s=np.zeros(len(P))
    for i in range(n): d=rs.normal(size=P.shape); d=unit(unit(d)+N*1.0); s+=sc.run((P+N*1.0).astype(np.float32),d.astype(np.float32),np.full(len(P),far,np.float32),query='OCCLUDED')>=0
    return 1-s/n
ALL=Hi([k for k in A if 'camo' not in k])
def atlas(mat,R):
    G=[l for l in L if l['mat']==mat]; id_=np.full(R*R,-1,np.int32); bc=np.zeros((R*R,3),np.float32); uv=np.vstack([l['uv'] for l in G]).astype(np.float32); T=[];o=0;pt=[]
    for i,l in enumerate(G): T.append(l['tu']+o); o+=len(l['uv']); pt.append(np.full(len(l['tu']),i))
    T=np.vstack(T).astype(np.int32); pt=np.concatenate(pt); C.ras(R,R,fp(uv),fp(np.ascontiguousarray(T)),len(T),fp(id_),fp(bc)); Pv=np.vstack([l['P'] for l in G]); Nv=np.vstack([l['N'] for l in G]); q=np.where(id_>=0)[0]; t=T[id_[q]]; b=bc[q][...,None]; P=(Pv[t]*b).sum(1); N=unit((Nv[t]*b).sum(1))
    # касательные как в three.js: направления роста u и v
    e1,e2=Pv[T[:,1]]-Pv[T[:,0]],Pv[T[:,2]]-Pv[T[:,0]]; d1,d2=uv[T[:,1]]-uv[T[:,0]],uv[T[:,2]]-uv[T[:,0]]; n=np.cross(e1,e2); a2=(n*n).sum(1,keepdims=True)+1e-9; gr=lambda c:(np.cross(e2,n)*d1[:,c:c+1]+np.cross(n,e1)*d2[:,c:c+1])/a2; U,W=gr(0),gr(1); tu,tw=U[id_[q]],W[id_[q]]; tu=unit(tu-N*(tu*N).sum(1,keepdims=True)); tw=unit(tw-N*(tw*N).sum(1,keepdims=True))
    part=pt[id_[q]]; print(mat,'текселей',len(q),round(time.time()-t0),'с'); return G,q,P,N,tu,tw,part
def hibake(G,P,N,part):
    nn=N.copy(); hp=np.full(len(P),-1); names=[]; Ph=P.copy()
    for i,l in enumerate(G):
        m=np.where(part==i)[0]; 
        if len(m)==0: continue
        H=Hi(l['hi']); base=len(names); names+=l['hi']; dm=l['dm']; p,u,v,f,ok=H.cast(P[m]+N[m]*dm,-N[m],dm*2.2); 
        # лучи, попавшие с изнанки или мимо: взять ближайшую вершину
        t=H.T[p[ok]]; w=np.stack([1-u[ok]-v[ok],u[ok],v[ok]],1); h=unit((H.N[t]*w[...,None]).sum(1)); good=(h*N[m[ok]]).sum(1)>.15; k=m[ok][good]; nn[k]=h[good]; hp[k]=base+H.I[p[ok]][good]; Ph[k]=(H.V[t]*w[...,None]).sum(1)[good]; bad=np.setdiff1d(m,k)
        if len(bad): kt=cKDTree(H.V[H.T].mean(1)); hp[bad]=base+H.I[kt.query(P[bad])[1]]
        print('  ',l['k'],len(m),'мимо',round(len(bad)/len(m)*100,1),'%')
    return nn,hp,names,Ph
def full(R,q,x,fill=8):
    x=np.asarray(x); M=np.zeros((R*R,)+x.shape[1:],np.float32); M[q]=x; M=M.reshape((R,R)+x.shape[1:]); has=np.zeros(R*R,bool); has[q]=True; has=has.reshape(R,R); d,(a,b)=edt(~has,return_indices=True); return M[a,b]
def ao_of(R,q,P,N,n,far):   # лучи идут от подробной поверхности, иначе она сама себя затеняет
    k=np.zeros(R*R,bool); k[q]=True; sel=((q//R)%2==0)&((q%R)%2==0); o=occ(ALL.sc,P[sel],N[sel],n,far); im=np.full((R//2,R//2),np.nan,np.float32); im[(q[sel]//R)//2,(q[sel]%R)//2]=o; b=np.isnan(im); _,(x,y)=edt(b,return_indices=True); im=im[x,y]; im=gaussian_filter(im,.8); im=np.repeat(np.repeat(im,2,0),2,1); im=gaussian_filter(im,.8); return im.reshape(-1)[q]
save=lambda f,x:Image.fromarray((np.clip(x,0,1)*255+.5).astype(np.uint8)).save(f)
tang=lambda n,N,tu,tw:np.stack([(n*tu).sum(1),(n*tw).sum(1)],1)
srgb=lambda c:np.array(c)/255.
def curv(n_im,has):   # выпуклые кромки по карте нормалей
    gx=np.gradient(n_im[...,0],axis=1)+np.gradient(n_im[...,1],axis=0); return gx
if __name__=='__main__':
    want=sys.argv[1:] or ['cloth','gear','skin']
    if 'cloth' in want:
        R=2048; G,q,P,N,tu,tw,part=atlas('cloth',R); n,hp,names,Ph=hibake(G,P,N,part); ao=ao_of(R,q,Ph,unit(n+N),56,130.); nm=np.array(names); hn=nm[hp]; xy=tang(n,N,tu,tw)
        M=np.zeros((len(q),3))
        for ks,seed,sc in((('jacket','jacket_seams','sleeve_pockets','sleeve_flaps','velcro'),0,1.),(('pants','pants_seams','cargo','cargo_flaps','cargo_tabs'),40,1.)):
            m=np.isin(hn,ks); X=P[m]*[1,1,1.35]; prev=None
            for i in range(3):
                s=noise(X,(64,52,40)[i]*sc,seed+91+7*i)+.42*noise(X,(27,23,19)[i]*sc,seed+92+7*i)+.16*noise(X,8,seed+97+i)+.07*noise(X,3.5,seed+99+i)-(.17,.30,.44)[i]; M[m,i]=np.clip(s/.035+.5,0,1)
        for i in(1,2): M[:,:i]*=(1-M[:,i:i+1])
        sc_=hn=='scarf'; M[sc_]=1.; shade=np.full(len(q),.80); 
        for k,v in(('jacket_seams',.62),('pants_seams',.62),('velcro',.50),('cargo_tabs',.66),('sleeve_flaps',.76),('cargo_flaps',.76)): shade[hn==k]=v
        flat=np.isin(hn,('velcro','cargo_tabs')); M[flat]=0
        up=(n[:,2]); shade*=.93+.10*noise(P,30,5)*.5+.05*noise(P,4,6); shade*=.30+.70*ao**1.15
        # потёртые кромки складок светлее, пот и грязь темнее
        im=full(R,q,xy); cv=curv(gaussian_filter(im,(1.2,1.2,0)),None).reshape(-1)[q]; shade*=1+np.clip(cv*1.6,-.22,.20)
        kn=np.exp(-((P[:,2]-500)/70)**2)*(P[:,1]<-20)*(np.abs(P[:,0])<230); hem=ss(330,170,P[:,2]); el=np.exp(-((np.abs(P[:,0])-370)/45)**2)*(P[:,2]>1100); sw=np.exp(-(((np.abs(P[:,0])-165)/45)**2+((P[:,2]-1380)/50)**2)); dirt=np.clip((.9*kn+.8*hem+.6*el+.5*sw)*(.45+.75*noise(P,38,8))+.35*noise(P,90,9)-.12,0,1); shade*=1-.30*dirt
        NR=np.c_[xy*.5+.5,shade]; save('cloth_m.png',full(R,q,M)); save('cloth_n.png',full(R,q,NR)); print('ткань готова',round(time.time()-t0),'с; тень',shade.mean().round(2))
    if 'gear' in want:
        R=2048; G,q,P,N,tu,tw,part=atlas('gear',R); n,hp,names,Ph=hibake(G,P,N,part); ao=ao_of(R,q,Ph,unit(n+N),56,90.); nm=np.array(names); hn=nm[hp]; xy=tang(n,N,tu,tw)
        COL=np.array([[int(A[k]['color'][i:i+2],16) for i in(1,3,5)] for k in names])/255.; c=COL[hp].copy(); rg=np.array([ROUGH.get(k,.88) for k in names])[hp]
        # чехол шлема: тот же камуфляж
        m=hn=='helmet'; X=P[m]*[1,1,1.35]; hc=np.tile(srgb(BASE),(m.sum(),1)); 
        for i,cc in enumerate((C1,C2,C3)): s=noise(X,(64,52,40)[i]*.72,70+91+7*i)+.42*noise(X,(27,23,19)[i]*.72,70+92+7*i)+.16*noise(X,7,70+97+i)-(.17,.30,.44)[i]; w=np.clip(s/.04+.5,0,1)[:,None]; hc=hc*(1-w)+srgb(cc)*w
        c[m]=hc; hard=np.isin(hn,('boot_uppers','boot_tongues','boot_soles','goggle_lens','goggle_frame','helmet_parts','headset','headset_seal','hard','vest_buckle','vest_radio','knee_cap','glove_pads','helmet_trim','boot_eyelets'))
        im=full(R,q,xy); cv=curv(gaussian_filter(im,(1.,1.,0)),None).reshape(-1)[q]; edge=np.clip(cv*3.2-.10,0,1)*np.clip(.55+.9*noise(P,14,21),0,1); cav=np.clip(-cv*2.4,0,1)
        c*=(.94+.10*noise(P,26,22)+.06*noise(P,5,23))[:,None]; c*=(.34+.66*ao[:,None]**1.1); c*=1-.28*cav[:,None]; light=np.where(hard[:,None],np.array([.42,.40,.36]),c*1.45+.03); lens=hn=='goggle_lens'; ew=(edge*np.where(hard,.42,.40)*(~lens))[:,None]; c=c*(1-ew)+light*ew
        # потёртости и пыль: носки, пятки, подошвы, наколенники, низ сумок
        toe=np.isin(hn,('boot_uppers','boot_stitch'))*np.clip(np.exp(-((P[:,1]+128)/34)**2)+.7*np.exp(-((P[:,1]-92)/22)**2)*(P[:,2]<100)+.35*np.exp(-((P[:,1]+70)/16)**2)*(P[:,2]>80),0,1)*np.clip(.30+1.1*noise(P,11,24)+.5*noise(P,4,25),0,1); dust=np.clip(ss(210,20,P[:,2])*.75+np.exp(-((P[:,2]-540)/80)**2)*(P[:,1]<-70)*.55+.10,0,1)*np.clip(.45+.8*noise(P,24,26)+.35*noise(P,7,27),0,1)*(~lens)
        c=c*(1-.55*toe[:,None])+np.array([.36,.32,.27])*.55*toe[:,None]; dk=(.42*dust)[:,None]; c=c*(1-dk)+np.array([.44,.39,.31])*dk*(.5+.5*ao[:,None]); rg=np.clip(rg+.22*dust*(rg<.8)+.20*toe+.07*noise(P,9,28)*(~lens)-.10*edge*hard,.08,1.)
        save('gear_c.png',full(R,q,c)); save('gear_n.png',full(R,q,np.c_[xy*.5+.5,rg])); print('снаряжение готово',round(time.time()-t0),'с')
    if 'skin' in want:
        R=1024; G,q,P,N,tu,tw,part=atlas('skin',R); n,hp,names,Ph=hibake(G,P,N,part); ao=ao_of(R,q,Ph,unit(n+N),80,26.); nm=np.array(names); hn=nm[hp]
        d=pickle.load(open('/home/claude/bot3d/src/body.pkl','rb')); o=d['o']; BV=d['V']+[0,0,22.]; img=o['img']['Skin'][...,:3]/255.; T1=np.vstack([o['tri'][k] for k in('Skin','Skin details') if k in o['tri']]); T1=T1[BV[T1][:,:,2].min(1)>1480]; nb=normals(BV,T1); r=ray_pyembree.RayMeshIntersector(trimesh.Trimesh(BV,T1,process=False)); h=Sc(r._scene).run((P+N*7).astype(np.float32),(-N).astype(np.float32),np.full(len(P),16.,np.float32),query='INTERSECT',output=1); pi=h['primID'].astype(int); ok=pi>=0; w=np.stack([1-h['u']-h['v'],h['u'],h['v']],1); uvb=(o['UV'][T1[pi]]*w[...,None]).sum(1); print('кожа: попаданий',ok.mean().round(3),'картинка',img.shape)
        x=np.clip(uvb[:,0]%1*img.shape[1]-.5,0,img.shape[1]-1.01); y=np.clip(uvb[:,1]%1*img.shape[0]-.5,0,img.shape[0]-1.01); xi,yi=x.astype(int),y.astype(int); fx,fy=(x-xi)[:,None],(y-yi)[:,None]; s=(img[yi,xi]*(1-fx)+img[yi,xi+1]*fx)*(1-fy)+(img[yi+1,xi]*(1-fx)+img[yi+1,xi+1]*fx)*fy
        cheek=ok&(P[:,1]<-90)&(P[:,2]>1630)&(P[:,2]<1690); ref=np.median(s[cheek],0); print('тон исходной кожи',(ref*255).round()); sk=np.clip(s/ref,0,1.6)**.92*srgb([196,140,112]); sk[~ok]=srgb([196,140,112])
        c=sk*(.62+.38*ao[:,None]); set_=lambda k,col,a:c.__setitem__(hn==k,(c[hn==k]*(1-a)+np.array(col)/255.*a*(.6+.4*ao[hn==k][:,None])))
        set_('lip_up',(166,106,94),.55); set_('lip_low',(190,124,110),.55); set_('mouth_line',(84,44,40),.9); set_('lid_left',(186,118,102),.6); set_('lid_right',(186,118,102),.6); set_('lashes',(30,21,17),.95)
        st=.5+.5*np.sin(P[:,0]*4.4+P[:,2]*1.9+3*noise(P,6,31)); hv=noise(P,2.2,32); set_('brows',(58,41,31),.92); m=hn=='brows'; c[m]*=(.62+.62*st[m]+.2*hv[m])[:,None]; set_('hair_shade',(104,74,58),.6); set_('hair',(44,31,25),.95); m=hn=='hair'; c[m]*=(.70+.35*(.5+.5*np.sin(P[m,2]*5+P[m,1]*3.3+2.5*noise(P[m],5,33)))+.25*hv[m])[:,None]
        im=gaussian_filter(full(R,q,c),(.5,.5,0)); save('skin_c.png',im); xy=tang(n,N,tu,tw); save('skin_n.png',full(R,q,np.c_[xy*.5+.5,np.sqrt(np.clip(1-(xy**2).sum(1),0,1))*.5+.5])); print('кожа готова',round(time.time()-t0),'с')
