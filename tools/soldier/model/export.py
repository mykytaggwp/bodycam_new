import os,json,base64,shutil
from kit import stl
import numpy as np
GROUPS={'head':['blush1','blush2','shade1','shade2','tzone','beard1','beard2','lip_up','lip_low','ears','hair_shade']}
def write(P,root,eyes=None,title='Бот из игры',extra_joints='',groups=None):
    groups=groups or {}; inner={x for g in groups.values() for x in g}
    os.makedirs(root,exist_ok=True); [os.remove(root+'/'+f) for f in os.listdir(root) if f.endswith(('.part.txt','.stl.txt','.asm.txt'))]
    use=[];jo=[]
    base=list(P)[0]
    for k,p in P.items():
        open(f'{root}/{k}.stl.txt','w').write(base64.b64encode(stl(p['V'],p['T'])).decode())
        if k in inner: continue
        fr=''; lay=[x for x in groups.get(k,[]) if x in P]; imp=''.join(f'  {x} = import("{x}.stl", unit: "mm")\n' for x in lay)+''.join(f'  color {x} "{P[x]["color"]}"  // {P[x]["name"]}\n' for x in lay)
        if k==base and eyes is not None:
            C=eyes['C']; fr=f"  // Центры глаз, между зрачками {2*C[0]:.0f} мм\n  frame socket_right = place(origin: [{-C[0]:.2f} mm, {C[1]:.2f} mm, {C[2]:.2f} mm], z: [0, 0, 1], x: [1, 0, 0])\n  frame socket_left = place(origin: [{C[0]:.2f} mm, {C[1]:.2f} mm, {C[2]:.2f} mm], z: [0, 0, 1], x: [1, 0, 0])\n"
        open(f'{root}/{k}.part.txt','w').write(f'partdown 3\npart "{p["name"]}" {{\n  material "{p["mat"]}" (density: {p["dens"]} kg/m3)\n  color "{p["color"]}"\n  made by {p["made"]}\n  body = import("{k}.stl", unit: "mm")\n{imp}  frame base = place(origin: [0, 0, 0], z: [0, 0, 1], x: [1, 0, 0])\n{fr}}}\n')
        use.append(f'  use {k} = part("{k}.part")')
        if k!=base: jo.append(f'  joint {k}_place = fixed({base}.base, {k}.base, same_way: true)')
    ex=''
    if eyes is not None:
        for f,t in eyes['files'].items(): open(f'{root}/{f}','w').write(t)
        use+=eyes['use']; ex='\n'.join(eyes['joints'])+'\n'
    open(f'{root}/main.asm.txt','w').write('partdown 3\nassembly "'+title+'" {\n  // Рост 180 см без обуви. Все части стоят в одних осях: спереди -Y, вверх +Z, левая рука бота +X\n'+'\n'.join(use+jo)+'\n'+ex+'}\n')
