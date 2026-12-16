import cv2 as cv,numpy as np,subprocess,sys,math
from PIL import Image,ImageDraw,ImageFont
from functools import lru_cache
from math import sin,cos,pi
cv.setNumThreads(4)
W,H=1920,1080
FPS=30
def E(x):
 x=max(0,min(1,x));return x*x*(3-2*x)
def S(x):return 1-(1-max(0,min(1,x)))**4
def fade(x):return E(x/.42)*E((2-x)/.32)
def read(p):return cv.imread(p,cv.IMREAD_UNCHANGED)
ui={i:read('%d.webp'%i)[:,:,:3].copy() for i in [12,30,38,60,61]}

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
 mask=roundmask(iw,ih,min(21,ih//3,iw//3))
 cv.copyTo(cv.warpPerspective(a,M,(W,H),borderMode=cv.BORDER_REPLICATE),cv.warpPerspective(mask,M,(W,H)),frame)
 return lambda u,v:cv.perspectiveTransform(np.float32([[[u,v]]]),M)[0,0]
def mouse(x,y,press):
 x=int(x);y=int(y);s=1-.24*max(0,1-abs(press)*7)
 pts=np.int32([[0,0],[4,49],[15,37],[26,56],[35,51],[24,32],[41,31]]*1)
 pts=np.int32(pts*s+[x,y])
 if 0<=press<.32:cv.circle(frame,(x,y),int(12+72*S(press/.32)),(55,137,255),max(1,int(6*(1-press/.32))),cv.LINE_AA)
 cv.polylines(frame,[pts],True,(255,255,255),7,cv.LINE_AA);cv.fillPoly(frame,[pts],(32,27,25),cv.LINE_AA)
# Studio reflection map sampled with the reflected viewing direction.
orange='#E66B21'
logo=read('cuqui-icon.png')
@lru_cache(None)
def script(s,size):
 f=ImageFont.truetype('Italianno-Regular.ttf',size)
 a=Image.new('RGBA',(3400,720));ImageDraw.Draw(a).text((65,60),s,font=f,fill=orange,stroke_width=1,stroke_fill=orange)
 return cv.cvtColor(np.asarray(a.crop(a.getbbox())),cv.COLOR_RGBA2BGRA)
def write(s,x,y,size,progress):
 a=script(s,size);h,w=a.shape[:2];n=round(w*min(1,max(0,progress)))
 if n:over(a[:,:n],x-(w-n)/2,y)
def paper(t):
 a=np.full((90,160,3),(244,248,251),np.float32)
 for x,y,c in [(.15+.22*sin(t*.64),1.1,(102,69,0)),(.88+.18*sin(t*.78),.93,(0,64,38)),(.72+.17*cos(t*.4),-.22,(52,31,2))]:
  a-=np.exp(-(((xx-x)*1.5)**2+(yy-y)**2)/.16)[:,:,None]*np.float32(c)*(.6+.27*sin(t))*(1-E((t-19)/2))
 return cv.add(cv.resize(a.astype('uint8'),(W,H)),noise,dtype=cv.CV_8U)
def tile(a,x,y,w,r=16,shadow=1):
 if w<=3:return
 h=round(a.shape[0]*w/a.shape[1]);w=round(w)
 if shadow:over(shade(a.shape[1],a.shape[0]),x,y+18,w*(a.shape[1]+180)/a.shape[1],.63)
 im=cv.resize(a,(w,h),interpolation=cv.INTER_CUBIC)
 mask=roundmask(w,h,min(r,w//3,h//3))
 over(np.dstack((im,mask)),x,y)
def key(s,x,y,t):
 k=max(0,1-abs(t)*7);w=147 if len(s)>1 else 98
 a=np.full((94,w,3),[250,252,255],np.uint8)
 if k>.28:a[:]=(40,108,230)
 tile(a,x,y+9*k,w,19)
 txt(s,x,y+9*k,44,'arial', '#ffffff' if k>.28 else ink)
def keys(k,t,y=890):
 key('Ctrl',899,y,t);key(k,1038,y,t)
def label(s,t,y=140):
 txt(s,960,y+36*(1-S(t/.33)),82,'arial',o=S(t/.35))
def rgb(s):return [int(s[i:i+2],16) for i in (4,2,0)]
home=ui[38][:862,:1280].copy()
def theme(a,b,c):
 g=cv.cvtColor(home,cv.COLOR_BGR2GRAY)
 lut=np.uint8([np.interp(np.arange(256),[0,25,78,152,236,255],[lo,lo,mid,hi,fg,fg]) for lo,mid,hi,fg in zip(rgb(a),rgb(b),rgb(c),[248]*3)]).T
 img=lut[g];img[377:448,547:610]=home[377:448,547:610];img[:44,:42]=home[:44,:42];img[50:86,232:880]=home[50:86,232:880]
 return img
themes=[home,theme('0B1120','223158','576CB3'),theme('161126','493267','946AB7'),theme('091C20','24565A','55B6A7'),ui[12][0:908,26:1290].copy()]
names=['Hearth Espresso','Midnight Atlas','Violet Night','Deep Tide','Astolfo Blossom']
for i in range(5):themes[i]=cv.resize(themes[i],(1280,862))
def window(t):
 # Unfold the page, tab strip, toolbar and search field around a common vanishing point.
 u=t-2.31;d=S(u/1.43);turn=.63*(1-d)
 a=home[93:].copy()
 a[380:438,329:952]=cv.resize(a[376:378,329:952],(623,58))
 v=S(u/.65)
 if u>1.4:
  panel(home,960,540,1440);return
 if v>.01:panel(a,960+570*(1-v),592+780*(1-v),1330+110*d,turn,.08*(1-d))
 for j,(im,cy,delta) in enumerate([(home[:45],80,-550),(home[45:93],133,-435),(home[474:530,330:950],621,550)]):
  q=S((u-.11-.21*j)/.81)
  if q<.01:continue
  z=1+(1-q)*.46;w=1440*im.shape[1]/1280*z
  panel(im,960+(1-q)*(-720 if j==1 else 480),cy+delta*(1-q),w,turn*z,(1-q)*(.16 if j==1 else -.13))
def color_run(t):
 u=(t-4.6)/.5714;j=min(4,int(u));a=themes[j].copy()
 if j:
  prev=themes[j-1]
  for i in range(8):
   n=round(862*E((u-j-i*.016)/.42));a[n:,160*i:160*i+160]=prev[n:,160*i:160*i+160]
 blend=S(u/.62)
 panel(a,960,540+47*blend,1440-205*blend,.055*sin(u*1.3))
 txt(names[j],960,89+25*(1-S((u-j)/.38)),61,'arial',o=blend)
def quick(t):
 u=t-7.45;v=S((u-.55)/.29);e=E((u-2.27)/.29)
 label('Quick Search',u,160)
 keys('K',u-.58,887)
 if v>0:
  a=ui[60][18:263,48:690].copy()
  # Move the selection to the Cuqui settings action.
  if u>1.55:
   a[73:117]=cv.add(a[73:117],(18,24,18,0));a[156:196]=cv.subtract(a[156:196],(17,25,10,0))
  pos=panel(a,960,507-22*(1-v)+900*e,(1190+72*v)*(1-.12*e),.08*(1-v))
  if v<1:frame[:]=cv.addWeighted(frame,v,paper(t),1-v,0)
  if v>.75:mouse(*pos(478-304*E((u-1.03)/1.13),91+85*E((u-1.03)/.73)),u-2.29)
 else:
  txt('Tabs, history and actions',960,520,55,o=S(u/.23))
 if u>2.27:
  tile(ui[30][114:650,280:1066],960,540-1000*(1-e),1190,26)
def spaces(t):
 u=t-10.31;label('Spaces',u)
 j=min(2,int(u/1.1428));v=u-j*1.1428
 # Preserve the photographed control and slide its selected state.
 a=ui[12][40:89,932:1216].copy()
 a=cv.resize(a,(1420,245),interpolation=cv.INTER_CUBIC)
 for n in range(3):
  x=860+n*150;cv.circle(a,(x,120),71,(222,203,248),-1,cv.LINE_AA)
 x=860+150*(j-(1-S(v/.3) if j else 0))
 cv.circle(a,(int(x),120),65,(185,163,225),-1,cv.LINE_AA);cv.circle(a,(int(x),120),65,(88,56,103),4,cv.LINE_AA)
 for n in range(3):cv.putText(a,str(n+1),(844+n*150,138),cv.FONT_HERSHEY_SIMPLEX,1.6,(88,56,103),3,cv.LINE_AA)
 panel(a,960,388+200*(1-S(u/.36)),1280,.13*sin(u*1.7))
 keys(str(j+1),v-.035,858)
 txt(['Research','Writing','Weekend'][j],960+865*(1-E(v/.33)),638,96,'timesi',o=S(v/.29))
 if j and v<.27:txt(['Research','Writing'][j-1],960-865*E(v/.33),638,96,'timesi',o=1-E(v/.27))

cats=ui[61]
photos=[cats[347:687,41:263],cats[347:641,275:497],cats[347:725,508:731],cats[347:744,742:964]]
import json
tags=json.load(open('tags.json',encoding='utf8'))
@lru_cache(1)
def mosaic():
 # One tile per distinct alias. Keep the whole atlas visible at the widest beat.
 a=np.full((2192,3968,3),(235,239,244),np.uint8)
 order=np.random.default_rng(102).permutation(tags)
 for i,q in enumerate(order):
  y,x=divmod(i,128);x=32+30*x;y=29+20*y
  color=[(249,249,251),(232,235,252),(245,234,230),(219,225,243),(237,244,245)][i*13%5 if i%3 else 0]
  cv.rectangle(a,(x,y),(x+28,y+18),color,-1)
  text='!'+str(q);s=min(.255,26/cv.getTextSize(text,0,1,1)[0][0])
  w=cv.getTextSize(text,0,s,1)[0][0]
  cv.putText(a,text,(x+14-w//2,y+12),0,s,(139,123,119),1,cv.LINE_AA)
 return a
def wall(t):
 global frame
 u=t-13.16;z=1+1.6*(1-S(u/.46))+1.5*E((u-.84)/.31)
 a=mosaic();w=int(a.shape[1]/z/2);h=int(a.shape[0]/z/2)
 frame=cv.resize(a[1096-h:1096+h,1984-w:1984+w],(W,H),interpolation=cv.INTER_AREA)
 center=S(u/.25)*(1-E((u-.91)/.24))
 if center>.01:
  tile(np.full((205,897,3),(249,252,255),np.uint8),960,540,math.ceil(897*center),55)
  txt('13,434 bangs',960,540,110,'arialbd',ink,center,center)
 for j,q in enumerate(['!yt','!gh','!w','!pin','!gim','!mdn','!wiki','!imdb','!g','!so']):
  r=j%5;d=S((u-.042*r)/.32);e=E((u-.72-.028*r)/.30)
  x=960+(r-2)*327*(1+.32*(1-d))*(1-e)
  y=540+(1 if j>4 else -1)*(274+48*sin(j*6.7+u*4)+425*(1-d))*(1-e)
  if d>.02 and e<.98:
   tile(np.full((92,208,3),(38,103,229) if j in [2,3,4] else (251,252,255),np.uint8),x,y,208*d*(1-e),29)
   txt(q,x,y,50,'arialbd','#ffffff' if j in [2,3,4] else ink,d*(1-e),d*(1-e))

def bang(t):
 j=min(2,int((t-13.73)/1.715));u=t-13.73-1.715*j
 q,site=[('!w cat','Wikipedia'),('!gim cute kitty','Google Images'),('!pin kittens','Pinterest')][j]
 v=S((u-.63)/.45);out=E((u-1.48)/.24)
 label('Bangs',t-13.73,94)
 a=cats[62:96,186:553].copy();a[:,57:233]=a[:,152:153]
 a[5:28,57:227]=a[9,205];a[5:28,248:351]=a[8,251]
 a=cv.resize(a,(1101,102),interpolation=cv.INTER_CUBIC)
 cv.rectangle(a,(157,18),(684,83),(47,44,43),-1)
 cv.rectangle(a,(747,17),(1050,82),(54,63,76),-1)
 y=465-246*v
 tile(a,960,y,1101,48)
 typed=q[:min(len(q),int(u/.6*len(q))+1)]
 if typed:
  l=letters(typed,37,'arial','#FFFFFF');over(l,587+l.shape[1]/2,y)
  cv.line(frame,(int(593+l.shape[1]),int(y-20)),(int(593+l.shape[1]),int(y+20)),(195,209,255),2)
 if len(typed)>=2:txt(site,1308,y,34,'arial','#FFCA83')
 if not v:return
 Y=663+650*(1-v)-960*out
 if j==0:
  tile(np.full((596,1120,3),255,np.uint8),960,Y,1120,22)
  txt('Wikipedia',652,Y-190,52,'times')
  txt('Cat',604,Y-63,104,'times')
  txt('Felis catus',662,Y+51,57,'timesi')
  txt('A small domesticated feline.',779,Y+145,39)
  tile(photos[0],1296,Y,305,14,0)
 elif j==1:
  tile(cats[268:851,16:988],960,Y,1090,25)
 else:
  txt('Pinterest',960,Y-280,56,'arialbd','#BC1531')
  for i,k in enumerate([3,1,0,2]):
   tile(photos[k],492+i*312,Y+17+49*(i%2)+400*(1-S((u-.67-i*.05)/.4)),287,25)
def frame_at(t):
 global frame
 frame=paper(t)
 if t<2.31:
  e=E((t-1.87)/.44)
  write('Introducing Cuqui',960-80*e,540-640*e,232,E(t/1.72))
 elif t<4.6:window(t)
 elif t<7.45:color_run(t)
 elif t<10.31:quick(t)
 elif t<13.16:spaces(t)
 elif t<14.31:wall(t)
 elif t<18.89:bang(13.73+(t-14.31)*5.16/4.58)
 elif t<21.17:
  for i,s in enumerate(['Based on Firefox','Source on GitHub','Firefox security patches']):
   u=t-18.89-i*.57;v=S(u/.44);e=E((t-20.86)/.31)
   txt(s,960,372+164*i+90*(1-v)-550*e,100 if i<2 else 90,'arial',o=v*(1-e))
 else:
  u=t-21.17;v=S(u/.52);b=E((u-.35)/.65)
  over(logo,960-465*b,540,(205+14*sin(pi*v))*v)
  write('Cuqui Browser',1070,548,187,S((u-.96)/1.04))
 return frame
def render(t):
 for i,c in enumerate([7.45,10.31,13.16,18.89]):
  if abs(t-c)<.15:
   v=E((t-c+.15)/.3);a=frame_at(c-.15+.12*v);b=frame_at(c+.03+.12*v)
   shift=int(v*W)
   if i%2: a,b=b,a;shift=W-shift
   return cv.blur(np.hstack((a[:,shift:],b[:,:shift])),(1+int(34*sin(v*pi)),1))
 return frame_at(t)
if __name__=='__main__':
 if 'proof' in sys.argv:
  a=[cv.resize(render(t),(400,225),interpolation=cv.INTER_AREA) for t in [1.8,3,4.25,5.56,6.25,7.2,8.5,9.6,10.95,11.9,13.73,15.35,16.65,18.35,20.8,23]]
  cv.imwrite('proof.jpg',np.vstack([np.hstack(a[i:i+4]) for i in range(0,16,4)]))
 else:
  p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s','1920x1080','-r','30','-i','-','-i','audio.m4a','-map','0:v','-map','1:a','-c:v','libx264','-threads','4','-crf','15','-preset','veryfast','-pix_fmt','yuv420p','-c:a','copy','-movflags','+faststart','../../Cuqui-Trailer-v3.mp4'],stdin=subprocess.PIPE)
  for i in range(702):
   p.stdin.write(render(i/30).tobytes())
   if i%90==0:print(i//30,flush=True)
  p.stdin.close();sys.exit(p.wait())

