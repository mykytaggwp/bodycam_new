#!/usr/bin/env python3
"""ЖИВЫЕ ЗАПИСИ вместо синтеза: настоящие выстрелы 5,56 и 9 мм, затворы и магазины, удары, двери, ткань, дыхание, боль. Запускать после prepare_audio.py и prepare_audio_extra.py.
prepare_audio_real.py <CDDA-Soundpacks/sound/CC-Sounds> <GunLib/sounds> <mavrodiev/Sounds> <assets/audio>
Авторы и лицензии каждой записи: LICENSES.md, раздел «Звуки»."""
import sys,os,json,glob,subprocess,numpy as np
from scipy.signal import butter,sosfilt,resample_poly
from scipy.io import wavfile
C,GL,B,OUT=sys.argv[1:5]; SR=44100; rng=np.random.default_rng(23); I=json.load(open(OUT+'/index.json')); M=I['sounds']; NEW={}
def load(f):
    x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32).astype(float); assert len(x),f; return x
c=lambda f: load(f'{C}/{f}.ogg'); g=lambda f: load(f'{GL}/{f}.ogg')
def filt(x,lo=None,hi=None,o=2):
    if lo: x=sosfilt(butter(o,lo,'high',fs=SR,output='sos'),x)
    if hi: x=sosfilt(butter(o,hi,'low',fs=SR,output='sos'),x)
    return x
def pitch(x,k): n=int(len(x)/k); return np.interp(np.arange(n)*k,np.arange(len(x)),x)
def fade(x,a=.001,b=.03):
    x=x.copy(); n=max(1,int(a*SR)); m=min(int(b*SR),len(x)); x[:n]*=np.linspace(0,1,n); x[-m:]*=np.linspace(1,0,m)**1.5; return x
def norm(x,p=.9): return x/(abs(x).max()+1e-9)*p
def cut(x,a,b,fa=.002,fb=.03): return fade(x[max(0,int(a*SR)):int(b*SR)],fa,fb)
env=lambda n,t: np.exp(-np.arange(n)/SR/t)
def on(x,thr=.18,pre=.0015): i=np.argmax(abs(x)>thr*abs(x).max()); return x[max(0,i-int(pre*SR)):]      # с самого фронта: выстрел звучит в момент нажатия
def mix(T,*p,drive=0):
    n=int(T*SR); o=np.zeros(n)
    for x,at,k in p: i=int(at*SR); m=min(len(x),n-i); o[i:i+m]+=x[:m]*k
    o=norm(fade(o,.0004,.08)); return norm(np.tanh(o*drive)) if drive else o
def save(key,xs,sr=SR):
    for f in M.get(key,{}).get('files',[]):
        try: os.remove(f'{OUT}/{f}')
        except OSError: pass
    fs=[]
    for i,x in enumerate(xs):
        y=np.clip(norm(x),-1,1); y=resample_poly(y,sr//100,SR//100) if sr!=SR else y; n=f'{key}_{i}.wav' if len(xs)>1 else f'{key}.wav'; wavfile.write(f'{OUT}/{n}',sr,(y*32767).astype(np.int16)); fs.append(n)
    M[key]={'files':fs,'v':1}; NEW[key]=1
# ---------- выстрелы ----------
R='fire_gun/rifles/automatic_rifle/'; ins=[on(c(f'{R}indoor_gunfire/556_auto_rifle_shot_0{i}')) for i in (1,2,3)]; out=[on(c(f'{R}outdoor_gunfire/556_auto_rifle_shot_0{i}')) for i in (1,2,3)]
gar=on(c('fire_gun/generic/genericgun_1')); hg=on(c('fire_gun/handguns/handgun_1')); sg=on(c('fire_gun/shotguns/shotgun_1')); koe=on(c('fire_gun/rifles/rifle_1')); ak=on(g('ak47_shot')); de=on(g('deagle_shot'))
warm=lambda x: norm(norm(x)+norm(filt(x,60,220))*.35)
save('rifle',[mix(.62,(warm(pitch(ins[i%3],.985+.012*i)),0,1),(norm(filt(pitch(out[(i+1)%3],1+.01*i),900)),0,.55),(norm(filt(koe,500,6000)),.0004,.16),drive=1.7) for i in range(6)])
save('rifle_out',[mix(1.0,(warm(pitch(out[i%3],.99+.012*i)),0,1),(norm(filt(ins[(i+2)%3],70,900)),0,.45),(norm(filt(gar,200)),.0006,.22),drive=1.6) for i in range(4)])
save('ak',[mix(.75,(warm(pitch(ak,.95+.015*i)),0,1),(norm(pitch(ins[i%3],.84+.01*i)),0,.75),(norm(filt(pitch(gar,.93),150)),.0005,.40),drive=1.8) for i in range(5)])
save('pistol',[mix(.55,(norm(filt(pitch(de,1.10+.02*i),120)),0,.8),(norm(filt(pitch(hg,1.03+.015*i),75,3000)),0,.55),(norm(filt(pitch(out[i%3],1.22),1200)),0,.5),drive=1.6) for i in range(4)])
save('smg',[mix(.42,(norm(filt(pitch(de,1.24+.02*i),160)),0,.6),(norm(pitch(ins[i%3],1.20+.02*i)),0,.65),(norm(filt(pitch(out[(i+1)%3],1.3),1400)),0,.45),drive=1.6) for i in range(4)])
save('shotgun',[mix(1.1,(warm(pitch(sg,.97+.03*i)),0,1),(norm(pitch(ins[i%3],.72)),0,.65),(norm(filt(pitch(out[i%3],.85),1000)),0,.35),drive=1.8) for i in range(3)])
save('tail',[fade(filt(x,45,h),.03,.6) for x,h in ((hg[int(.10*SR):],900),(pitch(sg,.8)[int(.12*SR):],1300),(pitch(gar,.62)[int(.10*SR):],1000))],22050)
# глушитель: тот же выстрел без верха, поверх него слышна работа автоматики
akr=g('ak47_reload'); b1=c('reload/mag_fed_bolt_action_rifle/bolt_action_rifle_load_01'); b3=c('reload/mag_fed_bolt_action_rifle/bolt_action_rifle_load_03'); act=norm(filt(cut(akr,1.965,2.12,.001,.06),700)); act2=norm(filt(cut(b1,2.37,2.50,.001,.05),600)); gas=lambda n: filt(rng.standard_normal(n),1400,6500)*env(n,.035)*np.clip(np.arange(n)/SR/.003,0,1)
def sup(x,h,tau,k): y=filt(x,85,h,3); y=y*env(len(y),tau); return mix(.40,(norm(y),0,1),(norm(gas(int(.2*SR))),.001,.10),(act if k%2 else act2,.030+.003*k,.30),(act2 if k%2 else act,.062+.003*k,.16))
save('rifle_sup',[sup(pitch(ins[i%3],.96+.02*i),1000+90*i,.060,i) for i in range(4)]); save('pistol_sup',[sup(pitch(filt(de,120),1.1+.03*i),1250+80*i,.042,i) for i in range(4)])
# ---------- механика ----------
b2,b4=[c(f'reload/mag_fed_bolt_action_rifle/bolt_action_rifle_load_0{i}') for i in (2,4)]; p1,p2,p3,p4=[c(f'reload/pocket_pistol/pocket_pistol_load_0{i}') for i in (1,2,3,4)]; dr=g('deagle_reload')
save('magin',[cut(b1,2.24,2.80,.01,.1),cut(b4,2.17,2.68,.01,.1),cut(b2,2.08,2.62,.01,.1)]); save('magout',[cut(akr,.74,1.16,.01,.08),cut(b2,.54,.98,.01,.1)]); save('bolt',[cut(akr,1.66,2.25,.01,.1)])
save('pmagin',[cut(p2,.88,1.20,.01,.06),cut(p4,.95,1.30,.01,.06)]); save('pmagout',[cut(p1,.70,1.02,.01,.05)]); save('slide',[cut(dr,3.09,3.70,.01,.12)])
save('dry',[on(c('fire_gun/empty_1'))]); save('selector',[cut(pitch(c('fire_gun/empty'),1.35),0,.16,.001,.05)]); save('click',[cut(pitch(c('fire_gun/empty_1'),1.7),0,.09,.001,.03)])
save('attach',[mix(.55,(cut(p3,.60,.90),0,1),(cut(p1,.34,.60),.16,.9))]); save('draw',[mix(.6,(norm(cut(b2,1.12,1.60,.02,.15)),0,.8),(norm(cut(c('plmove/clear_obstacle/clear_obstacle_3'),0,.35,.02,.1)),0,.5))])
e0,e1=c('fire_gun/brass_eject'),c('fire_gun/brass_eject_1'); save('casing',[fade(filt(x,1300),.0005,.08) for x in (cut(e0,.575,.92),cut(e1,.005,.40),cut(e1,.79,1.15),cut(e1,1.385,1.80),cut(e0,.045,.40))],32000)
me=[c('smash_fail/metal/smash_fail_metal'+s) for s in ('','_1','_2','_3','_4')]; save('gundrop',[mix(.8,(norm(cut(me[0],0,.7)),0,.7),(norm(cut(b1,2.37,2.8)),.03,.7),(norm(cut(p1,.88,1.03)),.26,.4))])
save('magdrop',[mix(.5,(norm(cut(pitch(e,k),a,b)),0,1),(norm(cut(p1,.90,1.03)),.11,.35)) for e,k,a,b in ((me[0],1.25,0,.4),(p3,.9,1.70,2.0),(p4,.85,1.14,1.5))],32000)
# ---------- шаги и тело ----------
gv=[c(f'plmove/walk_t_gravel_{i}') for i in (1,3,5,7,9,10)]; F=B+'/Effects/Footsteps/'; cs=load(F+'Footsteps-Concrete-Corridor.ogg'); rk=[c(f'plmove/walk_t_rock_floor_{i}') for i in (1,2,3,4)]
low=lambda x: norm(filt(x,35,160))
save('step_concrete',[mix(.42,(norm(filt(cs[int((o-.03)*SR):int((o+.36)*SR)],60)),0,1),(low(rk[i%4]),.01,.35),(norm(filt(gv[i%6],900,7500)),.0,.10+.10*(i%3==0))) for i,o in enumerate([3.14,5.56,7.93,10.26,11.42,14.9])]+[mix(.44,(norm(filt(rk[i],60)),0,1),(norm(filt(gv[i+1],900,7000)),0,.16)) for i in range(3)],32000)
save('step_wood',[mix(.5,(norm(cut(c(f'plmove/walk_t_floor/walk_t_floor_{i}'),0,.5,.002,.15)),0,1),(low(rk[i%4]),.01,.4)) for i in range(1,7)],32000); save('step_carpet',[cut(c(f'plmove/walk_t_carpet/walk_t_carpet_{i}'),0,.35,.003,.08) for i in range(1,9)],32000)
save('step_grass',[mix(.5,(norm(cut(c(f'plmove/walk_t_grass_long/walk_t_grass_long_{i}'),0,.5,.004,.15)),0,.9),(low(rk[i%4]),.03,.30)) for i in (2,3,5,6,8,9,10)],32000); save('step_metal',[mix(.4,(norm(c(f'plmove/walk_metal/walk_metal_{i}')),0,1),(low(rk[i%4]),.02,.3)) for i in range(1,6)],32000)
co=[c(f'plmove/clear_obstacle/clear_obstacle_{i}') for i in (2,3)]; bb=[c(f'melee_hit_flesh/big_bash/big_bash_flesh_{i}') for i in (1,2)]; un=[c(f'melee_hit_flesh/default/unarmed_hit_flesh_{i}') for i in range(1,6)]; thud=load(B+'/Effects/Impacts/Thud-Heavy-Dirt.ogg'); cur=c('open_door/window/open_curtain')
save('cloth',[fade(filt(x,250,7000),.03,.12) for x in (pitch(co[0],1.1),co[1],pitch(cur,1.15))],32000); save('crawl',[fade(filt(pitch(x,k),180,3200),.05,.15) for x,k in ((co[0],.8),(co[1],.78),(cur,.85))],22050)
save('vault',[mix(.8,(norm(co[0]),0,.9),(norm(pitch(co[1],.9)),.26,.8),(low(rk[1]),.05,.4)),mix(.8,(norm(co[1]),0,.9),(norm(pitch(co[0],.88)),.28,.8),(low(rk[2]),.05,.4))],32000)
save('land',[mix(.6,(norm(filt(thud,40,900)),0,.8),(norm(filt(rk[i],80,5000)),.004,.7),(norm(filt(rk[i+1],80,5000)),.045,.5),(norm(co[i%2]),.05,.35)) for i in range(3)],32000); save('palm',[fade(filt(un[i],90,1500),.001,.08) for i in (2,3,4)],22050)
save('bodyfall',[mix(1.0,(norm(filt(thud,45,1100)),.0,.9),(norm(filt(bb[i%2],80,2400)),.01,.7),(norm(filt(un[i],70,1500)),.17+.03*i,.6),(norm(co[i%2]),.05,.45),(low(rk[i]),.30+.05*i,.4)) for i in range(4)],32000); save('sit',[mix(.6,(norm(filt(thud,50,700)),.05,.6),(norm(co[1]),0,.6))],32000)
save('window',[c('close_door/window/close_window')],32000); save('flesh',[mix(.4,(norm(cut(x,0,.38)),0,1),(low(thud),0,.4)) for x in (bb[0],bb[1],un[0],un[1])],32000)
sw=[c(f'melee_swing/small_cutting/small_cutting_swing_{i}') for i in (1,2,3,4,5)]; st=[c(f'melee_hit_flesh/big_stabbing/big_stabbing_flesh_{i}') for i in (1,2,3)]; br=[c('smash_fail/brick/smash_fail_brick'+s) for s in ('','_1','_2','_3','_4')]; cn=[c('smash_fail/concrete/smash_fail_concrete'+s) for s in ('','_3','_4')]
save('knife_swing',sw); save('knife_stab',[mix(.6,(norm(cut(x,0,.6,.002,.15)),0,1),(norm(filt(un[2],None,900)),0,.35)) for x in st]); save('knife_hit',[mix(.3,(norm(br[i]),0,.7),(norm(filt(cut(me[1],0,.25),1500)),0,.35)) for i in (0,2)],32000)
rub=load(B+'/Effects/Impacts/Rubble-Debris-Crash.ogg'); save('hit_dust',[mix(.55,(norm(cn[i%3]),0,.8),(norm(br[i]),0,.8),(norm(filt(cut(rub,.25+.31*i,.75+.31*i,.02,.3),1200)),.03,.16),drive=1.3) for i in range(5)],32000)
save('hit_wood',[mix(.5,(norm(cut(on(c('smash_fail/wood_furn/smash_fail_wood'+s)),0,.45,.0005,.2)),0,1),drive=1.3) for s in ('','_1','_2','_3')],32000); save('hit_spark',[mix(.6,(norm(cut(on(m),0,.55,.0005,.3)),0,1)) for m in me],32000)
save('glass',[c('smash_success/glass/smash_success_glass'+s) for s in ('','_1','_2')])
# ---------- двери ----------
od,cd=c('open_door/door_wood/open_door'),c('close_door/door_wood/close_door'); df=[c(f'smash_fail/door_wood/door_smash_fail_{i}') for i in range(1,6)]; ds=c('smash_success/door_wood/door_smash_success')
save('latch',[cut(od,.02,.38,.004,.1)]); save('shut',[mix(.6,(norm(cut(cd,.12,.42,.002,.12)),0,1),(norm(filt(cut(cd,.0,.14),500)),.05,.25))])
save('kick',[mix(1.0,(norm(ds),0,.9),(norm(df[i]),0,.9),(norm(filt(cut(rub,.3+.4*i,1.0+.4*i,.01,.4),500)),.05,.22),drive=1.8) for i in (0,2)]); save('slam',[mix(.6,(norm(df[i]),0,1),(norm(filt(cd,60)),.0,.5),drive=1.4) for i in (1,3)])
# ---------- дыхание и голос тела ----------
hb=c('speech/ferals/male_heavy_breathing_1'); sb=[c(f'speech/ferals/male_scared_heavy_breathing_{i}') for i in (1,2)]; hm=[c(f'deal_damage/hurt_m/hurt_m_{i}') for i in (1,2,3,4)]; mm=[c(f'speech/ferals/male_mumbling_{i}') for i in (1,2)]
def cen(x): S=abs(np.fft.rfft(x))**2; f=np.fft.rfftfreq(len(x),1/SR); return (S*f).sum()/S.sum()
e=np.array([np.sqrt((hb[i:i+882]**2).mean()) for i in range(0,len(hb)-882,882)]); k=int(.55*SR/882)+np.argmin(e[int(.55*SR/882):int(1.02*SR/882)]); q=k*882/SR; print('вдох и выдох разделены на %.2f с; яркость %d и %d Гц; испуганные %d и %d Гц'%(q,cen(hb[:k*882]),cen(hb[k*882:]),cen(sb[0]),cen(sb[1])))
a,b=cut(hb,.05,q,.05,.08),cut(hb,q,1.62,.03,.15); (a,b)=(a,b) if cen(a)>cen(b) else (b,a); s0,s1=(sb if cen(sb[0])>cen(sb[1]) else sb[::-1])
save('inhale',[fade(filt(pitch(a,k),250,4200),.08,.12) for k in (.80,.86,.92)],22050); save('exhale',[fade(filt(pitch(b,k),180,3200),.05,.2) for k in (.78,.84,.90)],22050); save('hinhale',[fade(filt(x,250,6500),.03,.08) for x in (a,pitch(s0,.95),pitch(s0,1.03))],22050); save('hexhale',[fade(filt(x,180,5200),.03,.12) for x in (b,pitch(s1,.94),pitch(s1,1.02))],22050)
save('pain',[fade(filt(x,110,7000),.003,.06) for x in hm]); save('effort',[fade(filt(pitch(x,k),120,2600),.02,.10) for x,k in ((hm[2],.92),(hm[3],.88),(hm[1],.90))],32000)
save('choke',[mix(.85,(norm(filt(pitch(mm[0],1.02),130,750,3)),0,1),(norm(filt(hm[1],130,620,3)),.02,.5)),mix(.9,(norm(filt(pitch(mm[1],.95),130,720,3)),0,1),(norm(filt(a,400,1500)),.25,.3)),mix(.6,(norm(filt(pitch(hm[0],.92),130,700,3)),0,1),(norm(filt(mm[0],130,600,3)),.1,.5))],22050)
# ---------- громкость: самые громкие 50 мс каждого файла попадают в свой уровень, дБ ----------
LEVEL=dict(rifle=-7,rifle_out=-7.5,ak=-7,pistol=-9,smg=-9.5,shotgun=-6,rifle_sup=-17,pistol_sup=-19,tail=-18,magout=-25,magin=-22,pmagout=-27,pmagin=-24,bolt=-21,slide=-22,dry=-31,selector=-35,click=-38,attach=-27,draw=-31,casing=-31,gundrop=-22,magdrop=-27,step_concrete=-26,step_wood=-25,step_carpet=-31,step_grass=-28,step_metal=-24,cloth=-38,crawl=-46,vault=-31,land=-23,palm=-31,bodyfall=-20,sit=-28,window=-30,flesh=-20,knife_swing=-29,knife_stab=-23,knife_hit=-25,hit_dust=-19,hit_wood=-19,hit_spark=-20,glass=-20,latch=-31,shut=-24,kick=-11,slam=-15,inhale=-58,exhale=-58,hinhale=-51,hexhale=-50,pain=-27,effort=-37,choke=-30)
for k in NEW:
    m=M[k]; m['g']=[]
    for f in m['files']:
        x=load(f'{OUT}/{f}'); w=int(.05*SR); r=max(np.sqrt(np.mean(x[i:i+w]**2)) for i in range(0,max(1,len(x)-w),w//2)); v=10**(LEVEL[k]/20)/(r+1e-9); m['g'].append(round(float(min(v,.98/abs(x).max()) if LEVEL[k]>-14 else v),4))
json.dump(I,open(OUT+'/index.json','w'),ensure_ascii=False); print(len(NEW),'групп из живых записей;',sum(len(M[k]['files']) for k in NEW),'файлов;',sum(os.path.getsize(f) for f in glob.glob(OUT+'/*'))//1024,'КБ; без уровня:',[k for k in NEW if k not in LEVEL])
# ---------- полигон: сталь звенит собственными частотами пластины, бумага хлопает, каретка щёлкает на стыках ----------
def ring(T,f0,part,att): n=int(T*SR); t=np.arange(n)/SR; return norm(sum(a*np.sin(2*np.pi*f0*k*t+rng.random()*6.28)*np.exp(-t/d) for k,a,d in part)*np.clip(t/att,0,1))
PL=[(1,1,.85),(1.73,.62,.62),(2.33,.5,.48),(3.86,.42,.30),(4.11,.33,.27),(5.98,.30,.16),(8.05,.22,.10),(9.7,.16,.07)]; GONG=[mix(2.2,(ring(2.2,f,PL,.0006),0,.8),(norm(cut(on(me[i]),0,.35,.0004,.2)),0,.55),(norm(filt(ring(2.2,f*1.006,PL,.0006),None,3000)),0,.35)) for i,f in ((0,540),(1,556),(3,529))]
FIN=dict(gong=(GONG,-17),paper=([mix(.16,(norm(filt(rng.standard_normal(int(.10*SR)),900,7500)*env(int(.10*SR),.010+.003*i)),0,1),(norm(filt(cut(un[i],0,.12),200,2500)),.001,.5)) for i in range(3)],-24),rail=([mix(.3,(norm(filt(cut(me[i],0,.12),400,4200)),0,.5),(norm(filt(cut(p1,.88,1.03),700)),.035,.6)) for i in (1,2)],-33))
for k,(xs,lv) in FIN.items():
    save(k,xs,32000 if k!='gong' else SR); M[k]['g']=[]
    for f in M[k]['files']: x=load(f'{OUT}/{f}'); w=int(.05*SR); r=max(np.sqrt(np.mean(x[i:i+w]**2)) for i in range(0,max(1,len(x)-w),w//2)); M[k]['g'].append(round(10**(lv/20)/(r+1e-9),4))
json.dump(I,open(OUT+'/index.json','w'),ensure_ascii=False); print('полигон:',{k:M[k]['g'] for k in FIN})
