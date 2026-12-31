import json,pickle,numpy as np
d=pickle.load(open('/home/claude/bot3d/src/body.pkl','rb')); J=d['J']; f=json.load(open('/home/claude/bot3d/game/f.json')); N={n['name']:n for n in f['nodes']}; W={k:np.array(n['w']).reshape(4,4).T for k,n in N.items()}
# игра: x влево от бота (+X левая рука), y вверх, z вперёд. модель: x влево, y назад, z вверх (мм)
g=lambda p:np.array([p[0],p[2],-p[1]])/1000
L=lambda a,b:np.linalg.norm(J[a]-J[b])/1000
if __name__=='__main__':
    P={k:w[:3,3] for k,w in W.items()}; D=lambda a,b:np.linalg.norm(P[a]-P[b])
    for a,b,c,e in(('upperleg01.L','lowerleg01.L','LeftUpLeg','LeftLeg'),('lowerleg01.L','foot.L','LeftLeg','LeftFoot'),('upperarm01.L','lowerarm01.L','LeftArm','LeftForeArm'),('lowerarm01.L','wrist.L','LeftForeArm','LeftHand'),('wrist.L','finger3-1.L','LeftHand','LeftHandMiddle1'),('neck01','head','Neck','Head'),('shoulder01.L','upperarm01.L','LeftShoulder','LeftArm')): print(c,'игра',round(D(c,e),3),'солдат',round(L(a,b),3),'отношение',round(D(c,e)/L(a,b),3))
    for k in('foot.L','toe1-1.L','upperleg01.L','root','spine05','spine04','spine03','spine02','spine01','clavicle.L','shoulder01.L','upperarm01.L','neck01','neck02','neck03','head','eye.L','jaw'): print(k,(g(J[k])*1.11).round(3))
