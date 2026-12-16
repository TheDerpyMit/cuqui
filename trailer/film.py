import cv2 as cv,numpy as np,subprocess,sys,math
from PIL import Image,ImageDraw,ImageFont
from functools import lru_cache
from math import sin,cos,pi
cv.setNumThreads(4)
W,H=1920,1080
FPS=24
def E(x):
 x=max(0,min(1,x));return x*x*(3-2*x)
def S(x):return 1-(1-max(0,min(1,x)))**4
def fade(x):return E(x/.42)*E((2-x)/.32)
def read(p):return cv.imread(p,cv.IMREAD_UNCHANGED)
ui=[read('ui%d.png'%i)[:,:,:3].copy() for i in range(11)]
logo=read('../webui/public/cuqui-icon.png')
ink='#201e23'
@lru_cache(None)
def letters(s,n,f='arial',c=ink):
 font=ImageFont.truetype('C:/Windows/Fonts/'+f+'.ttf',n)
 x,y,r,b=font.getbbox(s);k=round(n*(-.045 if f.startswith('arial') else -.036))
 pic=Image.new('RGBA',(max(1,r-x+30),b-y+26));d=ImageDraw.Draw(pic)
 u=14-x
 for char in s:
  d.text((u,12-y),char,font=font,fill=c);u+=font.getlength(char)+k
 return cv.cvtColor(np.asarray(pic.crop(pic.getbbox())),cv.COLOR_RGBA2BGRA)
def over(a,x,y,w=None,opacity=1):
 if opacity<=.001:return
 if w is not None:
  if w<2:return
  a=cv.resize(a,(round(w),max(1,round(w*a.shape[0]/a.shape[1]))),interpolation=cv.INTER_AREA if w<a.shape[1] else cv.INTER_LINEAR)
 h,w=a.shape[:2];x=round(x-w/2);y=round(y-h/2)
 X=max(0,x);Y=max(0,y);R=min(W,x+w);B=min(H,y+h)
 if X>=R or Y>=B:return
 a=a[Y-y:B-y,X-x:R-x];b=frame[Y:B,X:R]
 if a.shape[2]==3:
  cv.addWeighted(a,opacity,b,1-opacity,0,b);return
 m=a[:,:,3:4].astype('float32')*(opacity/255)
 b[:]=b+(a[:,:,:3].astype('float32')-b)*m
def txt(s,x,y,n=60,f='arial',c=ink,o=1,scale=1):
 a=letters(s,n,f,c);over(a,x,y,a.shape[1]*scale if scale!=1 else None,o)
yy,xx=np.mgrid[0:1:90j,0:1:160j].astype('float32')
grain=np.random.default_rng(4).normal(0,1.7,(H,W)).astype('int16')
noise=cv.merge([grain]*3)
def paper(t):
 a=np.full((90,160,3),(244,248,250),np.float32)
 for x,y,r,c in [(.1+.2*sin(t*.55),1+.13*cos(.8*t),.32,(148,149,2)),(.82+.22*cos(t*.6),.95,.37,(0,88,64)),(.52+.2*sin(t*.75),1.18,.24,(142,24,0)),(.02,.6+.3*sin(t*.45),.21,(12,59,0))]:
  a-=np.exp(-(((xx-x)*1.32)**2+(yy-y)**2)/r**2)[:,:,None]*np.array(c,dtype='float32')*E(t/3)*(.9-.75*E((t-36)/3))
 return cv.add(cv.resize(np.clip(a,0,255).astype('uint8'),(W,H)),noise,dtype=cv.CV_8U)
def roundmask(w,h,r):
 a=np.zeros((h,w),np.uint8);cv.rectangle(a,(r,0),(w-r-1,h-1),255,-1);cv.rectangle(a,(0,r),(w-1,h-r-1),255,-1)
 for x in (r,w-r-1):
  for y in (r,h-r-1):cv.circle(a,(x,y),r,255,-1,cv.LINE_AA)
 return a
@lru_cache(None)
def shade(w,h):
 a=np.zeros((h+180,w+180,4),np.uint8);a[:,:,0:3]=(42,21,34)
 a[90:-90,90:-90,3]=roundmask(w,h,min(24,h//3))//4
 a[:,:,3]=cv.resize(cv.GaussianBlur(a[::5,::5,3],(0,0),5.8),(w+180,h+180));return a
def panel(a,x,y,w,turn=0,roll=0):
 h=w*a.shape[0]/a.shape[1];ih,iw=a.shape[:2]
 if w<10:return
 over(shade(iw,ih),x,y+w*.022,w*(iw+180)/iw)
 corners=[]
 for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]:
  z=2400/(2400+u*w*.5*sin(turn));U=u*w*.5*cos(turn);V=v*h*.5
  corners.append([x+(U*cos(roll)-V*sin(roll))*z,y+(V*cos(roll)+U*sin(roll))*z])
 M=cv.getPerspectiveTransform(np.float32([[0,0],[iw,0],[iw,ih],[0,ih]]),np.float32(corners))
 mask=roundmask(iw,ih,min(21,ih//3))
 cv.copyTo(cv.warpPerspective(a,M,(W,H),borderMode=cv.BORDER_REPLICATE),cv.warpPerspective(mask,M,(W,H)),frame)
 return lambda u,v:cv.perspectiveTransform(np.float32([[[u,v]]]),M)[0,0]
def mouse(x,y,press):
 x=int(x);y=int(y);s=1-.24*max(0,1-abs(press)*7)
 pts=np.int32([[0,0],[4,49],[15,37],[26,56],[35,51],[24,32],[41,31]]*1)
 pts=np.int32(pts*s+[x,y])
 if 0<=press<.32:cv.circle(frame,(x,y),int(12+72*S(press/.32)),(55,137,255),max(1,int(6*(1-press/.32))),cv.LINE_AA)
 cv.polylines(frame,[pts],True,(255,255,255),7,cv.LINE_AA);cv.fillPoly(frame,[pts],(32,27,25),cv.LINE_AA)
# Studio reflection map sampled with the reflected viewing direction.
def gem(x,y,r,t,kind=0):
 if r<2:return
 n=min(390,int(r*2)+2)
 v,u=np.mgrid[-1:1:complex(n),-1:1:complex(n)].astype('float32')
 q=u*u+v*v;z=np.sqrt(np.maximum(0,1-q));a=sin(t)*.6
 U=u*cos(a)+v*sin(a);V=v*cos(a)-u*sin(a)
 phase=np.arctan2(U,z+.001)*18+t*4
 b=.15*np.sin(phase)*z
 nx=u+b*cos(a);ny=v+b*sin(a);nz=z-b*U
 l=2*nz/(nx*nx+ny*ny+nz*nz+.001);X=nx*l;Y=ny*l;Z=nz*l-1
 F=.5+.5*np.cos(5*Y+2*X+2*t)
 spec=np.exp(-((Y+.52+X*.23)**2*110+X*X*1.7))+.85*np.exp(-((X-.72)**2*210+Y*Y*2))
 hue=np.array([(255,121,58),(142,94,254),(20,123,255)][kind],np.float32)
 rgb=hue*(.45+.42*F+.24*z)[:,:,None]+(70*(1-z)+125*np.maximum(0,Y)*z+210*spec+23*np.cos(phase))[:,:,None]
 im=np.dstack((np.clip(rgb,0,255),np.clip((1-q)*n,0,1)*255)).astype('uint8')
 over(im,x,y,2*r)
def star(x,y,r,t):
 # Extruded six-lobed chrome rosette with rolling bevels.
 n=340;p=np.linspace(0,2*pi,300);rad=122+32*np.cos(6*p)
 X=rad*np.cos(p+t);Y=rad*np.sin(p+t);a=1.24*sin(t*1.6)
 dep=np.zeros((n,n),np.float32)
 for k in range(-16,17,2):
  u=X*cos(a)+k*sin(a);z=-X*sin(a)+k*cos(a);scale=850/(850-z)
  cv.fillPoly(dep,[np.int32(np.stack([170+u*scale,170+Y*scale],1))],1.+k*.011)
 m=(dep>0).astype('uint8');d=cv.distanceTransform(m,cv.DIST_L2,5)
 z=cv.GaussianBlur(np.sqrt(np.minimum(d,38))*7+dep*7+np.minimum(d,95)*.08,(0,0),3)
 ny,nx=np.gradient(z);l=2/(1+nx*nx+ny*ny);h=(ny*l*.87+nx*l*.41+.25*sin(t)+.28*(l-1))
 val=118+93*np.tanh(h*9)+37*np.sin(12*h)+100*np.exp(-((h+.49)*12)**2)
 im=np.dstack([val+22*np.cos(h*6),val+4,val+12-26*np.cos(h*6),m*255])
 over(np.clip(im,0,255).astype('uint8'),x,y,2.15*r)
def heading(s,t):
 a=letters(s,106);w=a.shape[1];d=S(t/.68);out=E((t-1.57)/.43)
 over(logo,960-w/2-29-120*(1-d),540,120*(1-out),d)
 over(a,1035+140*(1-d)+out*130,540+30*(1-d),None,d*(1-out))
def screen(i):return ui[i][24:756,24:1256]
def pop(t):return (1-E((t-1.6)/.4))*S(t/.54)

def render(t):
 global frame
 frame=paper(t)
 if t<3.5:
  a=S(t/.75);b=S((t-.52)/.86);c=E((t-2.85)/.65)
  txt('Meet',960-288*b,535+90*(1-a),150,o=a*(1-c))
  txt('Cuqui.',1160,532+60*(1-b),185,'timesi',o=b*(1-c))
  star(393-155*(1-b),365,105*b,t*1.6)
  gem(1480,694-42*sin(t*2),98*b+1330*c,t,2)
 elif t<6:
  u=t-3.5;v=S(u/.94);e=E((u-2)/.5)
  panel(screen(0),960,546+620*(1-v)-850*e,1470+85*u,.36*(1-v)-.04*u,-.06*(1-v))
  gem(158+75*v,801+40*sin(t*3)+510*e,111,t,2);star(1700,195-420*e,115,t)
 elif t<8:heading('Switch Spaces.',t-6)
 elif t<12:
  u=t-8;v=S(u/.54);zoom=E((u-.25)/.8)-E((u-2.92)/.8)
  i=8+(u>=1.5)+(u>=2.75);w=1460+1330*zoom
  pos=panel(screen(i),960+858*zoom,540+127*zoom+660*(1-v)-1000*E((u-3.62)/.38),w,.17*(1-v),.012*sin(u))
  x,y=pos(56+75*E((u-.93)/.57)+74*E((u-2.16)/.59),256+55*(1-E((u-.9)/.6)))
  mouse(x,y,u-(1.5 if u<2.12 else 2.75))
 elif t<14:
  u=t-12;v=pop(u)
  txt('Quick search',960,455+75*(1-v),120,o=v)
  for j,label in enumerate(['Ctrl','K']):
   d=pop(u-j*.11);x=886+165*j
   if d>.03:
    card=np.full((102,145,3),[246,251,254],np.uint8);panel(card,x,642,145*d,.45*(1-d));txt(label,x,642,46,o=d)
 elif t<18:
  u=t-14;v=S(u/.5);e=E((u-2.5)/.48)
  if u<2.5:
   panel(ui[3][110:520,360:920],960,540+430*(1-v),1010+50*u,.24*(1-v))
   mouse(1410-574*E((u-1)/1.45),772-295*E((u-1)/1.45),u-2.5)
  else:
   panel(screen(1)[:394],960,540+220*(1-e)-850*E((u-3.6)/.4),1450+130*e,.15*(1-e))
   mouse(836,477+380*E((u-2.5)/.4),u-2.5)
 elif t<20:heading('Search with bangs.',t-18)
 elif t<24:
  u=t-20;v=S(u/.5);e=E((u-2.5)/.55)
  txt('Straight to',960,277,79,o=v*(1-e))
  txt('Wikipedia.',960,397,112,'timesi',o=v*(1-e))
  a=ui[0][417:475,329:951].copy();a[9:48,45:380]=a[12,365]
  w=1450*v
  if w>12:
   pos=panel(a,960,630+142*(1-v)-130*e,w)
   s='!w Saturn'[:max(0,int((u-.5)*8)+1)]
   if s:
    l=letters(s,43);over(l,351+l.shape[1]/2,630-130*e)
    if len(s)>=2:txt('Wikipedia',1314,630-130*e,29,'arialbd','#965127')
   mouse(1830-178*E((u-1.64)/.82),883-249*E((u-1.64)/.82)-130*e,u-2.5)
  if e>0:
   frame[:]=cv.addWeighted(frame,1-e,np.full_like(frame,(38,23,19)),e,0)
   r=281*e+980*E((u-3.65)/.35)
   for j in range(2):
    if j==1:gem(960,540,r,t*.4,2)
    for k in range(9):
     cv.ellipse(frame,(960,540),(int(r*(1.5+k*.055)),int(r*(.26+k*.012))),-19,180*(1-j),180*(2-j),(144+k*10,157+k*8,204+k*6),max(1,int(r*.016)),cv.LINE_AA)
 elif t<26:heading('Make it yours.',t-24)
 elif t<28:
  u=t-26;v=S(u/.6)
  pos=panel(ui[2][110:532,240:1040],960,540+600*(1-v),1460+u*34,.23*(1-v))
  mouse(*pos(591-12*E(u/1.5),334-116*E((u-.4)/1.1)),u-1.5)
 elif t<32:
  u=t-28;j=int(u);v=S((u-j)/.6)
  name=['Violet Night','Deep Tide','Peach Bloom','Blue Mist'][j]
  txt(name,960,134+35*(1-v),99,'timesi',o=v)
  panel(screen(4+j),960+140*(1-v),610,1280+66*v,.31*(1-v),.03*(1-v))
  gem(314,775-60*sin(u*2),102,t,j%3);star(1610,318+40*sin(t*3),105,t)
 elif t<35:
  u=t-32;v=S(u/.5)
  txt('Your colors.',575,405+55*(1-v),130,o=v)
  txt('Your Cuqui.',558,572,137,'timesi',o=S((u-.32)/.55))
  a=screen(6).copy()
  if u>=2:
   reg=a[331:358,558:714];reg[reg[:,:,1]<120]=(123,74,189)
  panel(a[212:540,277:953],1410,488+80*(1-v),799,.26-.08*u,-.045)
  for i,c in enumerate([(227,124,93),(143,96,226),(123,74,189),(86,141,238),(171,169,72)]):
   x=1220+i*89;y=761;cv.circle(frame,(x,y),int(31*S((u-.4-i*.09)/.5)),c,-1,cv.LINE_AA)
   if u>=2 and i==2:cv.circle(frame,(x,y),40,(48,38,46),3,cv.LINE_AA)
  mouse(1730-332*E((u-.95)/1.05),966-205*E((u-.95)/1.05),u-2)
 elif t<37:
  u=t-35
  for i in range(7):
   v=u-i*.1;x=185+i*258;y=1350-810*S(v/.75)-940*E((v-.91)/.48)
   if i%2:star(x,y,128,t*2+i)
   else:gem(x,y,106,t+i,i%3)
 else:
  u=t-37;v=S(u/.72)
  over(logo,960-264*v,515,226*v)
  txt('Cuqui',1084,518+50*(1-v),187,'arialbd',o=v)
  txt('An open-source browser built on Firefox.',960,701,45,o=E((u-.45)/.6))
 return frame
if __name__=='__main__':
 if 'proof' in sys.argv:
  a=[cv.resize(render(t),(400,225),interpolation=cv.INTER_AREA) for t in [2,5,7,9.6,11.5,13,16,17.3,19,22,23.45,27.5,28.8,34.35,36,39]]
  cv.imwrite('proof.jpg',np.vstack([np.hstack(a[i:i+4]) for i in range(0,16,4)]))
 else:
  p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s','1920x1080','-r',str(FPS),'-i','-','-i','score.wav','-c:v','libx264','-threads','4','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-b:a','224k','-movflags','+faststart','../Cuqui-Trailer.mp4'],stdin=subprocess.PIPE)
  for i in range(40*FPS):
   p.stdin.write(render(i/FPS).tobytes())
   if i%96==0:print(i//FPS,flush=True)
  p.stdin.close();sys.exit(p.wait())

