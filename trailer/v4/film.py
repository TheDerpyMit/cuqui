import math,sys,subprocess,json,cv2 as cv,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageColor,ImageFilter,ImageOps
from functools import lru_cache as cache
from math import sin,cos,pi
cv.setNumThreads(4)
W,H=1920,1080
orange='#D95C10';ink='#242126'
def sat(x):return min(1,max(0,x))
def ease(x):
 x=sat(x);return x*x*(3-2*x)
def out(x):return 1-(1-sat(x))**4
def xy(*a):return tuple(round(x*2) for x in a)
@cache(None)
def font(n,f):
 return ImageFont.truetype('Italianno-Regular.ttf' if f=='pen' else 'C:/Windows/Fonts/'+f+'.ttf',int(2*n))
def canvas(w,h):return Image.new('RGBA',xy(w,h))
def box(a,x,y,w,h,r,c,b=None,l=1):
 ImageDraw.Draw(a).rounded_rectangle(xy(x,y,x+w-.5,y+h-.5),round(2*r),fill=c,outline=b,width=max(1,round(l*2)))
def line(a,points,c,w=2):ImageDraw.Draw(a).line(xy(*points),fill=c,width=round(w*2),joint='curve')
def text(a,s,x,y,n,c=ink,f='arial',anchor='lm'):
 ImageDraw.Draw(a).text(xy(x,y),s,fill=c,font=font(n,f),anchor=anchor)
def sprite(a):return cv.cvtColor(np.array(a.convert('RGBa')),cv.COLOR_RGBA2BGRA)
def put(im,x,y,scale=1,alpha=1,turn=0,tilt=0):
 if scale<.005 or alpha<.002:return
 h,w=im.shape[:2];corn=[]
 for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]:
  X=i*w*scale/4;Y=j*h*scale/4
  Z=3400/(3400+X*sin(turn)+Y*sin(tilt))
  corn.append([x+X*cos(turn)*Z,y+Y*cos(tilt)*Z])
 c=np.float32(corn);l,t,r,b=cv.boundingRect(c);r=min(W,r+l+1);b=min(H,b+t+1);l=max(0,l-1);t=max(0,t-1)
 if r<=l or b<=t:return
 if not turn and not tilt:
  iw,ih=round(w*scale/2),round(h*scale/2)
  if min(iw,ih)<1:return
  L=round(x-iw/2);T=round(y-ih/2);l=max(L,0);t=max(T,0);r=min(W,L+iw);b=min(H,T+ih)
  if r<=l or b<=t:return
  m=cv.resize(im,(iw,ih),interpolation=cv.INTER_AREA)[t-T:b-T,l-L:r-L]
 else:
  mat=cv.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),c-np.float32([l,t]))
  m=cv.warpPerspective(im,mat,(r-l,b-t),flags=cv.INTER_LINEAR)
 if alpha<1:m=cv.convertScaleAbs(m,alpha=alpha)
 dst=frame[t:b,l:r];rgb=cv.cvtColor(m,cv.COLOR_BGRA2BGR)
 dst[:]=cv.add(rgb,cv.multiply(dst,cv.cvtColor(255-m[:,:,3],cv.COLOR_GRAY2BGR),scale=1/255))
@cache(180)
def glyph(s,n,f,c):
 ft=font(n,f);l,t,r,b=ft.getbbox(s)
 a=Image.new('RGBA',(r-l+48,b-t+48));ImageDraw.Draw(a).text((24-l,24-t),s,fill=c,font=ft)
 return sprite(a)
def word(s,x,y,n,f='arial',c=ink,scale=1,alpha=1):put(glyph(s,n,f,c),x,y,scale,alpha)
@cache(35)
def shadow(w,h,r):
 a=Image.new('RGBA',(w+152,h+152));ImageDraw.Draw(a).rounded_rectangle((76,76,w+76,h+76),r,fill=(48,24,27,53))
 return sprite(a.filter(ImageFilter.GaussianBlur(27)).resize(xy(w+152,h+152)))
def card(a,x,y,scale=1,alpha=1,turn=0,tilt=0,shade=.92):
 put(shadow(a.shape[1]//2,a.shape[0]//2,25),x,y+23*scale,scale,alpha*shade,turn,tilt)
 put(a,x,y,scale,alpha,turn,tilt)
logo=Image.open('cuqui-icon.png').convert('RGBA')
def mark(a,x,y,n):a.alpha_composite(logo.resize(xy(n,n),Image.Resampling.LANCZOS),xy(x,y))
def search(a,x,y,c,r=10):
 d=ImageDraw.Draw(a);d.ellipse(xy(x-r,y-r,x+r,y+r),outline=c,width=max(3,round(r*.44)));line(a,[x+r*.68,y+r*.68,x+r*1.55,y+r*1.55],c,r*.23)
palette=[('Hearth Espresso','#1D120F','#714934','#FBEAD9','#E3A266'),('Midnight Atlas','#0B1120','#374D80','#F6EFE7','#DA9A63'),('Deep Tide','#091C20','#286A71','#EAFBF7','#81DFC9'),('Violet Night','#161126','#594080','#F8F0FF','#D3B0FF'),('Alya','#FFF2F6','#E9A9C4','#40251F','#A34270')]
def mix(a,b,q):return tuple(round(i+(j-i)*q) for i,j in zip(ImageColor.getrgb(a),ImageColor.getrgb(b)))
@cache(None)
def browser(i):
 name,bg,glow,fg,ac=palette[i];panel=mix(bg,glow,.25);edge=mix(bg,fg,.22)
 a=canvas(1450,880);box(a,0,0,1450,880,27,bg,edge)
 yy,xx=np.mgrid[-1:1:200j,-1:1:360j].astype('float32')
 z=.48+.42*np.sin(xx*3.4+yy*2+i)*np.cos(yy*2.6-xx*1.2)+.09*np.sin(4*xx+3*yy)
 u=np.array(ImageColor.getrgb(bg));v=np.array(ImageColor.getrgb(glow));im=Image.fromarray(np.uint8(u+(v-u)*z[:,:,None])).resize(xy(1426,744),Image.Resampling.BICUBIC)
 mask=Image.new('L',im.size);ImageDraw.Draw(mask).rounded_rectangle((0,0,*im.size),32,255);a.paste(im,xy(12,124),mask)
 mark(a,588,377,80);text(a,'Cuqui',688,420,53,fg,'arialbd')
 tab=canvas(1450,55);box(tab,0,0,1450,55,20,bg);mark(tab,13,12,30)
 for j,s in enumerate(['New Tab','Cuqui Settings']):
  x=57+j*254
  if not j:box(tab,x,7,247,41,13,panel,ac)
  text(tab,s,x+17,27,16,fg);text(tab,'×',x+227,27,18,fg)
 text(tab,'+',573,26,24,fg);text(tab,'−       □       ×',1308,26,19,fg)
 bar=canvas(1426,58);box(bar,0,0,1426,58,16,panel,edge)
 box(bar,18,22,18,14,3,None,fg,1.6);line(bar,[24,22,24,36],fg,1.5)
 text(bar,'←    →    ↻',62,27,22,fg)
 box(bar,200,9,703,40,20,bg,ac,1.5);text(bar,'G',218,29,18,ac,'arialbd');text(bar,'Search with Google or enter address',256,29,15,fg)
 search(bar,1002,28,fg,7)
 for j in range(3):
  x=1032+j*43;box(bar,x,21,19,15,3,None,fg,1.6)
  if j==1:line(bar,[x+9,22,x+9,36],fg,1.5)
  else:line(bar,[x,27,x+19,27],fg,1.5)
 box(bar,1160,10,126,38,19,bg,edge);box(bar,1163,12,38,34,17,panel,ac)
 for j in range(3):text(bar,str(j+1),1182+j*41,29,14,fg,anchor='mm')
 box(bar,1310,23,13,13,7,ac)
 for k in range(3):line(bar,[1378,23+6*k,1396,23+6*k],fg,1.6)
 field=canvas(720,69);box(field,0,0,720,69,17,panel,edge);search(field,34,32,fg,9);text(field,'Search the web or enter an address',66,35,19,fg)
 return tuple(map(sprite,[a,tab,bar,field]))
def window(i,progress,w,cy,turn=0,offset=0):
 base,tab,bar,field=browser(i);q=progress
 for j,(a,dy) in enumerate(zip((base,tab,bar,field),(0,-410,-353,88))):
  d=1-out((q-j*.115)/.65);x=960+offset+[0,-730,660,0][j]*d
  y=cy+w*dy+[850,-455,-465,536][j]*d
  card(a,x,y,w*(1+.25*d),1-d,turn+d*(.53 if j%2 else -.45),.25*d,[.93,.18,.2,.68][j])

@cache(20)
def keys(k):
 a=canvas(238,83)
 for x,w,s in [(0,134,'Ctrl'),(150,88,k)]:
  box(a,x,0,w,83,18,'#FFFCFA','#DCD4CC',2);text(a,s,x+w/2,41,35,ink,'arial','mm')
 return sprite(a)
def shortcut(k,t):
 press=math.exp(-((t-.10)/.07)**2)
 card(keys(k),960,870+press*9,1-.08*press,out(t/.16),shade=.6)
@cache(20)
def quickbox(query,selected):
 a=canvas(1020,396);box(a,0,0,1020,396,31,'#FFF4F7','#FFFFFF',2)
 box(a,18,18,984,87,18,'#F7E2E9','#E5C9D4')
 text(a,query or 'Search Google, websites, tabs and actions',45,62,28,ink if query else '#766771')
 x=45+font(28,'arial').getlength(query)/2;line(a,[x,42,x,82],orange,2)
 items=['History','Clear recent history…','Cuqui settings'] if not query else ['Cuqui settings','Search settings','General settings']
 for j,s in enumerate(items):
  y=145+65*j
  if j==selected:box(a,18,y-30,984,60,14,'#EFD4DE','#D5BBC6')
  text(a,'⚙',47,y,29,ink,'seguisym');text(a,s,90,y,24);text(a,'Action',977,y,20,'#755F69',anchor='rm')
 text(a,'↑ ↓   Navigate       Tab   Complete       Enter   Open       Esc   Close',42,355,20)
 return sprite(a)
@cache(6)
def strip(j):
 a=canvas(1000,150);box(a,0,0,1000,150,45,'#F8CCDB','#FFF7F9',3)
 for i in range(4):
  x=29+i*112;box(a,x,27,96,96,48,'#FBDDEA','#E4AFBD',2)
  if i==0:search(a,x+44,71,ink,17)
  else:
   box(a,x+27,57,42,34,6,None,ink,4)
   if i==2:line(a,[x+48,58,x+48,89],ink,4)
   else:line(a,[x+28,70,x+68,70],ink,4)
 box(a,480,24,385,101,51,'#F6C5D3','#EAB7C6',2)
 box(a,488+124*j,30,116,89,45,'#E3A6BB','#863359',3)
 for i in range(3):text(a,str(i+1),546+i*124,75,36,ink,anchor='mm')
 for i in range(3):line(a,[910,60+15*i,954,60+15*i],ink,4)
 return sprite(a)
@cache(None)
def photo(i):
 a=Image.open('cat%d.png'%i).convert('RGBA');a=a.crop((0,0,a.width,a.height-25));a.thumbnail((215,346))
 m=Image.new('L',a.size);ImageDraw.Draw(m).rounded_rectangle((0,0,a.width-1,a.height-1),16,255);a.putalpha(m)
 return sprite(a)
@cache(70)
def bar(q,site):
 a=canvas(1220,107);box(a,0,0,1220,107,54,'#2C292F','#DC8740',4)
 text(a,'G',47,54,39,'#FFF8F3','arialbd');text(a,'⌄',98,49,30,'#FFF8F3')
 text(a,q,153,53,38,'#FFFFFF');x=155+font(38,'arial').getlength(q)/2;line(a,[x,30,x,77],'#FAAA67',3)
 if len(q)>1:
  box(a,868,15,330,77,39,'#534238');text(a,site,1033,54,32,'#FFBD85',anchor='mm')
 return sprite(a)
@cache(None)
def wiki():
 a=canvas(1040,410);box(a,0,0,1040,410,30,'white')
 text(a,'Wikipedia',64,73,40,ink,'times');text(a,'Cat',62,168,81,ink,'times')
 line(a,[64,226,670,226],'#C2C2C2',1)
 text(a,'Felis catus',64,276,36,ink,'timesi');text(a,'A small domesticated feline.',64,342,29)
 return sprite(a)
@cache(None)
def collage():
 tags=json.load(open('tags.json',encoding='utf8'))
 a=np.full((2200,3940,3),[248,250,252],np.uint8)
 for i,s in enumerate(np.random.default_rng(4).permutation(tags)):
  y,x=divmod(i,128);x=48+x*30;y=48+y*20
  cv.rectangle(a,(x,y),(x+27,y+17),(228,230,250) if i%3 else (244,234,226),-1)
  q='!'+s;z=min(.24,25/cv.getTextSize(q,0,1,1)[0][0]);cv.putText(a,q,(x+2,y+12),0,z,(150,136,139),1,cv.LINE_AA)
 return a
def mini(t):
 global frame
 a=collage();d=1+.55*(1-out(t/.4));w=int(1970/d);h=int(1100/d)
 frame=cv.resize(a[1100-h:1100+h,1970-w:1970+w],(W,H),interpolation=cv.INTER_AREA)
 for i,q in enumerate(['!yt','!w','!gh','!pin','!mdn','!gim']):
  x=960+(i%3-1)*359;y=540+(-1 if i<3 else 1)*(242+46*sin(i+8*t))
  b=canvas(236,99);box(b,0,0,236,99,48,orange if i%2 else '#FFFFFF');text(b,q,118,50,43,'#FFFFFF' if i%2 else ink,'arialbd','mm')
  card(sprite(b),x,y,.55+.45*out((t-.025*i)/.29))
 b=canvas(860,157);box(b,0,0,860,157,38,'#FFFCF8');text(b,'13,434 bangs',430,80,93,ink,'arialbd','mm');card(sprite(b),960,540,.8+.2*out(t/.35))
def result(j,u):
 q,site=[('!w cat','Wikipedia'),('!gim cute kitty','Google Images'),('!pin kittens','Pinterest')][j]
 v=out((u-.31)/.27);a=out(u/.15)
 card(bar(q[:1+int(sat(u/.32)*(len(q)-1))],site),960,498-250*v,.95+.05*a,a)
 if v<.001:return
 y=638+190*(1-v)
 if j==0:
  card(wiki(),960,y,1,v);put(photo(0),1290,y,2.02,v)
 else:
  for i,k in enumerate([0,1,2,3] if j==1 else [3,1,0,2]):
   d=out((u-.305-i*.034)/.27);im=photo(k)
   put(im,960+(i-1.5)*266,y+(i%2*90-45 if j==2 else 0)+130*(1-d),2.28,d)
def title(a,b,u):
 d=out(u/.30);e=out((u-.09)/.34);v=ease((u-.82)/.18)
 word(a,960,444+56*(1-d)-58*v,111,'arial',ink,1,d*(1-v))
 word(b,960,614+64*(1-e)-42*v,168,'pen',orange,1,e*(1-v))
yy,xx=np.mgrid[0:1:90j,0:1:160j].astype('float32')
def paper(t):
 a=np.full((90,160,3),(246,249,252),np.float32)
 for x,y,c in [(.02+.15*sin(t),1.05,(96,54,0)),(.96+.15*cos(.7*t),.82,(0,56,30)),(.82,-.21,(60,29,0))]:
  a-=np.exp(-(((xx-x)*1.4)**2+(yy-y)**2)/.159)[:,:,None]*np.float32(c)*.66
 return cv.resize(a.astype('uint8'),(W,H),interpolation=cv.INTER_CUBIC)
def scene(t):
 global frame
 frame=paper(t)
 if t<2.31:
  d=out(t/.58);e=out((t-.35)/.61);p=ease((t-1.91)/.4)
  word('Introducing',960,392+70*(1-d)-105*p,176,'pen',orange,1-.08*p,d*(1-p))
  word('Cuqui',960,626+83*(1-e)-68*p,276,'pen',orange,.93+.07*e,e*(1-p))
 elif t<4.02:
  u=t-2.31;e=ease((u-1.43)/.28)
  window(0,u/.98,.91+.09*out(u/1.2)-.16*e,540+1050*e,.18*(1-out(u/1.03)))
 elif t<5.16:title('Five themes.','Your choice.',(t-4.02)/1.14)
 elif t<8.03:
  p=(t-5.16)/.574;j=int(p);v=p-j;e=ease((t-7.81)/.22)
  d=ease(v/.49);x=1560*(1-d)
  if j and d<1:window(j-1,1,.885,595,-.21*d,x-1560)
  window(j,1,.885,595-1150*e,.19*(1-d),x)
  word(palette[j][0],960,105-270*e,60,alpha=out(v/.32)*(1-ease((v-.76)/.24)))
 elif t<9.16:title('Quick Search','at your fingertips.',(t-8.03)/1.13)
 elif t<11.45:
  u=t-9.16;shortcut('K',u-.05)
  v=out((u-.17)/.27);e=ease((u-2.03)/.26)
  query='settings'[:int(8*sat((u-.61)/.75))]
  if v:card(quickbox(query,0),960,489-64*(1-v)-860*e,1.14+.06*v,v)
  if 1.45<u<2.06:
   p=out((u-1.45)/.39);x=int(1400-720*p);y=int(658-227*p)
   pts=np.int32([[0,0],[3,46],[15,34],[25,51],[33,46],[23,30],[39,28]])+[x,y]
   cv.polylines(frame,[pts.astype('int32')],True,(255,255,255),6,cv.LINE_AA);cv.fillPoly(frame,[pts.astype('int32')],(34,31,32),cv.LINE_AA)
   if u>1.85:cv.circle(frame,(x,y),int(44*out((u-1.85)/.28)),(34,104,226),2,cv.LINE_AA)
 elif t<12.59:title('Spaces','for productivity.',(t-11.45)/1.14)
 elif t<14.88:
  u=t-12.59;j=0 if u<.58 else 1 if u<1.15 else 2;v=u-[0,.58,1.15][j];e=ease((u-2.02)/.27)
  shortcut(str(j+1),v)
  card(strip(j),960,368+100*(1-out(u/.32))-820*e,1.14,1,.13*(1-out(u/.51)))
  word(['Research','Writing','Weekend'][j],960+160*(1-out(v/.31)),612-790*e,105,'timesi',ink,1,out(v/.27)*(1-ease((v-.44)/.13) if j<2 else 1))
 elif t<16.02:title('Bangs','straight to the source.',(t-14.88)/1.14)
 elif t<16.59:mini(t-16.02)
 elif t<19.84:
  u=(t-16.59)/(3.25/3);j=min(2,int(u));result(j,u-j)
 elif t<21.55:
  for i,s in enumerate(['Based on Firefox','Source on GitHub','Firefox security patches']):
   u=t-19.84-.36*i;v=out(u/.37);e=ease((t-21.32)/.23)
   word(s,960,379+158*i+80*(1-v)-60*e,93,'arial',ink,1,v*(1-e))
 else:
  u=t-21.55;v=out(u/.34);b=ease((u-.18)/.53);d=out((u-.58)/.48)
  put(icon,960-468*b,540,.92+.08*v,v)
  word('Cuqui Browser',1080,547+35*(1-d),190,'pen',orange,.95+.05*d,d)
 return frame
icon=sprite(logo.resize((420,420),Image.Resampling.LANCZOS))
def render(t):
 for cut in (11.45,14.88,16.02,16.59,17.6733,18.7567,19.84):
  if abs(t-cut)<.117:
   u=ease((t-cut+.117)/.234)
   a=scene(cut-.117+.10*u);b=scene(cut+.017+.1*u)
   # Optical dissolve on complete frames, no sliding clipping planes.
   return cv.addWeighted(a,1-u,b,u,0)
 return scene(t)
if __name__=='__main__':
 if 'proof' in sys.argv:
  shots=[.9,3.65,4.6,5.62,6.61,7.63,8.6,10.9,12,13.67,15.46,16.42,17.45,18.49,19.67,21,22.92,2.9]
  cv.imwrite('proof.jpg',np.vstack([np.hstack([cv.resize(render(t),(430,242),interpolation=cv.INTER_AREA) for t in shots[i:i+3]]) for i in range(0,len(shots),3)]))
 else:
  p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s','1920x1080','-r','30','-i','-','-i','audio.m4a','-map','0:v','-map','1:a','-c:v','libx264','-threads','4','-crf','13','-preset','veryfast','-pix_fmt','yuv420p','-c:a','copy','-movflags','+faststart','../../Cuqui-Trailer-v4.mp4'],stdin=subprocess.PIPE)
  for i in range(702):
   p.stdin.write(render(i/30).tobytes())
   if i%90==0:print(i//30,flush=True)
  p.stdin.close();sys.exit(p.wait())

