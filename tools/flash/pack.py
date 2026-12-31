# Упаковка расчёта в текстуру: python3 pack.py flash.raw ../../assets/tex/flash.webp. Хранится корень из яркости, в шейдере возводится в квадрат
import sys,numpy as np
from PIL import Image
a=np.fromfile(sys.argv[1],'f4').reshape(512,1024,3); k=[]
for y in (0,1):
    for x in range(4): c=a[y*256:(y+1)*256,x*256:(x+1)*256]; c/=np.percentile(c.max(2),99.92)
Image.fromarray((np.sqrt(np.clip(a,0,1))*255+.5).astype('u1')).save(sys.argv[2],quality=93,method=6)
