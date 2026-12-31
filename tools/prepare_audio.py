#!/usr/bin/env python3
"""Готовит звуки игры из CC0-записей (Freesound, OpenGameArt, Kenney) и синтеза; голоса: Supertonic TTS (русский).
Запуск: prepare_audio.py <mavrodiev/Sounds> <game-sound-effects/public/sounds> <папка голосов> <assets/audio>"""
import sys,os,glob,json,subprocess,numpy as np
from scipy.signal import butter,sosfilt,lfilter,resample_poly
from scipy.io import wavfile
B,G,VO,OUT=sys.argv[1:5]; SR=44100; os.makedirs(OUT,exist_ok=True); rng=np.random.default_rng(7)
def load(f):
    r=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout; return np.frombuffer(r,np.float32).copy()
def filt(x,lo=None,hi=None,o=2):
    if lo: x=sosfilt(butter(o,lo,'high',fs=SR,output='sos'),x)
    if hi: x=sosfilt(butter(o,hi,'low',fs=SR,output='sos'),x)
    return x
def pitch(x,k): n=int(len(x)/k); return np.interp(np.arange(n)*k,np.arange(len(x)),x)
def fade(x,a=.001,b=.03):
    x=x.copy(); n=int(a*SR); m=min(int(b*SR),len(x)); 
    if n: x[:n]*=np.linspace(0,1,n)
    x[-m:]*=np.linspace(1,0,m)**1.5; return x
def norm(x,p=.95): return x/(abs(x).max()+1e-9)*p
def cut(x,a,b): return x[int(a*SR):int(b*SR)]
def env(n,t): return np.exp(-np.arange(n)/SR/t)
def noise(n): return rng.standard_normal(n)
def mix(n,*p):
    o=np.zeros(n)
    for x,at,g in p: i=int(at*SR); m=min(len(x),n-i); o[i:i+m]+=x[:m]*g
    return o
META={}
def save(name,x,vol=1,sr=SR,mp3=False,loop=False):
    x=np.clip(x,-1,1)
    if mp3:
        subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-c:a','libmp3lame','-b:a','72k',f'{OUT}/{name}.mp3'],input=x.astype(np.float32).tobytes()); f=name+'.mp3'
    else:
        if sr!=SR: x=resample_poly(x,sr//100,SR//100)
        wavfile.write(f'{OUT}/{name}.wav',sr,(x*32767).astype(np.int16)); f=name+'.wav'
    base,_,n=name.rpartition('_'); key=base if n.isdigit() else name
    META.setdefault(key,{'files':[],'v':vol}); META[key]['files'].append(f)
    if loop: META[key]['loop']=True
og=G+'/opengameart/'; ks=G+'/impact-sounds/'
shots={k:load(f'{og}gunshot-{k}.mp3') for k in (1,2,3,4)}
SL=[(2,.68,1.38),(2,1.40,2.09),(3,.69,1.40),(4,.44,.80),(4,.80,1.23),(3,0,.68)]
click=load(og+'reload-3.mp3'); lever=load(og+'lever-1.mp3')
def shot(sl,p,body,thump,crack,mech,tail,T=.62):
    n=int(T*SR); s=norm(pitch(cut(shots[sl[0]],sl[1],sl[2]),p)); t=np.arange(n)/SR
    cr=filt(noise(n),2200)*env(n,.0055)+np.concatenate([np.linspace(1,-1,60),np.zeros(n-60)])*1.2
    bd=filt(noise(n),90,1500)*env(n,.045)*(1+.4*rng.random()); f=52+110*np.exp(-t/.028); th=np.sin(2*np.pi*np.cumsum(f)/SR)*env(n,.085)
    x=mix(n,(s,0,1.0),(cr,0,crack),(bd,.0005,body*.42),(th,0,thump),(norm(click),.038+rng.random()*.008,mech))
    x*=(1-tail)*env(n,.16)+tail; return norm(fade(np.tanh(x*1.9),.0002,.12))
for i in range(4): save(f'rifle_{i}',shot(SL[i],.92+.03*i,1.0,.95,.5,.22,.35),1)
for i in range(3): save(f'pistol_{i}',shot(SL[(i+2)%6],1.18+.04*i,.6,.6,.6,.16,.25,.5),.85)
for i in range(4): save(f'ak_{i}',shot(SL[(i+1)%6],.82+.025*i,1.25,1.1,.32,.28,.45,.7),1)
for i in range(3):
    n=int(1.5*SR); x=filt(noise(n),60,700)*env(n,.34); x=mix(n,(x,0,.8),(filt(shots[1][int(2.05*SR):int(3.3*SR)],None,900),0,1.2)); save(f'tail_{i}',norm(fade(x,.01,.4)),.6,22050)
# механика оружия
r1,r2,r4,ul=load(og+'reload-1.mp3'),load(og+'reload-2.mp3'),load(og+'reload-4.mp3'),load(og+'unlock-1.mp3')
mt=[load(f'{ks}impactMetal_light_00{i}.mp3') for i in range(5)]; mm=[load(f'{ks}impactMetal_medium_00{i}.mp3') for i in range(5)]
E=lambda n,*p,t=None: norm(fade(mix(int(n*SR),*p),.001,.05))
save('magout',E(.4,(norm(click),0,.8),(norm(filt(r4,300)),.03,.7),(filt(noise(6000),800,4000)*env(6000,.03),.05,.16)),.75); save('magin',E(.42,(filt(noise(5000),900,5000)*env(5000,.025),0,.14),(norm(r4),.03,.9),(norm(pitch(click,.8)),.12,1),(norm(filt(mt[0],600)),.12,.25)),.9)
save('pmagout',E(.3,(norm(click),0,.8),(filt(noise(5000),1500,6000)*env(5000,.03),.02,.18)),.6); save('pmagin',E(.3,(norm(pitch(click,1.1)),.05,1),(norm(pitch(r4,1.25)),0,.5)),.75)
save('bolt',E(.4,(norm(pitch(lever,.9)),0,.7),(norm(pitch(click,.7)),.05,1),(norm(filt(mm[1],500)),.055,.3)),.9); save('slide',E(.45,(norm(cut(r2,.88,1.34)),0,1)),.8)
save('dry',E(.12,(norm(pitch(click,1.35)),0,1)),.5); save('selector',E(.1,(norm(pitch(click,1.6)),0,.8)),.4); save('click',E(.09,(norm(pitch(click,1.9)),0,.7)),.35); save('draw',E(.5,(norm(r1),0,1)),.45)
for i in range(3): n=int(.34*SR); t=np.arange(n)/SR; e=np.sin(np.pi*np.clip(t/.3,0,1))**1.5; save(f'cloth_{i}',norm(filt(noise(n),700,5200)*e*(.6+.4*np.abs(filt(noise(n),None,24))*20))*.8,.22,22050)
for i in range(3): save(f'magdrop_{i}',E(.45,(norm(filt(mm[i],250)),0,.8),(norm(load(f'{ks}impactPlate_light_00{i}.mp3')),.0,.5),(norm(mt[i+1]),.13,.35)),.5)
for i in range(5): # звон гильз
    n=int(.32*SR); t=np.arange(n)/SR; x=sum(a*np.sin(2*np.pi*f*(1+.03*rng.standard_normal())*t+rng.random()*6)*env(n,d) for f,a,d in [(3900,1,.05),(6350,.8,.035),(8900,.5,.02),(11800,.3,.012)]); k=int((.055+.03*rng.random())*SR); y=x.copy(); y[k:]+=x[:-k]*.45; save(f'casing_{i}',norm(fade(y,.0004,.05)),.28)
# шаги
F=B+'/Effects/Footsteps/'; S={'concrete':('Footsteps-Concrete-Corridor.ogg',[3.14,5.56,7.93,10.26,11.42,14.9]),'wood':('Footsteps-Floorboards.ogg',[1.31,1.84,4.89,5.40,6.01,13.56]),'carpet':('Footsteps-Carpet-Boots.ogg',[.65,1.27,1.86,2.6,3.06,3.64]),'grass':('Footsteps-Grass-Boots.ogg',[.11,.81,1.5,2.28,3.06,3.81])}
for k,(f,on) in S.items():
    x=load(F+f)
    for i,o in enumerate(on):
        y=cut(x,max(0,o-.035),o+.36); th=filt(noise(len(y)),30,120)*env(len(y),.035); save(f'step_{k}_{i}',norm(fade(filt(norm(y),70 if k!='grass' else 120)+norm(th)*.28,.004,.12)),.5 if k!='carpet' else .4,32000)
for i in range(4): save(f'gear_{i}',norm(fade(filt(load(f'{G}/opengameart/chain-{i+1}.mp3')[:int(.22*SR)],2500),.002,.1)),.06,22050)
# двери
D=B+'/Effects/Doors/'; dw=load(D+'Door-Wood-Open-Close.ogg'); cr=load(D+'Door-Creak-Short.ogg'); sl=load(D+'Door-Metal-Slam.ogg')
save('creak_0',norm(fade(cr,.02,.15)),.55); save('creak_1',norm(fade(pitch(cr,.82),.02,.2)),.55); save('creak_2',norm(fade(pitch(cr,1.17),.02,.15)),.5); save('creak_3',norm(fade(cut(dw,.4,2.2),.05,.3)),.6)
save('latch',norm(fade(np.concatenate([norm(ul)*.8,np.zeros(1000)]),.002,.08)),.4); save('shut',norm(fade(cut(dw,4.42,5.5),.004,.2)),.7)
wh=[load(f'{ks}impactWood_heavy_00{i}.mp3') for i in range(5)]; pl=[load(f'{ks}impactPlank_medium_00{i}.mp3') for i in range(5)]; wc=load(B+'/Effects/Impacts/Wood-Crack.ogg')
for i in range(2): n=int(1.0*SR); th=np.sin(2*np.pi*np.cumsum(48+60*np.exp(-np.arange(n)/SR/.05))/SR)*env(n,.13); save(f'kick_{i}',norm(np.tanh(mix(n,(th,0,1),(norm(wh[i]),0,1),(norm(pl[i]),.008,.9),(norm(cut(wc,.1+.36*i,.8+.36*i)),.02,.7))*1.6)),1)
for i in range(2): save(f'slam_{i}',norm(mix(int(.9*SR),(norm(cut(sl,.5,1.2)),0,.55),(norm(wh[i+2]),0,1),(norm(pl[i+2]),.01,.8))),.85)
# попадания
mi=[load(f'{ks}impactMining_00{i}.mp3') for i in range(5)]; ge=[load(f'{ks}impactGeneric_light_00{i}.mp3') for i in range(5)]; wm=[load(f'{ks}impactWood_medium_00{i}.mp3') for i in range(5)]; pu=[load(f'{ks}impactPunch_heavy_00{i}.mp3') for i in range(5)]
for i in range(4):
    n=int(.38*SR); sn=lambda lo,hi,t: filt(noise(n),lo,hi)*env(n,t); deb=filt(noise(n),2500,9000)*(rng.random(n)>.985)*env(n,.12)*4
    save(f'hit_dust_{i}',norm(fade(np.tanh(mix(n,(sn(300,5000,.018),0,1),(norm(mi[i]),0,.7),(deb,.02,.5))*1.5))),.75,32000); save(f'hit_wood_{i}',norm(fade(np.tanh(mix(n,(sn(300,3800,.014),0,.7),(norm(wm[i]),0,1),(deb,.02,.25))*1.5))),.75,32000)
    save(f'hit_spark_{i}',norm(fade(mix(n,(sn(1500,9000,.008),0,.7),(norm(mm[i]),0,1))) ),.7,32000); save(f'flesh_{i}',norm(fade(np.tanh(mix(n,(norm(filt(pu[i],None,2200)),0,1),(filt(noise(n),200,1400)*env(n,.03),.004,.7))*1.4))),.8,32000)
for i in range(3): n=int(.6*SR); t=np.arange(n)/SR; f0=2600+900*i; f=f0*np.exp(-t*(1.6+.5*i)); x=np.sin(2*np.pi*np.cumsum(f)/SR+2*np.sin(2*np.pi*31*t))*env(n,.16)*np.clip(t/.01,0,1)+filt(noise(n),2000,7000)*env(n,.03)*.4; save(f'ricochet_{i}',norm(fade(x,.002,.2)),.35,32000)
for i in range(3): n=int(.2*SR); x=filt(noise(n),1800+500*i,9000)*env(n,.012); x[:40]+=np.linspace(2,-2,40); x+=filt(noise(n),500,2500)*np.exp(-((np.arange(n)/SR-.03)/.02)**2)*.35; save(f'whiz_{i}',norm(fade(x)),.8,32000)
save('glass_0',norm(fade(cut(load(B+'/Effects/Impacts/Glass-Break-Bottle.ogg'),.46,1.9),.002,.4)),.7); save('glass_1',norm(fade(np.concatenate([norm(load(f'{ks}impactGlass_heavy_00{i}.mp3'))[:int(.3*SR)] for i in (1,)]),.002,.1)),.7)
for i in range(3): save(f'bodyfall_{i}',norm(mix(int(.8*SR),(norm(filt(load(f'{ks}impactSoft_heavy_00{i}.mp3'),None,1200)),0,1),(norm(filt(load(B+"/Effects/Impacts/Thud-Heavy-Dirt.ogg"),None,800)),.02,.8),(norm(filt(load(f'{ks}impactSoft_medium_00{i}.mp3'),None,1800)),.16,.6))),.75,22050)
save('gundrop',E(.6,(norm(load(ks+'impactPlate_heavy_001.mp3')),0,.7),(norm(mm[3]),.02,.8),(norm(mt[2]),.15,.4)),.6)
save('zap',norm(load(B+'/Effects/Interior/Spark-Zap-Short.ogg')),.6)
# атмосфера
dr=load(B+'/Soundscape/Details/Detail-Drip.ogg'); ds=load(B+'/Effects/Interior/Drip-Single.ogg'); save('drip_0',norm(fade(ds,.001,.1)),.35); 
for i,o in enumerate([.4,1.5,2.34,3.65,5.1]): save(f'drip_{i+1}',norm(fade(filt(cut(dr,o-.02,o+.45),200),.004,.2)),.35)
def loop(x,T,xf=1.5): n,m=int(T*SR),int(xf*SR); y=x[:n+m].copy(); w=np.linspace(0,1,m); y[:m]=y[:m]*np.sqrt(w)+y[n:n+m]*np.sqrt(1-w); return y[:n]
A=B+'/Soundscape/'; save('amb_room',norm(loop(load(A+'Bed/Bed-Room-Tone.ogg'),18),.7),.32,mp3=True,loop=True); save('amb_wind',norm(loop(load(A+'Bed/Bed-Wind.ogg'),24),.8),.4,mp3=True,loop=True); save('amb_tube',norm(loop(load(A+'Details/Detail-Tube-Buzz.ogg'),4,.5),.8),.35,mp3=True,loop=True); save('amb_neon',norm(loop(load(A+'Details/Detail-Tube-Flicker.ogg'),8,.5),.8),.35,mp3=True,loop=True)
save('amb_drone',norm(load(A+'Bed/Bed-Drone-Deep-Loop.ogg'),.8),.2,mp3=True,loop=True); n=int(5*SR); tv=filt(noise(n),1200,7500)*.5+filt(noise(n),100,300)*.2; tv*=1+.3*np.sin(2*np.pi*50*np.arange(n)/SR); save('amb_tv',norm(loop(np.concatenate([tv,tv]),4,.5),.5),.16,mp3=True,loop=True)
for i,x in enumerate([load(B+'/Effects/Weather/Wind-Gust-Corridor.ogg'),load(B+'/Effects/Moments/Boom-Low-Distant.ogg'),pitch(cr,.6)]): save(f'far_{i}',norm(fade(filt(x,60,900),.1,.6)),.35,22050)
# дыхание: вдох и выдох через форманты
def breath(T,out,h):
    n=int(T*SR); t=np.arange(n)/SR; e=np.sin(np.pi*np.clip(t/T,0,1)**(.6 if out else 1.25))**1.4; x=noise(n); y=sum(filt(x,f*.8,f*1.22,1)*g for f,g in ([(520,1),(1350,.7),(2500,.4)] if out else [(900,.6),(1900,1),(3300,.7)])); return norm(fade(filt(y*e,180,6500 if h else 4200)))
for i in range(3): save(f'inhale_{i}',breath(.62+.05*i,False,False),.13,22050); save(f'exhale_{i}',breath(.85+.06*i,True,False),.13,22050); save(f'hinhale_{i}',breath(.42+.04*i,False,True),.34,22050); save(f'hexhale_{i}',norm(np.tanh(breath(.55+.05*i,True,True)*1.6)),.38,22050)
hb=load(og+'heartbeat-1.mp3'); save('heart',norm(filt(hb,None,160)),.8,22050)
for i,(p,a,b) in enumerate([(1.0,.0,.55),(.85,.0,.6),(1.12,.0,.45)]): save(f'pain_{i}',norm(np.tanh(breath(.4,True,True)*.9+np.sin(2*np.pi*np.cumsum((150-40*np.linspace(0,1,int(.4*SR)))*p)/SR)*env(int(.4*SR),.13)*np.sign(np.sin(2*np.pi*np.cumsum((150-40*np.linspace(0,1,int(.4*SR)))*p)/SR))*.55)),.6,22050)
# рация
n=int(.09*SR); save('squelch',norm(fade(filt(noise(n),900,3200),.002,.03)),.28,22050)
# голоса
TXT={}; L=json.load(open(VO+'/lines.json'))
for g,d in L.items():
    for k,txt in d['l'].items():
        f=f'{VO}/{g}_{k}.wav'
        if not os.path.exists(f): print('нет голоса',f); continue
        x=load(f); e=abs(x)>.02*abs(x).max(); i=np.argmax(e); j=len(e)-np.argmax(e[::-1]); x=norm(x[max(0,i-600):j+2500])
        if g=='radio': x=filt(filt(x,420),None,2700,4); x=np.tanh(x*3.2)*.8+filt(noise(len(x)),700,2800)*.02; x=norm(np.concatenate([filt(noise(2600),900,3000)*.12,x,filt(noise(4200),900,3000)*.16*env(4200,.05)]),.8); v=.5
        elif g=='me': x=np.tanh(filt(x,140,5200)*1.8); x=norm(x,.85); v=.5
        elif g in('e1','e2'):
            loud=not k.startswith('idle'); 
            if loud: x=pitch(x,1.06 if g=='e1' else 1.0); x=np.tanh(filt(x,170)*3.0); x=x+filt(x,1500,4000)*.5
            x=norm(fade(x,.002,.05),.92); v=1.0 if loud else .55
        else: x=norm(fade(filt(x,120),.002,.05),.9); v=.7
        save(f'v_{g}_{k}',x,v,mp3=True); TXT[f'v_{g}_{k}']=txt
json.dump({'sounds':META,'text':TXT},open(OUT+'/index.json','w'),ensure_ascii=False)
print(len(META),'звуков',sum(os.path.getsize(f) for f in glob.glob(OUT+'/*'))//1024,'КБ')
