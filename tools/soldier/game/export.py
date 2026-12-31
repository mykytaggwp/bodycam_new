# скелет игры под пропорции солдата, веса, запись glb (сжатие делает pack.mjs)
import sys,os,json,struct,pickle,io,contextlib; sys.path.insert(0,'/home/claude/bot3d/src'); cw=os.getcwd(); os.chdir('/home/claude/bot3d/src')
with contextlib.redirect_stdout(io.StringIO()): import body as B0
os.chdir(cw); import numpy as np
from scipy.spatial import cKDTree
K=1.08/1000; LIFT=22.; d=pickle.load(open('/home/claude/bot3d/src/body.pkl','rb')); J=d['J']; PR=B0.P.R; W0=d['W']; names=d['names']; par=B0.par
g=lambda P:np.stack([P[...,0],P[...,2]+LIFT,-P[...,1]],-1)*K; g2=lambda P:np.stack([P[...,0],P[...,2],-P[...,1]],-1)*K   # у сетки подъём уже есть
Rg=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)   # оси модели -> оси игры
F=json.load(open('f.json')); ND={n['name']:n for n in F['nodes']}; Wg={k:np.array(n['w']).reshape(4,4).T for k,n in ND.items()}
MAP={'Hips':'spine05','Spine':'spine04','Spine1':'spine03','Spine2':'spine02','Neck':'neck01','Head':'head','Jaw':'jaw','LeftEye':'eye.L','RightEye':'eye.R'}
for s,q in(('Left','L'),('Right','R')):
    MAP.update({s+'Shoulder':f'clavicle.{q}',s+'Arm':f'upperarm01.{q}',s+'ForeArm':f'lowerarm01.{q}',s+'Hand':f'wrist.{q}',s+'UpLeg':f'upperleg01.{q}',s+'Leg':f'lowerleg01.{q}',s+'Foot':f'foot.{q}'})
    for i,n in enumerate(('Thumb','Index','Middle','Ring','Pinky')):
        for k in(1,2,3): MAP[f'{s}Hand{n}{k}']=f'finger{i+1}-{k}.{q}'
EC=np.load('/home/claude/bot3d/mil/eye.npz')['eC']-[0,0,LIFT]; J=dict(J); J['eye.L']=EC; J['eye.R']=EC*[-1,1,1]
order=[n['name'] for n in F['nodes'] if n['name'] not in('Armature',) and not n['mesh'] and n['parent'] is not None]; bones=[b for b in order if b in ND]
M={}   # позы привязки: положение сустава солдата, поворот = поворот, которым модель ставилась в позу, на исходный поворот кости игры
def bind(b):
    if b in M: return M[b]
    R0=Wg[b][:3,:3]; p=ND[b]['parent']
    if b in MAP: r=Rg@PR[MAP[b]]@Rg.T; m=np.eye(4); m[:3,:3]=r@R0; m[:3,3]=g(J[MAP[b]])
    else:   # концевые кости и носок: вслед за родителем, сдвиг как в игре с поправкой длины
        P_=bind(p); L=np.linalg.inv(Wg[p])@Wg[b]; L=L.copy(); m=P_@L
    M[b]=m; return m
for b in bones: bind(b)
for s in('Left','Right'): m=M[s+'ToeBase']; print(s,'носок',m[:3,3].round(3),'стопа',M[s+'Foot'][:3,3].round(3))
u,_,vt=np.linalg.svd(M['LeftArm'][:3,:3]); print('повороты чистые',np.abs(M['LeftArm'][:3,:3]@M['LeftArm'][:3,:3].T-np.eye(3)).max())
# узлы: поворот покоя из игры, сдвиг по длинам солдата
loc={}
for b in bones:
    p=ND[b]['parent']; t=M[b][:3,3] if p not in M else (np.linalg.inv(M[p])@M[b])[:3,3]; loc[b]=(t if p in M else M[b][:3,3],ND[b]['r'])
# вес костей исходного тела -> кости игры
G=np.zeros(len(names),int)
def desc(i,a):
    while i>=0:
        if names[i]==a: return True
        i=par[i]
    return False
bi={b:i for i,b in enumerate(bones)}; inv={v:k for k,v in MAP.items()}
for i,n in enumerate(names):
    q='Left' if n.endswith('.L') else 'Right'; b=None; m=n.split('.')[0]
    if n in inv: b=inv[n]
    elif m in('root','pelvis','spine05'): b='Hips'
    elif m in('spine02','spine01','breast'): b='Spine2'
    elif m in('neck01','neck02','neck03'): b='Neck'
    elif m=='shoulder01': b=q+'Shoulder'
    elif m.startswith('upperarm'): b=q+'Arm'
    elif m.startswith('lowerarm'): b=q+'ForeArm'
    elif m.startswith('metacarpal'): b=q+'Hand'
    elif m.startswith('upperleg'): b=q+'UpLeg'
    elif m.startswith('lowerleg'): b=q+'Leg'
    elif m.startswith('toe'): b=q+'ToeBase'
    elif n=='WeaponR': b='RightHand'
    elif desc(i,'jaw'): b='Jaw'
    else: b='Head'
    G[i]=bi[b]
BW=np.zeros((len(W0),len(bones)),np.float32)
for i in range(len(names)): BW[:,G[i]]+=W0[:,i]
o=d['o']; used=np.unique(np.vstack([o['tri'][k] for k in('Skin','Briefs')])); BP=d['V'][used]+[0,0,LIFT]; BW_=BW[used]; kt=cKDTree(BP)
def near(P,k=12,s=12.):
    dd,i=kt.query(P,k=k); w=np.exp(-(dd/(dd[:,:1]+s))**2*3); w/=w.sum(1,keepdims=True); return (BW_[i]*w[...,None]).sum(1)
E=lambda *b:np.eye(len(bones),dtype=np.float32)[[bi[x] for x in b]]
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
side=lambda P,b:np.where(P[:,:1]>0,E('Left'+b),E('Right'+b))
def torso(P):   # жёсткое снаряжение на корпусе: между поясницей и грудью, без рук
    z=P[:,2:3]; a=ss(1190,1300,z); return E('Spine1')*(1-a)+E('Spine2')*a
def weights(k,P):
    if k in('helmet','liner','goggles','headset'): return np.repeat(E('Head'),len(P),0)
    if k=='chin': j=ss(1650,1612,P[:,2:3]); return E('Head')*(1-j*.0)
    if k in('vest','pack','radio','pouch'): return torso(P)
    if k=='vstrap': return E('Spine2')*1.+0*P[:,:1]
    if k in('belt','bpouch'): return np.repeat(E('Hips'),len(P),0)
    if k=='knee': a=ss(600,520,P[:,2:3]); return side(P,'UpLeg')*(1-a)*.55+side(P,'Leg')*(1-(1-a)*.55)
    if k=='boots':
        w=near(P,16,20.); f=ss(-52,-82,P[:,1:2])*ss(75,45,P[:,2:3]*0+40); toe=side(P,'ToeBase'); leg=side(P,'Leg'); foot=side(P,'Foot'); a=ss(120,190,P[:,2:3]); return (foot*(1-a)+leg*a)*(1-f)+toe*f
    w=near(P)
    if k in('jacket','pants','cargo','sleevep','kstrap','scarf'):
        for b in bones:
            if 'Hand' in b and b not in('LeftHand','RightHand'): w[:,bi[b[:4 if b[0]=='L' else 5]+'Hand']]+=w[:,bi[b]]; w[:,bi[b]]=0
    if k=='jacket':   # низ заправлен под ремень
        a=ss(1110,1070,P[:,2:3])*(np.abs(P[:,:1])<250); w=w*(1-a)+E('Hips')*a
    if k=='pants': a=ss(1030,1062,P[:,2:3]); w=w*(1-a)+E('Hips')*a
    if k=='scarf': a=ss(1520,1560,P[:,2:3]); w=w*.5+(E('Neck')*a+E('Spine2')*(1-a))*.5
    return w
def smooth_w(w,T,it):
    from kit_adj import adj
    A=adj(T,len(w)); dg=np.asarray(A.sum(1)).ravel()[:,None]; dg[dg==0]=1
    for _ in range(it): w=.5*w+.5*(A@w)/dg
    return w
L=pickle.load(open('low.pkl','rb'))
def top4(w):
    i=np.argsort(-w,1)[:,:4]; v=np.take_along_axis(w,i,1); v[v<.004]=0; v/=v.sum(1,keepdims=True); i[v==0]=0; return i.astype(np.uint8),v.astype(np.float32)
if __name__=='__main__':
    prim=[]
    for mat in('skin','cloth','gear'):
        P=[];N=[];U=[];T=[];Wt=[];o_=0
        for l in L:
            if l['mat']!=mat: continue
            w=weights(l['k'],l['V']); 
            if l['k'] in('jacket','pants'): w=smooth_w(w,l['T'],3)
            P.append(l['P']); N.append(l['N']); U.append(l['uv']); T.append(l['tu']+o_); Wt.append(w[l['vm']]); o_+=len(l['P'])
        prim.append((mat,g2(np.vstack(P)),np.vstack(N)@Rg.T,np.vstack(U),np.vstack(T),np.vstack(Wt)))
    # глаза: сетка и картинка из игры, посажены в глазницы солдата
    import subprocess; subprocess.run(['node','eyes.mjs','/home/claude/bodycam/assets/chars/enemy_f.glb','eyes.json','eyes_c.png'],check=True); e=json.load(open('eyes.json')); ev=np.array(e['p']).reshape(-1,3); en=np.array(e['n']).reshape(-1,3); eu=np.array(e['uv']).reshape(-1,2); et=np.array(e['i']).reshape(-1,3); wE=np.zeros((len(ev),len(bones)),np.float32); eC=np.load('/home/claude/bot3d/mil/eye.npz')['eC']; out=ev.copy()
    for s,sg in(('Left',1),('Right',-1)):
        c=Wg[s+'Eye'][:3,3]; m=ev[:,0]*sg>0; r=np.linalg.norm(ev[m]-c,axis=1); fr=r[(ev[m]-c)[:,2]>0]; R0=np.median(fr); c1=g2((eC*[sg,1,1])[None])[0]; out[m]=(ev[m]-c)*(14.9*K/R0)+c1; wE[m,bi[s+'Eye']]=1; print(s,'глаз: радиус в игре',R0.round(4),'-> ',round(14.9*K,4),'центр',c1.round(3),'кость',M[s+'Eye'][:3,3].round(3))
    prim.append(('eyes',out,en,eu,et,wE))
    buf=bytearray(); bv=[];ac=[]
    def add(a,tgt=None,mm=False,norm=False):
        a=np.ascontiguousarray(a); 
        while len(buf)%4: buf.append(0)
        bv.append(dict(buffer=0,byteOffset=len(buf),byteLength=a.nbytes,**({'target':tgt} if tgt else {}))); buf.extend(a.tobytes()); ct={np.dtype(np.float32):5126,np.dtype(np.uint32):5125,np.dtype(np.uint8):5121}[a.dtype]; ty={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4',16:'MAT4'}[1 if a.ndim==1 else a.shape[1]]; x=dict(bufferView=len(bv)-1,componentType=ct,count=len(a),type=ty)
        if mm: x['min']=a.min(0).tolist(); x['max']=a.max(0).tolist()
        ac.append(x); return len(ac)-1
    TEX=[('skin_c.png','skin_n.png'),('cloth_m.png','cloth_n.png'),('gear_c.png','gear_n.png'),('eyes_c.png',None)]; MN=['Skin','UnitCloth','UnitGear','Eyes']; images=[];textures=[];mats=[];pr=[]
    for (k,P,N,U,T,Wt),(c,n),mn in zip(prim,TEX,MN):
        j4,w4=top4(Wt); a=dict(POSITION=add(P.astype(np.float32),34962,True),NORMAL=add((N/np.linalg.norm(N,axis=1,keepdims=True)).astype(np.float32),34962),TEXCOORD_0=add(U.astype(np.float32),34962),JOINTS_0=add(j4,34962),WEIGHTS_0=add(w4,34962)); m=dict(name=mn,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=1 if mn!='Eyes' else .2))
        for f,slot in((c,'c'),(n,'n')):
            if not f: continue
            b=open(f,'rb').read(); 
            while len(buf)%4: buf.append(0)
            bv.append(dict(buffer=0,byteOffset=len(buf),byteLength=len(b))); buf.extend(b); images.append(dict(bufferView=len(bv)-1,mimeType='image/png',name=f[:-4])); textures.append(dict(source=len(images)-1,sampler=0)); 
            if slot=='c': m['pbrMetallicRoughness']['baseColorTexture']=dict(index=len(textures)-1)
            else: m['normalTexture']=dict(index=len(textures)-1)
        mats.append(m); pr.append(dict(attributes=a,indices=add(T.astype(np.uint32).reshape(-1),34963),material=len(mats)-1)); print(k,len(T),'граней',len(P),'точек; влияний до',(w4>0).sum(1).max())
    IB=np.array([np.linalg.inv(M[b]).T.reshape(-1) for b in bones],np.float32); ib=add(IB); nodes=[dict(name=b,translation=[float(x) for x in loc[b][0]],rotation=[float(x) for x in loc[b][1]]) for b in bones]
    for b in bones:
        c=[bi[x] for x in bones if ND[x]['parent']==b]
        if c: nodes[bi[b]]['children']=c
    r=[bi[b] for b in bones if ND[b]['parent']=='Armature']; nodes+= [dict(name='Armature',children=r),dict(name='soldier',mesh=0,skin=0)]
    js=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[len(bones),len(bones)+1])],nodes=nodes,meshes=[dict(name='soldier',primitives=pr)],skins=[dict(joints=list(range(len(bones))),inverseBindMatrices=ib,skeleton=len(bones))],materials=mats,textures=textures,images=images,samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)],accessors=ac,bufferViews=bv,buffers=[dict(byteLength=len(buf))])
    b=json.dumps(js).encode(); b+=b' '*((4-len(b)%4)%4); 
    while len(buf)%4: buf.append(0)
    open('soldier_raw.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(b)+len(buf))+struct.pack('<I4s',len(b),b'JSON')+b+struct.pack('<I4s',len(buf),b'BIN\0')+bytes(buf)); pickle.dump((bones,{b:M[b] for b in bones},loc,prim),open('rig.pkl','wb')); print('запись',round((len(b)+len(buf))/1e6,1),'МБ')
