import sys, numpy as np
from PIL import Image, ImageFilter
d,static,outp=sys.argv[1],sys.argv[2],sys.argv[3]
W,H=4096,2048
def load(p): return np.asarray(Image.open(p).convert('RGB').resize((W,H)),dtype=np.float32)/255
base=load(d+'/bluemarble.jpg')
st=np.asarray(Image.open(static).convert('RGBA').split()[3].resize((W,H)),dtype=np.float32)/255
def cloud(img):
    mx=img.max(2);mn=img.min(2);L=img.mean(2)
    sat=(mx-mn)/(mx+1e-3)
    bL=base.mean(2)
    c=np.clip((L-np.maximum(bL*0.9,0.10)-0.10)/0.75,0,1)*np.clip(1-(sat-0.10)*2.5,0,1)
    c=np.clip(c*1.15,0,1)**1.15
    valid=(mx>0.02).astype(np.float32)
    v=np.asarray(Image.fromarray((valid*255).astype(np.uint8)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(10)),dtype=np.float32)/255
    return c,v
c18,v18=cloud(load(d+'/VIIRS_NOAA20_CorrectedReflectance_TrueColor_2026-12-18.jpg'))
c17,v17=cloud(load(d+'/VIIRS_NOAA20_CorrectedReflectance_TrueColor_2026-12-17.jpg'))
c=c17*v17+st*0.85*(1-v17)
c=c18*v18+c*(1-v18)
print('coverage 18:',v18.mean(),' 17:',v17.mean(),' either:',np.maximum(v18,v17).mean())
Image.fromarray((np.clip(c,0,1)*255).astype(np.uint8)).save(outp,quality=80)
