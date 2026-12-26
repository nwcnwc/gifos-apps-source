import { deflateSync } from 'node:zlib';
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const CARD_A = [8, 18, 20], CARD_B = [4, 8, 12], CYAN = [0, 200, 220], RED = [220, 50, 50], TRAIL = [180, 255, 255], INK = [230, 255, 255];
function mix(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
function inCard(x,y,m,r){const lo=m,hi=OUT-m;if(x<lo||x>hi||y<lo||y>hi)return false;const cx=Math.min(Math.max(x,lo+r),hi-r),cy=Math.min(Math.max(y,lo+r),hi-r);if(x>=lo+r&&x<=hi-r)return true;if(y>=lo+r&&y<=hi-r)return true;return (x-cx)**2+(y-cy)**2<=r*r;}
function buildPalette(){const pal=[[0,0,0]];for(const b of [CARD_A,CARD_B,CYAN,RED,TRAIL,INK]){for(let s=0;s<=4;s++)pal.push(mix(b,[255,255,255],s*0.1).map(Math.round));pal.push(mix(b,[0,0,0],0.4).map(Math.round));}return pal;}
function nearest(pal,r,g,b){let bi=1,bd=1e9;for(let i=1;i<pal.length;i++){const p=pal[i],d=(p[0]-r)**2+(p[1]-g)**2+(p[2]-b)**2;if(d<bd){bd=d;bi=i;}}return bi;}
function frameIndices(pal,f){
  const rgba=new Float32Array(RW*RW*4), t=f/FRAMES, cx=64, cy=72;
  const loopR=26+Math.sin(t*Math.PI*2)*1.5;
  const hx=cx+loopR*Math.cos(t*Math.PI*2-0.4), hy=cy+loopR*Math.sin(t*Math.PI*2-0.4);
  for(let py=0;py<RW;py++)for(let px=0;px<RW;px++){
    const x=px/SS,y=py/SS; if(!inCard(x,y,6,20)) continue;
    let col=mix(CARD_A,CARD_B,(y-6)/116);
    const d=Math.hypot(x-cx,y-cy);
    if (d<loopR-1.2) col=mix(col,[0,80,90],0.35);
    if (Math.abs(d-loopR)<2.4) col=TRAIL;
    if (Math.hypot(x-cx, y-(cy-6))<7) col=CYAN;
    if (t>0.5 && Math.hypot(x-cx, y-(cy-6))<9) col=mix(CYAN,[180,255,90], (t-0.5)/0.5);
    if (Math.hypot(x-(cx+8), y-(cy+6))<5) col=CYAN;
    if (Math.hypot(x-94, y-38)<6) col=RED;
    if (Math.hypot(x-hx, y-hy)<5.5) col=INK;
    const o=(py*RW+px)*4; rgba[o]=col[0];rgba[o+1]=col[1];rgba[o+2]=col[2];rgba[o+3]=1;
  }
  const idx=new Uint8Array(OUT*OUT);
  for(let y=0;y<OUT;y++)for(let x=0;x<OUT;x++){
    let r=0,g=0,b=0,a=0,n=SS*SS;
    for(let sy=0;sy<SS;sy++)for(let sx=0;sx<SS;sx++){const o=(((y*SS+sy)*RW)+(x*SS+sx))*4;r+=rgba[o];g+=rgba[o+1];b+=rgba[o+2];a+=rgba[o+3];}
    idx[y*OUT+x]=a/n<0.5?0:nearest(pal,r/n,g/n,b/n);
  }
  return idx;
}
export function coilIcon(){
  const pal=buildPalette(), frames=[]; for(let f=0;f<FRAMES;f++) frames.push(frameIndices(pal,f));
  const CT=64, flat=new Array(CT*3).fill(0);
  for(let i=0;i<pal.length&&i<CT;i++){flat[i*3]=pal[i][0]|0;flat[i*3+1]=pal[i][1]|0;flat[i*3+2]=pal[i][2]|0;}
  return {width:OUT,height:OUT,palette:flat,numColors:CT,minCodeSize:6,frames,delayCs:10,transparentIndex:0};
}
