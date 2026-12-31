#!/usr/bin/env python3
"""Нож, лестница, глушители, подъём в окно и ВЫРАВНИВАНИЕ ГРОМКОСТИ всех звуков. Запускать после prepare_audio.py.
prepare_audio_extra.py <mavrodiev/Sounds> <game-sound-effects/public/sounds> <assets/audio>
Каждому файлу подбирается множитель g так, чтобы самые громкие 50 мс попали в уровень из таблицы LEVEL (дБ). Выстрел около -6, шаг около -26, дыхание около -42."""
import sys,os,json,subprocess,numpy as np
from scipy.signal import butter,sosfilt,resample_poly
from scipy.io import wavfile
B,G,OUT=sys.argv[1:4]; SR=44100; rng=np.random.default_rng(11); I=json.load(open(OUT+'/index.json')); M=I['sounds']
def load(f): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32).astype(float)
def filt(x,lo=None,hi=None,o=2):
    if lo: x=sosfilt(butter(o,lo,'high',fs=SR,output='sos'),x)
    if hi: x=sosfilt(butter(o,hi,'low',fs=SR,output='sos'),x)
    return x
def pitch(x,k): n=int(len(x)/k); return np.interp(np.arange(n)*k,np.arange(len(x)),x)
def fade(x,a=.001,b=.03):
    x=x.copy(); n=max(1,int(a*SR)); m=min(int(b*SR),len(x)); x[:n]*=np.linspace(0,1,n); x[-m:]*=np.linspace(1,0,m)**1.5; return x
def norm(x,p=.9): return x/(abs(x).max()+1e-9)*p
env=lambda n,t: np.exp(-np.arange(n)/SR/t)
noise=lambda n: rng.standard_normal(n)
def mix(T,*p):
    n=int(T*SR); o=np.zeros(n)
    for x,at,g in p: i=int(at*SR); m=min(len(x),n-i); o[i:i+m]+=x[:m]*g
    return norm(fade(o,.001,.05))
def bell(T,k=1.5): n=int(T*SR); return np.sin(np.pi*np.linspace(0,1,n))**k
def save(name,x,sr=SR):
    y=np.clip(x,-1,1); y=resample_poly(y,sr//100,SR//100) if sr!=SR else y; wavfile.write(f'{OUT}/{name}.wav',sr,(y*32767).astype(np.int16)); b,_,n=name.rpartition('_'); k=b if n.isdigit() else name; M.setdefault(k,{'files':[]}); M[k]['files']=sorted({*M[k]['files'],name+'.wav'})
R=G+'/rpg-audio/'; K=G+'/impact-sounds/'
kd=[load(f'{R}drawKnife{i}.mp3') for i in (1,2,3)]; ks=[load(R+'knifeSlice.mp3'),load(R+'knifeSlice2.mp3')]; cl=[load(f'{R}cloth{i}.mp3') for i in (1,2,3,4)]; wh=[load(f'{G}/opengameart/whoosh-{i}.mp3') for i in range(1,6)]; soft=[load(f'{K}impactSoft_medium_00{i}.mp3') for i in range(4)]; pu=[load(f'{K}impactPunch_medium_00{i}.mp3') for i in range(4)]; ml=[load(f'{K}impactMetal_light_00{i}.mp3') for i in range(5)]; belt=load(R+'clothBelt.mp3')
# нож: вынул, взмах, удар в тело, скользнул по твёрдому
save('knife_draw',mix(.5,(norm(filt(kd[0],700)),0,.8),(norm(filt(belt,300,5000)),0,.4)))
for i in range(3): n=int(.26*SR); save(f'knife_swing_{i}',mix(.3,(filt(noise(n),500+150*i,3800)*bell(.26,3)*.5,0,.8),(norm(filt(cl[i],400,5000)),.02,.35)),22050)
for i in range(3): n=int(.3*SR); save(f'knife_stab_{i}',mix(.4,(norm(filt(pu[i],None,1500)),0,.8),(filt(noise(n),300,2600)*env(n,.035),.012,.5),(norm(filt(ks[i%2],900,6500)),.01,.22)),32000)
for i in range(2): save(f'knife_hit_{i}',mix(.35,(norm(filt(ml[i],900)),0,.6),(norm(filt(ks[i],1500)),0,.4)),32000)
# сдавленный хрип жертвы, рука на рту
def choke(T,f0,k):
    n=int(T*SR); t=np.arange(n)/SR; f=f0*(1+.18*np.sin(2*np.pi*(3.1+k)*t)-.35*t/T)*(1+.02*filt(noise(n),None,18)*12); ph=2*np.pi*np.cumsum(f)/SR; v=np.sign(np.sin(ph))*.5+np.sin(ph)*.5; v*=np.clip(.6+filt(noise(n),None,14)*11,0,1); br=filt(noise(n),500,2200)*.5; y=sum(filt(v+br*.6,q*.82,q*1.2,1)*g for q,g in((430,1),(980,.45),(2100,.12))); e=np.clip(t/.03,0,1)*np.exp(-t/(T*.55)); return norm(fade(np.tanh(filt(y*e,130,1300)*1.5),.004,.12))
for i,(T,f) in enumerate([(.75,118),(.95,104),(.62,132)]): save(f'choke_{i}',choke(T,f,i),22050)
# глушитель: хлопок газов без резкого щелчка, слышен затвор
clk=load(G+'/opengameart/reload-3.mp3'); lev=load(G+'/opengameart/lever-1.mp3'); g2=load(G+'/opengameart/gunshot-2.mp3')
for i in range(4):
    n=int(.34*SR); t=np.arange(n)/SR; body=filt(noise(n),130,900+90*i)*env(n,.030)*np.clip(t/.0018,0,1); th=np.sin(2*np.pi*np.cumsum(70+70*np.exp(-t/.02))/SR)*env(n,.045); hiss=filt(noise(n),1500,5200)*env(n,.05)*np.clip(t/.004,0,1); s=filt(norm(g2[int(.68*SR):int(1.0*SR)]),90,800)
    save(f'rifle_sup_{i}',mix(.36,(norm(body),0,.8),(th,0,.55),(norm(hiss),.002,.11),(norm(s),0,.4),(norm(filt(clk,900)),.036+.004*rng.random(),.20),(norm(filt(lev,700)),.03,.10)))
    save(f'pistol_sup_{i}',mix(.3,(norm(body),0,.6),(th,0,.35),(norm(hiss),.002,.13),(norm(filt(clk,1000)),.030+.004*rng.random(),.32)))
# лестница: перекладины, приставил, скрип стоек
for i in range(5): save(f'rung_{i}',mix(.32,(norm(filt(pitch(ml[i],.72),260,3200)),0,.55),(norm(filt(soft[i%4],None,900)),0,.6)),32000)
save('ladder',mix(1.1,(norm(filt(pitch(ml[1],.6),200,2600)),0,.7),(norm(filt(pitch(ml[3],.55),180,2400)),.13,.5),(norm(filt(load(K+'impactPlate_light_001.mp3'),200,2500)),.36,.35)))
for i in range(2): save(f'vault_{i}',mix(.8,(norm(filt(cl[i],250,4500)),0,.7),(norm(filt(cl[i+2],250,4500)),.22,.6),(norm(filt(soft[i],None,700)),.42,.7)),32000)
save('window',mix(.9,(filt(noise(int(.5*SR)),250,1900)*bell(.5,1)*.5*(1+.6*np.sign(np.sin(np.arange(int(.5*SR))/SR*2*np.pi*38))),0,.4),(norm(filt(load(R+'creak1.mp3'),200,3000)),.05,.35),(norm(filt(load(K+'impactWood_light_001.mp3'),150,2500)),.5,.7)))
for i in range(3): save(f'crawl_{i}',mix(.4,(norm(filt(cl[i],200,2600)),0,.8)),22050)   # шорох одежды при ходьбе на корточках
save('attach',mix(.35,(norm(clk),0,.7),(norm(pitch(clk,.7)),.07,.7),(norm(filt(ml[2],700)),.07,.15)))
LEVEL=dict(rifle=-7,pistol=-9,ak=-7,rifle_sup=-17,pistol_sup=-19,tail=-18,magout=-25,magin=-22,pmagout=-27,pmagin=-24,bolt=-22,slide=-22,dry=-31,selector=-35,click=-37,draw=-30,cloth=-37,magdrop=-26,casing=-31,step_concrete=-25,step_wood=-25,step_carpet=-29,step_grass=-27,gear=-46,creak=-28,latch=-32,shut=-24,kick=-12,slam=-15,hit_dust=-19,hit_wood=-19,hit_spark=-20,flesh=-20,ricochet=-24,whiz=-21,glass=-20,bodyfall=-21,gundrop=-22,zap=-26,drip=-36,amb_room=-41,amb_wind=-37,amb_tube=-36,amb_neon=-36,amb_drone=-42,amb_tv=-42,far=-34,inhale=-58,exhale=-58,hinhale=-50,hexhale=-49,heart=-41,pain=-24,squelch=-33,knife_draw=-33,knife_swing=-34,knife_stab=-25,knife_hit=-26,choke=-29,rung=-31,ladder=-27,vault=-31,window=-31,crawl=-41,attach=-27)
def level(k):
    if k in LEVEL: return LEVEL[k]
    if k.startswith('v_radio') : return -24
    if k.startswith('v_me'): return -22
    if k.startswith('v_e'): return -27 if '_idle' in k else -20
    return -25
for k,m in M.items():
    m['v']=1; m['g']=[]
    for f in m['files']:
        x=load(f'{OUT}/{f}'); w=int(.05*SR); r=max(np.sqrt(np.mean(x[i:i+w]**2)) for i in range(0,max(1,len(x)-w),w//2)); g=10**(level(k)/20)/(r+1e-9); m['g'].append(round(float(min(g,.98/abs(x).max() if level(k)>-14 else g)),4))
json.dump(I,open(OUT+'/index.json','w'),ensure_ascii=False); print(len(M),'звуков; самый большой множитель',max(max(m['g']) for m in M.values()))
