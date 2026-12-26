import { deflateSync } from 'node:zlib';
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const CARD_A = [18,18,18], CARD_B = [8,8,8], LIGHT = [232,232,232], DARK = [40,40,40], ACCENT = [51,51,51], SPIKE = [180,40,40];
function mix(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}
function inCard(x,y,m,r){const lo=m,hi=OUT-m;if(x<lo||x>hi||y<lo||y>hi)return false;const cx=Math.min(Math.max(x,lo+r),hi-r),cy=Math.min(Math.max(y,lo+r),hi-r);if(x>=lo+r&&x<=hi-r)return true;if(y>=lo+r&&y<=hi-r)return true;return (x-cx)**2+(y-cy)**2<=r*r;}
function inRect(x,y,x0,y0,w,h){return x>=x0&&y>=y0&&x<x0+w&&y<y0+h;}
function buildPalette(){const pal=[[0,0,0]];for(const b of [CARD_A,CARD_B,LIGHT,DARK,ACCENT,SPIKE]){for(let s=0;s<=4;s++)pal.push(mix(b,[255,255,255],s*0.1).map(Math.round));pal.push(mix(b,[0,0,0],0.35).map(Math.round));}return pal;}
function nearest(pal,r,g,b){let bi=1,bd=1e9;for(let i=1;i<pal.length;i++){const p=pal[i],d=(p[0]-r)**2+(p[1]-g)**2+(p[2]-b)**2;if(d<bd){bd=d;bi=i;}}return bi;}
function frameIndices(pal,f){
  const rgba=new Float32Array(RW*RW*4), on=f<6, t=f/FRAMES;
  const px=28+t*50, py=70-Math.sin(Math.min(1,t*1.6)*Math.PI)*22;
  for(let pyi=0;pyi<RW;pyi++)for(let pxi=0;pxi<RW;pxi++){
    const x=pxi/SS,y=pyi/SS; if(!inCard(x,y,6,20)) continue;
    let col = on ? mix(LIGHT,CARD_A,(y-6)/116) : mix(DARK,CARD_B,(y-6)/116);
    const plat = on ? LIGHT : DARK, ghost = on ? mix(DARK,LIGHT,0.25) : mix(LIGHT,DARK,0.25);
    if (inRect(x,y,16,96,50,10)) col=plat;
    if (inRect(x,y,62,96,50,10)) col=ghost;
    if (inRect(x,y,70,78,36,8)) col = on ? ghost : plat;
    if (inRect(x,y,px-6,py-10,12,20)) col = on ? DARK : LIGHT;
    if (y>104 && y<110 && x>70 && x<100 && ((x|0)%8)<4) col=SPIKE;
    const o=(pyi*RW+pxi)*4; rgba[o]=col[0];rgba[o+1]=col[1];rgba[o+2]=col[2];rgba[o+3]=1;
  }
  const idx=new Uint8Array(OUT*OUT);
  for(let y=0;y<OUT;y++)for(let x=0;x<OUT;x++){
    let r=0,g=0,b=0,a=0,n=SS*SS;
    for(let sy=0;sy<SS;sy++)for(let sx=0;sx<SS;sx++){const o=(((y*SS+sy)*RW)+(x*SS+sx))*4;r+=rgba[o];g+=rgba[o+1];b+=rgba[o+2];a+=rgba[o+3];}
    idx[y*OUT+x]=a/n<0.5?0:nearest(pal,r/n,g/n,b/n);
  }
  return idx;
}
export function onoffIcon(){
  const pal=buildPalette(), frames=[]; for(let f=0;f<FRAMES;f++) frames.push(frameIndices(pal,f));
  const CT=64, flat=new Array(CT*3).fill(0);
  for(let i=0;i<pal.length&&i<CT;i++){flat[i*3]=pal[i][0]|0;flat[i*3+1]=pal[i][1]|0;flat[i*3+2]=pal[i][2]|0;}
  return {width:OUT,height:OUT,palette:flat,numColors:CT,minCodeSize:6,frames,delayCs:12,transparentIndex:0};
}
