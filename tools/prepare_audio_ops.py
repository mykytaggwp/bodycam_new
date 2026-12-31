#!/usr/bin/env python3
"""ГРАНАТЫ, ЛЕЧЕНИЕ, СТЯЖКИ, НОВЫЕ ГОЛОСА. Запускать последним, после prepare_audio_real.py.
prepare_audio_ops.py <CC-Sounds> <GunLib/sounds> <mavrodiev/Sounds> <папка с голосами> <assets/audio>
Авторы записей: LICENSES.md, раздел «Звуки»."""
import sys,os,json,glob,subprocess,numpy as np
from scipy import signal
from scipy.signal import butter,sosfilt,resample_poly
from scipy.io import wavfile
C,GL,B,VO,OUT=sys.argv[1:6]; SR=44100; rng=np.random.default_rng(77); I=json.load(open(OUT+'/index.json')); M=I['sounds']; T=I['text']; NEW=[]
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
norm=lambda x,p=.9: x/(abs(x).max()+1e-9)*p
def cut(x,a,b,fa=.002,fb=.03): return fade(x[max(0,int(a*SR)):int(b*SR)],fa,fb)
env=lambda n,t: np.exp(-np.arange(n)/SR/t); noise=lambda n: rng.standard_normal(n)
def on(x,thr=.18,pre=.0015): i=np.argmax(abs(x)>thr*abs(x).max()); return x[max(0,i-int(pre*SR)):]
def mix(L,*p,drive=0,end=.08):
    n=int(L*SR); o=np.zeros(n)
    for x,at,k in p: i=int(at*SR); m=min(len(x),n-i); o[i:i+m]+=x[:m]*k
    o=norm(fade(o,.0004,end)); return norm(np.tanh(o*drive)) if drive else o
def ring(L,f0,part): n=int(L*SR); t=np.arange(n)/SR; return norm(sum(a*np.sin(2*np.pi*f0*k*t+rng.random()*6.28)*np.exp(-t/d) for k,a,d in part))
def level(x,db): w=int(.05*SR); r=max(np.sqrt(np.mean(x[i:i+w]**2)) for i in range(0,max(1,len(x)-w),w//2)); v=10**(db/20)/(r+1e-9); return round(float(min(v,.98/abs(x).max()) if db>-14 else v),4)
def save(key,xs,db,sr=SR,mp3=False,loop=False):
    for f in M.get(key,{}).get('files',[]):
        try: os.remove(f'{OUT}/{f}')
        except OSError: pass
    fs=[]; gs=[]
    for i,x in enumerate(xs):
        y=np.clip(norm(x),-1,1); gs.append(level(y,db)); y=resample_poly(y,sr//100,SR//100) if sr!=SR else y; n=f'{key}_{i}' if len(xs)>1 else key; w=f'{OUT}/{n}.wav'; wavfile.write(w,sr,(y*32767).astype(np.int16))
        if mp3: subprocess.run(['ffmpeg','-v','error','-y','-i',w,'-b:a','64k' if not loop else '80k',f'{OUT}/{n}.mp3'],check=True); os.remove(w)
        fs.append(n+('.mp3' if mp3 else '.wav'))
    M[key]={'files':fs,'v':1,'g':gs,**({'loop':True} if loop else {})}; NEW.append(key)
# ---------- гранаты ----------
ex,fb,hiss,thr=[g(k) for k in ('explosion','flashbang_boom','smoke_hiss','grenade_throw')]; d1,d2,sm,h1,h2=[on(c('explosion/'+k)) for k in ('default/explosion_default_1','default/explosion_default_2','small/explosion_small','huge/explosion_huge_1','huge/explosion_huge_2')]; ex=on(ex); fb=on(fb); rub=load(B+'/Effects/Impacts/Rubble-Debris-Crash.ogg'); gl=c('smash_success/glass/smash_success_glass_reinforced')
def thump(f0,f1,tau,L=.9): n=int(L*SR); t=np.arange(n)/SR; return np.sin(2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-t/.03))/SR)*np.exp(-t/tau)
crack=lambda t: norm(filt(noise(int(.05*SR)),900,9000)*env(int(.05*SR),t))
save('boom',[mix(2.6,(norm(filt(a,30)),0,1),(norm(b),.001,.8),(thump(120,38,.20),0,.9),(crack(.006),0,.7),(norm(filt(cut(rub,.2+.5*i,1.8+.5*i,.05,.6),300)),.12,.20),drive=2.2,end=.7) for i,(a,b) in enumerate(((ex,d1),(d2,ex)))],-4)
save('boom_out',[mix(3.6,(norm(filt(a,30)),0,1),(norm(h1 if i else h2),.002,.75),(thump(110,34,.24),0,.8),(crack(.006),0,.6),drive=2.0,end=1.2) for i,a in enumerate((d1,ex))],-5)
save('bang',[mix(1.6,(norm(pitch(fb,k)),0,1),(norm(sm),0,.9),(crack(.010),0,1),(thump(210,70,.07,.4),0,.6),drive=2.4,end=.5) for k in (1.0,1.07)],-5)
koe=on(c('fire_gun/rifles/rifle_1')); gar=on(c('fire_gun/generic/genericgun_1')); fo=[on(c(f'fire_gun/rifles/automatic_rifle/outdoor_gunfire/556_auto_rifle_shot_0{i}')) for i in (1,2,3)]
save('sniper',[mix(1.8,(norm(pitch(koe,.90+.02*i)),0,1),(norm(pitch(fo[i],.74)),0,.85),(norm(filt(pitch(gar,.80),80)),.0008,.55),(thump(150,48,.13,.6),0,.6),(crack(.005),0,.5),drive=2.0,end=.6) for i in range(3)],-5)
save('smokepop',[mix(.7,(norm(filt(sm,120,3000)),0,.8),(norm(cut(hiss,.1,.7,.01,.3)),.02,.7),end=.3)],-20)
def loop(x,L,xf=.8): n,m=int(L*SR),int(xf*SR); y=x[:n+m].copy(); w=np.linspace(0,1,m); y[:m]=y[:m]*np.sqrt(w)+y[n:n+m]*np.sqrt(1-w); return y[:n]
a=int(1.5*SR); save('smokehiss',[loop(filt(hiss[a:],220,9000),4.8)],-27,mp3=True,loop=True)
p1,p3,p4=[c(f'reload/pocket_pistol/pocket_pistol_load_0{i}') for i in (1,3,4)]; me=[c('smash_fail/metal/smash_fail_metal'+s) for s in ('','_1','_2','_3','_4')]; PING=[(1,1,.09),(2.76,.7,.06),(5.4,.4,.03),(8.9,.2,.015)]
save('pin',[mix(.35,(norm(filt(cut(p1,.88,1.03),900)),0,.7),(ring(.3,2350,PING),.035,.22),(norm(filt(cut(p3,.62,.74),1200)),.09,.5))],-26); save('spoon',[mix(.5,(norm(filt(cut(p1,.88,1.0),700)),0,.8),(ring(.45,f,PING),.004,.55)) for f in (1750,1930)],-22)
save('nadehit',[mix(.45,(norm(filt(cut(on(me[i]),0,.35,.0005,.2),160)),0,.8),(ring(.3,820+90*i,[(1,1,.05),(2.4,.5,.03),(4.3,.3,.015)]),0,.35),(thump(170,90,.03,.2),0,.5)) for i in (0,2,3)],-22,32000)
sw=[c(f'melee_swing/small_cutting/small_cutting_swing_{i}') for i in (2,4)]; co=[c(f'plmove/clear_obstacle/clear_obstacle_{i}') for i in (2,3)]; cur=c('open_door/window/open_curtain')
save('throw',[mix(.7,(norm(thr),0,.5),(norm(filt(pitch(sw[i],.72),None,3500)),.04,.6),(norm(co[i]),0,.6)) for i in (0,1)],-29)
# липучка: рвётся неровно, частыми щелчками
def velcro(L,f=110):
    n=int(L*SR); x=np.zeros(n); t=.0
    while t<L-.02: i=int(t*SR); m=min(int(.012*SR),n-i); x[i:i+m]+=noise(m)*env(m,.0022)*rng.uniform(.3,1); t+=rng.exponential(1/f/2)+.25/f
    return norm(filt(x,700,8500))*np.sin(np.pi*np.clip(np.arange(n)/n,.02,.98))**.4
save('pouch',[mix(.55,(velcro(.16+.03*i),0,.75),(norm(filt(co[i],200,5000)),.10,.7)) for i in (0,1)],-31,32000)
# ---------- лечение: упаковка, жгут, бинт ----------
def crackle(L,rate): n=int(L*SR); x=(rng.random(n)>1-rate/SR)*noise(n); return norm(filt(np.convolve(x,env(int(.004*SR),.0009))[:n],1400,9500))
save('kit',[mix(.9,(velcro(.22),0,.7),(norm(filt(co[0],250,5000)),.16,.6),(crackle(.5,420),.34,.35),end=.2)],-31,32000); save('tq',[mix(1.0,(velcro(.30,130),0,.6),(norm(filt(co[1],200,4500)),.24,.8),(norm(filt(cut(cur,0,.5),500,4500)),.55,.45),end=.2)],-31,32000)
save('windlass',[mix(.42,(norm(filt(pitch(cur,.62)[:int(.4*SR)],180,1800)),0,.8),(norm(filt(cut(p4,.95,1.1),500)),.20,.35),end=.15) for _ in (0,)]+[mix(.42,(norm(filt(pitch(co[0],.7)[:int(.4*SR)],180,2000)),0,.8),(norm(filt(cut(p1,.88,1.0),500)),.22,.35),end=.15)],-33,32000)
save('wrap',[mix(.5,(norm(filt(pitch(x,k),300,6000)),0,1),end=.2) for x,k in ((co[0],1.18),(co[1],1.12),(cur,1.05))],-34,32000); save('tear',[mix(.4,(crackle(.32,1500),0,.8),(velcro(.25,190),.03,.4),end=.1)],-31,32000)
# ---------- стяжки: зубцы защёлки ----------
tick=norm(filt(cut(pitch(c('fire_gun/empty_1'),2.1),0,.03,.0005,.02),1500)); 
save('ziptie',[mix(.75,(norm(filt(co[i],250,4500)),0,.25),*[(tick*rng.uniform(.7,1),.10+q,.7) for q in np.cumsum(np.linspace(.030,.013,15+3*i))],end=.15) for i in (0,1)],-29)
# ---------- камера под дверь ----------
save('cable',[mix(.8,(norm(filt(pitch(cur,.8),400,3800)),0,.6),(norm(filt(cut(p1,.88,1.0),1500)),.62,.35),end=.2)],-36,32000)
# ---------- выбитая и разбитая дверь ----------
ds=c('smash_success/door_wood/door_smash_success'); wd=[c('smash_success/window/'+k) for k in ('window_boarded_smash_success','wood_smash_success')]; save('doorbreak',[mix(1.5,(norm(ds),0,1),(norm(w),.004,.8),(thump(130,52,.12,.5),0,.7),(norm(filt(cut(rub,.4,1.4,.02,.5),600)),.10,.2),drive=1.9,end=.4) for w in wd],-8)
hm=[c(f'speech/ferals/male_scream_{i}') for i in (1,2)]; save('scream',[mix(min(1.7,len(x)/SR),(norm(filt(x,130,7000)),0,1),end=.3) for x in hm],-21,32000)
# ---------- погода и время суток: стерео из двух несвязанных отрезков одной записи ----------
we=lambda n: c('environment/weather/'+n)
def save2(key,pair,db,kb='96k'):
    m=max(abs(q).max() for q in pair)+1e-9; y=np.stack(pair,1)/m*.9; n=min(len(y),SR*3); r=np.sqrt(np.mean(y**2)); w=f'{OUT}/{key}.wav'; wavfile.write(w,SR,(y*32767).astype(np.int16)); subprocess.run(['ffmpeg','-v','error','-y','-i',w,'-b:a',kb,f'{OUT}/{key}.mp3'],check=True); os.remove(w); M[key]={'files':[key+'.mp3'],'v':1,'g':[round(float(10**(db/20)/r),4)],'loop':True}; NEW.append(key)
def two(x,L,sh): return [loop(np.roll(x,-int(q*SR)),L) for q in (0,sh)]
rms=lambda x: x/np.sqrt(np.mean(x**2)+1e-12)
hr,rs,ir,ss,sp,ci=[we(k) for k in ('heavyrain','WEATHER_RAINSTORM','indoors_rain','WEATHER_SNOWSTORM','weather_sunny/weather_sunny_spring','weather_cloudy/weather_cloudy_autumn')]
hr=hr[SR:-SR]; rs=rs[SR//2:-SR//2]; ir=ir[SR:-SR]; n0=int(12.8*SR); a,b=two(hr,12,14); a2,b2=two(rs,12,6.5); save2('amb_rain',[rms(filt(p,90))+rms(filt(q,120))*.8 for p,q in ((a,a2),(b,b2))],-27,'112k')
a,b=two(ir,12,13); save2('amb_rainin',[rms(filt(p,60,7000))+rms(filt(q,80,900,3))*.55 for p,q in ((a,a2),(b,b2))],-33)
# песчаная буря: порывы ветра и шорох песка, который усиливается вместе с порывом
a,b=two(ss[SR:-SR],14,12); 
def gust(x): w=int(.18*SR); e=np.sqrt(np.convolve(filt(x,150)**2,np.ones(w)/w,'same')); return e/e.max()
def sandy(x): e=gust(x); h=filt(noise(len(x)),2600,9500); h=np.concatenate([h[-SR//2:],h])[:len(x)]; return rms(filt(x,45))+rms(h*(.12+e**1.3))*.42
save2('amb_storm',[sandy(p) for p in (a,b)],-24,'112k')
a,b=two(filt(sp,180),14,9); a2,b2=two(filt(ci,60),14,7); save2('amb_day',[rms(p)*.8+rms(q)*.7 for p,q in ((a,a2),(b,b2))],-36)
a,b=two(filt(ci,60),14,7); save2('amb_dusk',[rms(p) for p in (a,b)],-40,'64k')
th=[we('thunder_far'),we('thunder_near')]; save('thunder',[fade(filt(th[0],35)[:int(10.5*SR)],.05,2.5),fade(filt(pitch(th[1],.9),35,900)[:int(11*SR)],.05,3)],-21,32000,mp3=True)
# капли о жестяной отлив под окном
save('sill',[mix(.22,(ring(.2,900+260*i,[(1,1,.018),(2.3,.6,.010),(4.1,.35,.006)]),0,.6),(norm(filt(noise(int(.02*SR)),1500,8000)*env(int(.02*SR),.003)),0,.8)) for i in range(4)],-36,32000)
# ---------- живые голоса: стоны, предсмертный выдох, дыхание испуганных ----------
fe=lambda n: c('speech/ferals/'+n); hm_=[c(f'deal_damage/hurt_m/hurt_m_{i}') for i in (1,2,3,4)]; hb=fe('male_heavy_breathing_1'); sb=[fe(f'male_scared_heavy_breathing_{i}') for i in (1,2)]; fb=[fe(f'female_anguish_heavy_breathing_{i}') for i in (1,2)]
save('egrunt',[mix(min(.8,len(x)/SR/.9+.05),(norm(filt(pitch(x,k),110,8000)),0,1),end=.12) for x,k in zip(hm_,(.91,.95,.89,.93))],-16.5,32000)
save('edie',[mix(1.9,(norm(filt(pitch(x,.80+.03*i),90,6500)),0,.9),(norm(filt(pitch(hb,.84),180,5200)),.34,.62),(norm(filt(pitch(sb[i%2],.72),160,4200)),1.15,.30),end=.5) for i,x in enumerate((hm_[1],hm_[2],hm_[0]))],-18,32000)
save('breath_m',[mix(len(x)/SR/k+.05,(norm(filt(pitch(x,k),170,8500)),0,1),end=.15) for x,k in ((sb[0],1.0),(sb[1],1.0),(sb[0],.92),(sb[1],1.07))],-31,32000)
save('breath_f',[mix(len(x)/SR/k+.05,(norm(filt(pitch(x,k),200,9000)),0,1),end=.15) for x,k in ((fb[0],1.0),(fb[1],1.0),(fb[0],1.07))],-31,32000)
hfx=[c(f'deal_damage/hurt_f/hurt_f_{i}') for i in (1,3,4)]; save('cry_f',[mix(len(x)/SR+.05,(norm(filt(x,170,9000)),0,1),end=.12) for x in hfx],-17,32000); save('cry_m',[mix(len(x)/SR/k+.05,(norm(filt(pitch(x,k),140,8500)),0,1),end=.12) for x,k in ((hm_[0],1.08),(hm_[3],1.10))],-18,32000)
# ---------- голоса ----------
L=json.load(open(VO+'/lines.json')); LV=lambda k: -24 if k.startswith('v_radio') else -22 if k.startswith('v_me') else -27 if '_idle' in k else -20
for q,d in L.items():
    if q in ('hm','hf'): continue
    for k,txt in d['l'].items():
        key=f'v_{q}_{k}'; f=f'{VO}/{q}_{k}.wav'
        if T.get(key)==txt and key in M: continue
        x=load(f); e=abs(x)>.02*abs(x).max(); i=np.argmax(e); j=len(e)-np.argmax(e[::-1]); x=norm(x[max(0,i-600):j+2500])
        if q=='radio': x=filt(filt(x,420),None,2700,4); x=np.tanh(x*3.2)*.8+filt(noise(len(x)),700,2800)*.02; x=np.concatenate([filt(noise(2600),900,3000)*.12,x,filt(noise(4200),900,3000)*.16*env(4200,.05)])
        elif q=='me': x=np.tanh(filt(x,140,5200)*1.8)
        else: x=pitch(x,1.06 if q=='e1' else 1.0); x=np.tanh(filt(x,170)*3.0); x=fade(x+filt(x,1500,4000)*.5,.002,.05)
        save(key,[x],LV(key),mp3=True); T[key]=txt
json.dump(I,open(OUT+'/index.json','w'),ensure_ascii=False); print(len(NEW),'групп;',sum(os.path.getsize(f) for f in glob.glob(OUT+'/*'))//1024,'КБ всего; файлов',sum(len(m['files']) for m in M.values()),'; множители',{k:M[k]['g'] for k in NEW if not k.startswith('v_')})
# у записей шагов по траве есть постоянное смещение: убираем, иначе в начале и конце слышен тупой щелчок
for q in sorted(os.listdir(OUT)):
    if q.startswith('step_grass_') and q.endswith('.wav'):
        sr_, x_ = wavfile.read(f'{OUT}/{q}'); y_ = x_.astype(np.float64) / 32768; y_ = signal.sosfiltfilt(signal.butter(2, 35, 'hp', fs=sr_, output='sos'), y_, axis=0); n_ = min(len(y_), int(.004 * sr_)); w_ = np.linspace(0, 1, n_); y_[:n_] *= w_; y_[-n_:] *= w_[::-1]; wavfile.write(f'{OUT}/{q}', sr_, (np.clip(y_, -1, 1) * 32767).astype(np.int16))
