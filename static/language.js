// UI locale is independent of the raw scientific labels and the prediction API.
const localeKey = 'oceanecho.language';
const languageQuery = new URLSearchParams(location.search).get('lang');
let english = false;
try { english = localStorage.getItem(localeKey) === 'en'; } catch {}
if (['en','zh','zh-Hant'].includes(languageQuery)) english = languageQuery === 'en';
const L = (zh,en)=>english ? en : zh;
const dictionary = new Map(Object.entries({
 'OceanEcho｜雙頻聲納魚群辨識系統':'OceanEcho | Dual-frequency sonar classification',
 '雙頻水下聲學辨識與海洋生態監測系統':'Dual-frequency sonar & marine monitoring',
 '系統就緒':'Online','下載樣本清單':'Sample CSV','上傳圖片':'Upload image',
 '模型頻段':'Frequencies','AI 架構':'Model','雙頻 CNN':'Dual CNN','運行模式':'Mode',
 '本機即時推論':'Local inference','伺服器即時推論':'Server inference','資料來源':'Data','挪威 NMDC':'NMDC Norway',
 '航測聲納剖面':'Survey echogram','目標海段':'Focus','完整測線':'Full transect',
 '完整航測回波，白框定位選取切片':'Full echogram with the selected patch outlined in white',
 '類群顯示控制':'Show or hide groups','框上數值為區域均值':'Labels show region averages',
 '選取切片':'Selected patch','雙頻回波切片':'Dual-frequency patch','周邊回波':'Context','原始切片':'Patch only',
 '聲納回波及圖片裁切':'Echogram and crop selection','回波強度 S':'Mean S',
 '估算選區':'Auto crop','全圖':'Full image','下載選區':'Save crop',
 '拖曳框選兩幅等寬回波圖，分隔線對齊低頻與高頻交界。':'Drag to select two equally sized panels. Align the divider with the boundary between frequencies.',
 'AI 類群判讀':'AI classification','待命':'Ready','等待分析':'Ready','類群匹配信心度':'Group confidence',
 '分析回波':'Analyze echoes','聲學特徵與生態判讀':'Acoustics & ecology','回波樣本庫':'Sample library',
 '篩選類群':'Filter samples','上一頁':'Previous page','下一頁':'Next page',
 '方法與資料說明':'Methods & data','資料來源、信心度與驗證範圍':'Sources, confidence and validation',
 '測線與定位':'Transect and position','模型與資料':'Model and data','上傳與候選框':'Uploads and candidate regions',
 '圖例可切換類群，點框可固定判讀。上傳在本機處理。':'Use the legend to toggle groups. Select a box to pin it. Images are processed locally.',
 '圖例可切換類群，點框可固定判讀。圖片在瀏覽器裁切，選區會經 Cloudflare 傳到專案伺服器進行推論。':'Use the legend to toggle groups. Select a box to pin it. Your browser crops the image and sends the selection through Cloudflare to the project server for inference.',
 '選取圖片後會自動傳送裁切區域至專案伺服器分析':'The selected crop is automatically sent to the project server for analysis.',
 'EVR 人工區域，類群標籤未細分至物種':'Manual EVR annotation at group level',
 '同一海域拖網為純鯡魚群，參見頁 9':'Only herring in local trawls, p. 9',
 '拖網以鯡魚為主，另見少量磷蝦，頁 12':'Mainly herring with some krill, p. 12',
 '拖網以小玉筋魚為主，單頻，頁 15':'Mainly lesser sandeel, single frequency, p. 15',
 '拖網確認鯖魚，說明日期與檔名有出入，頁 29':'Mackerel confirmed by trawl. Survey date differs from the filename, p. 29',
 '藍鰭鮪為行為及聲學判斷，頁 32':'Bluefin tuna inferred from behaviour and acoustics, p. 32',
 '純大西洋鮭網箱，向上量測，頁 44':'Atlantic salmon pen, upward-looking sonar, p. 44',
 '純大西洋鮭網箱，向上量測，頁 21':'Atlantic salmon pen, upward-looking sonar, p. 21',
 '毛鱗魚佔漁獲重量 94%，混有鱈魚，頁 48':'Capelin made up 94% of catch weight. Cod also present, p. 48',
 '專家推測鱈魚，混合漁獲，頁 51':'Possible cod based on expert review, mixed catch, p. 51',
 '訓練樣本回放 · 沒有獨立測試資料':'Training sample replay. No independent test data.',
 '新樣本類群演示 · 未驗證泛化能力':'New sample. Generalization has not been validated.',
 '演示只支援 18 / 38 kHz、384 × 192 的同規格切片。一般魚探儀截圖未經驗證。':'The demo expects matching 384 × 192 patches at 18 / 38 kHz. Fish finder screenshots have not been validated.',
 '需先核對頻率、方向及色階是否與訓練一致。':'Check that frequencies, orientation and color scale match the training data.',
 '模型分數未校準，僅供人工覆核。':'Model scores are uncalibrated and require human review.',
 '圖片超過 1600 萬像素':'Image exceeds 16 megapixels','圖片不可超過 12 MB':'Image exceeds 12 MB',
 '請使用有效的 JPG、PNG 或 WebP 圖片':'Choose a valid JPG, PNG or WebP image.',
 '無法判種':'Unclassified','未能確定':'Uncertain','圖片過大':'Image too large','無法讀取圖片':'Cannot read image',
 '請重新上傳':'Upload again','請檢查連線':'Check connection','重試':'Retry','分析中':'Analyzing','載入中':'Loading',
 '請重試':'Try again','請檢查圖片':'Check image','分析完成':'Complete'
}));
const tr = text=>english ? (dictionary.get(text) ?? text) : text;
const staticLabels=[];
function bindLanguage(){
 const descriptions = [
 'The Echoregions survey on 2 July 2019 spans five hours. Each cell represents 5 seconds and 2 m at 18 and 38 kHz. The white box marks the 8 × 8 input patch within a 64 × 40 context. Color shows mean volume backscattering strength. Depth follows the recorded range axis.',
 'Boxes enclose connected cells from manual EVR annotations. Each label shows the average model score for the annotated group across eligible patches in the region. The gauge refers to the selected patch alone. Hover over a box to inspect median echo levels.',
 'The demo uses 170 training patches from a single transect, comprising 21 hake, 16 rockfish and 133 plankton patches. The library includes training samples. No independent survey has been used for validation. Confidence is an uncalibrated model score, not identification accuracy. Scores below 70% trigger a review prompt.',
 'NMDC species names refer to survey targets. Some previews use partial files. Intensity is relative and range is measured along the transducer beam. Group labels are withheld for incompatible frequencies.',
 'Use aligned, blue-background echograms with low frequency on the left and high frequency on the right. Hue approximates relative intensity. Broad horizontal bands are suppressed before connected echoes are cropped in pairs. Matching numbers mark the same region. Other instruments allow visual comparison only. Seabed echoes, noise or text may trigger detections. Box counts do not represent fish counts.'
 ];
 document.querySelectorAll('.notes p').forEach((p,i)=>{if(descriptions[i])dictionary.set(p.textContent.trim(),descriptions[i])});
 const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);
 while(walker.nextNode()){
  const node=walker.currentNode;
  if(node.parentElement.closest('script,style,#languages'))continue;
  const original=node.data, key=original.trim();
  if(dictionary.has(key))staticLabels.push(()=>{node.data=english?original.replace(key,dictionary.get(key)):original});
 }
 for(const el of document.querySelectorAll('[title],[aria-label],[alt]')){
  for(const attr of ['title','aria-label','alt']){
   const label=el.getAttribute(attr);
   if(dictionary.has(label))staticLabels.push(()=>el.setAttribute(attr,tr(label)));
  }
 }
 const check=document.getElementById('check').lastChild;
 const original=check.data, freq=original.match(/[\d /]+kHz/)?.[0]||'';
 staticLabels.push(()=>{check.data=L(original,'I checked the '+freq+' frequencies, orientation and color scale.')});
}
function displayLanguage(){
 document.documentElement.lang=english?'en':'zh-Hant';
 for(const update of staticLabels)update();
 for(const b of document.querySelectorAll('#languages button')){
  b.setAttribute('aria-pressed',String(b.lang===document.documentElement.lang));
 }
 $('languages').setAttribute('aria-label',L('切換語言','Language'));
 for(const option of $('filter').options){
  option.text=taxa[option.value]?bilingual(option.value):L('全部樣本','All samples');
 }
}
function changeLanguage(next){
 if(english===next)return;
 english=next;
 try{localStorage.setItem(localeKey,english?'en':'zh-Hant')}catch{}
 const url=new URL(location.href);
 url.searchParams.set('lang',english?'en':'zh');
 history.replaceState(null,'',url);
 displayLanguage();
 const scroll=$('gallery').scrollLeft;
 gallery();$('gallery').scrollLeft=scroll;
 updateLabels(selected);
 if(selected<0&&rect)write('detail',L('選區　','Crop ')+rect[2]+' × '+rect[3]+' px');
 if(state){
  const pinned=pin;
  present(state);
  pin=pinned;highlight(pin);
 }else{
  for(const id of ['result','runStatus']){
   const value=$(id).textContent.trim();
   const original=[...dictionary].find(([,v])=>v===value)?.[0]||value;
   write(id,tr(original));
  }
 }
}
