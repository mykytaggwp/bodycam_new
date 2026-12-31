#!/usr/bin/env python3
"""Собирает игровые текстуры из наборов ambientCG / Poly Haven (CC0).
Каждый материал = 2 файла: <имя>_c.webp (цвет) и <имя>_n.webp (R,G = нормаль XY, B = шероховатость).
Запуск: prepare_textures.py <папка пакета com.mavrodiev.asset-library> <папка assets/tex>"""
import sys, glob, os, numpy as np, cv2
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
A = lambda n: ('ambientCG', n)
P = lambda n: ('PolyHaven', n)
# имя: (источник, размер, насыщенность, яркость)
SETS = {
 'plaster': (P('plaster_grey_04'),1024,.7,1.0), 'painted': (A('PaintedPlaster004'),1024,0.0,1.25),
 'mold': (A('Wallpaper002C'),1024,.8,.95), 'wallpaper': (('3DTextures','WallpaperBackrooms001'),1024,.45,.8),
 'concrete': (A('Concrete034'),1024,1,.8), 'panels': (A('Concrete008'),1024,1,.75), 'concdark': (A('Concrete028'),1024,1,1),
 'brick': (A('Bricks051'),1024,.65,.7), 'brickw': (A('Bricks060'),1024,.8,.8),
 'tilesd': (P('large_floor_tiles_02'),1024,.8,1), 'tilesb': (P('floor_tiles_08'),1024,.6,.85), 'tilesw': (A('Tiles132A'),512,.18,1.05),
 'parquet': (P('rectangular_parquet'),1024,.75,.9), 'lino': (P('old_linoleum_flooring_01'),1024,.55,.7),
 'ceil': (A('OfficeCeiling001'),512,1,.85), 'wood': (A('Wood048'),1024,.8,.75), 'planks': (A('PaintedWood009C'),1024,.8,.75),
 'metal': (A('Metal009'),512,1,1), 'metalp': (A('Metal041A'),512,1,1), 'metalb': (A('Metal032'),512,.7,1), 'dplate': (A('DiamondPlate001'),512,1,1),
 'fabric': (A('Fabric019'),512,1,.95), 'leather': (A('Fabric031'),512,1,1.1), 'carpet': (A('Carpet011'),512,.35,.75),
 'rubber': (A('Rubber004'),512,.4,1), 'asphalt': (P('clean_asphalt'),1024,1,1.1), 'ground': (P('brown_mud_leaves_01'),1024,.7,.75), 'paving': (A('PavingStones038'),1024,.8,.8),
}
def find(d, *keys):
    for f in sorted(glob.glob(d+'/*')):
        b=os.path.basename(f).lower()
        if b.endswith('.meta'): continue
        if any(k in b for k in keys): return f
for name,((src,dirn),size,sat,gain) in SETS.items():
    d=f'{SRC}/Textures/{src}/{dirn}'
    col=cv2.imread(find(d,'_color','_diff','basecolor'),cv2.IMREAD_COLOR)
    nor=cv2.imread(find(d,'normalgl','nor_gl','_normal'),cv2.IMREAD_COLOR)
    ms=find(d,'metallicsmoothness'); mk=find(d,'_mask'); ro=find(d,'rough')
    if ms and 'wet' not in os.path.basename(ms).lower(): rough=255-cv2.imread(ms,cv2.IMREAD_UNCHANGED)[...,3]
    elif mk: rough=255-cv2.imread(mk,cv2.IMREAD_UNCHANGED)[...,3]
    elif ro: rough=cv2.imread(ro,cv2.IMREAD_GRAYSCALE)
    else: rough=np.full(col.shape[:2],200,np.uint8)
    f=lambda im: cv2.resize(im,(size,size),interpolation=cv2.INTER_AREA)
    col,nor,rough=f(col).astype(np.float32),f(nor),f(rough)
    g=col@np.array([.114,.587,.299],np.float32)
    col=np.clip((g[...,None]*(1-sat)+col*sat)*gain,0,255).astype(np.uint8)
    nr=np.dstack([rough,nor[...,1],nor[...,2]])       # BGR -> R=nx G=ny B=rough
    cv2.imwrite(f'{OUT}/{name}_c.webp',col,[cv2.IMWRITE_WEBP_QUALITY,80])
    cv2.imwrite(f'{OUT}/{name}_n.webp',nr,[cv2.IMWRITE_WEBP_QUALITY,84])
    print(name,size,'avg',[round(float(x)) for x in col.reshape(-1,3).mean(0)[::-1]],'rough',round(float(rough.mean())), os.path.getsize(f'{OUT}/{name}_c.webp')//1024, os.path.getsize(f'{OUT}/{name}_n.webp')//1024)
# детали: R = гранж, G = пыль, B = бесшовный шум
s=f'{SRC}/Textures/Surface/'
r=lambda p,m=cv2.IMREAD_GRAYSCALE: cv2.resize(cv2.imread(p,m),(1024,1024),interpolation=cv2.INTER_AREA)
norm=lambda x: cv2.normalize(x,None,0,255,cv2.NORM_MINMAX)
gr,du,no=norm(r(s+'T_Detail_Grime.png')),norm(r(s+'T_Detail_Dust.png')),norm(r(s+'T_Noise_Tileable.png'))
cv2.imwrite(OUT+'/detail.webp',np.dstack([no,du,gr]),[cv2.IMWRITE_WEBP_QUALITY,82])
# атлас декалей 4x4 по 256
D=f'{SRC}/Decals/Textures/'
at=np.zeros((1024,1024,4),np.uint8)
names=['T_Decal_Crack','T_Decal_Dirt-Base','T_Decal_Leak','T_Decal_Oil-Stain','T_Decal_Rust-Streak','T_Decal_Stain','T_Decal_Edge-Wear','T_Decal_Puddle-Mask']
for i,n in enumerate(names):
    im=cv2.imread(D+n+'.png',cv2.IMREAD_UNCHANGED)
    if im.ndim==2: im=np.dstack([np.zeros_like(im)+18]*3+[im])
    if im.shape[2]==3: im=np.dstack([np.zeros(im.shape[:2]+(3,),np.uint8)+18,cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)])
    im=cv2.resize(im,(252,252),interpolation=cv2.INTER_AREA)
    y,x=i//4*256+2,i%4*256+2; at[y:y+252,x:x+252]=im
np.save('/tmp/decal_base.npy',at)
cv2.imwrite('/tmp/decal_base.png',at)
