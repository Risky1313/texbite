# Builds the TexBite logo: Texas in brass with depth-contour rings and a lone star, on night-chart navy.
# Usage: python3 scripts/make-icons.py <texas-geojson-polygon.json>  -> img/logo/*.svg (PNG via ImageMagick)
import json,math,sys,os
ring=json.load(open(sys.argv[1]))
lat0=31.0;k=math.cos(math.radians(lat0))
pts=[(x*k,-y) for x,y in ring]
minx=min(p[0] for p in pts);maxx=max(p[0] for p in pts);miny=min(p[1] for p in pts);maxy=max(p[1] for p in pts)
w,h=maxx-minx,maxy-miny
# visual center: a point inside the state, a bit south-east of the middle (Hill Country)
cx0,cy0=(-98.6*k),-31.0
def path(scale,size,frac,dy=0):
  s=size*frac/max(w,h);ox=size/2-(w*s)/2;oy=size/2-(h*s)/2+dy*size
  out=[]
  for x,y in pts:
    X=(x-minx)*s+ox;Y=(y-miny)*s+oy
    CX=(cx0-minx)*s+ox;CY=(cy0-miny)*s+oy
    out.append((CX+(X-CX)*scale,CY+(Y-CY)*scale))
  return "M"+" L".join(f"{a:.1f},{b:.1f}" for a,b in out)+"Z",((cx0-minx)*s+ox,(cy0-miny)*s+oy),s
def star(cx,cy,r):
  p=[]
  for i in range(10):
    a=-math.pi/2+i*math.pi/5;rr=r if i%2==0 else r*0.40
    p.append(f"{cx+rr*math.cos(a):.1f},{cy+rr*math.sin(a):.1f}")
  return "M"+" L".join(p)+"Z"
def svg(size,frac,bg=True,round_=0,dy=0.0):
  outer,(cx,cy),s=path(1,size,frac,dy)
  rings="".join(f'<path d="{path(sc,size,frac,dy)[0]}" fill="none" stroke="#061117" stroke-opacity="{op}" stroke-width="{size*0.009:.1f}" stroke-linejoin="round"/>' for sc,op in [(0.74,.34),(0.48,.5)])
  b=""
  if bg:
    b=(f'<defs><radialGradient id="g" cx="62%" cy="30%" r="85%"><stop offset="0" stop-color="#123C49"/><stop offset=".55" stop-color="#0A2028"/><stop offset="1" stop-color="#050E13"/></radialGradient></defs>'
       f'<rect width="{size}" height="{size}" rx="{round_}" fill="url(#g)"/>'
       +"".join(f'<circle cx="{size*.62:.0f}" cy="{size*.30:.0f}" r="{size*r:.0f}" fill="none" stroke="#4FD1C5" stroke-opacity=".07" stroke-width="{size*0.004:.1f}"/>' for r in (.18,.30,.42,.54,.66,.78)))
  return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}">{b}'
    f'<defs><linearGradient id="br" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#FFD08A"/><stop offset=".5" stop-color="#F0A443"/><stop offset="1" stop-color="#C46F1C"/></linearGradient></defs>'
    f'<clipPath id="tx"><path d="{outer}"/></clipPath><path d="{outer}" fill="url(#br)" stroke="#FFE3B5" stroke-opacity=".55" stroke-width="{size*0.006:.1f}" stroke-linejoin="round"/>'
    f'<g clip-path="url(#tx)">{rings}</g><path d="{star(cx,cy,size*frac*0.085)}" fill="#061117"/></svg>')
os.makedirs("img/logo",exist_ok=True)
open("img/logo/icon.svg","w").write(svg(1024,0.74,dy=0.01))
open("img/logo/maskable.svg","w").write(svg(1024,0.58,dy=0.01))
open("img/logo/mark.svg","w").write(svg(64,1.0,bg=False))
