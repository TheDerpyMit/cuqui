from pathlib import Path
s=Path('v2.py').read_text(encoding='utf-8-sig')
s=s.replace("logo=read('../webui/public/cuqui-icon.png')","").replace('def render(t):',Path('depth.txt').read_text(encoding='utf-8-sig')+'\ndef shot(t):')
def sub(a,b,new):
 global s
 l=s.index(a);r=s.index(b,l);s=s[:l]+new+s[r:]
sub('  over(logo','  txt(\'A quieter',"""  txt('Cuqui',960,491+70*(1-v)-520*e,212,'arialbd',o=v)
""")
sub('  panel(ui[38][44','  star(1720',"""  stack(ui[38][44:860,:1278],[(8,1,1270,48,132),(330,430,950,486,245)],1340+65*u,540+520*(1-v)-440*e,.39-.28*u,.20-.085*u,sin(pi*u/2))
""")
sub('  if j:', '  mouse(*pos(172',"""  if j:
   for k in [0,j]:
    x=172+30*k
    a[9:40,x-15:x+15]=a[9:40,186:216]
    a[16:32,x-6:x+6]=a[24,194]
    if k:cv.circle(a,(x,24),13,(177,153,215),-1,cv.LINE_AA);cv.circle(a,(x,24),13,(94,56,119),1,cv.LINE_AA)
    cv.putText(a,str(k+1),(x-3,28),cv.FONT_HERSHEY_SIMPLEX,.33,(86,56,70),1,cv.LINE_AA)
  pos=stack(a,[(156,8,249,41,195)],1360,452+330*(1-v)-440*e,.32-.15*u,.17,.82*v)
""")
sub('  pos=panel(ui[33]', '  mouse(*pos(502',"""  pos=stack(ui[33][31:358,15:657],[(10,10,632,67,80),(11,73,631,114,190)],1140+52*u,540+420*(1-v)-540*e,.32-.18*u,.15-.05*u,v*(.7+.28*sin(u*3)))
""")
sub('  pos=panel(ui[30]', '  mouse(*pos(610',"""  pos=stack(ui[30][201:642,283:1068],[(34,119,750,189,86)]+[(34+121*i,206,146+121*i,318,110+68*sin(3*u-i*.74)) for i in range(6)],1360+38*u,536+470*(1-v)-290*e,.35-.21*u,.18-.065*u,v)
""")
sub('  panel(ui[38][:860',' elif t<30.5:',"""  stack(ui[38][:860,:1278],[(2,1,1275,44,194),(8,45,1270,92,120),(330,474,950,530,215)],1280+70*u,540+190*(1-v),-.36+.21*u,.20-.1*u,1-E((u-.35)/1.45))
""")
s=s.replace('t-36','t-29').replace('proof.jpg','review.jpg').replace('820*(1-v)','460*(1-v)')
Path('launch.py').write_text(s,encoding='utf8')


