// Visitors using the public tunnel send the crop to the project server.
if (location.hostname === 'biea.louhau.net') {
 const mode = document.querySelector('.status .icon use[href="#pc"]')?.closest('div')?.querySelector('b');
 if (mode) mode.textContent = '伺服器即時推論';
 const note = document.querySelector('#method .notes > div:last-child p:last-child');
 if (note?.firstChild) note.firstChild.textContent = '圖例可切換類群，點框可固定判讀。圖片在瀏覽器裁切，選區會經 Cloudflare 傳到專案伺服器進行推論。';
 const uploadLabel = document.querySelector('label:has(#upload)');
 if (uploadLabel) uploadLabel.title = '選取圖片後會自動傳送裁切區域至專案伺服器分析';
}
// Display-only taxonomy. Geometry and confidence always come from /predict.
const taxa={
 Hake:['無鬚鱈','Hake','#00E5FF',()=>L('比對魚群邊界與周圍水層，可找出值得覆核的聚集區。','Compare school edges with surrounding water to locate aggregations for review.'),()=>L('連續記錄聚集位置，協助規劃漁業資源調查。','Tracking aggregations helps plan fisheries surveys.')],
 Rockfish:['岩魚','Rockfish','#FF6B4A',()=>L('將魚群候選區與附近的連續強回波對照，有助區分魚群與海床。','Compare candidate schools with continuous strong returns to distinguish fish from the seabed.'),()=>L('標出需要覆核的水層，為降低混獲風險提供調查線索。','Flag layers for closer inspection to help assess bycatch risk.')],
 Plankton:['浮游生物','Plankton','#FFD166',()=>L('觀察兩個頻段的散射層厚度與強弱差異，追蹤其垂直分布。','Compare layer thickness and echo strength across frequencies to track vertical distribution.'),()=>L('對照魚群與散射層的位置，可用來研究潛在的餌料分布。','Compare schools and scattering layers to study potential food sources.')],
 'Clupea harengus':['大西洋鯡魚','Atlantic herring','#9D9AFF'],
 'Ammodytes marinus':['小玉筋魚','Lesser sandeel','#9AF379'],
 'Gadus morhua':['大西洋鱈魚','Atlantic cod','#FF8ECE'],
 'Salmo salar':['大西洋鮭','Atlantic salmon','#48ADFF'],
 'Thunnus thynnus':['藍鰭鮪','Bluefin tuna','#BCA0FF'],
 'Scomber scombrus':['大西洋鯖魚','Atlantic mackerel','#51F399'],
 'Mallotus villosus':['毛鱗魚','Capelin','#F1ABFF'],
 Echo:['強回波','Echo','#D7E5FF']
};
const getTaxon=k=>taxa[k]||[k,'','#94F5EB'];
const shortName=k=>english?(getTaxon(k)[1]||k):getTaxon(k)[0];
const bilingual=k=>english?shortName(k):getTaxon(k).slice(0,2).join(' ');
const pct=v=>(100*v).toFixed(1)+'%';
const paint=(el,k)=>el.style.setProperty('--fish',getTaxon(k)[2]);
const item=(tag,cls='',s='')=>{let el=document.createElement(tag);el.className=cls;el.textContent=s;return el};
const fmtTime=s=>new Date(s*1000).toISOString().slice(11,19);
const dateLabel=s=>s.slice(0,10).replaceAll('-','.');
const off=new Set();
let state=null, full=false, exact=false, pin=null, autoScan=0, versionPaint=0;
function ticks(id,values,vertical=false){
 const holder=$(id);holder.replaceChildren();
 values.forEach((v,i)=>{const e=item('span','',v);e.style[vertical?'top':'left']=100*i/(values.length-1)+'%';holder.append(e)});
}
function tickRange(a,b,n,fmt=v=>Math.round(v)){return Array.from({length:n+1},(_,i)=>fmt(a+(b-a)*i/n))}
function pressed(a,b,right){
 $(a).setAttribute('aria-pressed',String(!right));$(b).setAttribute('aria-pressed',String(right))
}
function setup(i){
 clearTimeout(autoScan);state=null;pin=null;versionPaint++;
 const r=rows[i], region=r?.status==='region', upload=i<0;
 document.body.classList.toggle('upload',upload);
 $('context').hidden=false;
 $('switch').hidden=!region;$('zoom').hidden=!region;
 $('meanNote').hidden=!region;
 $('profileTag').hidden=region;
 $('sliceTime').hidden=region||upload;$('uploadName').hidden=!upload;
 $('scale').hidden=upload;
 $('legend').replaceChildren();$('profileBoxes').replaceChildren();$('sliceBoxes').replaceChildren();
 $('profileFooter').querySelector('.hint').hidden=upload;
 $('overview').style.cssText='';$('overview').removeAttribute('src');

 $('axisY').replaceChildren();$('axisX').replaceChildren();$('sliceY').replaceChildren();


 $('scope').textContent=L('選取切片','Selected patch');
 $('modelNote').textContent='';$('origin').textContent='';
 $('gauge').setAttribute('stroke-dasharray','0 360');write('pct','—');write('latin','');write('scores','');
 write('runStatus','載入中');write('reason','');
 write('ecoTag','');write('acoustic','');write('ecoText','');write('measure','');
 if(!upload)$('overview').src=window.OceanPages ? OceanPages.context(i) : '/context/'+i;
 updateLabels(i);
}
function updateLabels(i){
 const r=rows[i], region=r?.status==='region', upload=i<0;
 $('overview').alt=upload?L('上傳選區與強回波標註','Uploaded crop and strong echo candidates'):L('航測聲納剖面與切片位置','Survey profile with selected patch');
 $('profileTitle').textContent=upload?L('強回波區域掃描','Echo region scan'):L('航測聲納剖面','Survey echogram');
 $('sliceTitle').textContent=upload?L('雙頻圖片選區','Dual-frequency crop'):r.khz.includes('+')?L('雙頻回波切片','Dual-frequency patch'):L('單頻回波切片','Single-frequency patch');
 let bands=upload?['','']:r.khz.split('+');
 $('leftBand').replaceChildren(item('b','',bands[0]?bands[0]+' kHz':''),bands.length===1?L('單頻','Single frequency'):L('低頻','Low'));
 $('rightBand').hidden=$('divider').hidden=bands.length===1;
 $('rightBand').replaceChildren(item('b','',bands[1]?bands[1]+' kHz':''),L('高頻','High'));
 $('scaleTitle').innerHTML=region?L('回波強度 S<sub>v</sub> (dB)','Mean S<sub>v</sub> (dB)'):L('相對回波強度','Relative strength');
 ticks('scaleTicks',region?['−90','−79','−68','−57','−46','−35']:[L('弱','Weak'),L('強','Strong')]);
 if(upload){
  write('profileTag',L('左右同號為同一區域','Matching IDs indicate the same region'));write('ctxdesc','');write('source',L('本機圖片','Uploaded image'));return
 }
 write('origin',r.dataset+'　·　'+r.source+'　·　'+tr(r.evidence)+'　·　'+({zip_crc:L('ZIP 已校驗','ZIP verified'),partial:L('部分原檔，僅供預覽','Partial file, preview only'),sha256:L('SHA-256 已校驗','SHA-256 verified')})[r.integrity]);
 write('source',region?'Echoregions　/　'+dateLabel(r.start_utc)+'　/　38 kHz':'NMDC　/　'+r.dataset+'　/　'+dateLabel(r.start_utc));
 write('ctxdesc',region?L('水深 (m)　·　時間 (UTC)','Depth (m) · Time (UTC)'):L('量測距離 (m)　·　發射序列 →','Range (m) · Ping sequence →'));
 write('profileTag',bands.join(' / ')+' kHz');
 write('sliceTime',r.start_utc.slice(11,19)+' UTC');
 if(!region){
  let range=tickRange(+r.min_m,+r.max_m,4,x=>+x.toFixed(1));
  ticks('sliceY',range,true);
  ticks('axisY',bands.length===1?range:[range[0],range[2],range[4]+' / '+range[0],range[2],range[4]],true);
  ticks('axisX',[L('起點','Start'),L('航測記錄','Survey record'),L('終點','End')]);
 }
}
function schedule(){
 clearTimeout(autoScan);
 const ver=token;
 autoScan=setTimeout(()=>{if(ver===token&&!$('run').disabled)$('run').click()},80);
}
function showLegend(a){
 const l=$('legend'); l.replaceChildren();
 const list=new Set(a.space==='transect'?['Hake','Rockfish','Plankton']:[]);
 for(let z of a.zones)list.add(z.label);
 if(!list.size){l.append(item('small','',L('選區內沒有符合條件的強回波','No strong echoes in this selection')));return}
 for(let k of list){
  const b=item('button');paint(b,k);b.append(item('i','dot'),bilingual(k),item('b','',a.zones.filter(d=>d.label===k).length));
  b.setAttribute('aria-pressed',String(!off.has(k)));b.title=L('切換'+bilingual(k)+'的標註','Toggle '+bilingual(k)+' annotations');
  b.onclick=()=>{if(off.has(k))off.delete(k);else off.add(k);
   b.setAttribute('aria-pressed',String(!off.has(k)));pin=null;redraw();highlight(null)};
  l.append(b)
 }
}
function position(el,box){
 const [x,y,w,h]=box;
 Object.assign(el.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'});
}
function mapBox([x,y,w,h],[l,t,c,r]){return [(x-l)/c,(y-t)/r,w/c,h/r]}
function locator(container,box){
 const l=item('div','locator');position(l,box);container.append(l)
}
function highlight(ix){
 if(!state)return;
 document.querySelectorAll('.target').forEach(el=>el.classList.toggle('hot',+el.dataset.zone===ix));
 const z=ix===null?null:state.analysis.zones[ix];
 ecology(z)
}
function ecology(z){
 const a=state.analysis, current=a.space==='transect', r=rows[selected];
 const k=z?.label||state.scores?.[0]?.[0]||(current?r.candidate:null);
 const sv=z?.sv||a.sv, depth=z?.depth||a.depth;
 const info=getTaxon(k||'Echo');
 $('ecology').style.setProperty('--tone',info[2]);
 write('ecoTag',(z?L('區域 ','Region ')+String(a.zones.indexOf(z)+1).padStart(2,'0')+'　':'')+
  (k?bilingual(k):selected<0?L('雙頻選區','Dual-frequency crop'):bilingual(r.candidate)+L(' · 調查目標',' · Survey target'))+
  (depth?'　/　'+depth.join('–')+' m':''));
 $('measure').replaceChildren();
 if(sv){
  sv.forEach((v,i)=>{let e=item('div','',(i?'38':'18')+' kHz');e.append(item('b','',v.toFixed(1)+' dB'));$('measure').append(e)});
  const diff=+(sv[1]-sv[0]).toFixed(1);
  if(english){
   const where=z?'this region':'the selected patch';
   write('acoustic',diff===0?'Median echo levels are equal in '+where+'.':'In '+where+', the median echo level at '+(diff>0?'38':'18')+' kHz is '+Math.abs(diff).toFixed(1)+' dB higher.');
  }else write('acoustic',(z?'區域':'切片')+'內，'+(diff===0?'兩頻回波中位數相同。':(diff>0?'38':'18')+' kHz 回波中位數高出 '+Math.abs(diff).toFixed(1)+' dB。'))
 }else if(selected>=0){
  write('acoustic',L('距換能器 ','Transducer range ')+r.min_m+'–'+r.max_m+L(' m。',' m. ')+(r.khz.includes('+')?L('對照同一範圍的兩個頻段，觀察強回波是否重合。','Compare the two frequencies to see where strong echoes overlap.'):L('此記錄為單頻，可用來觀察回波的連續性。','This single-frequency record shows echo continuity.')))
 }else{
  write('acoustic',z?L('同號框取自左右兩個同步位置。','Matching IDs mark aligned positions in both panels. ')+(info[3]?.()||''):a.zones.length?L('移到任一框上，查看該區的雙頻外觀比對。','Hover over a box to compare the two frequencies.'):L('可調整選區，讓兩個頻段的時間和水深對齊。','Adjust the crop to align time and depth across frequencies.'))
 }
 write('ecoText',info[4]?.()||L('標記值得覆核的水層，為後續採樣規劃提供線索。','Flag layers for review to help plan follow-up sampling.'))
}
function showScores(data){
 let a=data.analysis, scores=data.scores||[], tag=scores[0]?.[0], v=scores[0]?.[1];
 const active=!!scores.length, scan=a.space==='image';
 const tone=active?getTaxon(tag)[2]:'#41e2da';
 $('readout').style.setProperty('--tone',tone);
 $('gauge').setAttribute('stroke-dasharray',active?(358.14*v)+' 360':'0 360');
 $('pct').replaceChildren();
 if(active){const n=item('span','',(v*100).toFixed(1));n.append(item('small','','%'));$('pct').append(n)}
 else write('pct',String(a.zones.length));
 write('scope',active?L('選取切片　/　首選類群','Selected patch · Top match'):L('強回波候選區','Strong echoes'));
 write('result',active?shortName(tag):a.zones.length?L('回波定位','Echo regions'):L('掃描完成','Scan complete'));
 write('latin',active?L(getTaxon(tag)[1],''):a.zones.length+L(' 個區域',a.zones.length===1?' region':' regions'));
 write('reason',!active?(selected<0?L('跨儀器外觀比對 · 區域類群待覆核','Cross-instrument visual match. Review each candidate.'):L('按調查頻段顯示相對強回波','Relative strong echoes at the survey frequencies.')):data.result==='未能確定'?L('類群接近，建議交叉覆核。','Close match. Review the alternatives.'):'');
 write('modelNote',data.reason||'');
 $('scores').replaceChildren();
 $('scoresHeading').textContent=active?L('類群匹配信心度','Group confidence'):L('候選區域','Candidate regions');
 for(const [k,n] of scores){
  let m=item('div','metric'), d=item('div'),p=document.createElement('progress');
  paint(m,k);d.append(item('i','dot'),bilingual(k),item('strong','',pct(n)));
  p.max=1;p.value=n;p.setAttribute('aria-label',bilingual(k));m.append(d,p);$('scores').append(m)
 }
 if(!active&&scan){
  const list=item('div','zoneList');
  for(let [i,z] of a.zones.entries()){
   const b=item('button');paint(b,z.label);
   b.append(item('i','dot'),'#'+(i+1)+' '+bilingual(z.label),item('strong','',z.confidence==null?'':pct(z.confidence)));
   b.onmouseenter=b.onfocus=()=>highlight(i);b.onmouseleave=b.onblur=()=>highlight(pin);
   b.onclick=()=>{pin=pin===i?null:i;highlight(pin)};
   list.append(b)
  }
  if(!a.zones.length)list.append(item('small','',L('未找到連續強回波，可重新框選。','No continuous strong echoes. Try adjusting the crop.')));
  $('scores').append(list)
 }
 $('runStatus').replaceChildren(item('i'),L('分析完成','Complete'));
 ecology(null)
}
function frame(container,z,i,box,placed){
 let [x,y,w,h]=box;
 if(x>=1||y>=1||x+w<=0||y+h<=0||off.has(z.label))return;
 const W=container.clientWidth,H=container.clientHeight;
 if(!W||!H)return;
 let b=item('button','target');paint(b,z.label);b.dataset.zone=i;
 let X=Math.max(0,x),Y=Math.max(0,y);
 position(b,[X,Y,Math.min(1,x+w)-X,Math.min(1,y+h)-Y]);
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 const outline=document.createElementNS(ns,'rect');
 for(const [key,value] of Object.entries({width:'100%',height:'100%',stroke:'var(--fish)','stroke-width':'2',fill:'var(--fish)','fill-opacity':'.07'})){
  outline.setAttribute(key,value)
 }
 svg.setAttribute('aria-hidden','true');svg.append(outline);b.append(svg);
 let title=(z.source==='signal'?'#'+(i+1)+' ':'')+bilingual(z.label);
 let flag=item('span','flag',title);
 if(z.confidence!=null)flag.append(item('strong','',' '+pct(z.confidence)));
 b.setAttribute('aria-label',flag.textContent);
 b.title=flag.textContent+(z.source==='EVR'?L(' · 區域平均 · ',' · Region average · ')+z.members.length+L(' 張切片',' patches'):L(' · 候選區',' · Candidate'));
 b.append(flag);container.append(b);
 b.onpointerenter=b.onfocus=()=>highlight(i);
 b.onpointerleave=b.onblur=()=>highlight(pin);
 b.onclick=()=>{pin=pin===i?null:i;highlight(pin)};
 let tw=flag.offsetWidth, th=flag.offsetHeight, px=X*W, py=Y*H;
 let left=Math.max(0,Math.min(px,W-tw-1)),top=Math.max(0,Math.min(py,H-th-1));
 const collides=(l,t)=>placed.some(([a,c,d,e])=>l<d+3&&l+tw+3>a&&t<e+3&&t+th+3>c);
 const options=[[left,top],[left,top-th-5],[left,top+th+5],[left+tw+4,top],[left-tw-4,top]];
 // Leave the white sample marker visible and keep flags near their own outline.
 const nearby=[];
 for(let step=6;step<tw;step+=6)nearby.push([left+step,top]);
 if(z.source==='EVR'&&h*H<2*th)nearby.push([left,py+h*H+3]);
 options.splice(1,0,...nearby);
 for(let j=2;j<10;j++)options.push([left,top-j*(th+3)],[left,top+j*(th+3)]);
 for(const [l,t] of options){
  if(l>=0&&l+tw<W&&t>=0&&t+th<H&&!collides(l,t)){left=l;top=t;break}
 }
 placed.push([left,top,left+tw,top+th]);
 flag.style.left=(left-px)+'px';flag.style.top=(top-py)+'px';
 if(top>py+h*H||top+th<py||left>px+w*W||left+tw<px){
  let line=item('span','leader');const lx=left+tw*.5-px,ly=top+th*.5-py;
  line.style.width=Math.hypot(lx,ly)+'px';line.style.transform='rotate('+Math.atan2(ly,lx)+'rad)';b.prepend(line)
 }
}
function profile(a){
 const [w,h]=a.size,[x,y]=a.selection;
 const holder=$('profileBoxes'), placed=[];
 const length=Math.min(720,w),height=Math.min(178,h);
 const l=full?0:Math.max(0,Math.min(w-length,Math.round(x-length*.36)));
 const t=full?0:Math.max(0,Math.min(h-height,y-132));
 const port=full?[0,0,w,h]:[l,t,length,height];
 const [sx,sy,sw,sh]=mapBox(a.selection,port);
 placed.push([sx*holder.clientWidth-6,sy*holder.clientHeight-6,(sx+sw)*holder.clientWidth+6,(sy+sh)*holder.clientHeight+6]);
 position($('overview'),mapBox([0,0,w,h],port));
 const n=$('sea').clientWidth<500?3:5;
 ticks('axisX',tickRange(l,l+port[2]-1,n,u=>fmtTime(16*3600+Math.round(u)*5).slice(0,5)));
 ticks('axisY',tickRange(t*2,(t+port[3])*2,4),true);
 const ns='http://www.w3.org/2000/svg',outline=document.createElementNS(ns,'svg');
 outline.setAttribute('viewBox',port.join(' '));outline.setAttribute('preserveAspectRatio','none');holder.append(outline);
 const byDepth=Array.from(a.zones.entries()).sort((a,b)=>a[1].box[1]-b[1].box[1]);
 for(const [i,z] of byDepth){
  if(off.has(z.label))continue;
  for(let coords of z.contours){
   const line=document.createElementNS(ns,'polygon');
   line.setAttribute('points',coords.map(([u,v])=>(u+.5)+','+(v+.5)).join(' '));
   line.setAttribute('stroke',getTaxon(z.label)[2]);line.setAttribute('stroke-width',1.4);
   line.setAttribute('vector-effect','non-scaling-stroke');line.setAttribute('fill','none');outline.append(line)
  }
  frame(holder,z,i,mapBox(z.box,port),placed)
 }
 locator(holder,mapBox(a.selection,port));
}
function renderSlice(a){
 const area=exact?a.selection:a.detailBox;
 const n=new Image(), ver=++versionPaint;
 n.onload=()=>{
  if(ver!==versionPaint)return;
  ctx.imageSmoothingEnabled=false;ctx.drawImage(n,0,0,1200,640);
  if(!exact){
   const [x,y,w,h]=mapBox(a.selection,area);
   for(let side=0;side<2;side++)locator($('sliceBoxes'),[(x+side)/2,y,w/2,h])
  }
 };
 n.src=exact?a.nativeImage:a.detailImage;
 ticks('sliceY',tickRange(area[1]*2,(area[1]+area[3])*2,4),true);
}
function redraw(){
 if(!state)return;
 const a=state.analysis;
 $('profileBoxes').replaceChildren();$('sliceBoxes').replaceChildren();
 if(a.space==='transect'){profile(a);renderSlice(a)}
 else{
  const upload=selected<0;
  const holder=upload?$('profileBoxes'):$('sliceBoxes'), placed=[];
  if(upload){
   $('overview').src=$('crop').href;
   ticks('axisY',['0%','25%','50%','75%','100%'],true);
   ticks('axisX',[L('低頻側','Low frequency'),L('頻段分界','Divider'),L('高頻側','High frequency')]);
   write('source',L('雙頻影像　/　','Dual frequency / ')+a.zones.length+L(' 個候選區',a.zones.length===1?' candidate':' candidates'));
   let mid=item('span','bisect');holder.append(mid)
  }else{
   if(window.OceanPages)OceanPages.markSurvey($('profileBoxes'),selected);
   ctx.imageSmoothingEnabled=false;ctx.drawImage(img,0,0,1200,640)
  }
  for(let side=0;side<a.panels;side++){
   for(const [i,z] of a.zones.entries()){
    const [x,y,w,h]=mapBox(z.box,[0,0,...a.size]);
    frame(holder,z,i,[(x+side)/a.panels,y,w/a.panels,h],placed)
   }
  }
 }
 if(pin!==null)highlight(pin)
}
function present(data){
 if(data.error||!data.analysis){write('result',data.error||data.result||'請重試');write('runStatus','請檢查圖片');return}
 state=data;pin=null;
 if(selected<0)write('ctxdesc',L('相對位置　·　左右同號為同一區域','Relative position · Matching IDs mark one region'));
 showLegend(data.analysis);showScores(data);redraw()
}
$('whole').onclick=()=>{full=true;pressed('local','whole',full);redraw()};
$('local').onclick=()=>{full=false;pressed('local','whole',full);redraw()};
$('near').onclick=()=>{exact=false;pressed('near','native',exact);redraw()};
$('native').onclick=()=>{exact=true;pressed('near','native',exact);redraw()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){pin=null;highlight(null)}});
let repaint;
new ResizeObserver(()=>{cancelAnimationFrame(repaint);repaint=requestAnimationFrame(()=>{if(selected<0&&img&&rect)draw();redraw()})}).observe($('sea'));
