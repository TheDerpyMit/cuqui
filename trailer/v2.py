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
ui={i:read('real/%d.webp'%i)[:,:,:3].copy() for i in [12,30,33,38]}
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
def title(a,b,u):
 v=S(u/.58);w=S((u-.21)/.65);e=E((u-1.6)/.4)
 txt(a,960,420+100*(1-v)-130*e,110,o=v*(1-e))
 txt(b,960,604+120*(1-w)-100*e,170,'timesi',o=w*(1-e))
def render(t):
 global frame
 frame=paper(t)
 if t<3:
  u=S(t/.7);v=S((t-.43)/.68);e=E((t-2.55)/.45)
  over(logo,960-276*v,520-730*e,225*u)
  txt('Cuqui',1080,520+62*(1-v)-730*e,187,'arialbd',o=v)
  txt('A quieter place for your tabs.',960,699-730*e,52,o=S((t-1)/.55))
 elif t<5:
  u=t-3;v=S(u/.57);e=E((u-1.67)/.33)
  panel(ui[38][44:860,:1278],960,540+820*(1-v)-980*e,1380+78*u,.22*(1-v)-.05*u)
  star(1720,229-500*e,112*v,t);gem(207,803+410*e,115*v,t,2)
 elif t<7:title('Separate your tabs','with Spaces.',t-5)
 elif t<11:
  u=t-7;v=S(u/.55);e=E((u-3.58)/.42)
  a=ui[12][40:89,932:1216].copy()
  j=int(u>=1.25)+int(u>=2.5)
  if j:
   old=a[:,157:187].copy();a[:,157:187]=a[:,187:217];a[:,157+j*30:187+j*30]=old
   for k in [0,j]:
    x=172+30*k;cv.rectangle(a,(x-5,17),(x+5,31),a[24,x-8].tolist(),-1)
    cv.putText(a,str(k+1),(x-3,28),cv.FONT_HERSHEY_SIMPLEX,.33,(86,56,70),1,cv.LINE_AA)
  pos=panel(a,960,452+430*(1-v)-780*e,1420,.18*(1-v))
  mouse(*pos(172+30*E((u-.68)/.57)+30*E((u-1.93)/.57),25+22*(1-v)),u-(1.25 if u<2 else 2.5))
  txt(['Research','Writing','Weekend'][j],960,737+80*(1-S((u-1.25*j)/.45))-750*e,108,'timesi',o=v)
 elif t<13:title('Quick Search','Ctrl + K',t-11)
 elif t<16:
  u=t-13;v=S(u/.5);e=E((u-2.63)/.37)
  pos=panel(ui[33][31:358,15:657],960,527+655*(1-v)-900*e,1180+62*u,.19*(1-v))
  mouse(*pos(502-356*E((u-.4)/1.8),253-159*E((u-.4)/1.8)),u-2.25)
 elif t<18:title('Jump to a site','with bangs.',t-16)
 elif t<22:
  u=t-18;v=S(u/.45);e=E((u-2.38)/.5)
  txt('Wikipedia',960,353,116,'timesi',o=v)
  panel(ui[38][50:86,232:881],960,570+300*(1-v),1510)
  q='!w Saturn'[:max(0,int((u-.5)*8)+1)]
  if q:
   a=letters(q,40);over(a,357+a.shape[1]/2,570)
   if len(q)>=2:txt('Wikipedia',1555,570,29,'arialbd','#784637')
  mouse(1810-160*E((u-1.64)/.64),862-277*E((u-1.64)/.64),u-2.375)
  if e:
   frame[:]=cv.addWeighted(frame,1-e,np.full_like(frame,(38,23,19)),e,0)
   r=278*e+980*E((u-3.62)/.38)
   for j in range(2):
    if j:gem(960,540,r,t*.4,2)
    for k in range(9):cv.ellipse(frame,(960,540),(int(r*(1.5+k*.055)),int(r*(.26+k*.012))),-19,180*(1-j),180*(2-j),(144+k*10,157+k*8,204+k*6),max(1,int(r*.016)),cv.LINE_AA)
 elif t<24:title('Choose your','atmosphere.',t-22)
 elif t<27:
  u=t-24;v=S(u/.6);e=E((u-2.68)/.32)
  pos=panel(ui[30][201:642,283:1068],960,536+720*(1-v)-960*e,1390+42*u,.19*(1-v))
  mouse(*pos(610-398*E((u-.56)/1.64),336-87*E((u-.56)/1.64)),u-2.25)
 elif t<29:
  u=t-27;v=S(u/.7)
  panel(ui[38][:860,:1278],960,540+190*(1-v),1320+64*u,.17*(1-v)-.045*u)
 elif t<30.5:
  for i in range(7):
   v=t-29-i*.075;x=185+i*258;y=1350-810*S(v/.54)-940*E((v-.68)/.38)
   if i%2:star(x,y,128,t*2+i)
   else:gem(x,y,106,t+i,i%3)
 else:
  u=t-30.5;v=S(u/.67)
  txt('Cuqui',960,468+80*(1-v),207,'arialbd',o=v)
  txt('Open source. Built on Firefox.',960,665,55,o=S((u-.32)/.6))
 return frame

if __name__=='__main__':
 if 'proof' in sys.argv:
  a=[cv.resize(render(t),(400,225),interpolation=cv.INTER_AREA) for t in [2,4,6,8,9,10,12,15,17,20,21,23,26,28,29.7,32]]
  cv.imwrite('proof.jpg',np.vstack([np.hstack(a[i:i+4]) for i in range(0,16,4)]))
 else:
  p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s','1920x1080','-r',str(FPS),'-i','-','-i','v2.wav','-c:v','libx264','-threads','4','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-b:a','224k','-movflags','+faststart','../Cuqui-Trailer-v2.mp4'],stdin=subprocess.PIPE)
  for i in range(33*FPS):
   p.stdin.write(render(i/FPS).tobytes())
   if i%96==0:print(i//FPS,flush=True)
  p.stdin.close();sys.exit(p.wait())

