#!/usr/bin/env python3
"""АКУСТИКА КОМНАТ: из трассировки 5000 звуковых лучей по настоящей геометрии здания (tools/room_acoustics.js, выполняется внутри игры) делает стереоимпульсы помещений.
prepare_acoustics.py <rir.json> <assets/audio>. Уровень физический: пустая комната звенит громко, двор почти сухой, но отвечает эхом от забора и домов."""
import sys,json,numpy as np
from scipy.signal import butter,sosfilt
from scipy.io import wavfile
D=json.load(open(sys.argv[1])); OUT=sys.argv[2]; SR=24000; rng=np.random.default_rng(5); I=json.load(open(OUT+'/index.json')); I['ir']={}; LEVEL=-15
def band(x,k):
    for f,t in {0:[(500,'low')],1:[(500,'high'),(2000,'low')],2:[(2000,'high'),(6000,'low')],3:[(6000,'high')]}[k]: x=sosfilt(butter(2,f,t,fs=SR,output='sos'),x)
    return x/np.sqrt(np.mean(x**2))
w=int(D['bin']*SR/1000)
for id,H in D['rooms'].items():
    H=np.array(H); n=H.shape[2]*w; tot=H[1].sum(0); c=tot[::-1].cumsum()[::-1]; end=min(n,int((np.argmax(c<c[0]*10**-5.2) or len(c))*w)); common=rng.standard_normal(n); y=np.zeros((n,2)); t=np.arange(n)/SR; mixk=np.clip(1-t/.030,0,1)**.5
    for k in range(4):
        cm=band(common,k)
        for e in (0,1):
            z=cm*mixk+band(rng.standard_normal(n),k)*np.sqrt(1-mixk**2); en=np.repeat(H[k][e],w)/w; en=np.convolve(en,np.ones(w)/w,'same') if t[-1]>.05 else en; y[:,e]+=z*np.sqrt(en)*(1 if k else .8)
    y=y[:end]; m=int(.05*SR); y[-m:]*=np.linspace(1,0,m)[:,None]; y*=10**(LEVEL/20); p=abs(y).max(); wavfile.write(f'{OUT}/ir_{id}.wav',SR,(y/p*32000).astype(np.int16)); I['ir'][id]={'f':f'ir_{id}.wav','k':round(float(p/32000*32767),5)}; print(id,'%.2f с, пик %.3f, энергия %.1f дБ'%(end/SR,p,10*np.log10((y**2).sum()/2)))
json.dump(I,open(OUT+'/index.json','w'),ensure_ascii=False)
