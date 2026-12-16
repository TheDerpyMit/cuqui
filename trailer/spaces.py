import pathlib,subprocess,shutil,tempfile
from pathlib import Path
from PIL import Image
with tempfile.TemporaryDirectory(dir=Path.cwd(),ignore_cleanup_errors=True) as d:
 root=Path(d)/'ui'
 shutil.copytree('../webui/dist',root)
 p=next(root.glob('assets/index*.js'))
 s=p.read_text(encoding='utf8').replace('[Y,X]=N.useState(!0)','[Y,X]=N.useState(!1)').replace('N.useState(r.theme)','N.useState(location.hash.slice(1).split(",")[0])').replace('[P,ut]=N.useState(!1)','[P,ut]=N.useState(location.hash.includes("quick"))').replace('N.useState("cuqui://start")','N.useState(location.hash.includes("read")?"cuqui://reading":location.hash.includes("studio")?"cuqui://theme":"cuqui://start")')
 p.write_text(s,encoding='utf8')
 p.write_text(s.replace('N.useState(r.layout)','N.useState("vertical-sidebar")'),encoding="utf8")
 page=root/'index.html'
 page.write_text(page.read_text().replace('</head>',"""<script>setTimeout(()=>{let i=location.hash.split(',')[1];document.querySelector('button[title="'+i+'"]')?.click()},900)</script></head>"""))
 for i,key in enumerate(['morning-cuqui,1','morning-cuqui,2,read','morning-cuqui,3,studio'],8):
  out=Path(f'ui{i}.png').resolve()
  subprocess.run([r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe','--headless','--disable-background-networking','--no-first-run','--allow-file-access-from-files','--user-data-dir='+d+'/profile','--hide-scrollbars','--window-size=1280,780','--virtual-time-budget=3200','--screenshot='+str(out),(root/'index.html').as_uri()+'#'+key],timeout=50,check=True)
  a=Image.open(out);a.thumbnail((640,390));a.save(f'test{i}.png');print(key,flush=True)

