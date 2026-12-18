import json,sys
d=json.load(open(sys.argv[1]))
out=[]
for f in d['features']:
    m=f['properties']['mag']
    if m>7.2: continue
    ra,dec=f['geometry']['coordinates']
    try: bv=float(f['properties']['bv'])
    except: bv=0.6
    out+= [round(ra,3),round(dec,3),round(m,2),round(bv,2)]
json.dump(out,open(sys.argv[2],'w'),separators=(',',':'))
print(len(out)//4)
