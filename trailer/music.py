import numpy as np,wave
R=48000
mix=np.zeros((33*R,2))
def put(t,v,p=0):
 k=round(t*R);n=min(len(v),len(mix)-k)
 if n>0:mix[k:k+n]+=v[:n,None]*np.sqrt([1-p,1+p])
def note(t,m,d,a,p=0,kind=0):
 x=np.arange(int(R*d))/R;r=2*np.pi*440*2**((m-69)/12)*x
 if kind==0:
  y=np.sin(r+.85*np.exp(-19*x)*np.sin(2*r))+.24*np.sin(2.002*r)+.105*np.sin(3.01*r)
  y*=np.exp(-5*x/d)*(1-np.exp(-360*x))
 elif kind==1:
  y=(np.sin(r)+.37*np.sin(1.003*r)+.16*np.sin(2*r))*np.sin(np.pi*x/d)**1.45
 elif kind==2:
  y=(np.sin(r)+.34*np.sin(2*r)+.12*np.sin(3*r))*(1-np.exp(-100*x))*np.exp(-3.3*x/d)
 else:
  y=(np.sin(r)+.52*np.sin(2.71*r)+.27*np.sin(4.16*r))*(1-np.exp(-650*x))*np.exp(-7*x/d)
 y*=a*np.minimum(1,(d-x)*120)
 put(t,y,p)
 if not kind and m>55:put(t+.375,y*.16,-p);put(t+.75,y*.075,p)
chords=[[50,57,61,64,66],[54,57,61,64,68],[47,54,57,62,66],[43,50,57,59,66]]
for j in range(16):
 c=chords[[0,1,2,3,0,1,3,2,3,1,2,3,0,1,3,0][j]]
 t=2*j
 for i,m in enumerate(c):
  note(t+.033*i,m,2.7,.023,(i-2)*.35,1)
  if j in [0,3,6,9,11,15]:note(t+.046*i,m,1.66,.052,(i-2)*.34)
 for h in ([0] if j in [0,5,10,15] else [0,.875,1.5]):
  note(t+h,c[0]-12+(12 if h==.875 else 0),1.26 if not h else .45,.155,0,2)
 for k in ([0,3,6] if j%2==0 else [1,4,5,7]):
  if j in [10,15]:continue
  note(t+k*.25,c[[4,2,3,1,3,2,4,2][k]]+(12 if k in [1,3,6] else 0),.83,.068,.44*np.sin(k+j))
for k in range(6,60):
 if k in [20,21,41,42,43,58]:continue
 t=k*.5;x=np.arange(13500)/R
 if k%4 in [0,2] or k%8==7:put(t,.33*np.sin(2*np.pi*(52*x+1.75*(1-np.exp(-58*x))))*np.exp(-18*x))
 if k%4==2:note(t,61,.155,.114,-.17,3);note(t+.012,76,.085,.047,.3,3)
 if k%2:note(t+.25,87,.065,.025,.52,3)
for t in [3,5,7,11,13,16,18,20.375,22,24,27,29,30.5]:
 note(t,50,.46,.098,0,2);note(t,78,.46,.04,.35,3)
for t in [8.25,9.5,15.25,20.375,26.25]:
 note(t,68,.056,.14,-.16,3);note(t+.04,82,.09,.078,.2,3);note(t+.075,85,.62,.038,.23)
for i in range(9):note(18.5+.125*i,70+i%3*4,.056,.09,i*.1-.4,3)
for i,m in enumerate([62,66,69,73,76,78,81]):note(29+i*.081,m,.62,.055,(i-3)*.25)
for i,m in enumerate([62,69,73,78]):note(30.5+i*.125,m,2.36,.11,i*.25-.4)
mix[-R:]*=np.linspace(1,0,R)[:,None]
with wave.open('v2.wav','wb') as f:
 f.setparams((2,2,R,0,'NONE','NONE'));f.writeframes((np.tanh(1.65*mix)*29000).astype('<i2').tobytes())
