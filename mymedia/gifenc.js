(function(root){
    var BAYER=[0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
    function clamp(n){ return n<0?0:n>255?255:n|0; }
    function lzw(indices, minCS){
      var clear=1<<minCS, eoi=clear+1;
      var codeSize=minCS+1, nextCode=eoi+1;
      var dict=Object.create(null);
      var bytes=[], acc=0, nbits=0;
      function put(code, size){
        acc |= (code << nbits);
        nbits += size;
        while(nbits>=8){
          bytes.push(acc&255);
          acc >>>= 8;
          nbits -= 8;
        }
      }
      function reset(){
        dict=Object.create(null);
        codeSize=minCS+1;
        nextCode=eoi+1;
      }
      var len=indices.length;
      put(clear, codeSize);
      if(!len){ put(eoi, codeSize); if(nbits) bytes.push(acc&255); return bytes; }
      var prefix=indices[0]&255;
      for(var i=1;i<len;i++){
        var pix=indices[i]&255;
        var key=prefix*256+pix;
        var found=dict[key];
        if(found!==undefined){ prefix=found; continue; }
        put(prefix, codeSize);
        if(nextCode<4096){
          dict[key]=nextCode;
          if(nextCode===(1<<codeSize) && codeSize<12) codeSize++;
          nextCode++;
        }else{
          put(clear, codeSize);
          reset();
        }
        prefix=pix;
      }
      put(prefix, codeSize);
      put(eoi, codeSize);
      if(nbits) bytes.push(acc&255);
      return bytes;
    }
    function subBlocks(data){
      var out=[];
      for(var i=0;i<data.length;i+=255){
        var n=Math.min(255, data.length-i);
        out.push(n);
        for(var j=0;j<n;j++) out.push(data[i+j]);
      }
      out.push(0);
      return out;
    }
    function quantize(rgbaFrames, w, h){
      var counts=new Uint32Array(32768);
      var i,p,f,data,k;
      for(f=0;f<rgbaFrames.length;f++){
        data=rgbaFrames[f];
        for(p=0;p<data.length;p+=4){
          k=((data[p]>>3)<<10)|((data[p+1]>>3)<<5)|(data[p+2]>>3);
          counts[k]++;
        }
      }
      var keys=[];
      for(i=0;i<32768;i++) if(counts[i]) keys.push(i);
      keys.sort(function(a,b){ return counts[b]-counts[a]; });
      if(keys.length>256) keys.length=256;
      var n=keys.length;
      if(!n){ keys=[0]; n=1; }
      var pal=new Uint8Array(768);
      var centers=new Uint8Array(n*3);
      for(i=0;i<n;i++){
        k=keys[i];
        var r=(((k>>10)&31)<<3)|4, g=(((k>>5)&31)<<3)|4, b=((k&31)<<3)|4;
        centers[i*3]=r; centers[i*3+1]=g; centers[i*3+2]=b;
        pal[i*3]=r; pal[i*3+1]=g; pal[i*3+2]=b;
      }
      var lut=new Uint8Array(32768);
      for(i=0;i<32768;i++){
        var r2=(((i>>10)&31)<<3)|4, g2=(((i>>5)&31)<<3)|4, b2=((i&31)<<3)|4;
        var best=0, bd=1e12, j;
        for(j=0;j<n;j++){
          var dr=r2-centers[j*3], dg=g2-centers[j*3+1], db=b2-centers[j*3+2];
          var dist=dr*dr+dg*dg+db*db;
          if(dist<bd){ bd=dist; best=j; if(!dist) break; }
        }
        lut[i]=best;
      }
      var dither=14;
      var frames=[], npx=w*h;
      for(f=0;f<rgbaFrames.length;f++){
        data=rgbaFrames[f];
        var idx=new Uint8Array(npx);
        for(p=0;p<npx;p++){
          var x=p%w, y=(p/w)|0;
          var t=(BAYER[(y&7)*8+(x&7)]/64-0.5)*dither;
          var r=clamp(data[p*4]+t), g=clamp(data[p*4+1]+t), b=clamp(data[p*4+2]+t);
          idx[p]=lut[((r>>3)<<10)|((g>>3)<<5)|(b>>3)];
        }
        frames.push(idx);
      }
      return { palette: pal, frames: frames };
    }
    function encode(opts){
      opts=opts||{};
      var w=opts.width|0, h=opts.height|0;
      var frames=opts.frames||[];
      var pal=opts.palette;
      var delay=opts.delayCs==null?10:opts.delayCs;
      var loop=opts.loop!==false;
      if(!w||!h||!frames.length) throw new Error('GifEnc: nothing to encode');
      var palette=new Uint8Array(768);
      if(pal){
        if(pal.length>=768) for(var pi=0;pi<768;pi++) palette[pi]=pal[pi];
        else for(var pj=0;pj<pal.length;pj++) palette[pj]=pal[pj];
      }
      var out=[];
      function byt(v){ out.push(v&255); }
      function u16(v){ out.push(v&255,(v>>8)&255); }
      function ascii(s){ for(var i=0;i<s.length;i++) out.push(s.charCodeAt(i)&255); }
      ascii('GIF89a');
      u16(w); u16(h);
      byt(0xF7); byt(0); byt(0);
      for(var i=0;i<768;i++) byt(palette[i]);
      if(loop){
        byt(0x21); byt(0xff); byt(0x0b); ascii('NETSCAPE'); ascii('2.0');
        byt(0x03); byt(0x01); u16(0); byt(0x00);
      }
      for(var f=0;f<frames.length;f++){
        byt(0x21); byt(0xf9); byt(0x04); byt(0x00); u16(delay); byt(0x00); byt(0x00);
        byt(0x2c); u16(0); u16(0); u16(w); u16(h); byt(0);
        byt(8);
        var sb=subBlocks(lzw(frames[f], 8));
        for(var j=0;j<sb.length;j++) byt(sb[j]);
      }
      byt(0x3b);
      return new Uint8Array(out);
    }
    root.GifEnc={ encode:encode, quantize:quantize };
  })(typeof window!=='undefined'?window:this);