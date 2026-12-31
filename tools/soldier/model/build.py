import pickle,numpy as np,json,sys,os
from export import write; from eyes import eyes; from kit import rgb; from view import *
L=lambda f:pickle.load(open(f,'rb')); A={}; hd=L('p_head1.pkl'); A.update({k:p for k,p in hd.items() if k!='cap'})
for f in('p_helm','p_jacket','p_pants','p_vest','p_gear2','p_boots'): A.update(L(f+'.pkl'))
from thin import thin
rep=[]
for k in list(A):
    if 'camo' in k or k in('blush1','blush_nose','shade','tzone','beard1','beard2','hair_shade','hair'):
        p=A[k]; n0=len(p['T']); V,T,bad=thin(p['V'],p['T'],26. if 'camo' in k else 9.); rep.append((k,n0,len(T),int(bad))); A[k]=dict(p,V=V,T=T)
print(rep); A.pop('chin_cup',None)
p=A['head']; V=p['V'].copy(); c=np.array([0,-34.]); d=V[:,:2]-c; r=np.linalg.norm(d,axis=1); lim=70+np.maximum(0,V[:,2]-1566)*6+np.maximum(0,1530-V[:,2])*.5; f=np.minimum(1,lim/np.maximum(r,1)); V[:,:2]=c+d*f[:,None]; A['head']=dict(p,V=V)
A={k:p for k,p in A.items() if len(p['T'])}; C=np.load('eye.npz')['eC']
if __name__=='__main__':
    R=sys.argv[1]; write(A,R,eyes(C)); print('частей',len(A),'треугольников',sum(len(p['T']) for p in A.values()),'STL, МБ',sum(os.path.getsize(R+'/'+f) for f in os.listdir(R) if f.endswith('.stl.txt'))/1e6)
    import trimesh
    def eyeb():
        o=[]
        for s in(1,-1): S=trimesh.creation.icosphere(5,14.9); c=C*[s,1,1]; ang=np.degrees(np.arccos(np.clip((S.vertices@np.array([0,-1,-.07]))/14.9,-1,1))); r=14.9*np.sin(np.radians(np.clip(ang,0,90))); col=np.where((r<1.8)[:,None],[.03,.03,.03],np.where((r<5.8)[:,None],[.45,.29,.17],[.92,.89,.86])); o.append((S.vertices+c,S.faces,col,.6,None))
        return o
    B=[(p['V'],p['T'],rgb(p['color']),p['gloss'],None) for p in A.values()]+eyeb(); pickle.dump(B,open('scene.pkl','wb'))
    row([shot(B,a,0,(0,0,935),1930,620,1000) for a in(0,45,90,180)]).save('all.png'); row([shot(B,0,0,(0,-50,1640),470,700,700),shot(B,38,6,(0,-50,1640),470,700,700),shot(B,-35,4,(0,0,1330),760,700,700)]).save('all2.png')
