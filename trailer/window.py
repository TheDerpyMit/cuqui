import socket,subprocess,json,time,tempfile,pathlib,itertools,base64
from pathlib import Path
from PIL import Image
d=Path(tempfile.mkdtemp(dir='.')).resolve()
(d/'user.js').write_text('user_pref("cuqui.onboardingCompleted",true);\nuser_pref("marionette.port", 2869);\nuser_pref("browser.shell.checkDefaultBrowser",false);\nuser_pref("cuqui.theme","morning-cuqui");')
with (d/'user.js').open('a') as out:out.write('\nuser_pref("gfx.webrender.software", true);\nuser_pref("layers.acceleration.disabled",true);\nuser_pref("webgl.disabled",true);')
si=subprocess.STARTUPINFO();si.dwFlags|=subprocess.STARTF_USESHOWWINDOW;si.wShowWindow=0;p=subprocess.Popen(['../target/snap-preview/cuqui.exe','-no-remote','-profile',str(d),'-marionette','--remote-allow-system-access','-purgecaches','about:blank'],startupinfo=si,stdout=open('native.log','w'),stderr=subprocess.STDOUT)
try:
 for i in range(60):
  try:s=socket.create_connection(('127.0.0.1',2869),1);break
  except OSError:
   if p.poll()!=None:raise RuntimeError(p.returncode)
   time.sleep(.5)
 s.settimeout(45);f=s.makefile('rb')
 def recv():
  n=b''
  while (c:=f.read(1))!=b':':
   if not c:raise EOFError
   n+=c
  return json.loads(f.read(int(n)))
 print(recv(),flush=True);ids=itertools.count()
 def call(name,**kw):
  data=json.dumps([0,next(ids),name,kw]).encode();s.sendall(str(len(data)).encode()+b':'+data)
  a,b,e,r=recv()
  if e:raise Exception(str(e)[:450])
  return r
 call('WebDriver:NewSession',capabilities={'alwaysMatch':{}})
 call('WebDriver:SetWindowRect',width=1440,height=900,x=0,y=0)
 call('Marionette:SetContext',value='chrome')
 def js(script):
  return call('WebDriver:ExecuteScript',script=script,args=[],newSandbox=True)['value']
 def snap(i):
  time.sleep(1.4)
  file='native%d.png'%i
  Path(file).write_bytes(base64.b64decode(call('WebDriver:TakeScreenshot',full=True)['value']))
  a=Image.open(file);print(i,a.size,flush=True);a.thumbnail((720,450));a.save('n%d.png'%i)
 time.sleep(3)
 snap(0)
 print(js("return Array.from(window.document.querySelectorAll('[id*=cuqui]')).map(x=>x.id)"),flush=True)
finally:
 p.terminate()


