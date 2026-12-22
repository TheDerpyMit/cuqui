// Run with node webui/scripts/render-switches.mjs. No runtime 3D dependency.
// Orthographic product renders, in millimetres. Z is up, Y points away.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const size = 424, aa = 3, w = size * aa;
const depth = new Float32Array(w*w);
const pixels = new Uint32Array(w*w);
let scale, mid;
const tau = Math.PI * 2;
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];
const unit = v => v.map(n=>n/Math.hypot(...v));
const dot = (a,b) => a.reduce((sum,x,i)=>sum+x*b[i],0);
const eye = unit([.55,-.84,.69]), right = unit([.84,.55,0]), up = cross(eye,right);
const light = unit([-.3,-.6,1]), half = unit(light.map((v,i)=>v+eye[i]));
function project(v) {
  return [w/2+scale*dot(right,v),w/2-scale*(dot(up,v)-mid),dot(eye,v)];
}
function triangle(a,b,c,color) {
  const normal = unit(cross(sub(b,a),sub(c,a)));
  if (!(dot(normal,eye)>0)) return;
  const [x,y,z] = project(a), [dx,dy,dz] = sub(project(b),[x,y,z]);
  const [ex,ey,ez] = sub(project(c),[x,y,z]);
  const det = dx*ey-dy*ex;
  const shade = .62+.48*Math.max(0,dot(normal,light));
  const gloss = (color===steel?165:33)*Math.max(0,dot(normal,half))**24;
  const channel = n=>Math.min(255,Math.round((color>>n&255)*shade+gloss));
  const rgb = channel(16)<<16 | channel(8)<<8 | channel(0);
  const x0=Math.max(0,Math.floor(x+Math.min(0,dx,ex))), x1=Math.min(w-1,x+Math.max(0,dx,ex));
  const y0=Math.max(0,Math.floor(y+Math.min(0,dy,ey))), y1=Math.min(w-1,y+Math.max(0,dy,ey));
  for(let j=y0;j<=y1;j++) for(let i=x0;i<=x1;i++) {
    const u=((i-x)*ey-(j-y)*ex)/det, v=((j-y)*dx-(i-x)*dy)/det;
    if(u< -1e-7||v< -1e-7||u+v>1.0000001) continue;
    const d=z+u*dz+v*ez, k=j*w+i;
    if(d>depth[k]) { depth[k]=d; pixels[k]=rgb; }
  }
}
function join(a,b,color) {
  a.forEach((p,i)=>{
    const j=(i+1)%a.length;
    triangle(p,a[j],b[j],color); triangle(p,b[j],b[i],color);
  });
}
function box(x,y,z,width,length,h,color,edge=.12,taper=0) {
  const ring=(offset,r)=>{
    const a=width/2-r,b=length/2-r,f=Math.min(.19,a*.3,b*.3);
    return [[-a+f,-b],[a-f,-b],[a,-b+f],[a,b-f],[a-f,b],[-a+f,b],[-a,b-f],[-a,-b+f]]
      .map(([i,j])=>[x+i,y+j,z+offset]);
  };
  const top=ring(h,taper+edge);
  join(ring(0,0),ring(h-edge,taper),color);
  join(ring(h-edge,taper),top,color);
  top.forEach((p,i)=>triangle(p,top[(i+1)%8],[x,y,z+h],color));
}
const steel=0xabb4c0;
function barrel(radius,inner,z,h,color) {
  const ring=(r,b)=>Array.from({length:64},(_,i)=>[r*Math.cos(i*tau/64),r*Math.sin(i*tau/64),b]);
  const rows=[ring(radius,z),ring(radius,z+h-.14),ring(radius-.14,z+h),ring(inner+.14,z+h),ring(inner,z+h-.14),ring(inner,z)];
  rows.slice(1).forEach((b,i)=>join(rows[i],b,i===4?0x252632:color));
}
function modelF() {
  box(0,0,0,14,14,1.8,0x33343a);
  box(0,0,1.8,13.8,13.8,.55,0x585963);
  box(0,-6.5,2.3,3.1,1.7,1.2,0x414249);
  barrel(6.2,4.6,2.3,1,0x43444a);
  barrel(5.6,4.65,3.3,5.6,0x373942);
  barrel(5.7,4.58,8.9,.65,0x575a63);
  box(0,0,2.35,7,6,.5,0x151820);
  let prev;
  for(let i=0;i<=32*17;i++){
    const t=i*tau/32;
    const row=Array.from({length:12},(_,j)=>{
      const a=-j*tau/12,r=1.84+.235*Math.cos(a);
      return [r*Math.cos(t)-i*.001,r*Math.sin(t),3+i*.72/32+.235*Math.sin(a)];
    });
    if(prev) join(prev,row,steel);
    prev=row;
  }
}
function mx(oreo) {
  const base=oreo?0x292733:0xeee5d4, top=oreo?0x525362:0xf9f4ea;
  const rail=oreo?0x777b89:0xfffaf1, stem=oreo?0xf8f9ff:0xff8229;
  for(const x of [-4,4]) box(x,0,-1.45,.7,.45,1.6,0xd5a053,.04);
  box(0,0,0,13.7,13.7,3.3,base,.16);
  box(0,0,3,15.4,15.4,.7,rail);
  box(0,0,3.7,14,14,1.6,top);
  box(0,0,5.3,13.4,13.4,2.25,top,.16,1.1);
  box(0,0,7.55,8.4,8.4,.16,0x292832,.03);
  for(const side of [-1,1]){
    box(side*5,0,7.48,2.05,10.9,.54,rail,.1,.13);
    box(0,side*5,7.48,8.2,2,.54,top,.1,.13);
    box(side*4.35,-7.08,3.68,1.65,.8,1.78,rail);
    box(7.02,side*4.4,3.6,.66,1.05,1.54,base);
    box(side*3.57,0,7.67,.66,5.3,.69,stem,.08);
  }
  box(0,-7.01,3.84,6,.2,1.19,0x252429,.025);
  box(0,-7.11,3.92,4.2,.21,.37,base,.035);
  box(0,0,7.7,5.86,6,1.4,stem,.16);
  box(0,0,9.09,1.42,4.6,3.55,stem,.06);
  box(0,0,9.09,4.6,1.42,3.55,stem,.06);
  if(oreo) {
    for(const x of [-2.7,2.7]) box(x,-5,8,1.1,1.18,.12,0x30323f,.03);
    box(0,-5,8,3.25,.45,.12,0x989ead,.025);
  } else {
    box(0,-5,8,5.3,1,.15,0xe6dac7,.04);
    for(let i=-1;i<=1;i++) box(i*1.12,-5,8.15,.74,.6,.13,0xfffcf6,.03);
  }
}

function uint(n){const b=Buffer.alloc(4); b.writeUInt32BE(n>>>0); return b;}
function chunk(tag,data){
  const body=Buffer.concat([Buffer.from(tag),data]);
  let crc=-1;
  for(const b of body){
    crc^=b;
    for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return Buffer.concat([uint(data.length),body,uint(~crc)]);
}
function render(id) {
  depth.fill(-Infinity);
  scale=w/23.2; mid=id==='model-fxt'?4.7:4.4;
  if(id==='model-fxt') modelF(); else mx(id==='eg-oreo');
  const data=Buffer.alloc(size*(1+size*4));
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    let r=0,g=0,b=0,n=0;
    for(let j=0;j<aa;j++) for(let i=0;i<aa;i++){
      const k=(aa*y+j)*w+aa*x+i;
      if(!Number.isFinite(depth[k])) continue;
      let occlusion=0;
      for(const d of [5,14,29]) for(const t of [-d,d,-d*w,d*w])
        if(depth[k+t]>depth[k]+d/scale*1.7) occlusion+=.029;
      const c=pixels[k], shade=1-occlusion;
      r+=(c>>16)*shade; g+=(c>>8&255)*shade; b+=(c&255)*shade; n++;
    }
    if(n) data.set([r/n,g/n,b/n,Math.round(255*n/(aa*aa))],y*(size*4+1)+1+x*4);
  }
  writeFileSync(new URL('../public/switches/'+id+'.png',import.meta.url),Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(size),uint(size),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(data,{level:9})),chunk('IEND',Buffer.alloc(0)),
  ]));
}
for(const id of ['eg-oreo','glorious-panda','model-fxt']) render(id);
