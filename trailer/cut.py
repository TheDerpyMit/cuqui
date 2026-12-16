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

