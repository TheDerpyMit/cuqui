import numpy as np, wave, subprocess
R=48000
mix=np.zeros((40*R,2))
rng=np.random.default_rng(17)
def put(t,x,pan=0):
 i=round(R*t);n=min(len(x),len(mix)-i)
 if n>0:mix[i:i+n]+=x[:n,None]*np.sqrt([1-pan,1+pan])
def tone(t,m,d,a,pan=0,pad=False):
 u=np.arange(int(R*d))/R
 p=2*np.pi*440*2**((m-69)/12)*u
 x=np.sin(p+.25*np.sin(2*p)*np.exp(-9*u))+.22*np.sin(2.003*p)+.10*np.sin(.997*p)
 env=(1-np.exp(-u*(8 if pad else 230)))*np.exp(-u*(1.3 if pad else 5)/d)*np.minimum(1,(d-u)*9)
 put(t,x*env*a,pan)
 if m>60:put(t+.375,x*env*a*.19,-pan)
for i in range(20):
 c=[[50,57,61,64,66],[45,52,56,59,61],[47,54,57,61,64],[43,50,54,57,59]][i%4 if i<19 else 0]
 for j,m in enumerate(c):tone(2*i+.028*j,m,2.6,.042,(j-2)*.26,True)
 for j in ([0] if i in [0,19] else [0,.75,1.5]):tone(2*i+j,c[0]-12,1.05,.14)
 for j,m in enumerate([3,2,4,1,2,3,1,4]):
  if j in ([0,3] if i%4==0 else [0,2,3,5,7]) and i<19:tone(i*2+j*.25,c[m]+12,.58,.055 if j else .085,.52*np.sin(j+i))
for i in range(4,76):
 t=i/2;u=np.arange(15000)/R
 if i%4 in [0,2] or i%8==7:put(t,.29*np.sin(2*np.pi*(49*u+2.6*(1-np.exp(-40*u))))*np.exp(-15*u))
 if i%4==3:put(t,.055*rng.normal(size=u.size)*np.exp(-37*u)+.085*np.sin(1140*u)*np.exp(-36*u),-.22)
 if i%8!=7:put(t+.25,.022*np.diff(rng.normal(size=u.size+1))*np.exp(-85*u),.35)
for t in [3.5,6,8,12,14,18,20,24,26,29,32,35,37]:
 u=np.arange(R)/R;v=rng.normal(size=u.size);v=np.convolve(v,np.ones(24)/24,'same')-np.convolve(v,np.ones(100)/100,'same')
 for j in range(2):mix[int((t-.63)*R):int((t-.63)*R)+R,j]+=.36*v*np.exp(-((u-.55-j*.09)/.18)**2)
def clip(name):
 return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i','../webui/public/browser-sounds/'+name+'.mp3','-ar',str(R),'-ac','1','-f','f32le','-']),dtype='<f4')
click=clip('click-soft'); slide=clip('card-slide-1')
for t,pan in [(9.5,-.5),(10.75,-.25),(14,0),(16.5,.1),(22.5,.48),(27.5,.16),(29,.38),(30,.45),(31,.5),(34,0)]:
 put(t,click*.85,pan);tone(t,86,.24,.076,pan);tone(t+.08,93,.44,.044,pan)
 if t in [9.5,10.75,29,30,31]:put(t,slide*.35,pan)
for i in range(9):put(20.5+i/8,click*.52,(i-4)/10)
for j,m in enumerate([69,73,76,81]):tone(37.5+j*.125,m,2,.10,j*.2-.3)
mix[-R:]*=np.linspace(1,0,R)[:,None]
with wave.open('score.wav','wb') as f:
 f.setparams((2,2,R,0,'NONE','NONE'));f.writeframes((np.tanh(mix*1.68)*31000).astype('<i2').tobytes())
