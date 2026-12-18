'use strict';
// Portable CPU inference for models/dual_cnn.py. Tensor order: C x H x W.
// Running in a worker keeps pointer, language and crop controls responsive.
let netPromise;
async function loadModel() {
  const [bin, names] = await Promise.all([fetch('cnn.bin'),fetch('labels.json')]);
  if (!bin.ok || !names.ok) throw new Error('Missing network weights');
  const params = new Float32Array(await bin.arrayBuffer()), labels = await names.json();
  let cursor=0;
  function take(n) {
    const slice=params.subarray(cursor,cursor+n);
    cursor+=n;
    return slice;
  }
  const layer = (inputs,outputs,k=1) => ({
    inputs,outputs,weights:take(outputs*inputs*k*k),bias:take(outputs)
  });
  const encoder = () => [layer(3,16,3),layer(16,32,3),layer(32,64,3)];
  const model = {low:encoder(), high:encoder(), hidden:layer(512,64),
                 output:layer(64,labels.length), labels};
  if (cursor!==params.length) throw new Error('Unexpected model layout');
  return model;
}

// Each convolution uses a one-pixel zero border. Batch norm was folded at
// export; apply ReLU and 2x2 max pooling together after summation.
function convolve(input,n,{inputs,outputs,weights,bias}) {
  const step=n+2, area=step*step, half=n/2;
  const padded=new Float32Array(inputs*area);
  for(let c=0;c<inputs;c++) for(let y=0;y<n;y++) {
    const off=(c*n+y)*n;
    padded.set(input.subarray(off,off+n),c*area+(y+1)*step+1);
  }
  const dst=new Float32Array(outputs*half*half), sums=new Float32Array(n*n);
  for(let o=0;o<outputs;o++) {
    sums.fill(bias[o]);
    for(let c=0;c<inputs;c++) {
      const w=(o*inputs+c)*9;
      const a=weights[w],b=weights[w+1],d=weights[w+2],
            e=weights[w+3],f=weights[w+4],g=weights[w+5],
            j=weights[w+6],k=weights[w+7],l=weights[w+8];
      for(let y=0;y<n;y++) {
        let p=c*area+y*step;
        for(let x=0;x<n;x++,p++) {
          sums[y*n+x]+=padded[p]*a+padded[p+1]*b+padded[p+2]*d+
            padded[p+step]*e+padded[p+step+1]*f+padded[p+step+2]*g+
            padded[p+step*2]*j+padded[p+step*2+1]*k+padded[p+step*2+2]*l;
        }
      }
    }
    for(let y=0;y<n;y+=2) for(let x=0;x<n;x+=2) {
      const p=y*n+x;
      dst[(o*half+y/2)*half+x/2]=Math.max(0,sums[p],sums[p+1],sums[p+n],sums[p+n+1]);
    }
  }
  return dst;
}
function encode(panel,branch) {
  const bytes=resize(panel,64,64).data;
  let x=new Float32Array(3*4096);
  for(let i=0;i<4096;i++) for(let c=0;c<3;c++)
    x[c*4096+i]=Math.fround(bytes[3*i+c]/127.5)-1;
  let n=64;
  for(const layer of branch) {
    x=convolve(x,n,layer);
    n/=2;
  }
  // AdaptiveAvgPool2d((2,2)) on each 8x8 channel.
  const out=new Float32Array(256);
  for(let i=0;i<x.length;i++) out[(i>>6)*4+((i>>4)&2)+((i>>2)&1)]+=x[i]/16;
  return out;
}
function dense(x,{inputs,outputs,weights,bias},relu=false) {
  const y=new Float32Array(outputs);
  for(let o=0;o<outputs;o++) {
    let sum=bias[o];
    for(let k=0;k<inputs;k++) sum+=weights[o*inputs+k]*x[k];
    y[o]=relu?Math.max(0,sum):sum;
  }
  return y;
}
function classify(model,panels) {
  const features=new Float32Array(512);
  features.set(encode(panels[0],model.low));
  features.set(encode(panels[1],model.high),256);
  const scores=dense(dense(features,model.hidden,true),model.output);
  const max=Math.max(...scores), exps=Array.from(scores,x=>Math.exp(x-max));
  const total=exps.reduce((a,b)=>a+b);
  return model.labels.map((label,i)=>[label,exps[i]/total]).sort((a,b)=>b[1]-a[1]);
}

// Separable, antialiased RGB resizing with Pillow's pixel centres, 22-bit
// coefficient rounding, bicubic patch generation and bilinear CNN inputs.
function taps(src,dst,cubic) {
  const ratio=src/dst, scale=Math.max(1,ratio), radius=(cubic?2:1)*scale;
  return Array.from({length:dst},(_,i)=>{
    const center=(i+.5)*ratio, start=Math.max(0,Math.trunc(center-radius+.5));
    const end=Math.min(src,Math.trunc(center+radius+.5)), coeff=[];
    let sum=0;
    for(let j=start;j<end;j++) {
      const x=Math.abs((j+.5-center)/scale);
      const v=cubic?(x<1?((1.5*x-2.5)*x*x+1):x<2?(((-.5*x+2.5)*x-4)*x+2):0):Math.max(0,1-x);
      sum+=v;
      coeff.push(v);
    }
    return [start,coeff.map(v=>Math.trunc(v/sum*4194304+(v<0?-.5:.5)))];
  });
}
function resample(data,w,h,dest,vertical,cubic) {
  const src=vertical?h:w;
  if(src===dest)return data;
  const table=taps(src,dest,cubic), stride=vertical?w*3:3;
  const out=new Uint8ClampedArray((vertical?w:h)*dest*3);
  for(let p=0;p<dest;p++) {
    const [start,coeff]=table[p];
    for(let q=0;q<(vertical?w:h);q++) {
      const from=(vertical?q:q*w)*3+start*stride, to=(vertical?q:q*dest)*3+p*stride;
      let r=2097152,g=r,b=r;
      for(let k=0,s=from;k<coeff.length;k++,s+=stride) {
        r+=data[s]*coeff[k];g+=data[s+1]*coeff[k];b+=data[s+2]*coeff[k];
      }
      out[to]=Math.floor(r/4194304);
      out[to+1]=Math.floor(g/4194304);
      out[to+2]=Math.floor(b/4194304);
    }
  }
  return out;
}
function resize({data,w,h},width,height,cubic=false) {
  const mid=resample(data,w,h,width,false,cubic);
  return {data:resample(mid,width,h,height,true,cubic),w:width,h:height};
}
function crop(image,x,y,w,h) {
  const data=new Uint8Array(w*h*3);
  for(let j=0;j<h;j++) {
    const start=((y+j)*image.w+x)*3;
    data.set(image.data.subarray(start,start+3*w),j*3*w);
  }
  return {data,w,h};
}
function roundEven(v) {
  const floor=Math.floor(v);
  return v-floor===.5 ? floor+(floor%2) : Math.round(v);
}

// Port of echo_regions.segments: HSV response, boundary suppression,
// elliptical closing/dilation, and connected components on a shared grid.
function response(view,w,h) {
  const {data}=resize(view,w,h), power=new Float32Array(w*h);
  let valid=0,min=1,max=0;
  for(let i=0;i<power.length;i++) {
    const r=data[3*i],g=data[3*i+1],b=data[3*i+2];
    const v=Math.max(r,g,b),diff=v-Math.min(r,g,b);
    if(v>45 && diff>0) {
      const sat=(diff*roundEven(255*4096/v)+2048)>>12;
      const raw=v===r?g-b:v===g?b-r+2*diff:r-g+4*diff;
      let hue=(raw*roundEven(180*4096/(6*diff))+2048)>>12;
      if(hue<0)hue+=180;
      if(sat>74 && hue<134) {
        valid++;
        power[i]=Math.max(0,125-hue)/125;
      }
    }
    max=Math.max(max,power[i]);min=Math.min(min,power[i]);
  }
  if(valid<w*h*.12 || max-min<.08)return null;
  const blur=new Float32Array(w*h);
  for(let i=0;i<blur.length;i++){
    const x=i%w;
    // OpenCV sums the symmetric neighbours in float32 before the centre.
    blur[i]=(Math.fround(power[x?i-1:i+1]+power[x<w-1?i+1:i-1])+2*power[i])/4;
  }
  for(let i=0;i<blur.length;i++)
    power[i]=(Math.fround(blur[i<w?i+w:i-w]+blur[i>=w*(h-1)?i-w:i+w])+2*blur[i])/4;
  return power;
}
function morphology(src,w,h,k,dilate) {
  // Each row of the ellipse is a horizontal span. Prefix counts let us
  // test the span for any set (or clear) pixel independent of its width.
  const dst=new Uint8Array(w*h), prefix=new Uint32Array((w+1)*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)
    prefix[y*(w+1)+x+1]=prefix[y*(w+1)+x]+src[y*w+x];
  if(!dilate)dst.fill(1);
  for(let dy=-k;dy<=k;dy++) {
    const radius=roundEven(Math.sqrt(k*k-dy*dy));
    for(let y=Math.max(0,-dy);y<Math.min(h,h-dy);y++) {
      const p=(y+dy)*(w+1);
      for(let x=0;x<w;x++) {
        const l=Math.max(0,x-radius),r=Math.min(w,x+radius+1);
        const count=prefix[p+r]-prefix[p+l];
        if(dilate ? count>0 : count<r-l) dst[y*w+x]=dilate?1:0;
      }
    }
  }
  return dst;
}
function segments(views) {
  const {w:width,h:height}=views[0], w=Math.min(width,640),h=Math.min(height,640);
  const signal=new Uint8Array(w*h), power=new Float32Array(w*h);
  for(const view of views) {
    const values=response(view,w,h);
    if(values)for(let i=0;i<power.length;i++)power[i]=Math.max(power[i],values[i]);
  }
  const sorted=power.slice().sort();
  function quantile(q) {
    const z=q*(sorted.length-1), i=Math.floor(z);
    return sorted[i]+(z-i)*(sorted[Math.ceil(z)]-sorted[i]);
  }
  const cutoff=Math.fround(Math.max(.32,quantile(.5)+.12,quantile(.88)*.82));
  const upper=[],lower=[],edge=Math.max(1,Math.floor(w/56));
  for(let y=0;y<h;y++) {
    let count=0;
    for(let x=0;x<w;x++)if(power[y*w+x]>cutoff){
      count++;
      if(x>=edge && x<w-edge)signal[y*w+x]=1;
    }
    if(count>w*.52) {
      signal.fill(0,y*w,(y+1)*w);
      if(y<h*.22)upper.push(y);
      if(y>h*.65)lower.push(y);
    }
  }
  if(upper.length>h*.015)signal.fill(0,0,(upper[upper.length-1]+roundEven(.05*h))*w);
  if(lower.length>h*.015)signal.fill(0,Math.max(0,lower[0]-roundEven(.018*h))*w);
  const k=Math.max(1,roundEven(Math.min(w,h)/80));
  let mask=signal;
  for(const dilate of [true,false,true])mask=morphology(mask,w,h,k,dilate);
  const queue=new Int32Array(w*h), boxes=[];
  // OpenCV's default 8-connected labelling traverses 2x2 blocks.
  for(let by=0;by<h;by+=2)for(let bx=0;bx<w;bx+=2){
    for(let dy=0;dy<2 && by+dy<h;dy++) for(let dx=0;dx<2 && bx+dx<w;dx++) {
      const start=(by+dy)*w+bx+dx;
      if(!mask[start])continue;
      let left=w,right=0,top=h,bottom=0,active=0,end=1;
      mask[start]=0;queue[0]=start;
      for(let n=0;n<end;n++) {
        const index=queue[n], x=index%w,y=Math.floor(index/w);
        left=Math.min(left,x);right=Math.max(right,x);
        top=Math.min(top,y);bottom=Math.max(bottom,y);
        active+=signal[index];
        for(let j=Math.max(0,y-1);j<=Math.min(h-1,y+1);j++)
          for(let a=Math.max(0,x-1);a<=Math.min(w-1,x+1);a++){
            const pos=j*w+a;
            if(mask[pos]){mask[pos]=0;queue[end++]=pos}
          }
      }
      const bw=right-left+1,bh=bottom-top+1;
      if(bw<Math.max(4,w*.025)||bh<Math.max(4,h*.024)||bw>=w*.86||bh>=h*.86)continue;
      if(end<Math.max(20,w*h*.0015)||bw>bh*9||bh>bw*9||active<Math.max(5,w*h*.00035))continue;
      const x=Math.floor(left*width/w), y=Math.floor(top*height/h);
      boxes.push([x,y,roundEven((right+1)*width/w)-x,roundEven((bottom+1)*height/h)-y]);
    }
  }
  return boxes;
}

function scan(views,model,compare) {
  const {w,h}=views[0];
  const analysis={space:'image',size:[w,h],panels:views.length,zones:[],comparison:compare};
  if(w<8 || h<8)return analysis;
  for(const box of segments(views)){
    const [x,y,bw,bh]=box;
    let scores=[];
    if(compare) {
      const mx=bw>>3,my=bh>>3,l=Math.max(0,x-mx),t=Math.max(0,y-my);
      const width=Math.min(w,x+bw+mx)-l,height=Math.min(h,y+bh+my)-t;
      const patches=views.map(v=>resize(crop(v,l,t,width,height),192,192,true));
      scores=classify(model,patches);
    }
    const [label,confidence]=scores[0]||['Echo',null];
    analysis.zones.push({box,label,confidence,scores,source:'signal',members:[]});
  }
  return analysis;
}

async function predict({w,h,pixels,upload,region,dual,matched,hashes}) {
  const data=new Uint8Array(w*h*3);
  for(let i=0;i<w*h;i++){
    data[i*3]=pixels[4*i];data[i*3+1]=pixels[4*i+1];data[i*3+2]=pixels[4*i+2];
  }
  const image={w,h,data}, half=Math.floor(w/2);
  const views=dual?[crop(image,0,0,half,h),crop(image,half,0,half,h)]:[image];
  let replay=region;
  if(hashes.length) {
    const digest=await crypto.subtle.digest('SHA-256',data);
    const hex=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
    replay=hashes.includes(hex);
  }
  const model=await (netPromise ??= loadModel().catch(err=>{netPromise=null;throw err}));
  const result={result:'無法判種',reason:'演示只支援 18 / 38 kHz、384 × 192 的同規格切片。一般魚探儀截圖未經驗證。',scores:[]};
  if(replay || (matched && w===384 && h===192)){
    result.scores=classify(model,views);
    result.result=result.scores[0][1]>=.7?result.scores[0][0]:'未能確定';
    result.reason=replay?'訓練樣本回放 · 沒有獨立測試資料':'新樣本類群演示 · 未驗證泛化能力';
  }
  if(!region)result.analysis=scan(views,model,upload);
  return result;
}
self.onmessage=async ({data})=>{
  try {self.postMessage({id:data.id,result:await predict(data)})}
  catch(e) {self.postMessage({id:data.id,error:e.message})}
};
