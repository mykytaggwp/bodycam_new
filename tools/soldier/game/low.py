# лёгкая сетка: от подробной модели берутся только видимые снаружи поверхности
import sys,os,pickle,subprocess,numpy as np; sys.path.insert(0,'/home/claude/bot3d/mil'); HERE='/home/claude/bot3d/game'; os.chdir('/home/claude/bot3d/mil')
from build import A
from kit import *
from shirt import soften
import trimesh,xatlas
from trimesh.ray import ray_pyembree
os.chdir(HERE); eC=np.load('/home/claude/bot3d/mil/eye.npz')['eC']
def simp(V,T,n,lock=None,err=.02):
    N=normals(V,T); L=np.zeros(len(V),np.uint8) if lock is None else lock.astype(np.uint8); open('t.bin','wb').write(np.array([len(V),len(T)],np.uint32).tobytes()+V.astype(np.float32).tobytes()+N.astype(np.float32).tobytes()+T.astype(np.uint32).tobytes()+L.tobytes()); print(subprocess.run(['node','simp.mjs','t.bin',str(n),str(err)],capture_output=True,text=True).stdout.strip()); t=np.frombuffer(open('t.bin.out','rb').read(),np.uint32).reshape(-1,3).astype(int); v,t,_=clean(V,t); return v,t
def qem(V,T,n): V,T=weldc(V,T,2); return dec(V,T,n)
j=np.load('/home/claude/bot3d/mil/jacket.npz'); p=np.load('/home/claude/bot3d/mil/pants.npz')
# часть: материал, источник, цель, из чего печём, запас луча мм
S=[('head','skin',None,6400,['head','lip_up','lip_low','mouth_line','lid_left','lid_right','lashes','brows','hair_shade','hair'],4.5),
 ('jacket','cloth',(j['v'],j['t']),4000,['jacket','jacket_seams'],3.),('pants','cloth',(p['v'],p['t']),4200,['pants','pants_seams'],3.),('scarf','cloth',['scarf'],1500,['scarf'],3.),('sleevep','cloth',['sleeve_pockets','sleeve_flaps'],330,['sleeve_pockets','sleeve_flaps','velcro'],5.),('cargo','cloth',['cargo','cargo_flaps'],760,['cargo','cargo_flaps','cargo_tabs'],5.),
 ('vest','gear',['vest'],1500,['vest','vest_web','vest_buckle','vest_patch'],5.),('vstrap','gear',['vest_strap'],420,['vest_strap','vest_web','vest_buckle'],6.),('pouch','gear',['vest_pouch','vest_flap'],1500,['vest_pouch','vest_flap','vest_tab','vest_patch','vest_buckle'],5.),('pack','gear',['vest_pack'],560,['vest_pack','vest_web','vest_patch','vest_buckle'],5.),('radio','gear',['vest_radio'],420,['vest_radio'],3.),
 ('belt','gear',['belt'],420,['belt','belt_web','hard'],5.),('bpouch','gear',['belt_pouch','belt_flap'],1100,['belt_pouch','belt_flap','belt_tab'],5.),('knee','gear',['knee_pad','knee_cap'],820,['knee_pad','knee_cap'],4.),('kstrap','gear',['knee_strap'],520,['knee_strap','hard'],5.),('gloves','gear',['gloves'],2700,['gloves','glove_pads'],6.),
 ('boots','gear',['boot_uppers','boot_tongues','boot_soles'],3000,['boot_uppers','boot_tongues','boot_soles','boot_eyelets','boot_laces','boot_stitch'],5.),
 ('helmet','gear',['helmet'],1500,['helmet','helmet_trim','helmet_velcro','goggle_strap'],4.),('liner','gear',['helmet_liner'],260,['helmet_liner'],3.),('goggles','gear',['goggle_frame','goggle_lens'],560,['goggle_frame','goggle_lens'],4.),('headset','gear',['headset','headset_seal','helmet_parts','mic'],1700,['headset','headset_seal','helmet_parts','mic','hard'],3.),('chin','gear',['chin_strap'],460,['chin_strap'],2.)]
if __name__=='__main__':
    L=[]
    for k,mat,src,n,hi,dm in S:
        if k=='head':
            V,T=A['head']['V'],A['head']['T']; V,T=weldc(V,T,3); d=np.minimum(np.linalg.norm(V-eC,axis=1),np.linalg.norm(V-eC*[-1,1,1],axis=1)); hid=(V[:,2]<1535)|(V[:,2]>1775); T=T[~hid[T].all(1)]; V,T,u=clean(V,T); d=d[u]; lock=d<16.5; v,t=simp(V,T,n,lock,.03)
        else:
            if isinstance(src,tuple): V,T=src
            else: V,T=join([(A[s]['V'],A[s]['T']) for s in src])
            if k in('jacket','pants'): V,T=weldc(V,T,2); v,t=simp(V,T,n,None,.02)
            elif k in('kstrap','boots','liner'): V,T=weldc(V,T,2); v,t=simp(V,T,{'kstrap':900,'boots':2600,'liner':300}[k],None,.06)
            else: v,t=qem(V,T,n)
            if k=='gloves' and ((v-np.where(v[:,:1]>0,v[v[:,0]>0].mean(0),v[v[:,0]<0].mean(0)))*normals(v,t)).sum(1).mean()<0: t=t[:,::-1]; print('перчатки: грани вывернуты, исправлено')
        L.append(dict(k=k,mat=mat,V=v,T=t,hi=hi,dm=dm)); print(k,len(t))
    # грани, которых снаружи не видно никогда, убрать (с запасом в один ряд)
    V,T=join([(l['V'],l['T']) for l in L]); m=trimesh.Trimesh(V,T,process=False); R=ray_pyembree.RayMeshIntersector(m); rs=np.random.RandomState(2); off=0
    for l in L:
        v,t=l['V'],l['T']; N=normals(v,t); fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]); fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-9; see=np.zeros(len(v),bool); fs_=np.zeros(len(t),bool)
        for q in range(60):
            b=rs.dirichlet((1.2,1.2,1.2),len(t)); o=(v[t]*b[...,None]).sum(1)+fn*.25; d=rs.normal(size=(len(t),3)); d/=np.linalg.norm(d,axis=1,keepdims=True); d=d+fn*1.02; d/=np.linalg.norm(d,axis=1,keepdims=True); fs_|=~R.intersects_any(o,d)
        see[t[fs_]]=True; keep=see[t].any(1) if l['k'] in('jacket','pants','head','scarf','helmet','vest') else fs_; n0=len(t); l['V'],l['T'],_=clean(v,t[keep]); l['n0']=n0
    # развёртка: по атласу на материал
    for mat,res in(('skin',1024),('cloth',2048),('gear',2048)):
        G=[l for l in L if l['mat']==mat]; at=xatlas.Atlas(); 
        for l in G: at.add_mesh(l['V'].astype(np.float32),l['T'].astype(np.uint32),normals(l['V'],l['T']).astype(np.float32))
        co=xatlas.ChartOptions(); co.max_iterations=4; co.normal_deviation_weight=1.6; co.max_cost=3.; po=xatlas.PackOptions(); po.resolution=res; po.padding=5 if res>1024 else 4; po.bilinear=True; po.rotate_charts=True
        scale={'head':1.}; at.generate(co,po); print(mat,'атлас',at.width,at.height,'карт',at.chart_count,'листов',at.atlas_count,'заполнено',round(at.utilization,2))
        for i,l in enumerate(G): vm,ix,uv=at[i]; l['uv']=uv.copy(); l['vm']=vm.astype(int); l['tu']=ix.astype(int); l['N']=normals(l['V'],l['T'])[l['vm']]; l['P']=l['V'][l['vm']]
    pickle.dump(L,open('low.pkl','wb')); print({l['k']:(l['n0'],len(l['T'])) for l in L}); print('всего',sum(len(l['T']) for l in L),{m:sum(len(l['T']) for l in L if l['mat']==m) for m in('skin','cloth','gear')})
    from view import shot,row
    B=[(l['V'],l['T'],{'skin':(.77,.55,.44),'cloth':(.4,.4,.3),'gear':(.5,.42,.3)}[l['mat']],.05,None) for l in L]; row([shot(B,a,0,(0,0,935),1930,500,850) for a in(0,45,180)]+[shot(B,10,0,(0,-60,1680),330,700,850)]).save('low.png')
