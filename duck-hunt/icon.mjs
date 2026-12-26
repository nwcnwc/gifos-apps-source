import { deflateSync } from 'node:zlib';
const OUT = 128, SS = 3, RW = OUT * SS, FRAMES = 12;
const SKY = [100, 176, 255], GRASS = [56, 160, 64], DARK = [20, 80, 28];
const DUCK = [232, 176, 48], BEAK = [220, 80, 32], WHITE = [250, 250, 250];
const DOG = [196, 140, 72], NOSE = [32, 24, 16], TREE = [36, 100, 44];
function mix(a, b, t) { return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; }
function inCard(x, y, m, r) {
  const lo=m, hi=OUT-m;
  if (x<lo||x>hi||y<lo||y>hi) return false;
  const cx=Math.min(Math.max(x,lo+r),hi-r), cy=Math.min(Math.max(y,lo+r),hi-r);
  if (x>=lo+r&&x<=hi-r) return true;
  if (y>=lo+r&&y<=hi-r) return true;
  return (x-cx)**2+(y-cy)**2<=r*r;
}
function buildPalette() {
  const pal=[[0,0,0]];
  for (const b of [SKY,GRASS,DARK,DUCK,BEAK,WHITE,DOG,NOSE,TREE]) {
    pal.push(b); pal.push(mix(b,[255,255,255],0.2).map(Math.round)); pal.push(mix(b,[0,0,0],0.3).map(Math.round));
  }
  return pal.slice(0,64);
}
function nearest(pal,r,g,b){ let bi=1,bd=1e9; for(let i=1;i<pal.length;i++){const p=pal[i],d=(p[0]-r)**2+(p[1]-g)**2+(p[2]-b)**2; if(d<bd){bd=d;bi=i;}} return bi; }
function fill(rgba,x,y,w,h,col){
  const x0=Math.max(0,x*SS|0),y0=Math.max(0,y*SS|0),x1=Math.min(RW,(x+w)*SS|0),y1=Math.min(RW,(y+h)*SS|0);
  for(let py=y0;py<y1;py++) for(let px=x0;px<x1;px++){ const o=(py*RW+px)*4; if(!rgba[o+3]) continue; rgba[o]=col[0];rgba[o+1]=col[1];rgba[o+2]=col[2]; }
}
function frameIndices(pal, f) {
  const rgba=new Float32Array(RW*RW*4);
  const t=f/FRAMES;
  const shot = t>0.42 && t<0.55;
  const falling = t>=0.5;
  const laugh = t>0.7;
  const duckX = falling ? 62 : 18+t*90;
  const duckY = falling ? (36 + (t-0.5)*90) : (34+Math.sin(t*Math.PI*2)*10);
  for(let py=0;py<RW;py++) for(let px=0;px<RW;px++){
    const x=px/SS,y=py/SS; if(!inCard(x,y,4,16)) continue;
    let col = y>88 ? mix(DARK,GRASS,(y-88)/40) : (shot ? [250,250,250] : SKY);
    const o=(py*RW+px)*4; rgba[o]=col[0];rgba[o+1]=col[1];rgba[o+2]=col[2];rgba[o+3]=1;
  }
  fill(rgba, 16, 44, 18, 52, TREE);
  fill(rgba, 10, 40, 30, 14, TREE);
  if (duckY < 92) {
    fill(rgba, duckX, duckY, 22, falling?8:10, DUCK);
    fill(rgba, duckX+18, duckY+2, 8, 5, BEAK);
    fill(rgba, duckX+6, duckY-6, 10, 8, WHITE);
  }
  const dogY = laugh ? 78 : 92;
  fill(rgba, 48, dogY, 28, 18, DOG);
  fill(rgba, 70, dogY+4, 14, 12, DOG);
  fill(rgba, 80, dogY+8, 4, 4, NOSE);
  fill(rgba, 54, dogY-8, 10, 10, WHITE);
  if (laugh) fill(rgba, 76, dogY+10, 8, 6, [40,24,16]);
  if (shot) fill(rgba, duckX+8, duckY+10, 3, 14, BEAK);
  const idx=new Uint8Array(OUT*OUT);
  for(let y=0;y<OUT;y++) for(let x=0;x<OUT;x++){
    let r=0,g=0,b=0,a=0,n=SS*SS;
    for(let sy=0;sy<SS;sy++) for(let sx=0;sx<SS;sx++){ const o=(((y*SS+sy)*RW)+(x*SS+sx))*4; r+=rgba[o];g+=rgba[o+1];b+=rgba[o+2];a+=rgba[o+3]; }
    idx[y*OUT+x]=a/n<0.5?0:nearest(pal,r/n,g/n,b/n);
  }
  return idx;
}
export function duckHuntIcon(){
  const pal=buildPalette(), frames=[];
  for(let f=0;f<FRAMES;f++) frames.push(frameIndices(pal,f));
  const CT=64, flat=new Array(CT*3).fill(0);
  for(let i=0;i<pal.length&&i<CT;i++){ flat[i*3]=pal[i][0]|0; flat[i*3+1]=pal[i][1]|0; flat[i*3+2]=pal[i][2]|0; }
  return {width:OUT,height:OUT,palette:flat,numColors:CT,minCodeSize:6,frames,delayCs:10,transparentIndex:0};
}
