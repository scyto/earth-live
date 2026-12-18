import json,sys,os,time
src,dst=sys.argv[1],sys.argv[2]
J=lambda f:json.load(open(os.path.join(src,f)))
out={}
q=J('quakes_week.geojson')
qs=[]
for f in q['features']:
    p=f['properties'];lon,lat,dep=f['geometry']['coordinates']
    if p['mag'] is None: continue
    qs.append([round(lon,3),round(lat,3),round(dep or 0,1),round(p['mag'],1),p['time'],p['place'] or '',p.get('alert') or '',p.get('tsunami') or 0])
qs.sort(key=lambda x:-x[4])
out['quakes']=qs
out['quakesFetched']=q.get('metadata',{}).get('generated')
a=J('aurora.json')
grid=[0]*(360*181)
for lon,lat,v in a['coordinates']:
    grid[(lat+90)*360+lon]=v
out['aurora']={'obs':a['Observation Time'],'fc':a['Forecast Time'],'grid':grid}
kp=J('kp.json');out['kp']=[[k['time_tag'],k['Kp']] for k in kp[-16:]]
w=J('wind.json');out['wind']=w[0]
g=J('gdacs.json');ev=[]
for f in g['features']:
    p=f['properties'];geo=f['geometry']
    if geo['type']!='Point' or p['eventtype']=='EQ': continue
    lon,lat=geo['coordinates'][:2]
    ev.append([p['eventtype'],p.get('name',''),p.get('alertlevel',''),round(lon,3),round(lat,3),p.get('fromdate',''),p.get('todate','')])
out['events']=ev
out['storms']=[]
out['fetched']=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(os.path.getmtime(os.path.join(src,'active.tle'))))
json.dump(out,open(os.path.join(dst,'live.json'),'w'),separators=(',',':'))
print(len(qs),len(ev),out['fetched'])
