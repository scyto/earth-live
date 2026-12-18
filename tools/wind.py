import sys, numpy as np, eccodes
from PIL import Image
f=open(sys.argv[1],'rb'); U={}; V={}; meta=None
while True:
    g=eccodes.codes_grib_new_from_file(f)
    if g is None: break
    sn=eccodes.codes_get(g,'shortName'); lev=eccodes.codes_get(g,'level')
    ni=eccodes.codes_get(g,'Ni'); nj=eccodes.codes_get(g,'Nj')
    vals=eccodes.codes_get_values(g).reshape(nj,ni)
    meta=(eccodes.codes_get(g,'dataDate'),eccodes.codes_get(g,'dataTime'),eccodes.codes_get(g,'stepRange'),eccodes.codes_get(g,'latitudeOfFirstGridPointInDegrees'))
    (U if sn=='u' else V)[lev]=vals
    eccodes.codes_release(g)
print(meta, U.keys())
u=0.6*U[700]+0.4*U[500]; v=0.6*V[700]+0.4*V[500]
if meta[3]<0: u=u[::-1]; v=v[::-1]   # make row 0 = north
enc=lambda a: np.clip(np.round(a*2+128),0,255).astype(np.uint8)
img=np.stack([enc(u),enc(v),np.zeros_like(enc(u))],-1)
Image.fromarray(img).save(sys.argv[2])
print('max speed', np.hypot(u,v).max(), img.shape)
