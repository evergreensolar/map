// Smart Evergreen staff app – served only to logged-in users (/app.js)
const COLORS={ENQUIRY:'#9e9e9e',SURVEY_REQUESTED:'#ffb74d',SURVEY_SCHEDULED:'#fb8c00',SURVEY_DONE:'#fdd835',DESIGN_PENDING:'#f06292',DESIGN_DONE:'#ba68c8',PROJECT_CREATED:'#7986cb',AGREEMENT_PENDING:'#5c6bc0',DISPATCH_PENDING:'#e53935',INSTALLATION_PENDING:'#8e24aa',INSTALLATION_ONGOING:'#2979ff',NET_METERING_PENDING:'#00acc1',DOCUMENT_SENDING:'#26a69a',COMPLETED:'#2e9e44',OTHER:'#6d4c41',CANCELLED:'#616161',DELETED:'#424242'};
const NAMES={ENQUIRY:'Enquiry',SURVEY_REQUESTED:'Survey requested (coordinator)',SURVEY_SCHEDULED:'Survey scheduled (engineer)',SURVEY_DONE:'Survey submitted',DESIGN_PENDING:'Design pending',DESIGN_DONE:'Design done / customer confirm',PROJECT_CREATED:'Project created',AGREEMENT_PENDING:'Agreement pending',DISPATCH_PENDING:'Dispatch pending',INSTALLATION_PENDING:'Installation pending',INSTALLATION_ONGOING:'Installation ongoing',NET_METERING_PENDING:'Net metering pending',DOCUMENT_SENDING:'Document sending',COMPLETED:'Completed',OTHER:'Other',CANCELLED:'Cancelled',DELETED:'Deleted in ERP'};
const SVC={MAINTENANCE:'#d50000',CLEANING:'#0091ea',AMC:'#00c853'},KIND={SURVEY:'#fb8c00',...SVC};
let ME,projects=[],routeLine,nearLayer=L.layerGroup();
const $=id=>document.getElementById(id);
const api=async(u,o={})=>{const r=await fetch(u,{headers:{'Content-Type':'application/json'},...o});if(r.status==401){$('login').style.display='flex';throw 0;}return r.json();};
const map=L.map('map').setView([22.65,88.45],10);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);
const projLayer=L.markerClusterGroup({disableClusteringAtZoom:15}),enqLayer=L.layerGroup();map.addLayer(projLayer);map.addLayer(enqLayer);map.addLayer(nearLayer);
$('fStage').innerHTML=Object.keys(NAMES).map(k=>`<option value="${k}" ${['SURVEY_REQUESTED','SURVEY_SCHEDULED','DISPATCH_PENDING','INSTALLATION_PENDING','NET_METERING_PENDING'].includes(k)?'selected':''}>${NAMES[k]}</option>`).join('');
$('legend').innerHTML=Object.keys(NAMES).map(k=>`<div class="leg"><span class="dot" style="background:${COLORS[k]}"></span>${NAMES[k]}</div>`).join('');
async function logout(){await fetch('/auth/logout',{method:'POST'});location.reload();}
async function init(){try{ME=await api('/auth/me');}catch(e){return;}$('login').style.display='none';badge();$('me').textContent=`${ME.name} (${ME.role})`;
 document.querySelectorAll('.adm').forEach(b=>b.style.display=['admin','manager'].includes(ME.role)?'':'none');if(ME.role!=='admin')document.querySelector('[data-p=usersPage]').style.display='none';
 const s=await api('/api/summary');const opt=(a)=>'<option value="">All</option>'+a.map(x=>`<option>${x}</option>`).join('');
 $('fTeam').innerHTML=opt(s.filters.teams);$('fEng').innerHTML=opt(s.filters.engineers);$('fSrc').innerHTML=opt(s.filters.sources);
 if(ME.role==='engineer'&&ME.team)$('fTeam').value=ME.team;await mBucket(MB);
 const HDEV=(location.hash.match(/^#device\/(\d+)/)||[])[1];const hb0=HDEV?'':(location.hash.split('/')[1]||'').toUpperCase();if(hb0){RB=hb0;$('rHideNo').checked=true;$('rSort').value='genhi';} // company page survives refresh
 let t=location.hash.slice(1).split('/')[0];if(!t)try{t=localStorage.getItem('ef_tab')||'';}catch(e){}
 const tb=(t&&document.querySelector(`header button[data-p="${t}"]`))||document.querySelector('header button[data-p="genPage"]'); // default: Generation (also when a removed tab was saved)
 if(tb&&tb.style.display!=='none')show(tb);bgStatus();if(HDEV)dev(HDEV,'rmsPage');}
function show(b){document.querySelectorAll('header button[data-p]').forEach(x=>x.classList.remove('on'));b.classList.add('on');
 try{history.replaceState(null,'','#'+b.dataset.p+(b.dataset.p==='rmsPage'&&typeof RB!=='undefined'&&RB?'/'+RB:''));localStorage.setItem('ef_tab',b.dataset.p);}catch(e){}LAST_REFRESH=Date.now();
 ['mapPage','genPage','rmsPage','alertPage','importPage','usersPage','docsPage','devPage'].forEach(p=>$(p).style.display='none');if(b.dataset.p)flow3dStop&&flow3dStop();$(b.dataset.p).style.display=['mapPage','genPage'].includes(b.dataset.p)?'flex':'block';
 if(b.dataset.p=='mapPage')map.invalidateSize();if(b.dataset.p=='rmsPage')rmsPage();if(b.dataset.p=='genPage')genPage();if(b.dataset.p=='alertPage')alertsPage();if(b.dataset.p=='usersPage')users();if(b.dataset.p=='importPage')dataStatus();if(b.dataset.p=='docsPage')docs();}
const fmt=d=>d?d.split('-').reverse().join('/'):'-';
async function load(keepView){const st=[...$('fStage').selectedOptions].map(o=>o.value).join(',');const q=new URLSearchParams({stage:st,from:$('fFrom').value,to:$('fTo').value,team:$('fTeam').value,engineer:$('fEng').value,datefield:$('fDateField').value});
 projLayer.clearLayers();enqLayer.clearLayers();projects=[];const cnt={};
 if($('lProj').checked&&st){projects=await api('/api/projects?'+q);projects.forEach(p=>{cnt[p.stage]=(cnt[p.stage]||0)+1;
  L.circleMarker([p.lat,p.lng],{radius:8,weight:1,color:'#222',fillColor:COLORS[p.stage],fillOpacity:.9}).bindPopup(`<b>${p.customer||''}</b> (${p.ext_id})<br><b style="color:${COLORS[p.stage]}">${NAMES[p.stage]}</b> ${p.stage_label?'– '+p.stage_label:''}<br>Stage date: ${fmt(p.stage_date)}<br>Survey: ${fmt(p.survey_date)} | Dispatch: ${fmt(p.dispatch_date)}<br>Install: ${fmt(p.installation_date)} | Complete: ${fmt(p.completion_date)}<br>${p.capacity_kw?p.capacity_kw+' kW | ':''}${p.engineer||''} ${p.team?'('+p.team+')':''}<br>${p.address||''} ${p.pincode||''}<br>${p.phone||''}<br><a target=_blank href="https://www.openstreetmap.org/directions?to=${p.lat},${p.lng}">Directions</a>`).addTo(projLayer);});}
 let enqTotal=0;if($('lEnq').checked){const e=await api('/api/enquiries/by-pincode?'+new URLSearchParams({from:$('fFrom').value,to:$('fTo').value,source:$('fSrc').value}));
  e.forEach(x=>{enqTotal+=x.count;L.circleMarker([x.lat,x.lng],{radius:Math.min(6+Math.sqrt(x.count)*4,40),color:'#e65100',weight:1,fillColor:'#ff9800',fillOpacity:.35}).bindPopup(`<b>Pincode ${x.pincode}</b><br>${x.area||''}<br>Enquiries: <b>${x.count}</b>`).addTo(enqLayer);});}
 let survN=0;if($('lSurv').checked){const sv=await api('/api/enquiries/survey');sv.filter(x=>x.lat!=null).forEach(x=>{survN++;const c=COLORS[x.stage]||COLORS.SURVEY_REQUESTED;
  L.circleMarker([x.lat,x.lng],{radius:8,weight:2,color:'#fff',fillColor:c,fillOpacity:.95}).bindPopup(`<b>${x.customer||''}</b> (${x.ext_id})<br><b style="color:${c}">${NAMES[x.stage]||x.status}</b> – ${x.status}<br>Enquiry date: ${fmt(x.enquiry_date)}${x.assigned_to?'<br>Assigned: '+x.assigned_to:''}<br>${x.area||''} ${x.pincode||''}<br>${x.phone?`<a href="tel:${x.phone}">${x.phone}</a>`:''}`).addTo(enqLayer);});
  cnt.__s=`<br><span style="color:${COLORS.SURVEY_REQUESTED}">●</span> Survey requests (enquiries): <b>${survN}</b>${sv.length>survN?` <span class="small">(${sv.length-survN} without location)</span>`:''}`;}
 $('totals').innerHTML=`Enquiries shown: <b>${enqTotal}</b><br>Projects shown: <b>${projects.length}</b><br>`+Object.entries(cnt).filter(([k])=>k!=='__s').map(([k,v])=>`<span style="color:${COLORS[k]}">●</span> ${NAMES[k]}: ${v}`).join('<br>')+(cnt.__s||'');
 if($('lSvc').checked){const sv=await api('/api/service');sv.forEach(t=>L.marker([t.lat,t.lng],{icon:L.divIcon({className:'',html:`<div style="width:14px;height:14px;background:${SVC[t.type]};border:2px solid #fff;transform:rotate(45deg);box-shadow:0 0 2px #000"></div>`})}).bindPopup(`<b>${t.type}</b> ticket ${t.ext_id}<br><b>${t.customer||''}</b> ${t.phone||''}<br>${t.issue||''}<br>Status: ${t.status} | Date: ${fmt(t.scheduled_date)}<br>${t.engineer||''}`).addTo(enqLayer));
 $('totals').innerHTML+=`<br>Open service tickets: <b>${sv.length}</b>`;}
 const all=[...projects.map(p=>[p.lat,p.lng])];if(all.length&&keepView!==true)map.fitBounds(L.latLngBounds(all).pad(.1));}
map.on('click',async e=>{if(!$('nearMode').checked)return;nearLayer.clearLayers();const km=+$('nearKm').value||3;
 L.circle(e.latlng,{radius:km*1000,color:'#2e9e44',fillOpacity:.05}).addTo(nearLayer);L.marker(e.latlng).addTo(nearLayer);
 const r=await api(`/api/nearby?lat=${e.latlng.lat}&lng=${e.latlng.lng}&km=${km}`);
 r.forEach(p=>L.circleMarker([p.lat,p.lng],{radius:9,color:'#000',weight:2,fillColor:'#2e9e44',fillOpacity:1}).bindPopup(`<b>${p.customer}</b><br>${p.capacity_kw||''} kW, completed ${fmt(p.completion_date)}<br>${p.distance_km} km away`).addTo(nearLayer));
 $('list').innerHTML=`<b>${r.length} completed projects within ${km} km</b><br>`+r.map(p=>`${p.customer} – ${p.capacity_kw||'?'} kW – ${p.distance_km} km`).join('<br>');});
function km(a,b){const t=Math.PI/180,x=Math.sin((b[0]-a[0])*t/2)**2+Math.cos(a[0]*t)*Math.cos(b[0]*t)*Math.sin((b[1]-a[1])*t/2)**2;return 12742*Math.asin(Math.sqrt(x));}
const LABEL={GROWATT:'Growatt',SOLARMAN:'Deye (Solarman)',SUNGROW:'Sungrow (iSolarCloud)',PVBLINK:'PVblink'};
async function connPage(){if(ME.role!=='admin'){$('connWrap').style.display='none';return;}const st=await api('/api/rms/settings');
 $('connWrap').open=!st.some(b=>b.configured);$('connBox').innerHTML='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">'+st.map(b=>`<div style="border:1px solid #ccc;border-radius:6px;padding:8px;width:260px">
 <b>${LABEL[b.brand]}</b> <span style="color:${b.configured?'green':'red'}">${b.configured?'● connected':'● not set'}</span>
 ${b.fields.map(f=>`<label>${f.key.replace(b.brand+'_','').replace(/_/g,' ')}${/BASE/.test(f.key)?' (optional)':''}</label><input data-k="${f.key}" type="${f.secret?'password':'text'}" placeholder="${f.secret&&f.set?'•••••• saved':''}" value="${f.value}">`).join('')}
 <button class="b" onclick="connSave('${b.brand}',this)">Save</button><button class="b g" onclick="connTest('${b.brand}')">Test connection</button></div>`).join('')+'</div><p class="small">Secrets are stored on the server only and never shown again. Leave a secret box empty to keep the saved value.</p>';}
async function connSave(brand,btn){const o={};btn.parentElement.querySelectorAll('input[data-k]').forEach(i=>{if(i.value)o[i.dataset.k]=i.value;});await api('/api/rms/settings',{method:'POST',body:JSON.stringify(o)});connPage();rmsPage(true);}
async function connTest(brand){const r=await api('/api/rms/test/'+brand,{method:'POST'});alert(LABEL[brand]+': '+r.message);}
async function rmsPage(skipConn){if(!skipConn)connPage();unmapped();const hb=(location.hash.split('/')[1]||'').toUpperCase();if(hb&&!RB)RB=hb;const b=await api('/api/rms/brands');RBRANDS=b;$('brandBox').innerHTML='API status: '+b.map(x=>`${x.brand==='SOLARMAN'?'DEYE/Solarman':x.brand}: <b style="color:${x.configured?'green':'red'}">${x.configured?'connected':'key not set'}</b>`).join(' | ');
 RDATA=await api('/api/rms/devices');rDraw();}
let RDATA=[],RF='',RVIEW=[],RB='',RBRANDS=[];
const f2=(v,d=1)=>v==null||v===''||isNaN(+v)?'–':(+v).toFixed(d).replace(/\.0+$/,'');
function ago(t){if(!t)return'never';const m=Math.round((Date.now()-new Date(t))/60000);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago';}
function rState(x){if(x.last_error&&!/^ALARM/.test(x.last_error))return['err','No data'];if(x.last_error)return['bad','Alarm'];if(x.online===1)return['ok','Online'];if(x.online===0)return['bad','Offline'];return['wait','Idle (night)'];}
function ring(pct,col){const r=26,c=2*Math.PI*r,v=Math.max(0,Math.min(1,pct||0));
 return `<svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" fill="none" stroke="rgba(127,154,163,.18)" stroke-width="6"/><circle cx="32" cy="32" r="${r}" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(c*v).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 32 32)" style="transition:stroke-dasharray .8s"/><text x="32" y="36" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="12" font-weight="600" fill="${col}">${Math.round(v*100)}%</text></svg>`;}
function rCore(late,low){const D=RB?RDATA.filter(x=>x.brand===RB):RDATA,n=D.length||1,on=D.filter(x=>x.online===1).length,kw=D.reduce((a,x)=>a+(+x.kw||0),0),live=D.reduce((a,x)=>a+(+x.last_power_kw||0),0),
 withT=D.filter(x=>x.today_kwh!=null&&x.kw),tk=D.reduce((a,x)=>a+(+x.today_kwh||0),0),tkw=withT.reduce((a,x)=>a+(+x.kw||0),0),y=tkw?withT.reduce((a,x)=>a+(+x.today_kwh||0),0)/tkw:0,al=D.filter(x=>x.alerts).length;
 const g=(svg,v,l)=>`<div class="gauge">${svg}<div><div class="gv">${v}</div><div class="gl">${l}</div></div></div>`;
 $('rCore').innerHTML=g(ring(on/n,'#3cf08a'),`${on}/${D.length}`,'Systems online')+g(ring(kw?live/kw:0,'#38f0c8'),`${live.toFixed(1)} kW`,'Live power')+g(ring(Math.min(1,y/4.5),'#3ec7ff'),`${Math.round(tk)} kWh`,'Generated today')+
  g(ring(Math.min(1,y/4.5),y<low&&late?'#ffad3b':'#3ec7ff'),`${y.toFixed(2)}`,'kWh per kW today')+g(ring(al/n,al?'#ff5d6c':'#3cf08a'),String(al),'Systems with alerts');}
function rDraw(){const low=+(window.LOWGEN||2.5),late=new Date().getHours()>=17,qq=($('rFind').value||'').toLowerCase().trim();
 const yieldOf=x=>x.kw&&x.today_kwh!=null?x.today_kwh/x.kw:null;
 const tests={sus:x=>(x.flags||[]).length>0,'':()=>true,ok:x=>rState(x)[0]==='ok',bad:x=>['bad','err'].includes(rState(x)[0]),alerts:x=>!!x.alerts,low:x=>late&&yieldOf(x)!=null&&yieldOf(x)<low,unlinked:x=>!x.project_ext_id,ow:x=>!!x.no_alerts};
 const BASE=RB?RDATA.filter(x=>x.brand===RB):RDATA,cnt=k=>BASE.filter(tests[k]).length;
 rCore(late,low);
 const chips=[['','All'],['ok','Online'],['bad','Offline / no data'],['alerts','With alerts'],...(late?[['low','Low generation today']]:[]),['sus','Suspicious'],['unlinked','Not linked'],['ow','Out of warranty']];
 $('rStats').innerHTML=chips.map(([k,t])=>`<button class="chip ${RF===k?'on':''} c-${k||'all'}" onclick="RF='${k}';rDraw()"><b>${cnt(k)}</b>${t}</button>`).join('');
 rBrandTable();rCompanyMode();let l=RDATA.filter(x=>!RB||x.brand===RB).filter(tests[RF]||tests['']).filter(x=>!qq||`${x.customer||''} ${x.serial} ${x.logger_serial||''} ${x.area||''} ${x.phone||''} ${x.project_ext_id||''} ${x.pincode||''}`.toLowerCase().includes(qq));
 const rank=x=>({err:0,bad:0,wait:2,ok:3})[rState(x)[0]]-(x.alerts?1:0)-((x.flags||[]).length?0.5:0)+(x.no_alerts?4:0),srt=$('rSort').value;
 if($('rHideNo').checked)l=l.filter(x=>x.last_fetch&&rState(x)[0]!=='err');
 RVIEW=l;l.sort(srt==='name'?(a,b)=>(a.customer||'').localeCompare(b.customer||''):srt==='kw'?(a,b)=>(+b.kw||0)-(+a.kw||0):srt==='col'?rColCmp(rank):srt==='genhi'?(a,b)=>(yieldOf(b)??-1)-(yieldOf(a)??-1):srt==='gen'?(a,b)=>(yieldOf(a)??99)-(yieldOf(b)??99):(a,b)=>rank(a)-rank(b)||(yieldOf(a)??99)-(yieldOf(b)??99));
 const canEdit=['admin','manager'].includes(ME.role);
 $('rTbl').innerHTML=l.length?'<table class="rt"><tr>'+[['customer','Customer'],['project','Project'],['inv','Inverter'],['kw','Size','n'],['now','Now','n'],['today','Today','n'],['yield','Yield today'],['status','Status'],['upd','Updated']].map(([k,t,c])=>`<th class="${c||''} sortable" title="Click to sort" onclick="rColSort('${k}')">${t}${RCOL.k===k&&$('rSort').value==='col'?(RCOL.dir>0?' ▲':' ▼'):''}</th>`).join('')+'<th></th></tr>'+
 l.map(x=>{const [st,label]=rState(x),y=yieldOf(x),lowY=late&&y!=null&&y<low;
  return `<tr class="${st==='bad'||st==='err'?'rbad':''}"><td>${/^(gen|col)/.test($('rSort').value)?`<span class="tag" style="margin-right:4px">#${l.indexOf(x)+1}</span>`:''}<a href="#" class="lnk" onclick="dev(${x.id});return false"><b>${x.customer||'—'}</b></a><div class="sub">${[x.phone,x.area,x.pincode].filter(Boolean).join(' · ')}</div></td>
  <td>${x.project_ext_id?x.project_ext_id+(String(x.project_ext_id).startsWith('TMP-')?' <span class="tag">temporary</span>':''):'<span class="tag warn">Not linked</span>'}</td>
  <td>${x.brand==='SOLARMAN'?'DEYE':x.brand}<div class="sub mono">${x.serial}${x.logger_serial?' · '+x.logger_serial:''}</div></td>
  <td class="n">${f2(x.kw,2)} kW</td><td class="n">${f2(x.last_power_kw,2)} kW</td><td class="n">${f2(x.today_kwh)} kWh</td>
  <td>${y==null?'–':`<div class="bar ${lowY?'low':''}"><i style="width:${Math.min(100,y/5*100)}%"></i></div><span class="sub">${y.toFixed(2)} kWh/kW</span>`}</td>
  <td><span class="pill p-${st}">${label}</span>${x.online===0&&x.offline_since?`<div class="sub">since ${new Date(x.offline_since).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</div>`:''}${x.alerts?`<div class="sub" style="color:var(--red)">⚠ ${x.alerts.split(',').map(t=>(ANAME[t]||t).split(' –')[0]).join(', ')}</div>`:''}${x.no_alerts?'<div><span class="tag">Out of warranty</span></div>':''}${(x.flags||[]).slice(0,3).map(f=>`<div><span class="flag ${f.lvl}" title="Suspicious – check">${esc(f.t)}</span></div>`).join('')}${st==='err'?`<div class="sub" title="${String(x.last_error).replace(/"/g,'&quot;')}" style="color:var(--red)">${String(x.last_error).slice(0,60)}</div>`:''}</td>
  <td class="sub">${ago(x.last_fetch)}${!(+x.last_power_kw>0)&&x.last_fetch?`<div class="sub" title="Inverter is off / 0 kW, so it is read less often. Press ↻ to read now.">idle · every ${(()=>{const t=new Date(Date.now()+5.5*36e5),h=t.getUTCHours()+t.getUTCMinutes()/60;return h>=19||h<5.5?15:10;})()} min</div>`:''}</td>
  <td class="act"><button class="mini" title="Read this inverter now" onclick="rOne(${x.id},this)">↻</button><button class="mini" onclick="rTest(${x.id})">Test</button>${canEdit?`<button class="mini" onclick="rEdit(${x.id},'${x.project_ext_id||''}')">Link</button><button class="mini" onclick="warranty('${x.serial}',${!x.no_alerts})">${x.no_alerts?'Alerts on':'Warranty off'}</button><button class="mini del" title="Remove" onclick="rDel(${x.id})">✕</button>`:''}</td></tr>`;}).join('')+'</table>':'<p class="small" style="margin:18px 0">Nothing matches this filter.</p>';}
async function rSearch(){const r=await api('/api/projects/search?q='+encodeURIComponent($('rQ').value));$('rProj').innerHTML=r.map(p=>`<option value="${p.ext_id}" data-kw="${p.capacity_kw||''}">${p.customer} – ${p.ext_id} – ${p.pincode||''}</option>`).join('');const o=$('rProj').selectedOptions[0];if(o&&o.dataset.kw)$('rKw').value=o.dataset.kw;}
async function rAdd(){const r=await api('/api/rms/devices',{method:'POST',body:JSON.stringify({project_ext_id:$('rCust').value?'':$('rProj').value,customer:$('rCust').value,phone:$('rPhone').value,pincode:$('rPin').value,brand:$('rBrand').value,serial:$('rSn').value,logger_serial:$('rLog').value,capacity_kw:$('rKw').value})});if(r.error)return alert(r.error);$('rSn').value=$('rLog').value=$('rCust').value=$('rPhone').value=$('rPin').value='';rmsPage(true);}
async function rEdit(id,cur){const p=prompt('Link to ERP Project ID (current: '+cur+')',cur.startsWith('TMP-')?'':cur);if(p===null)return;
 const lg=prompt('Data logger serial (leave empty to keep)','');const body={project_ext_id:p||undefined};if(lg)body.logger_serial=lg;
 const r=await api('/api/rms/devices/'+id,{method:'PUT',body:JSON.stringify(body)});if(r.error)alert(r.error);rmsPage(true);}
async function rTest(id){const r=await api('/api/rms/debug/'+id);
 alert(r.ok?`OK (${r.used})\nNow: ${r.power_kw??'-'} kW\nToday: ${r.today_kwh??'-'} kWh\nTotal: ${r.total_kwh??'-'} kWh\n\nRaw reply:\n${r.raw}`:`FAILED (${r.used||''})\n${r.message}`);}
async function rDel(id){if(confirm('Remove this inverter link?')){await api('/api/rms/devices/'+id,{method:'DELETE'});rmsPage();}}
async function rRefresh(){await api('/api/rms/refresh',{method:'POST'});alert('Reading ALL inverters now (also the idle ones). The list updates in about a minute.');setTimeout(()=>rmsPage(true),45000);}
async function rOne(id,btn){if(btn){btn.disabled=true;btn.textContent='…';}const r=await api(`/api/rms/devices/${id}/refresh`,{method:'POST'});
 if(!r.ok)alert('No data: '+(r.message||''));const p=document.querySelector('header button.on')?.dataset.p;if(p==='rmsPage')await rmsPage(true);if($('devPage').style.display==='block')dev(id);}
const ATYPE={FAULT:'#ff5d6c',GRID:'#9fb3c8',OFFLINE:'#ff8a65',LOW_GEN:'#ffad3b',CLEANING:'#3ec7ff'};
const ANAME={FAULT:'Inverter fault – engineer needed',GRID:'Grid fault – no engineer needed',OFFLINE:'No data / offline',LOW_GEN:'Low generation',CLEANING:'Cleaning needed'};
async function badge(){try{const c=await api('/api/alerts/count');const b=$('aBadge');if(c.open){b.style.display='';b.textContent=c.due?`${c.open} (${c.due} due)`:c.open;}else b.style.display='none';}catch(e){}}
setInterval(badge,60000);
// ---- Auto refresh: current tab every 5 min (only when visible and nobody is typing) ----
let LAST_REFRESH=Date.now();const REFRESH_MS=5*60e3;
async function autoRefresh(force){if(!ME||document.hidden)return;const a=document.activeElement;if(!force&&a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))return;
 if(!force&&Date.now()-LAST_REFRESH<REFRESH_MS)return;LAST_REFRESH=Date.now();const p=document.querySelector('header button.on')?.dataset.p;
 try{if(p==='mapPage'){if(MB==='ADV')await load(true);else await mBucket(0,true);}else if(p==='genPage'&&GMAP){GDATA=await api('/api/gen/map');genDraw(false);}else if(p==='rmsPage')await rmsPage(true);
  else if(p==='alertPage')await alertsPage();badge();bgStatus();}catch(e){}}
setInterval(autoRefresh,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoRefresh();});
async function bgStatus(){try{const s=await api('/api/bg-status');const m=s.last_tick?Math.round((Date.now()-Date.parse(s.last_tick))/60000):null;
 let el=$('bgSt');if(!el){el=document.createElement('span');el.id='bgSt';el.style.cssText='font-size:11px;margin:0 8px;opacity:.85';$('me').before(el);}
 el.textContent=m==null?'Data: not run yet':`Data ${m<1?'just now':m+' min ago'}`;el.style.color=m==null||m>40?'#ffcc80':'';
 el.title='Server fetches inverter data every 15 min even when this app is closed.'+(m>40?' Looks stopped – check the Hostinger cron job.':'');}catch(e){}}
async function warranty(sn,out){if(!confirm(out?`Mark inverter ${sn} as OUT OF WARRANTY?\n\nAll its open alerts will close and no new alerts will come. Generation data is still collected. You can undo this in the RMS tab.`:`Turn alerts back ON for ${sn} (in warranty / AMC)?`))return;
 const r=await api('/api/rms/warranty',{method:'POST',body:JSON.stringify({serial:sn,out})});if(r.error)return alert(r.error);badge();
 const p=document.querySelector('header button.on')?.dataset.p;if(p==='rmsPage')rmsPage(true);else alertsPage();}
let ALERTS=[],AF='';
async function alertsPage(){ALERTS=await api('/api/alerts?status='+$('aStatus').value);badge();aDraw();}
function aDraw(){const qq=($('aFind').value||'').toLowerCase().trim(),T=k=>a=>k===''||(k==='DUE'?a.due:a.type===k);
 const keys=[['','All'],...($('aStatus').value==='OPEN'?[['DUE','Question due']]:[]),...Object.keys(ANAME).map(k=>[k,ANAME[k].split(' –')[0]])];
 $('aChips').innerHTML=keys.map(([k,t])=>{const n=ALERTS.filter(T(k)).length;return n||k===''?`<button class="chip ${AF===k?'on':''}" onclick="AF='${k}';aDraw()"><b style="${k&&ATYPE[k]?'color:'+ATYPE[k]:''}">${n}</b>${t}</button>`:'';}).join('');
 const r=ALERTS.filter(T(AF)).filter(a=>!qq||`${a.customer||''} ${a.serial} ${a.area||''} ${a.pincode||''} ${a.phone||''} ${a.message||''}`.toLowerCase().includes(qq));
 $('aList').innerHTML=r.length?r.map(a=>`<div style="border:1px solid #ccc;border-left:6px solid ${a.due?'#fb8c00':ATYPE[a.type]};border-radius:6px;margin:10px 0;padding:10px;${a.due?'background:#fff8e1':''}">
 <b style="color:${ATYPE[a.type]}">${ANAME[a.type]||a.type}</b> – <b>${a.customer||a.project_ext_id}</b> ${a.phone?`<a href="tel:${a.phone}">${a.phone}</a>`:''} | ${a.area||''} ${a.pincode||''} | ${a.brand||''} SN ${a.serial}<br>
 ${a.message}<br><span class="small">Open since ${new Date(a.opened_at).toLocaleString('en-IN')} (${a.age_hrs} h) | Follow-up round ${a.round}${a.engineer?' | Engineer: '+a.engineer:''}${a.status==='RESOLVED'?' | Resolved by '+a.resolved_by+' at '+new Date(a.resolved_at).toLocaleString('en-IN'):''}</span>
 ${a.status==='OPEN'&&['admin','manager'].includes(ME.role)?`<button class="b ow" onclick="warranty('${a.serial}',true)">Out of warranty – stop alerts</button>`:''}
 ${a.status==='OPEN'?`<div class="qf"><b>${a.due?'❓ ':''}${a.question.q}</b>
 <select id="ans${a.id}">${a.question.options.map(o=>`<option>${o}</option>`).join('')}</select>
 <input id="eng${a.id}" placeholder="Engineer name (if assigned)" value="${a.engineer||''}"><input id="note${a.id}" placeholder="Remarks">
 <button class="b" style="width:auto;padding:6px 14px" onclick="answer(${a.id})">Submit answer</button>
 <button class="b g" style="width:auto;padding:6px 14px" onclick="resolveA(${a.id})">Mark resolved</button>
 ${!a.due&&a.next_ask_at?`<span class="small"> Next question: ${new Date(a.next_ask_at).toLocaleString('en-IN')}</span>`:''}</div>`:''}
 <a href="#" class="small" onclick="logA(${a.id},this);return false">History</a><div id="log${a.id}"></div></div>`).join(''):'<p class="small" style="margin:18px 0">No alerts here 🎉</p>';}
async function answer(id){const r=await api(`/api/alerts/${id}/answer`,{method:'POST',body:JSON.stringify({answer:$('ans'+id).value,engineer:$('eng'+id).value,note:$('note'+id).value})});if(r.error)alert(r.error);alertsPage();}
async function resolveA(id){const n=prompt('What was done to resolve?');if(n===null)return;await api(`/api/alerts/${id}/resolve`,{method:'POST',body:JSON.stringify({note:n})});alertsPage();}
async function logA(id){const l=await api(`/api/alerts/${id}/log`);$('log'+id).innerHTML='<table>'+l.map(x=>`<tr><td>${new Date(x.at).toLocaleString('en-IN')}</td><td>${x.who}</td><td>${x.question?'<i>'+x.question+'</i><br>':''}${x.answer?'<b>'+x.answer+'</b> ':''}${x.note||''}</td></tr>`).join('')+'</table>';}
// ---------- Generation page ----------
let GMAP,gLayer,GDATA=[];
const GLEG=[['#2e7d32','Good (≥3.5 kWh/kW today)'],['#9ccc65','Average'],['#fdd835','Low today'],['#ef6c00','Low generation alert'],['#0091ea','Cleaning needed'],['#607d8b','Grid fault (power cut)'],['#c62828','Fault / offline'],['#bdbdbd','No data yet']];
function gColor(x){const a=x.alerts||'';if(/FAULT|OFFLINE/.test(a))return GLEG[6];if(/GRID/.test(a))return GLEG[5];if(/LOW_GEN/.test(a))return GLEG[3];if(/CLEANING/.test(a))return GLEG[4];
 if(x.today_kwh==null)return GLEG[7];const y=x.kw?x.today_kwh/x.kw:null;if(y==null)return GLEG[1];return y>=3.5?GLEG[0]:y>=2?GLEG[1]:GLEG[2];}
async function genPage(){if(!GMAP){GMAP=L.map('gmap').setView([22.65,88.45],9);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(GMAP);
  gLayer=L.markerClusterGroup({disableClusteringAtZoom:14});GMAP.addLayer(gLayer);}
 setTimeout(()=>GMAP.invalidateSize(),60);GDATA=await api('/api/gen/map');genDraw(true);}
let GCAT=-1;function gCat(i){GCAT=GCAT===i?-1:i;genDraw(true);}
function genDraw(fit){const b=$('gBrand').value,f=$('gFilter').value,qq=$('gQ').value.toLowerCase();
 const l0=GDATA.filter(x=>(!b||x.brand===b)&&(!f||(f==='ALERT'?!!x.alerts:f==='OK'?!x.alerts:!x.project_ext_id))&&(!qq||`${x.name||''} ${x.serial} ${x.city||''}`.toLowerCase().includes(qq)));
 // legend = filter: tap a status to show only those plants on the map and list them below
 const cnt=GLEG.map(()=>0);l0.forEach(x=>cnt[GLEG.indexOf(gColor(x))]++);const l=GCAT<0?l0:l0.filter(x=>gColor(x)===GLEG[GCAT]);
 $('gLeg').innerHTML=GLEG.map(([c,t],i)=>`<button class="gleg${GCAT===i?' on':''}${cnt[i]?'':' zero'}" onclick="gCat(${i})"><span class="dot" style="background:${c}"></span><span>${t}</span><b>${cnt[i]}</b></button>`).join('')+(GCAT>=0?`<button class="mini" style="margin-top:6px" onclick="gCat(${GCAT})">✕ Show all</button>`:'<div class="sub" style="margin-top:4px">Tap a status to see its plants</div>');
 gLayer.clearLayers();let kw=0,today=0,live=0,al=0,nl=0;const pts=[];
 l.forEach(x=>{kw+=+x.kw||0;today+=+x.today_kwh||0;live+=+x.last_power_kw||0;if(x.alerts)al++;const [c,t]=gColor(x);
  if(x.lat==null){nl++;return;}pts.push([x.lat,x.lng]);
  L.circleMarker([x.lat,x.lng],{radius:x.alerts?10:7,color:'#222',weight:1,fillColor:c,fillOpacity:.9}).bindPopup(`<b>${x.name||x.serial}</b>${x.project_ext_id?'':' <i style="color:#ef6c00">(not mapped)</i>'}<br>${x.brand==='SOLARMAN'?'DEYE':x.brand} · SN ${x.serial}<br>${x.kw?x.kw+' kW · ':''}Now ${x.last_power_kw??'-'} kW<br>Today ${x.today_kwh??'-'} kWh ${x.kw&&x.today_kwh!=null?'('+(x.today_kwh/x.kw).toFixed(2)+' kWh/kW)':''}<br>Lifetime ${x.total_kwh!=null?Math.round(x.total_kwh)+' kWh':'-'}<br>Status: <b style="color:${c}">${t}</b>${x.alerts?'<br>Open alerts: <b>'+x.alerts+'</b>':''}${x.no_alerts?'<br><i>Out of warranty – no alerts</i>':''}${x.phone?'<br>'+x.phone:''}<br><a href="#" onclick="dev(${x.id});return false">Open details »</a><br><small>${x.city||''} · updated ${x.last_fetch?new Date(x.last_fetch).toLocaleString('en-IN'):'-'}</small>`).addTo(gLayer);});
 $('gTot').innerHTML=`Systems: <b>${l.length}</b> · ${kw.toFixed(0)} kW<br>Live power: <b>${live.toFixed(1)} kW</b><br>Today: <b>${today.toFixed(0)} kWh</b>${kw?` (${(today/kw).toFixed(2)} kWh/kW)`:''}<br>With open alerts: <b style="color:#c62828">${al}</b>${nl?`<br><span style="color:#ef6c00">${nl} systems have no location yet</span>`:''}`;
 const yv=x=>x.kw&&x.today_kwh!=null?x.today_kwh/x.kw:null;
 const rows=GCAT>=0?l.slice().sort((a,c)=>GCAT===0?(yv(c)??-1)-(yv(a)??-1):(yv(a)??99)-(yv(c)??99)):l.filter(x=>x.alerts);
 $('gListH').textContent=GCAT>=0?`${GLEG[GCAT][1]} – ${rows.length} plants`:'Systems with open alerts';
 $('gList').innerHTML=rows.slice(0,300).map(x=>`<div class="gl" onclick="dev(${x.id},'genPage')"><span style="color:${gColor(x)[0]}">●</span><div><b>${esc(x.name||x.serial)}</b><small>${x.city?esc(x.city)+' · ':''}${x.kw?x.kw+' kW':''}${x.alerts?' · '+esc(x.alerts):''}</small></div><span class="mono">${x.today_kwh!=null?f2(x.today_kwh,1)+' kWh':'–'}${yv(x)!=null?`<small>${yv(x).toFixed(2)}/kW</small>`:''}</span></div>`).join('')||(GCAT>=0?'No plants in this group':'No open alerts 🎉');
 if(fit&&pts.length)GMAP.fitBounds(L.latLngBounds(pts).pad(.1));}
// ---------- Auto-imported inverters to map ----------
async function unmapped(){const d=(await api('/api/rms/devices')).filter(x=>!x.project_ext_id);const canEdit=['admin','manager'].includes(ME.role);
 $('unmapSum').textContent=d.length?`Not linked to an ERP project (${d.length}) – link them here`:'Auto-imported inverters (all linked)';
 $('unmapBox').innerHTML=`<div style="margin-top:10px"></div>
 ${canEdit?'<button class="b" style="width:auto;padding:6px 14px" onclick="discover(\'GROWATT\',this)">Import all Growatt plants now</button> <button class="b" style="width:auto;padding:6px 14px" onclick="discover(\'PVBLINK\',this)">Import all PVblink plants now</button> <span class="small">Also runs automatically every night at 12 am. PVblink live data every 5 minutes.</span>':''}
 <datalist id="projList"></datalist>${d.length?`<table style="margin-top:8px"><tr><th>Brand</th><th>Plant name</th><th>City</th><th>Serial</th><th>Logger</th><th>kW</th><th>Today kWh</th><th>Map to project</th></tr>`+
 d.map(x=>`<tr><td>${x.brand==='SOLARMAN'?'DEYE':x.brand}</td><td>${x.plant_name||''}</td><td>${x.city||''}</td><td>${x.serial}</td><td>${x.logger_serial||''}</td><td>${x.kw||''}</td><td>${x.today_kwh??'-'}</td>
 <td>${canEdit?`<input id="mp${x.id}" list="projList" oninput="projSuggest(this.value)" placeholder="Project ID / customer" style="width:170px"> <button onclick="mapDev(${x.id})">Map</button>`:''}</td></tr>`).join('')+'</table>':''}`;}
async function projSuggest(v){if(v.length<2)return;const r=await api('/api/projects/search?q='+encodeURIComponent(v));$('projList').innerHTML=r.map(p=>`<option value="${p.ext_id}">${p.customer} – ${p.pincode||''}</option>`).join('');}
async function mapDev(id){const v=$('mp'+id).value.trim();if(!v)return;const r=await api('/api/rms/devices/'+id,{method:'PUT',body:JSON.stringify({project_ext_id:v})});if(r.error)return alert(r.error);rmsPage(true);}
async function discover(brand,btn){btn.disabled=true;btn.textContent='Importing… (may take a minute)';
 try{const r=await api('/api/rms/discover/'+brand,{method:'POST'});if(r.error)alert(r.error);else alert(`${BNAME[brand]||brand}: ${r.found} plants found – ${r.added} new, ${r.updated} updated${r.linked?`, ${r.linked} linked to ERP projects by phone`:''}.${r.complete?'':' More are still importing – they finish automatically in the background.'}${brand==='PVBLINK'?' Live data is being read now – refresh in 2 minutes.':''}${r.found?'':' Use "Test" to see the company\'s raw reply.'}`);}
 finally{rmsPage(true);}}
async function imp(){const f=$('impFile').files[0];if(!f)return;const fd=new FormData();fd.append('file',f);const r=await fetch('/api/import/'+$('impType').value,{method:'POST',body:fd});$('impRes').textContent=JSON.stringify(await r.json(),null,2);}
async function users(){const u=await api('/api/users');$('uTbl').innerHTML='<table><tr><th>Name</th><th>Username</th><th>Role</th><th>Team</th><th>Active</th><th></th></tr>'+u.map(x=>`<tr><td>${x.name||''}</td><td>${x.username}</td><td>${x.role}</td><td>${x.team||''}</td><td>${x.active?'Yes':'No'}</td><td>${x.active?`<a href="#" onclick="delUser(${x.id})">Disable</a>`:''}</td></tr>`).join('')+'</table>';}
async function addUser(){const r=await api('/api/users',{method:'POST',body:JSON.stringify({name:$('uN').value,username:$('uU').value,password:$('uP').value,role:$('uR').value,team:$('uT').value})});if(r.error)alert(r.error);users();}
async function delUser(id){if(confirm('Disable this user?')){await api('/api/users/'+id,{method:'DELETE'});users();}}
async function erpPullBox(){if(ME.role!=='admin'){$('erpPullBox').innerHTML='';return;}const d=await api('/api/erp-pull');
 const lab={ERP_PULL_BASE:'ERP base URL (e.g. https://erp.example.com/api/v1)',ERP_PULL_KEY:'ERP API key / token (given by ERP team)',ERP_PULL_HEADER:'Header name (default X-API-Key; or Authorization)',ERP_PULL_PROJECTS:'Projects list path (default /projects, "-" = skip)',ERP_PULL_ENQUIRIES:'Enquiries list path (default /enquiries)',ERP_PULL_SERVICE:'Service tickets list path (default /service)',ERP_PULL_EVERY:'Automatic pull'};
 $('erpPullBox').innerHTML=`<details class="fold" open><summary>Pull all projects & enquiries from ERP</summary><p class="small">Fill this once the ERP team gives a <b>read (GET) URL</b>. The app then pulls all projects, enquiries and service tickets every hour (same field names as in the API spec below). The key ERP uses to send data to us is different – that one is shown further down.</p>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:4px 12px">${d.fields.filter(f=>f.key!=='ERP_PULL_EVERY').map(f=>`<div><label>${lab[f.key]}${f.key==='ERP_PULL_KEY'&&f.set?' <span class="tag">saved</span>':''}</label><input data-ek="${f.key}" ${f.key==='ERP_PULL_KEY'?'type="password" placeholder="'+(f.set?'•••••• (leave empty to keep)':'')+'"':''} value="${String(f.value).replace(/"/g,'&quot;')}"></div>`).join('')}</div>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:4px 12px"><div><label>Automatic pull (India time, counted from midnight)</label><select data-ek="ERP_PULL_EVERY">${[[1,'Every hour'],[3,'Every 3 hours'],[6,'Every 6 hours – 12 am, 6 am, 12 pm, 6 pm'],[12,'Every 12 hours – 12 am, 12 pm'],[24,'Once a day – 12 am']].map(([v,t])=>`<option value="${v}" ${+d.every===v?'selected':''}>${t}</option>`).join('')}</select></div>
 <div><label>Next automatic pull</label><div class="small" style="padding:9px 0">${d.next?new Date(d.next).toLocaleString('en-IN',{weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'– (enter the ERP URL first)'}</div></div></div>
 <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="b" style="width:auto" onclick="erpSave()">Save</button><button class="b g" style="width:auto" onclick="erpRun(this)">Pull now</button></div><pre id="erpOut" style="margin-top:10px">${d.last?'Last pull: '+d.last:'Not pulled yet.'}</pre></details>`;}
async function erpSave(){const o={};document.querySelectorAll('[data-ek]').forEach(i=>{if(i.value)o[i.dataset.ek]=i.value;});await api('/api/erp-pull/settings',{method:'POST',body:JSON.stringify(o)});erpPullBox();}
async function erpRun(b){b.disabled=true;b.textContent='Pulling…';try{const r=await api('/api/erp-pull/run',{method:'POST'});$('erpOut').textContent=JSON.stringify(r,null,2);}finally{b.disabled=false;b.textContent='Pull now';}}
async function docs(){erpPullBox();const t=await (await fetch('/docs/raw')).text();let k='';
 if(ME.role==='admin'){try{const x=await api('/api/admin/keys');k=`<div style="background:#fff8e1;border:1px solid #ffb300;border-radius:6px;padding:10px;margin:10px 0"><b>Admin only – keep private</b><br>Cron command (Hostinger cron, every 15 min):<br><code style="word-break:break-all">${x.cron_command}</code><br><br>ERP API key: <code style="word-break:break-all">${x.erp_api_key}</code><br>ERP base URL: <code>${x.erp_base_url}</code></div>`;}catch(e){}}
 $('docBody').innerHTML=k+marked.parse(t);}

// ---------- CSV export of the current RMS view ----------
function rCsv(){const cols=[['customer','Customer'],['phone','Phone'],['area','Area'],['pincode','Pincode'],['project_ext_id','Project'],['brand','Brand'],['serial','Inverter SN'],['logger_serial','Logger SN'],['kw','kW'],['last_power_kw','Now kW'],['today_kwh','Today kWh'],['online','Online'],['alerts','Open alerts'],['no_alerts','Out of warranty'],['last_fetch','Last update']];
 const esc=v=>{v=v==null?'':String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
 const csv='﻿'+cols.map(c=>c[1]).join(',')+'\n'+RVIEW.map(x=>cols.map(([k])=>esc(k==='online'?(x.online===1?'Online':x.online===0?'Offline':''):k==='no_alerts'?(x.no_alerts?'Yes':''):x[k])).join(',')).join('\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`inverters-${new Date().toISOString().slice(0,10)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}
// ---------- Inverter detail panel ----------
let DPREV='rmsPage';
function closeDev(){if($('devPage').style.display!=='block')return;flow3dStop();$('devPage').style.display='none';const b=document.querySelector(`header button[data-p="${DPREV}"]`)||document.querySelector('header button[data-p="rmsPage"]');show(b);}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDev();});
async function dev(id,prev){const r=await api('/api/rms/devices/'+id+'/history');if(r.error)return alert(r.error);const d=r.device,[st,label]=rState(d);
 if($('devPage').style.display!=='block'){DPREV=prev||document.querySelector('header button.on')?.dataset.p||'rmsPage';['mapPage','genPage','rmsPage','alertPage','importPage','usersPage','docsPage'].forEach(p=>$(p).style.display='none');$('devPage').style.display='block';$('devPage').scrollTop=0;}
 try{history.replaceState(null,'','#device/'+id);}catch(e){}
 $('dTitle').innerHTML=`<b>${d.customer||d.serial}</b><div class="sub">${[d.area,d.pincode,d.brand==='SOLARMAN'?'DEYE':d.brand,'SN '+d.serial].filter(Boolean).join(' · ')}</div>`;
 const days=r.days,kwh=days.map(x=>+x.kwh||0),avg=kwh.length?kwh.reduce((a,b)=>a+b,0)/kwh.length:0,best=Math.max(0,...kwh),month=kwh.reduce((a,b)=>a+b,0);
 // 30-day bar chart (bars = kWh, dots = nearby systems' median for the same size)
 const W=500,H=170,pad=28,n=Math.max(days.length,1),bw=(W-pad-6)/n,mx=Math.max(1,...kwh,...days.map(x=>(+x.peer_median||0)*(+d.kw||0)))*1.1;
 const vc={OK:'#38f0c8',DIRTY:'#ffad3b',LOW:'#ff5d6c',CLOUDY:'#7f9aa3'};
 const bars=days.map((x,i)=>{const h=(+x.kwh||0)/mx*(H-pad-8),X=pad+i*bw+1;return `<rect x="${X.toFixed(1)}" y="${(H-pad-h).toFixed(1)}" width="${Math.max(2,bw-3).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${vc[x.verdict]||'#3ec7ff'}" opacity=".85"><title>${x.day}: ${(+x.kwh||0).toFixed(1)} kWh${x.verdict?' · '+x.verdict:''}</title></rect>`;}).join('');
 const peers=days.map((x,i)=>x.peer_median&&d.kw?`<circle cx="${(pad+i*bw+bw/2).toFixed(1)}" cy="${(H-pad-(x.peer_median*d.kw)/mx*(H-pad-8)).toFixed(1)}" r="2.6" style="fill:var(--ink)"><title>Nearby median: ${(x.peer_median*d.kw).toFixed(1)} kWh</title></circle>`:'').join('');
 const ax=[0,.5,1].map(f=>`<text x="2" y="${(H-pad-f*(H-pad-8)+4).toFixed(1)}" font-size="9" fill="#7f9aa3" font-family="JetBrains Mono,monospace">${Math.round(mx*f)}</text><line x1="${pad}" x2="${W}" y1="${(H-pad-f*(H-pad-8)).toFixed(1)}" y2="${(H-pad-f*(H-pad-8)).toFixed(1)}" stroke="rgba(56,240,200,.08)"/>`).join('');
 const lbl=days.length?`<text x="${pad}" y="${H-8}" font-size="9" fill="#7f9aa3" font-family="JetBrains Mono,monospace">${days[0].day.slice(5)}</text><text x="${W-4}" y="${H-8}" text-anchor="end" font-size="9" fill="#7f9aa3" font-family="JetBrains Mono,monospace">${days[days.length-1].day.slice(5)}</text>`:'';
 const t0=days[days.length-1]||{},tk=+d.today_kwh||0,pct=best?Math.min(100,Math.round(tk/best*100)):0,life=+d.total_kwh||0;
 const flags=(r.flags||[]).length?r.flags.map(f=>`<div class="flag ${f.lvl}">${esc(f.t)}</div>`).join(''):'<div class="small" style="color:var(--neon)">✓ Nothing suspicious in the latest data</div>';
 $('dBody').innerHTML=`<div class="dgrid"><aside class="dleft">
  <div class="dpills"><span class="pill p-${st}">${label}</span>${d.no_alerts?'<span class="tag">Out of warranty</span>':''}${d.project_ext_id?`<span class="tag">${d.project_ext_id}</span>`:'<span class="tag warn">Not linked</span>'}
   ${d.phone?`<a class="mini" style="text-decoration:none" href="tel:${d.phone}">📞 ${d.phone}</a><a class="mini" style="text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/91${String(d.phone).slice(-10)}">WhatsApp</a>`:''}</div>
  <div class="sc hero"><div class="schd">System output</div><div class="big">${f2(tk,2)}<small>kWh today</small></div>
   <div class="bar"><i style="width:${pct}%"></i></div><div class="barl"><span>${pct}% of best day</span><span>best ${best?best.toFixed(1):'–'} kWh</span></div>
   <div class="two"><div><b>${f2(d.last_power_kw,2)}</b><span>kW now</span></div><div><b>${t0.peak_kw!=null?f2(t0.peak_kw,2):'–'}</b><span>kW peak${t0.peak_at?' · '+t0.peak_at:''}</span></div></div></div>
  <div class="sc"><div class="schd">Last 30 days</div><div class="three"><div><b>${month?Math.round(month):'–'}</b><span>kWh total</span></div><div><b>${avg?avg.toFixed(1):'–'}</b><span>kWh / day</span></div><div><b>${avg&&d.kw?(avg/d.kw).toFixed(2):'–'}</b><span>kWh per kW</span></div></div></div>
  <div class="sc"><div class="schd">Today</div><div class="rows">
   ${t0.first_power_at?`<div><span>Running</span><b>${t0.first_power_at} → ${t0.last_power_at||'now'}</b></div>`:''}
   ${t0.temp_max!=null?`<div><span>Max inverter temp</span><b>${f2(t0.temp_max)} °C</b></div>`:''}
   ${t0.grid_v_min!=null?`<div><span>Grid voltage</span><b>${f2(t0.grid_v_min)}–${f2(t0.grid_v_max)} V</b></div>`:''}
   <div><span>Last reading</span><b>${d.last_fetch?new Date(d.last_fetch).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}):'–'}</b></div></div></div>
  <div class="sc"><div class="schd">${(r.flags||[]).length?'Please check':'Checks'}</div>${flags}</div>
 </aside><main class="dmain"><div class="dscene">${devFlow(d)}</div>
  <div class="dstrip"><div><i>☀</i><span>Lifetime generation</span><b>${life>=1000?f2(life/1000,2)+' <small>MWh</small>':f2(life,1)+' <small>kWh</small>'}</b></div>
   <div><i>⚡</i><span>System size</span><b>${f2(d.kw,2)} <small>kWp</small></b></div>
   <div><i>🏆</i><span>Best day (30 d)</span><b>${best?best.toFixed(1):'–'} <small>kWh</small></b></div>
   <div><i>🌱</i><span>CO₂ avoided ≈</span><b>${life?f2(life*0.82/1000,2):'–'} <small>t</small></b></div></div></main></div>
 <div class="dcard"><div class="dcardh">Generation</div><div id="dCharts"></div></div>
 <div class="dcard">${devValues(d)}</div>
 <div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0"><button class="mini" onclick="rOne(${d.id},this)">↻ Refresh now</button><a class="mini" style="text-decoration:none" href="/api/rms/devices/${d.id}/samples.csv?days=7">⬇ 5-min data (7 days)</a><a class="mini" style="text-decoration:none" href="/api/rms/devices/${d.id}/samples.csv?days=90">⬇ 90 days</a><button class="mini" onclick="rTest(${d.id})">Test now (raw reply)</button>${['admin','manager'].includes(ME.role)?`<button class="mini" onclick="rEdit(${d.id},'${d.project_ext_id||''}')">Link to project</button><button class="mini" onclick="warranty('${d.serial}',${!d.no_alerts}).then(()=>dev(${d.id}))">${d.no_alerts?'Alerts on':'Warranty off'}</button>`:''}</div>
 ${(r.months||[]).length?`<h4>Monthly & yearly generation</h4><div style="display:grid;grid-template-columns:2fr 1fr;gap:10px"><table class="pp">${r.months.map(m=>`<tr><td>${m.month}</td><td><b>${f2(m.kwh,0)} kWh</b></td><td class="sub">${m.days} days</td></tr>`).join('')}</table><table class="pp">${(r.years||[]).map(y=>`<tr><td>${y.year}</td><td><b>${f2(y.kwh/1000,2)} MWh</b></td></tr>`).join('')}</table></div>`:''}
 ${(()=>{const sec=[['Live data (latest)',d.raw_live],['Plant list row',d.raw_plant],['Plant detail',d.raw_detail]].map(([t,v])=>{let o=null;try{o=v?JSON.parse(v):null;}catch(_){}if(!o||typeof o!=='object')return'';const k=Object.keys(o);
  return `<details class="pmore"><summary>${t} – ${k.length} fields</summary><table class="pp">${k.map(n=>`<tr><td>${esc(n)}</td><td>${esc(typeof o[n]==='object'?JSON.stringify(o[n]):o[n])}</td></tr>`).join('')}</table></details>`;}).join('');
  return sec?`<h4>All data from the inverter cloud</h4>${sec}`:'';})()}
 <h4>Alert history</h4>${r.alerts.length?r.alerts.map(a=>`<div class="tgrp"><b style="color:${ATYPE[a.type]||'var(--ink)'}">${ANAME[a.type]||a.type}</b> <span class="pill ${a.status==='OPEN'?'p-bad':'p-ok'}">${a.status}</span><div class="sub">${a.message||''}</div><div class="sub">${new Date(a.opened_at).toLocaleString('en-IN')}${a.resolved_at?' → '+new Date(a.resolved_at).toLocaleString('en-IN')+' ('+(a.resolved_by||'')+')':''}${a.engineer?' · Engineer: '+a.engineer:''}</div></div>`).join(''):'<p class="small">No alerts so far 🎉</p>'}`;
 devCharts(d);flowInit(d);}
// ---------- Data check (what arrived from ERP / Excel) ----------
async function dataStatus(){const d=await api('/api/data-status');if(d.error){$('dataStatus').innerHTML='';return;}
 const card=(t,x)=>`<div class="gauge"><div><div class="gv">${x.n}</div><div class="gl">${t}</div><div class="sub" style="color:${x.n-x.located?'var(--amber)':'var(--ok)'}">${x.located||0} on map${x.n-x.located?` · ${x.n-x.located} no location`:''}</div></div></div>`;
 const tbl=(rows,a,b)=>rows.length?'<table style="margin-top:6px">'+rows.map(r=>`<tr><td>${r[a]??'<i>(empty)</i>'}</td><td class="n">${r[b]}</td></tr>`).join('')+'</table>':'<p class="small">–</p>';
 const push=Object.entries(d.erp_last_push||{}).map(([t,v])=>`<div class="trow"><div class="nm"><b>${t}</b><div class="sub">last push ${new Date(v.at).toLocaleString('en-IN')} · ${v.saved}/${v.received} saved${v.failed?` · <span style="color:var(--red)">${v.failed} failed</span>`:''} · total received so far ${v.total_received}</div></div></div>`).join('')||'<p class="small" style="color:var(--amber)">ERP has not pushed any data yet.</p>';
 $('dataStatus').innerHTML=`<div class="core">${card('Projects',d.projects)}${card('Enquiries',d.enquiries)}${card('Service tickets',d.service)}<div class="gauge"><div><div class="gv">${d.survey_enquiries}</div><div class="gl">Survey requests in enquiries</div></div></div><div class="gauge"><div><div class="gv">${d.purged_total||0}</div><div class="gl">Cancelled / deleted – removed</div><div class="sub">removed from this database so far</div></div></div></div>
 <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="b" style="width:auto" onclick="fixLoc(this)">Fill missing locations from pincode</button><button class="b g" style="width:auto" onclick="dataStatus()">↻ Refresh</button></div>
 <h4>From ERP</h4><div class="tgrp">${push}${d.erp_pull?`<div class="sub">Last pull: ${d.erp_pull}</div>`:''}</div>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px">
  <div><h4>Project stages</h4>${tbl(d.project_stages.map(r=>({...r,stage:NAMES[r.stage]||r.stage})),'stage','n')}</div>
  <div><h4>ERP stage names not recognised (shown as "Other")</h4>${tbl(d.unrecognised_stages,'stage_label','n')}</div>
  <div><h4>Enquiry status values</h4>${tbl(d.enquiry_statuses,'status','n')}</div>
  <div><h4>Pincodes with no location</h4>${tbl(d.no_location_pincodes,'pincode','n')}<p class="small">Add these in Excel import → type "pincodes" (pincode, lat, lng, area) if they stay here.</p></div></div>`;}
async function fixLoc(b){b.disabled=true;b.textContent='Working…';const r=await api('/api/data-status/fix-locations',{method:'POST'});b.disabled=false;alert(`${r.located} records got a location.`);dataStatus();}

// ---------- Map: work layers (pending / assigned-ongoing / done) – any combination at once ----------
const LG=[['Site survey','c',[['SURVEY_PENDING','Pending – not assigned','#ff9100','f'],['SURVEY_ASSIGNED','Assigned to engineer','#ffd740','r'],['SURVEY_DONE','Done (30 days)','#b2ff59','h']]],
 ['Dispatch','s',[['DISPATCH_PENDING','Pending','#ff1744','f'],['DISPATCHED','Dispatched','#ff80ab','h']]],
 ['Installation','t',[['INSTALL_PENDING','Pending','#d500f9','f'],['INSTALL_ONGOING','Ongoing','#2979ff','r'],['INSTALL_DONE','Done (30 days)','#00e5ff','h']]],
 ['Other stages','c',[['DESIGN','Design','#7e57c2','f'],['AGREEMENT','Agreement','#8d6e63','f'],['NETMETER','Net metering','#00bfa5','f'],['DOCS','Documents','#c0ca33','f'],['COMPLETED','Completed','#43a047','h'],['ENQUIRY','Enquiries','#9e9e9e','f'],['SERVICE','Service','#00b0ff','d'],['OTHER','Other / unknown','#a1887f','f']]]];
const LYR={};LG.forEach(([g,sh,l])=>l.forEach(([k,t,c,st])=>LYR[k]={g,t,c,sh:k==='SERVICE'?'d':sh,st}));
let MB='SET',MSET=(()=>{try{return JSON.parse(localStorage.getItem('ef_layers'))||['SURVEY_PENDING','SURVEY_ASSIGNED']}catch(e){return['SURVEY_PENDING','SURVEY_ASSIGNED']}})().filter(k=>LYR[k]),MITEMS=[],MSEL=new Set(),MCOUNTS={};
function mChipsRender(){$('mChips').innerHTML=LG.map(([g,sh,l])=>`<div class="mgrp${g==='Other stages'?' two':''}"><div class="mgt">${g}</div>${l.filter(([k])=>k!=='OTHER'||(MCOUNTS.OTHER?.n||0)>0).map(([k,t,c])=>{const x=MCOUNTS[k]||{n:'…'},d=x.delta,on=MB!=='ADV'&&MSET.includes(k);
 return `<button class="mchip ${on?'on':''}" style="--c:${c}" onclick="mToggleLayer('${k}')"><span><i class="mk mk-${LYR[k].sh} st-${LYR[k].st}" style="--c:${c}"></i>${t}${d?`<small class="${(k.includes('PENDING')||k==='DISPATCH_PENDING')?(d>0?'up':'dn'):(d>0?'dn':'up')}">${d>0?'▲ +'+d:'▼ '+d} since ${MCOUNTS._since?MCOUNTS._since.slice(5):''}</small>`:''}</span><b>${x.n}</b></button>`;}).join('')}</div>`).join('')+
 `<div style="display:flex;gap:6px;margin-top:6px"><button class="mini" onclick="mPreset(['SURVEY_PENDING','INSTALL_ONGOING'])">Survey near installations</button><button class="mini" onclick="mPreset(['SURVEY_PENDING','SURVEY_ASSIGNED'])">Survey planning</button><button class="mini" onclick="mPreset([])">Clear</button></div>`;}
function mToggleLayer(k){if(MB==='ADV')MSET=[];MB='SET';MSET=MSET.includes(k)?MSET.filter(x=>x!==k):[...MSET,k];mSave();mBucket();}
function mPreset(l){MB='SET';MSET=l;mSave();mBucket();}
function mSave(){try{localStorage.setItem('ef_layers',JSON.stringify(MSET));}catch(e){}}
function advApply(){MB='ADV';mChipsRender();$('mItems').innerHTML='';$('mActions').innerHTML='';$('mHead').innerHTML='Showing advanced filter result.';load();}
async function mBucket(_,keep){if(MB==='ADV')MB='SET';const [items,counts]=await Promise.all([MSET.length?api('/api/map/bucket?c='+MSET.join(',')):Promise.resolve([]),api('/api/map/counts')]);
 MITEMS=items;MCOUNTS=counts;mFilters();const keys=new Set(items.map(x=>x.ref));[...MSEL].forEach(r=>{if(!keys.has(r))MSEL.delete(r);});mChipsRender();mDraw(keep);}
const mColor=x=>(LYR[x.layer]||{}).c||'#9e9e9e';
function mIcon(x,sel){const L2=LYR[x.layer]||{sh:'c',st:'f',c:'#999'};return L.divIcon({className:'mkw',iconSize:[22,22],iconAnchor:[11,11],html:`<i class="mk mk-${L2.sh} st-${L2.st} ${sel?'sel':''}" style="--c:${L2.c}"></i>`});}
function mView(){const qq=($('mFind').value||'').toLowerCase().trim(),fc=$('mCoord').value,fs=$('mSales').value;
 return MITEMS.filter(x=>(!fc||x.coordinator===fc)&&(!fs||x.sales_person===fs)&&(!qq||`${x.name||''} ${x.ref} ${x.area||''} ${x.pincode||''} ${x.engineer||''} ${x.phone||''} ${x.coordinator||''} ${x.sales_person||''}`.toLowerCase().includes(qq)));}
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function mPeople(x){const r=[['Project coordinator',x.coordinator],['Sales person',x.sales_person],[x.kind==='Enquiry'?'Assigned to':'Engineer',x.engineer]].filter(([,v])=>v);
 return r.length?`<table class="pp">${r.map(([k,v])=>`<tr><td>${k}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>`:'';}
function mExtra(x){let e={};try{e=JSON.parse(x.extra||'{}');}catch(_){}const k=Object.keys(e);if(!k.length)return'';
 return `<details class="pmore"><summary>More details (${k.length})</summary><table class="pp">${k.slice(0,25).map(n=>`<tr><td>${esc(n.replace(/_/g,' '))}</td><td>${esc(e[n])}</td></tr>`).join('')}</table></details>`;}
function mFilters(){for(const [id,f,lab] of [['mCoord','coordinator','All coordinators'],['mSales','sales_person','All sales persons']]){const el=$(id),cur=el.value,vals=[...new Set(MITEMS.map(x=>x[f]).filter(Boolean))].sort();
 el.innerHTML=`<option value="">${lab}${vals.length?' ('+vals.length+')':''}</option>`+vals.map(v=>`<option ${v===cur?'selected':''}>${esc(v)}</option>`).join('');el.style.display=vals.length?'':'none';}}
function mDraw(keepView){projLayer.clearLayers();enqLayer.clearLayers();const l=mView(),on=l.filter(x=>x.lat!=null);
 on.forEach(x=>{const c=mColor(x),Ly=LYR[x.layer]||{};
  x._m=L.marker([x.lat,x.lng],{icon:mIcon(x,MSEL.has(x.ref)),zIndexOffset:Ly.st==='h'?0:500}).bindPopup(()=>`<b>${x.name||''}</b> <span class="sub">(${x.kind} ${x.ref})</span><br><b style="color:${c}">${Ly.g}: ${Ly.t}</b>${x.stage_label?' – '+x.stage_label:''}<br>${x.days!=null?`${Ly.st==='h'?'Done':'Waiting'} <b>${x.days}</b> days (${fmt(String(x.since).slice(0,10))})<br>`:''}${mPeople(x)}${x.capacity_kw?x.capacity_kw+' kW<br>':''}${x.issue?x.issue+'<br>':''}${[x.address,x.area,x.pincode].filter(Boolean).join(', ')}<br>${x.phone?`<a href="tel:${x.phone}">📞 ${x.phone}</a> · `:''}<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}">Directions</a>${mExtra(x)}<br><a href="#" onclick="mToggle('${x.ref}');return false">${MSEL.has(x.ref)?'✓ Selected (tap to remove)':'+ Select'}</a>`).addTo(enqLayer);});
 if(on.length&&!keepView)map.fitBounds(L.latLngBounds(on.map(x=>[x.lat,x.lng])).pad(.12));
 $('mHead').innerHTML=MSET.length?`Showing <b>${l.length}</b> · on map ${on.length}${l.length-on.length?` · <span style="color:var(--amber)">${l.length-on.length} without location</span>`:''}`:'Tap one or more buttons above to show them on the map.';
 const nSel=[...MSEL].length;
 $('mActions').innerHTML=MSET.length?`<button class="mini" onclick="mSelAll(true)">Select all</button><button class="mini" onclick="mSelAll(false)">None</button><button class="mini" onclick="mWa()">WhatsApp list</button>`:'';
 $('mItems').innerHTML=l.length?l.slice(0,500).map(x=>{const Ly=LYR[x.layer]||{};return `<div class="mitem" onclick="mFocus('${x.ref}','${x.layer}')"><input type="checkbox" ${MSEL.has(x.ref)?'checked':''} onclick="event.stopPropagation();mToggle('${x.ref}')"><i class="mk mk-${Ly.sh} st-${Ly.st}" style="--c:${Ly.c};margin-top:3px"></i><div class="nm"><b>${x.name||x.ref}</b>${x.kind==='Enquiry'&&x.layer!=='ENQUIRY'?' <span class="tag">enquiry</span>':''}<div class="sub"><span style="color:${Ly.c}">${Ly.g==='Other stages'?Ly.t:Ly.g+' · '+Ly.t}</span> · ${[x.area,x.pincode].filter(Boolean).join(' ')}${x.engineer?' · '+x.engineer:''}${x.coordinator?' · PC: '+esc(x.coordinator):''}${x.sales_person?' · Sales: '+esc(x.sales_person):''}${x.lat==null?' · <span style="color:var(--amber)">no location</span>':''}</div></div><span class="dy ${Ly.st!=='h'&&x.days>14?'old':Ly.st!=='h'&&x.days>7?'mid':''}">${x.days!=null?x.days+' d':''}</span></div>`;}).join(''):(MSET.length?'<p class="small" style="margin-top:10px">Nothing here 🎉</p>':'');}
function mToggle(r){MSEL.has(r)?MSEL.delete(r):MSEL.add(r);map.closePopup();mDraw(true);}
function mSelAll(v){mView().forEach(x=>v?MSEL.add(x.ref):MSEL.delete(x.ref));mDraw(true);}
function mFocus(r,ly){const x=MITEMS.find(y=>y.ref===r&&y.layer===ly);if(!x)return;if(x.lat==null)return alert('This record has no location yet (pincode not found).');map.setView([x.lat,x.lng],Math.max(map.getZoom(),14));setTimeout(()=>x._m&&x._m.openPopup(),250);}
function mWa(){const l=mView();const sel=l.filter(x=>MSEL.has(x.ref)),use=sel.length?sel:l;
 let m=`*Field list – ${use.length}* (${new Date().toLocaleDateString('en-IN',{day:'2-digit',month:'short'})})`,last='';
 use.slice(0,80).forEach((x,i)=>{const Ly=LYR[x.layer]||{},h=Ly.g==='Other stages'?Ly.t:Ly.g+' – '+Ly.t;if(h!==last){m+=`\n\n*${h}*`;last=h;}m+=`\n${i+1}. ${x.name||x.ref} – ${[x.area,x.pincode].filter(Boolean).join(' ')}${x.phone?' – '+x.phone:''}${x.engineer?' – '+x.engineer:''}${x.days!=null?' – '+x.days+' d':''}`;});
 if(use.length>80)m+=`\n… and ${use.length-80} more`;window.open('https://wa.me/?text='+encodeURIComponent(m),'_blank','noopener');}

// ---------- One table: per inverter company – how many, mapped to ERP, data coming ----------
const BNAME={GROWATT:'Growatt',PVBLINK:'PVblink',SOLARMAN:'Deye (Solarman)',SUNGROW:'Sungrow'};
function rBrandTable(){const fresh=x=>x.last_fetch&&Date.now()-new Date(x.last_fetch)<60*60e3&&!(x.last_error&&!/^ALARM/.test(x.last_error));
 const brands=[...new Set([...RBRANDS.map(b=>b.brand),...RDATA.map(x=>x.brand)])];const conf=Object.fromEntries(RBRANDS.map(b=>[b.brand,b.configured]));
 const rows=brands.map(b=>{const l=RDATA.filter(x=>x.brand===b),last=l.map(x=>x.last_fetch).filter(Boolean).sort().pop();
  const errs={};l.forEach(x=>{if(x.last_error&&!/^ALARM/.test(x.last_error))errs[x.last_error]=(errs[x.last_error]||0)+1;});const top=Object.entries(errs).sort((a,c)=>c[1]-a[1])[0];
  return{b,n:l.length,mapped:l.filter(x=>x.project_ext_id).length,coming:l.filter(fresh).length,online:l.filter(x=>x.online===1).length,err:l.filter(x=>x.last_error&&!/^ALARM/.test(x.last_error)).length,last,conf:conf[b],imp:(RBRANDS.find(x=>x.brand===b)||{}).can_import,issue:top?`${top[1]}× ${top[0]}`:''};});
 const T=k=>rows.reduce((a,r)=>a+r[k],0),pc=(a,n)=>n?` <span class="sub">(${Math.round(a/n*100)}%)</span>`:'';
 $('rBrands').innerHTML=`<table class="bt"><tr><th>Company</th><th>API</th><th class="n">Total inverters</th><th class="n">Mapped to ERP project</th><th class="n">Not mapped</th><th class="n">Data coming (last 1 h)</th><th class="n">No data</th><th class="n">Online now</th><th>Last data</th><th></th></tr>`+
  rows.map(r=>`<tr class="${RB===r.b?'on':''}" onclick="rOpenBrand('${r.b}')" style="cursor:pointer" title="Open ${BNAME[r.b]||r.b}"><td><b>${BNAME[r.b]||r.b}</b>${RB===r.b?' <span class="tag">filter on</span>':''}</td>
   <td>${r.conf?'<span class="pill p-ok">connected</span>':'<span class="pill p-wait">key not set</span>'}</td><td class="n"><b>${r.n}</b></td>
   <td class="n" style="color:var(--ok)">${r.mapped}${pc(r.mapped,r.n)}</td><td class="n" style="color:${r.n-r.mapped?'var(--amber)':''}">${r.n-r.mapped}</td>
   <td class="n" style="color:var(--ok)">${r.coming}${pc(r.coming,r.n)}</td><td class="n" style="color:${r.n-r.coming?'var(--red)':''}">${r.n-r.coming}</td>
   <td class="n">${r.online}</td><td class="sub">${r.last?ago(r.last):'never'}</td>
   <td onclick="event.stopPropagation()">${r.conf&&r.imp&&['admin','manager'].includes(ME.role)?`<button class="mini" onclick="discover('${r.b}',this)">Import all plants now</button>`:''}${r.conf&&ME.role==='admin'?`<button class="mini" onclick="connTest('${r.b}')">Test</button>`:''}</td></tr>
   ${r.issue?`<tr><td colspan="10" class="sub" style="color:var(--red);white-space:normal;padding-top:0">⚠ ${BNAME[r.b]||r.b} – no data reason: ${esc(r.issue.slice(0,220))}</td></tr>`:''}`).join('')+
  `<tr style="font-weight:600"><td>All companies</td><td></td><td class="n">${T('n')}</td><td class="n">${T('mapped')}${pc(T('mapped'),T('n'))}</td><td class="n">${T('n')-T('mapped')}</td><td class="n">${T('coming')}${pc(T('coming'),T('n'))}</td><td class="n">${T('n')-T('coming')}</td><td class="n">${T('online')}</td><td></td><td></td></tr></table>
  <p class="small" style="margin:6px 0 0">Click a company to open its page (all its inverters, checks and data). "Data coming" = data received in the last hour without an API error. Night time: inverters sleep, so "Online now" drops – that is normal.</p>`;}

// ---------- Company page (click a company in the table) ----------
function rOpenBrand(b){RB=b;RF='';$('rHideNo').checked=true;$('rSort').value='genhi';try{history.replaceState(null,'','#rmsPage/'+b);}catch(e){}rDraw();$('rmsPage').scrollTop=0;}
function rBack(){RB='';RF='';$('rHideNo').checked=false;$('rSort').value='status';try{history.replaceState(null,'','#rmsPage');}catch(e){}rDraw();}
function rCompanyMode(){const on=!!RB;$('rOverview').style.display=on?'none':'';$('rAdmin').style.display=on?'none':'';
 if(!on){$('rCompanyHead').innerHTML='';return;}const l=RDATA.filter(x=>x.brand===RB),b=(RBRANDS.find(x=>x.brand===RB)||{}),sus=l.filter(x=>(x.flags||[]).length).length;
 $('rCompanyHead').innerHTML=`<div class="chead"><button class="mini" onclick="rBack()">← All companies</button><h3>${BNAME[RB]||RB}</h3>${b.configured?'<span class="pill p-ok">connected</span>':'<span class="pill p-wait">key not set</span>'}
  <span class="small">${l.length} inverters · ${l.filter(x=>x.project_ext_id).length} mapped to ERP · ${sus} suspicious</span>
  <span style="margin-left:auto">${b.configured&&b.can_import&&['admin','manager'].includes(ME.role)?`<button class="mini" onclick="discover('${RB}',this)">Import all plants now</button>`:''}${b.configured&&ME.role==='admin'?`<button class="mini" onclick="connTest('${RB}')">Test</button>`:''}<button class="mini" onclick="rRefresh()">↻ Refresh all</button></span></div>`;}

// ---------- Energy flow picture: roof solar -> DB / busbar -> grid; home load unknown without CT ----------
function devFlow2D(d){const p=+d.last_power_kw||0,on=p>0;let raw={};try{raw=JSON.parse(d.raw_live||'{}');}catch(e){}const exp=parseFloat(raw.actualExportPower),meter=isFinite(exp)&&exp>0;
 const ico={pv:'<path d="M4 9h16l-2 7H6z M9 9l-1 7 M15 9l1 7 M5 12.5h14 M12 16v4 M8 20h8" />',inv:'<rect x="4" y="5" width="16" height="13" rx="2"/><path d="M8 13c1.2-2 2.8-2 4 0s2.8 2 4 0"/>',home:'<path d="M4 11l8-6 8 6v8H4z"/><path d="M12 10l-2 4h4l-2 4"/>',grid:'<path d="M12 3l-5 18 M12 3l5 18 M6 8h12 M7.5 13h9 M4 8l2 0 M18 8h2"/>'};
 const node=(cls,ic,val,unit,sub)=>`<div class="fn ${cls}"><svg viewBox="0 0 24 24">${ico[ic]}</svg>${val!=null?`<b>${val}</b><span>${unit}</span>`:''}${sub?`<small>${sub}</small>`:''}</div>`;
 return `<div class="flow2"><div class="f2grid">
  <div class="f2pv">${node('pv'+(on?' on':''),'pv',f2(p,2),'kW','Photovoltaic')}</div>
  <div class="f2load">${node('q','home','--','kW','Load')}</div>
  <div class="f2inv">${node('inv','inv',null,'','Inverter<br>'+rState(d)[1])}</div>
  <div class="f2grd">${node(meter?'gr':'q','grid',meter?f2(exp,2):'--','kW','Grid export')}</div>
  <svg class="f2lines" viewBox="0 0 600 340" preserveAspectRatio="none"><path d="M300 110 V170" class="fl ${on?'on':''}"/><path d="M245 225 H140" class="fl q"/><path d="M355 225 H460" class="fl q ${on?'':'rev'}"/></svg>
 </div></div>`;}
// ---------- Charts: Day (5-min lines with tick boxes) / Month / Year / Total ----------
const SLAB={power_kw:'AC power (kW)',activePower:'AC power (kW)',apparentPower:'Apparent power (kVA)',reactivePower:'Reactive power (kvar)',gridPower:'Grid power (kW)',today_kwh:'Today (kWh)',powerGenerationForTheDay:'Today (kWh)',
 pv1Voltage:'MPPT1 voltage (V)',pv1Amp:'MPPT1 current (A)',pv1Power:'MPPT1 power (kW)',pv2Voltage:'MPPT2 voltage (V)',pv2Amp:'MPPT2 current (A)',pv2Power:'MPPT2 power (kW)',pv3Voltage:'MPPT3 voltage (V)',pv3Amp:'MPPT3 current (A)',pv3Power:'MPPT3 power (kW)',
 vpv1:'MPPT1 voltage (V)',ipv1:'MPPT1 current (A)',ppv1:'MPPT1 power (W)',vpv2:'MPPT2 voltage (V)',ipv2:'MPPT2 current (A)',ppv2:'MPPT2 power (W)',pac:'AC power (W)',
 gridVoltage:'Grid voltage (V)',gridHz:'Grid frequency (Hz)',gridAmp:'Grid current (A)',aphaseGridVoltage:'Grid V phase A',bphaseGridVoltage:'Grid V phase B',cphaseGridVoltage:'Grid V phase C',vacr:'Grid voltage (V)',fac:'Grid frequency (Hz)',iacr:'Grid current (A)',
 inverterTemperature:'Inverter temperature (°C)',heatSinkTemperature:'Heat-sink temperature (°C)',temperature:'Inverter temperature (°C)',iso:'Insulation (MΩ)',gfciRms:'Leakage (mA)',dciValue:'DC injection (mA)',statusPfValue:'Power factor'};
for(let i=1;i<=6;i++){SLAB['st'+i+'Voltage']=`String ${i} voltage (V)`;SLAB['st'+i+'Current']=`String ${i} current (A)`;}
const sGroup=k=>/pv\d|ppv|vpv|ipv|mppt/i.test(k)?'MPPT / PV':/^st\d|string/i.test(k)?'Strings':/grid|vac|fac|iac|phase/i.test(k)?'Grid':/temp|heat/i.test(k)?'Temperature':/power|pac|kw|kwh|generation|production/i.test(k)?'Power & energy':'Other';
const SCOL=['#38f0c8','#ffc34d','#3ec7ff','#ff5d6c','#b388ff','#69f0ae','#ff80ab','#ffab40','#40c4ff','#eeff41'];
let DC={id:0,tab:'day',date:'',sel:null,data:null};
async function devCharts(d){DC={id:d.id,tab:'day',date:new Date(Date.now()+5.5*36e5).toISOString().slice(0,10),month:new Date(Date.now()+5.5*36e5).toISOString().slice(0,7),sel:DC.id===d.id&&DC.sel?DC.sel:['power_kw'],data:null,dev:d};dcDraw();} // a new inverter always opens on its power curve
async function dcDraw(){const el=$('dCharts');if(!el)return;const tabs=[['day','Day'],['month','Month'],['year','Year'],['total','Total']];
 let head=`<div class="dctabs">${tabs.map(([k,t])=>`<button class="mini ${DC.tab===k?'on':''}" onclick="DC.tab='${k}';dcDraw()">${t}</button>`).join('')}
  ${DC.tab==='day'?`<span style="margin-left:auto;display:flex;gap:4px;align-items:center"><button class="mini" title="Previous day" onclick="dcDay(-1)">◀</button><input type="date" value="${DC.date}" min="${dcMin()}" max="${dcToday()}" onchange="DC.date=this.value;DC.data=null;dcDraw()" style="width:auto;margin:0;padding:4px 8px"><button class="mini" title="Next day" onclick="dcDay(1)" ${DC.date>=dcToday()?'disabled':''}>▶</button><button class="mini" onclick="DC.date=dcToday();DC.data=null;dcDraw()">Today</button>${F3DEV&&F3DEV.brand==='GROWATT'?`<button class="mini" title="Fetch this day's 5-minute inverter history (volts, amps, MPPT, temperature) directly from Growatt" onclick="DC.vendor=1;DC.data=null;dcDraw()">⬇ Full day from Growatt</button>`:''}</span>`:DC.tab==='month'?`<input type="month" value="${DC.month}" onchange="DC.month=this.value;dcDraw()" style="width:auto;margin:0 0 0 auto;padding:4px 8px">`:''}</div>`;
 if(DC.tab==='day'){if(!DC.data||DC.data.day!==DC.date){el.innerHTML=head+'<p class="small">Loading…</p>';DC.data=await api(`/api/rms/devices/${DC.id}/series?date=${DC.date}${DC.vendor?'&vendor=1':''}`);DC.vendor=0;}
  if(DC.data.vendor)el.dataset.v=1;
  const D=DC.data,keys=D.keys;if(!D._cum){let e=0,pm=null,pv=null;D.points.forEach(p=>{const m=tMin(p.t);if(typeof p.power_kw==='number'){if(pm!=null&&m-pm<=45)e+=(p.power_kw+pv)/2*(m-pm)/60;pm=m;pv=p.power_kw;}p._kwh=p.today_kwh??+e.toFixed(2);});D._cum=1;}const vmsg=D.vendor?(D.vendor.error?`<p class="small" style="color:var(--red)">${D.vendor.brand} history: ${esc(D.vendor.error)}</p>`:`<p class="small">Hours we did not record were filled from ${D.vendor.brand==='GROWATT'?'Growatt':'PVblink'} (${D.vendor.records} five-minute records${D.vendor.brand==='PVBLINK'?', AC power only':''}).${(D.vendor.notes||[]).length?` <span style="color:var(--amber)">Inverter details not received: ${esc(D.vendor.notes.join('; '))}</span>`:''}</p>`):'';head+=vmsg;
  if(!D.points.length){el.innerHTML=head+'<p class="small">No 5-minute readings for this day (history is kept 90 days and started when this version was installed).</p>';return;}
  const elec=keys.some(k=>sGroup(k.k)!=='Power & energy'&&sGroup(k.k)!=='Other');
  DC.sel=DC.sel.filter(k=>keys.some(x=>x.k===k));if(!DC.sel.length)DC.sel=[keys.find(x=>x.k==='power_kw')?.k||keys[0]?.k].filter(Boolean);
  const groups={};keys.forEach(k=>(groups[sGroup(k.k)]=groups[sGroup(k.k)]||[]).push(k));
  el.innerHTML=head+`<div class="chart" id="dcPlot">${dcLine(D.points,DC.sel)}</div><div id="dcTip" class="sub" style="min-height:18px"></div>
   ${elec?'':'<p class="small" style="color:var(--amber)">Voltage, current, MPPT and temperature appear for the hours the inverter was running – at night / when offline the company sends no live values. See "Latest values" above for the last full reading.</p>'}<div class="dcsel">${['Power & energy','MPPT / PV','Strings','Grid','Temperature','Other'].filter(g=>groups[g]).map(g=>`<div><div class="ar">${g}</div>${groups[g].map(k=>{const i=DC.sel.indexOf(k.k);return `<label><input type="checkbox" ${i>=0?'checked':''} onchange="dcToggle('${k.k}')"><span style="color:${i>=0?SCOL[i%SCOL.length]:'inherit'}">${SLAB[k.k]||k.k}</span> <span class="sub">${f2(k.min,1)}–${f2(k.max,1)}</span></label>`;}).join('')}</div>`).join('')}</div>`;
  dcHover(D);
  return;}
 if(DC.tab==='month'){const r=await api(`/api/rms/devices/${DC.id}/month?m=${DC.month}`);el.innerHTML=head+dcBars(r.days.map(x=>({l:x.day.slice(8),v:+x.kwh||0})),'kWh per day');return;}
 const h=await api(`/api/rms/devices/${DC.id}/history`);
 if(DC.tab==='year'){const y=new Date().getFullYear(),m=(h.months||[]).filter(x=>x.month.startsWith(String(y))).reverse();el.innerHTML=head+dcBars(m.map(x=>({l:x.month.slice(5),v:+x.kwh||0})),`kWh per month (${y})`);return;}
 el.innerHTML=head+dcBars((h.years||[]).slice().reverse().map(x=>({l:String(x.year),v:(+x.kwh||0)/1000})),'MWh per year');}
let dcRz=0;addEventListener('resize',()=>{clearTimeout(dcRz);dcRz=setTimeout(()=>{if($('devPage')?.style.display==='block'&&DC.data&&$('dcPlot'))dcDraw();},250);});
function dcToggle(k){const i=DC.sel.indexOf(k);if(i>=0)DC.sel.splice(i,1);else DC.sel.push(k);dcDraw();}
// each selected line is scaled to its own range (different units), the tooltip shows real values
const tMin=t=>{const [h,m]=String(t).split(':').map(Number);return h*60+m;};
const sUnit=k=>{const l=SLAB[k]||'';const m=l.match(/\(([^)]+)\)\s*$/);if(m)return m[1];return /volt|vpv|vac|^v[a-z]*\d/i.test(k)?'V':/amp|curr|ipv|iac/i.test(k)?'A':/temp/i.test(k)?'°C':/hz|^fac/i.test(k)?'Hz':/kwh|energy|today|total|^e/i.test(k)?'kWh':/power|ppv|pac/i.test(k)?'W':'';};
// Day chart on a real time axis (gaps stay gaps); series with the same unit share one scale, one axis per unit (like the vendor portals)
const niceMax=v=>{if(!(v>0))return 1;const e=Math.pow(10,Math.floor(Math.log10(v))),f=v/e;return (f<=1?1:f<=1.2?1.2:f<=1.5?1.5:f<=2?2:f<=2.5?2.5:f<=3?3:f<=4?4:f<=5?5:f<=6?6:f<=8?8:10)*e;};
const fmtAx=v=>Math.abs(v)>=1000?(v/1000).toFixed(1).replace(/\.0$/,'')+'k':Math.abs(v)>=10?String(Math.round(v)):String(+v.toFixed(2));
const chartW=()=>Math.max(320,Math.round(($('dCharts')?.clientWidth||700)-22));
// Day chart drawn at real pixel size (thin lines, small labels), real time axis, one scale per unit (kW, V, A, °C …)
// keep only the generation window: first reading with power > 0 to the last one, plus 30 min each side (night readings are not useful)
function dcTrim(P){const on=P.filter(p=>(p.power_kw||0)>0.005).map(p=>tMin(p.t));if(!on.length)return P;const a=Math.min(...on)-30,b=Math.max(...on)+30;return P.filter(p=>{const m=tMin(p.t);return m>=a&&m<=b;});}
function dcLine(P,sel){const W=chartW(),H=W<600?220:280,units=[...new Set(sel.map(sUnit))],nl=Math.ceil(units.length/2),nr=Math.floor(units.length/2);
 const x0=14+nl*38,x1=W-14-nr*38,y0=22,h=H-y0-30;P=dcTrim(P);const ts=P.map(p=>tMin(p.t));const lo=Math.floor(Math.min(...ts)/30)*30,hi=Math.max(lo+60,Math.ceil(Math.max(...ts)/30)*30),X=m=>x0+(m-lo)/((hi-lo)||1)*(x1-x0);
 const sc={};units.forEach(u=>{const v=[];sel.filter(k=>sUnit(k)===u).forEach(k=>P.forEach(p=>typeof p[k]==='number'&&v.push(p[k])));const mn=Math.min(0,...v);sc[u]={mn,mx:niceMax(Math.max(...v)-mn)+mn};});
 const Y=(u,x)=>y0+h-(x-sc[u].mn)/((sc[u].mx-sc[u].mn)||1)*h;
 const defs=`<defs>${sel.slice(0,1).map(()=>`<linearGradient id="dcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SCOL[0]}" stop-opacity=".28"/><stop offset="1" stop-color="${SCOL[0]}" stop-opacity="0"/></linearGradient>`).join('')}</defs>`;
 const lines=sel.map((k,j)=>{const u=sUnit(k);let d='',prev=null,segs=[],cur=[];P.forEach((p,i)=>{if(typeof p[k]!=='number')return;const m=ts[i],gap=prev==null||m-prev>45;if(gap&&cur.length){segs.push(cur);cur=[];}cur.push([X(m),Y(u,p[k])]);prev=m;});if(cur.length)segs.push(cur);if(!segs.length)return'';
  d=segs.map(sg=>'M'+sg.map(q=>q[0].toFixed(1)+','+q[1].toFixed(1)).join(' L')).join(' ');
  const area=j===0?segs.filter(sg=>sg.length>1).map(sg=>`M${sg[0][0].toFixed(1)},${y0+h} L`+sg.map(q=>q[0].toFixed(1)+','+q[1].toFixed(1)).join(' L')+` L${sg[sg.length-1][0].toFixed(1)},${y0+h} Z`).join(' '):'';
  return (area?`<path d="${area}" fill="url(#dcg)"/>`:'')+`<path data-k="${k}" d="${d}" fill="none" stroke="${SCOL[j%SCOL.length]}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`;}).join('');
 const step=(x1-x0)/((hi-lo)/60)<34?180:120,ticks=[];for(let m=Math.ceil(lo/step)*step;m<=hi;m+=step)ticks.push(`<line x1="${X(m).toFixed(1)}" x2="${X(m).toFixed(1)}" y1="${y0}" y2="${y0+h}" class="dcg2"/><text x="${X(m).toFixed(1)}" y="${y0+h+18}" text-anchor="middle" class="dcax">${String(m/60|0).padStart(2,'0')}:00</text>`);
 const grid=[0,.25,.5,.75,1].map(f=>`<line x1="${x0}" x2="${x1}" y1="${(y0+h-f*h).toFixed(1)}" y2="${(y0+h-f*h).toFixed(1)}" class="${f?'dcg1':'dcg0'}"/>`).join('');
 const axes=units.slice(0,4).map((u,ix)=>{const left=ix%2===0,col=SCOL[sel.findIndex(k=>sUnit(k)===u)%SCOL.length],xx=left?x0-8-(ix>>1)*38:x1+8+(ix>>1)*38,an=left?'end':'start';
  return `<text x="${xx}" y="${y0-9}" text-anchor="${an}" class="dcax" style="fill:${col};font-weight:600">${u||''}</text>`+[0,.25,.5,.75,1].map(f=>`<text x="${xx}" y="${(y0+h-f*h+3.5).toFixed(1)}" text-anchor="${an}" class="dcax"${units.length>1?` style="fill:${col}"`:''}>${fmtAx(sc[u].mn+(sc[u].mx-sc[u].mn)*f)}</text>`).join('');}).join('');
 return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="dcsvg" data-w="${W}" data-lo="${lo}" data-hi="${hi}" data-x0="${x0}" data-x1="${x1}">${defs}${grid}${ticks.join('')}${lines}${axes}<line id="dcCur" y1="${y0}" y2="${y0+h}" class="dccur" style="display:none"/><g id="dcDots"></g></svg>`;}
function dcBars(rows,unit){if(!rows.length)return '<p class="small">No data yet.</p>';const W=chartW(),H=W<600?200:250,x0=46,x1=W-12,y0=16,h=H-y0-28,mx=niceMax(Math.max(...rows.map(r=>r.v),0.1)),bw=(x1-x0)/rows.length,every=Math.ceil(rows.length/((x1-x0)/28));
 return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="dcsvg">${[0,.25,.5,.75,1].map(f=>`<line x1="${x0}" x2="${x1}" y1="${(y0+h-f*h).toFixed(1)}" y2="${(y0+h-f*h).toFixed(1)}" class="${f?'dcg1':'dcg0'}"/><text x="${x0-8}" y="${(y0+h-f*h+3.5).toFixed(1)}" text-anchor="end" class="dcax">${fmtAx(mx*f)}</text>`).join('')}
  ${rows.map((r,i)=>{const bh=r.v/mx*h,w=Math.min(28,bw*.62);return `<rect x="${(x0+i*bw+(bw-w)/2).toFixed(1)}" y="${(y0+h-bh).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(0,bh).toFixed(1)}" rx="3" fill="${SCOL[0]}" opacity=".85"><title>${r.l}: ${f2(r.v,2)}</title></rect>${i%every===0?`<text x="${(x0+i*bw+bw/2).toFixed(1)}" y="${y0+h+17}" text-anchor="middle" class="dcax">${r.l}</text>`:''}`;}).join('')}</svg><div class="sub" style="padding:2px 6px 6px">${unit} · total ${f2(rows.reduce((a,r)=>a+r.v,0),1)}</div></div>`;}

// Hover box inside the chart: time, power at that moment, generated until then, and every ticked value
function dcHover(D){const box=$('dcPlot'),svg=box&&box.querySelector('svg');if(!svg)return;const tip=document.createElement('div');tip.className='dctip';box.appendChild(tip);
 const lo=+svg.dataset.lo,hi=+svg.dataset.hi,x0=+svg.dataset.x0,x1=+svg.dataset.x1,W=+svg.dataset.w;D={...D,points:dcTrim(D.points)};const ts=D.points.map(p=>tMin(p.t));
 const move=e=>{const r=svg.getBoundingClientRect(),cx=(e.touches?e.touches[0].clientX:e.clientX),x=(cx-r.left)/r.width*W,m=lo+(x-x0)/(x1-x0)*(hi-lo);let i=0,best=1e9;ts.forEach((t,k)=>{if(!DC.sel.some(q=>typeof D.points[k][q]==='number'))return;const dd=Math.abs(t-m);if(dd<best){best=dd;i=k;}});
  const pt=D.points[i];if(!pt||best>30){tip.style.display='none';return;}const X=x0+(ts[i]-lo)/(hi-lo)*(x1-x0),ln=svg.querySelector('#dcCur');if(ln){ln.setAttribute('x1',X);ln.setAttribute('x2',X);ln.style.display='';}const dg=svg.querySelector('#dcDots');if(dg){dg.innerHTML=DC.sel.map((k,j)=>{const pth=svg.querySelector(`path[data-k="${k}"]`);if(!pth||typeof pt[k]!=='number')return'';const xs=pth.getAttribute('d').match(/-?[\d.]+,-?[\d.]+/g)||[];let by=null,bd=1e9;xs.forEach(q=>{const [a,c]=q.split(',').map(Number);const dd=Math.abs(a-X);if(dd<bd){bd=dd;by=c;}});return by==null?'':`<circle cx="${X}" cy="${by}" r="4" fill="${SCOL[j%SCOL.length]}" stroke="var(--card)" stroke-width="2"/>`;}).join('');}
  tip.innerHTML=`<div class="tt">${pt.t}</div><div><span>Power at this time</span><b>${f2(pt.power_kw,2)} kW</b></div><div><span>Generated until then</span><b>${pt._kwh!=null?f2(pt._kwh,2)+' kWh':'–'}</b></div>`+
   DC.sel.filter(k=>k!=='power_kw'&&k!=='today_kwh').map(k=>`<div><span style="color:${SCOL[DC.sel.indexOf(k)%SCOL.length]}">${SLAB[k]||k}</span><b>${pt[k]??'–'}</b></div>`).join('');
  tip.style.display='block';const bx=box.getBoundingClientRect();let left=cx-bx.left+14;if(left+tip.offsetWidth>bx.width)left=cx-bx.left-tip.offsetWidth-14;tip.style.left=Math.max(4,left)+'px';tip.style.top='10px';};
 svg.addEventListener('mousemove',move);svg.addEventListener('touchmove',move,{passive:true});svg.addEventListener('mouseleave',()=>{tip.style.display='none';const dg=svg.querySelector('#dcDots');if(dg)dg.innerHTML='';const ln=svg.querySelector('#dcCur');if(ln)ln.style.display='none';});}
// ---------- Energy flow: realistic 3D scene (three.js) with a 2D fallback ----------
const F3MODE=()=>{try{return localStorage.getItem('ef_flow')||'3d';}catch(e){return '3d';}};
function devFlow(d){const m=F3MODE();return `<div class="flowwrap"><div class="flow3d" id="flow3d" style="display:${m==='3d'?'':'none'}"><div class="flowbar"><button class="mini on">3D</button><button class="mini" onclick="flowMode('2d')">2D</button></div><div class="vig"></div><div id="f3labels"></div></div>
 <div id="flow2d" style="display:${m==='3d'?'none':''};position:relative"><div class="flowbar"><button class="mini" onclick="flowMode('3d')">3D</button><button class="mini on">2D</button></div>${devFlow2D(d)}</div></div>`;}
let F3=null,F3DEV=null;
const F3T=()=>{try{return localStorage.getItem('ef_flowt')||'now';}catch(e){return 'now';}};
function flowTime(){try{localStorage.setItem('ef_flowt',F3T()==='day'?'now':'day');}catch(e){}const b=document.querySelector('#flow3d .flowbar .mini');if(b)b.textContent=F3T()==='day'?'🕒 Real time':'☀ Daylight view';if(F3DEV)flow3dStart(F3DEV);}
function flowMode(m){try{localStorage.setItem('ef_flow',m);}catch(e){}if(!F3DEV)return;$('flow3d').style.display=m==='3d'?'':'none';$('flow2d').style.display=m==='3d'?'none':'';if(m==='3d')flow3dStart(F3DEV);else flow3dStop();}
function flowInit(d){F3DEV=d;if(F3MODE()==='3d')flow3dStart(d);}
function flow3dStop(){if(!F3)return;F3.stop=true;cancelAnimationFrame(F3.raf);try{F3.ro&&F3.ro.disconnect();F3.renderer.dispose();F3.renderer.forceContextLoss();F3.renderer.domElement.remove();}catch(e){}F3=null;const l=$('f3labels');if(l)l.innerHTML='';}
async function flow3dStart(d){flow3dStop();const host=$('flow3d');if(!host)return;let T,OC;
 try{T=await import('three');OC=(await import('three/addons/controls/OrbitControls.js')).OrbitControls;}catch(e){console.warn('3D load failed',e);flowMode('2d');return;}
 if(!$('flow3d')||F3DEV!==d)return;
 const W=host.clientWidth||800,H=host.clientHeight||480,power=+d.last_power_kw||0,on=power>0;let raw={};try{raw=JSON.parse(d.raw_live||'{}');}catch(e){}
 const exp=parseFloat(raw.actualExportPower),hasMeter=isFinite(exp)&&exp>0; // only sites with a meter / CT send export
 const t=new Date(Date.now()+5.5*36e5),dayView=true,hr=dayView?12.5:t.getUTCHours()+t.getUTCMinutes()/60,elev=65*Math.sin(Math.PI*(hr-6)/12),night=elev<-2,dusk=!night&&elev<12;
 host.classList.toggle('day',!night);
 const renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setSize(W,H);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=night?0.9:1.05;
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;host.insertBefore(renderer.domElement,host.firstChild);
 const scene=new T.Scene();
 // soft studio background (colour grading by time of day)
 const bg=document.createElement('canvas');bg.width=2;bg.height=256;const bgc=bg.getContext('2d'),gr=bgc.createLinearGradient(0,0,0,256);
 const [c1,c2]=night?['#0c1626','#22324c']:dusk?['#f2d4b8','#fbefe4']:['#cfe0ee','#f6f9fb'];gr.addColorStop(0,c1);gr.addColorStop(1,c2);bgc.fillStyle=gr;bgc.fillRect(0,0,2,256);
 const bgt=new T.CanvasTexture(bg);bgt.colorSpace=T.SRGBColorSpace;scene.background=bgt;scene.fog=new T.Fog(night?0x22324c:dusk?0xfbefe4:0xf2f6f9,30,70);
 const cam=new T.PerspectiveCamera(32,W/H,0.1,500);cam.position.set(13,9.5,17);
 const ctl=new OC(cam,renderer.domElement);ctl.target.set(0,2.2,0);ctl.enableDamping=true;ctl.autoRotate=false;ctl.autoRotateSpeed=0.25;ctl.minDistance=12;ctl.maxDistance=34;ctl.maxPolarAngle=1.38;ctl.enablePan=false;
 scene.add(new T.HemisphereLight(night?0x6f86b0:0xffffff,night?0x1a2230:0xd8d2c6,night?0.9:1.25));
 const sunDir=new T.Vector3(night?-6:8*Math.cos((hr-6)/12*Math.PI)-2,night?14:Math.max(5,16*Math.sin((hr-6)/12*Math.PI)),9);
 const dl=new T.DirectionalLight(night?0xa9c4ff:dusk?0xffc89a:0xfff7ea,night?0.8:2.2);dl.position.copy(sunDir);dl.castShadow=true;dl.shadow.mapSize.set(2048,2048);
 Object.assign(dl.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:1,far:60});dl.shadow.bias=-0.0003;dl.shadow.radius=6;scene.add(dl);
 const M=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:0.85,...o});
 const box=(w,h,dd,m,x,y,z,par=scene)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,dd),m);b.position.set(x,y,z);b.castShadow=b.receiveShadow=true;par.add(b);return b;};
 // ground: light plinth + soft shadow catcher (ambient-occlusion look)
 const g0=new T.Mesh(new T.CircleGeometry(40,64),M(night?0x2a3850:0xf3f1ec,{roughness:1}));g0.rotation.x=-Math.PI/2;g0.receiveShadow=true;scene.add(g0);
 const lawn=new T.Mesh(new T.CircleGeometry(11,64),M(night?0x2f4a33:0xc9dcb5,{roughness:1}));lawn.rotation.x=-Math.PI/2;lawn.position.y=0.005;lawn.receiveShadow=true;scene.add(lawn);
 box(4.2,0.04,3.4,M(0xbdb7ac,{roughness:0.7}),-6.4,0.02,1.2); // carport floor
 // house: 9 x 5.4 footprint, beige walls, gable roof along x
 const HL=9,HD=5.4,WH=3.2,wall=M(0xead7b9,{roughness:0.9});box(HL+0.3,0.3,HD+0.3,M(0xc9c2b4),0,0.15,0);box(HL,WH,HD,wall,0,0.3+WH/2,0);
 const pitch=0.55,half=HD/2+0.45,slope=half/Math.cos(pitch),ridgeY=0.3+WH+Math.tan(pitch)*(HD/2);
 const tri=new T.Shape();tri.moveTo(-HD/2,0);tri.lineTo(HD/2,0);tri.lineTo(0,Math.tan(pitch)*HD/2);tri.lineTo(-HD/2,0);
 [-1,1].forEach(sg=>{const m=new T.Mesh(new T.ExtrudeGeometry(tri,{depth:0.2,bevelEnabled:false}),wall);m.rotation.y=Math.PI/2;m.position.set(sg*HL/2-(sg>0?0.2:0),0.3+WH,0);m.castShadow=m.receiveShadow=true;scene.add(m);});
 // roof: slate grey with ribs
 const roofM=M(0x3f4853,{roughness:0.55,metalness:0.2}),roofs=[];
 [-1,1].forEach(sg=>{const r=new T.Group();r.position.set(0,ridgeY+0.05,0);r.rotation.x=sg*pitch;scene.add(r);
  box(HL+1.2,0.16,slope,roofM,0,0,sg*slope/2,r);for(let k=0;k<26;k++)box(HL+1.2,0.03,0.04,M(0x2f363f),0,0.09,sg*(0.15+k*(slope/26)),r);roofs.push(r);});
 box(HL+1.3,0.22,0.22,M(0x2f363f),0,ridgeY+0.1,0);
 // glass gable end (left) with frames
 const glass=new T.MeshPhysicalMaterial({color:night?0xffcf8a:0xa9c6d8,roughness:0.05,metalness:0.1,transparent:true,opacity:night?0.95:0.6,emissive:night?0xffb35c:0x000000,emissiveIntensity:night?0.9:0,clearcoat:1});
 const frameM=M(0x2b2f35,{roughness:0.4,metalness:0.5});
 box(0.06,2.6,3.6,glass,-HL/2-0.04,1.65,0);[-1.8,-0.6,0.6,1.8].forEach(z=>box(0.1,2.7,0.07,frameM,-HL/2-0.06,1.65,z));box(0.1,0.07,3.7,frameM,-HL/2-0.06,2.98,0);box(0.1,0.07,3.7,frameM,-HL/2-0.06,0.33,0);
 // front windows + door
 [-2.8,2.6].forEach(x=>{box(1.7,1.3,0.06,glass,x,2.1,HD/2+0.03);box(1.82,0.08,0.12,frameM,x,1.42,HD/2+0.06);box(1.82,0.08,0.12,frameM,x,2.78,HD/2+0.06);});
 box(1.1,2.2,0.06,M(0x5b3a26,{roughness:0.5}),-0.4,1.4,HD/2+0.03);
 // carport (left) with a car
 const cpM=M(0xe8e4dc);[[-8.3,2.6],[-8.3,-0.2],[-4.6,2.6]].forEach(([x,z])=>box(0.16,2.9,0.16,cpM,x,1.45,z));box(4.3,0.16,3.4,M(0x3f4853),-6.45,2.95,1.2);
 const car=new T.Group();car.position.set(-6.5,0,1.2);scene.add(car);const paint=new T.MeshPhysicalMaterial({color:0x2b8cff,roughness:0.25,metalness:0.6,clearcoat:1,clearcoatRoughness:0.05});
 box(3.0,0.55,1.45,paint,0,0.55,0,car);box(1.7,0.5,1.3,new T.MeshPhysicalMaterial({color:0x1b2733,roughness:0.1,metalness:0.4,clearcoat:1}),-0.15,1.05,0,car);
 [[1,0.72],[1,-0.72],[-1,0.72],[-1,-0.72]].forEach(([x,z])=>{const w=new T.Mesh(new T.CylinderGeometry(0.3,0.3,0.22,20),M(0x1a1a1a));w.rotation.x=Math.PI/2;w.position.set(x,0.3,z);w.castShadow=true;car.add(w);});
 // solar panels on the front slope (clearcoat glass + aluminium frames)
 const pg=new T.MeshPhysicalMaterial({color:0x14306e,metalness:0.3,roughness:0.15,clearcoat:1,clearcoatRoughness:0.03}),pf=M(0xc9d0d6,{metalness:0.85,roughness:0.3}),cellM=M(0x2a4c8c,{roughness:0.4});
 const nPan=Math.max(3,Math.min(6,Math.round((+d.kw||4)/1.3)));const pw=1.25,pgap=0.08,startX=-((nPan*pw+(nPan-1)*pgap)/2)+pw/2+0.8;
 for(let i=0;i<nPan;i++){const g=new T.Group();g.position.set(startX+i*(pw+pgap),0.12,slope*0.52);roofs[1].add(g);box(pw,0.05,slope*0.72,pf,0,0,0,g);box(pw-0.06,0.055,slope*0.72-0.06,pg,0,0.006,0,g);
  for(let k=1;k<4;k++)box(0.008,0.058,slope*0.72-0.06,cellM,-pw/2+k*pw/4,0.008,0,g);for(let k=1;k<8;k++)box(pw-0.06,0.058,0.008,cellM,0,0.008,-slope*0.36+k*slope*0.72/8,g);}
 // inverter + DB on the front wall, grid pole on the right
 box(0.6,0.75,0.22,M(0xf7f7f7,{roughness:0.35}),1.2,1.75,HD/2+0.12);const led=new T.Mesh(new T.SphereGeometry(0.06,12,12),new T.MeshStandardMaterial({color:on?0x38f0c8:0xff5d6c,emissive:on?0x38f0c8:0xff5d6c,emissiveIntensity:2}));led.position.set(1.2,1.85,HD/2+0.24);scene.add(led);
 box(0.15,0.15,0.04,M(0x222222),1.2,1.6,HD/2+0.24);box(0.5,0.6,0.18,M(0xa9b1b8,{metalness:0.4,roughness:0.4}),2.1,1.5,HD/2+0.1);
 const poleM=M(0xb9bec4,{roughness:0.5});const pole=new T.Mesh(new T.CylinderGeometry(0.1,0.14,7.5,14),poleM);pole.position.set(9.5,3.75,-1.5);pole.castShadow=true;scene.add(pole);box(2.2,0.12,0.12,poleM,9.5,7,-1.5);box(0.12,0.12,1.4,poleM,9.5,6.4,-1.5);
 const tube=(pts,col,r=0.03)=>{const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)),false,'catmullrom',0.05);const m=new T.Mesh(new T.TubeGeometry(c,160,r,8,false),M(col,{roughness:0.5}));m.castShadow=true;scene.add(m);return c;};
 const dc=tube([[startX+0.2,ridgeY-0.9,1.3],[1.0,ridgeY-1.6,2.6],[1.0,0.3+WH+0.05,HD/2+0.16],[1.0,2.3,HD/2+0.16],[1.2,2.13,HD/2+0.16]],0x111111,0.035);
 const acC=tube([[1.2,1.38,HD/2+0.16],[1.2,1.15,HD/2+0.16],[2.1,1.15,HD/2+0.16],[2.1,1.2,HD/2+0.16]],0x111111,0.03);
 const gridC=tube([[2.1,1.8,HD/2+0.16],[2.1,2.4,HD/2+0.16],[4.52,2.4,HD/2+0.16],[4.52,3.3,0],[6.5,5.5,-0.8],[9.5,7.0,-1.5]],0x111111,0.03);
 const homeC=tube([[1.85,1.3,HD/2+0.16],[0.6,1.0,HD/2+0.16],[-1.4,1.0,HD/2+0.16],[-3.6,1.0,HD/2+0.16],[-4.0,1.3,HD/2+0.05]],0x111111,0.025);
 // particles: cyan = solar (measured), amber = not measured (home load, grid)
 const mk=(curve,n,sp,col,rev,size=0.06)=>{const im=new T.InstancedMesh(new T.SphereGeometry(size,10,10),new T.MeshBasicMaterial({color:col}),Math.max(1,n));im.count=n;scene.add(im);return{curve,n,sp,rev,im,off:[...Array(n)].map((_,i)=>i/Math.max(1,n))};};
 const flows=[];if(false){flows.push(mk(dc,Math.round(Math.min(40,8+power*6)),0.08+Math.min(power,8)*0.02,0x14e0c0,false,0.07));flows.push(mk(acC,6,0.25,0x14e0c0,false,0.07));}
 
 const pl=new T.PointLight(0xffd27a,night?3:0,8,1.8);pl.position.set(-2,2,1);scene.add(pl);
 // labels (frosted cards) that follow 3D points
 const L=$('f3labels');
 const lab=[[new T.Vector3(startX+nPan*0.7,ridgeY+0.9,1.4),`Photovoltaic<b>${f2(power,2)} kW</b>`,''],
  [new T.Vector3(1.2,2.5,HD/2+0.3),`Inverter<small>${rState(d)[1]}</small>`,''],
  [new T.Vector3(-2.8,3.0,HD/2+0.4),`Load<b>-- kW</b>`,''],
  [new T.Vector3(9.5,7.9,-1.5),`Grid export<b>${hasMeter?f2(exp,2):'--'} kW</b>`,'']];
 L.innerHTML=lab.map((x,i)=>`<div class="f3l ${x[2]}" id="f3l${i}">${x[1]}</div>`).join('');
 const v=new T.Vector3(),dummy=new T.Object3D();let last=performance.now();
 const loop=now=>{if(!F3||F3.stop)return;const dt=Math.max(0,Math.min(0.05,(now-last)/1000));last=now;ctl.update();
  flows.forEach(f=>{for(let i=0;i<f.n;i++){f.off[i]=((f.off[i]+dt*f.sp)%1+1)%1;dummy.position.copy(f.curve.getPointAt(f.rev?1-f.off[i]:f.off[i]));dummy.scale.setScalar(0.8+0.3*Math.sin(f.off[i]*40+now/180));dummy.updateMatrix();f.im.setMatrixAt(i,dummy.matrix);}f.im.instanceMatrix.needsUpdate=true;});
  renderer.render(scene,cam);const w=host.clientWidth,h=host.clientHeight;
  lab.forEach((x,i)=>{v.copy(x[0]).project(cam);const el=document.getElementById('f3l'+i);if(!el)return;el.style.display=v.z<1?'':'none';const hw=el.offsetWidth/2;el.style.left=Math.max(hw+6,Math.min(w-hw-6,(v.x+1)/2*w))+'px';el.style.top=Math.max(el.offsetHeight+50,Math.min(h-70,(1-v.y)/2*h))+'px';});
  F3.raf=requestAnimationFrame(loop);};
 const ro=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();});ro.observe(host);
 F3={renderer,ro,stop:false,raf:0};F3.raf=requestAnimationFrame(loop);}

const dcToday=()=>new Date(Date.now()+5.5*36e5).toISOString().slice(0,10);
const dcMin=()=>new Date(Date.now()+5.5*36e5-89*864e5).toISOString().slice(0,10);
function dcDay(n){const d=new Date(DC.date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);const s=d.toISOString().slice(0,10);if(s>dcToday()||s<dcMin())return;DC.date=s;DC.data=null;dcDraw();}
// Latest values table from the last full reading (MPPT / strings / grid / temperature …)
function devLatest(d){let o={};try{o=JSON.parse(d.raw_live||'{}');}catch(e){}const L=(o.plant_data||o.inverter_live)?{...(o.plant_data||{}),...(o.inverter_live||{})}:o;
 const ks=Object.keys(L).filter(k=>{const v=parseFloat(String(L[k]).replace('%',''));return isFinite(v)&&(SLAB[k]||/pv\d|vpv|ipv|st\d|grid|temp|iso|gfci|dci/i.test(k));});
 if(!ks.length)return '<p class="small">No live electrical values received yet – they arrive while the inverter is running.</p>';
 const g={};ks.forEach(k=>(g[sGroup(k)]=g[sGroup(k)]||[]).push(k));const at=o.createdOn||o.last_update_time||(d.last_fetch?new Date(d.last_fetch).toLocaleString('en-IN'):'');
 return `<div class="sub" style="margin-bottom:6px">Last full reading: <b>${esc(at)}</b></div><div class="dcsel">${['MPPT / PV','Strings','Grid','Temperature','Power & energy','Other'].filter(x=>g[x]).map(x=>`<div><div class="ar">${x}</div><table class="pp">${g[x].map(k=>`<tr><td>${SLAB[k]||k}</td><td><b>${esc(L[k])}</b></td></tr>`).join('')}</table></div>`).join('')}</div>`;}

// Click a column heading to sort by it; click again to reverse (numbers start biggest-first)
let RCOL={k:'',dir:-1};
function rColSort(k){RCOL=RCOL.k===k?{k,dir:-RCOL.dir}:{k,dir:['customer','project','inv','status'].includes(k)?1:-1};const s=$('rSort');if(![...s.options].some(o=>o.value==='col'))s.add(new Option('By column','col'));s.value='col';rDraw();}
function rColCmp(rank){const v={customer:x=>(x.customer||'').toLowerCase(),project:x=>x.project_ext_id||'',inv:x=>(x.brand||'')+(x.serial||''),kw:x=>+x.kw||0,now:x=>+x.last_power_kw||0,today:x=>+x.today_kwh||0,yield:x=>yieldOf(x)??-1,status:x=>rank(x),upd:x=>x.last_fetch?Date.parse(x.last_fetch):0}[RCOL.k]||(x=>0);
 return (a,b)=>{const A=v(a),B=v(b);return (A<B?-1:A>B?1:0)*RCOL.dir;};}

// Same set of values for every company, then an "Extra from <company>" block that only appears for that company
const VCOMMON=[['AC power now','kW',['activePower','production'],['pac/1000','plant_data.current_power']],['Generation today','kWh',['powerGenerationForTheDay','dailyProduction'],['eacToday','plant_data.today_energy']],
 ['Lifetime generation','kWh',['totalPowerGeneration'],['eacTotal','plant_data.total_energy']],['Power factor','',['statusPfValue'],['pf']],
 ['MPPT1 voltage','V',['pv1Voltage'],['vpv1']],['MPPT1 current','A',['pv1Amp'],['ipv1']],['MPPT1 power','kW',['pv1Power'],['ppv1/1000']],
 ['MPPT2 voltage','V',['pv2Voltage'],['vpv2']],['MPPT2 current','A',['pv2Amp'],['ipv2']],['MPPT2 power','kW',['pv2Power'],['ppv2/1000']],
 ['MPPT3 voltage','V',['pv3Voltage'],['vpv3']],['MPPT3 current','A',['pv3Amp'],['ipv3']],
 ['Grid voltage','V',['gridVoltage','aphaseGridVoltage'],['vacr']],['Grid current','A',['gridAmp','aphaseGridCurrent'],['iacr']],['Grid frequency','Hz',['gridHz','aphaseGridFrequency'],['fac']],
 ['Inverter temperature','°C',['inverterTemperature'],['temperature','temp1']],['Heat-sink temperature','°C',['heatSinkTemperature'],['ipmTemperature','temp2']],
 ['State','',['workingState'],['status']]];
const VEXTRA={PVBLINK:[['Apparent power','kVA','apparentPower'],['Reactive power','kvar','reactivePower'],['Output limit','%','statusPercentageOutputPower'],['Output limit text','','outputPowerLimit'],
  ['Export power now (meter)','kW','actualExportPower'],['Exported today (meter)','kWh','dayOfExportGeneration'],['Bought from grid today (meter)','kWh','dayOfPowerPurchase'],['Exported total (meter)','kWh','totalExportGeneration'],['Bought from grid total (meter)','kWh','totalPurchasedElectricity'],
  ['Peak sun hours today','h','peakHoursToday'],['kWh per kW today','','normalized'],['Insulation','MΩ','iso'],['Leakage (GFCI)','mA','gfciRms'],['DC injection','mA','dciValue'],['Total running time','h','statusTotalGenerationTime'],
  ['String 1 V / A','','st1Voltage|st1Current'],['String 2 V / A','','st2Voltage|st2Current'],['String 3 V / A','','st3Voltage|st3Current'],['String 4 V / A','','st4Voltage|st4Current'],
  ['Rated power','W','ratedPower'],['Alarms','','statusErrorMessage'],['Inverter version','','inverterVersion'],['Logger version','','loggerVersion'],['Reading time','','createdOn']],
 GROWATT:[['MPPT1 energy today','kWh','epv1Today'],['MPPT2 energy today','kWh','epv2Today'],['DC energy total','kWh','epvTotal'],['Total running time','h','timeTotal'],
  ['This month','kWh','plant_data.monthly_energy'],['This year','kWh','plant_data.yearly_energy'],['Plant size','kWp','plant_list_entry.peak_power'],['City','','plant_list_entry.city'],
  ['Fault type','','faultType'],['Warning code','','warnCode'],['Model code','','devices.0.model'],['Inverter type','','devices.0.type'],['Datalogger','','devices.0.datalogger_sn'],
  ['Last update (Growatt)','','plant_data.last_update_time']]};
function devValues(d){let o={};try{o=JSON.parse(d.raw_live||'{}');}catch(e){}const g=d.brand==='GROWATT';const live=g?{...o,...(o.inverter_live||{})}:(o.plant?{...o.plant}:o);
 const get=path=>{let div=1;if(path.includes('/')){[path,div]=[path.split('/')[0],+path.split('/')[1]];}let v=path.split('.').reduce((a,k)=>a==null?a:a[k],live);if(v==null||v===''||typeof v==='object')return null;const n=parseFloat(v);return isFinite(n)&&String(v).trim()===String(n)?+(n/div).toFixed(3):(div===1?v:null);};
 const first=ps=>{for(const p of ps){const v=get(p);if(v!=null)return v;}return null;};
 const com=VCOMMON.map(([l,u,pk,gk])=>[l,u,first(g?gk:pk)]).filter(x=>x[2]!=null);
 const GWT={1:'Inverter',2:'Storage',3:'Other',4:'MAX',5:'SPH',6:'SPA',7:'MIN / MIC (TL-X)',8:'PCS',9:'HPS',10:'PBD'};const ex=(VEXTRA[d.brand]||[]).map(([l,u,k])=>[l,u,k.includes('|')?k.split('|').map(get).filter(v=>v!=null).join(' V / ')+(k.split('|').some(x=>get(x)!=null)?' A':''):get(k)]).filter(x=>x[2]!=null&&x[2]!==''&&x[2]!=='{}').map(x=>g&&x[0]==='Inverter type'&&GWT[x[2]]?[x[0],x[1],GWT[x[2]]]:x);
 const at=live.createdOn||live.time||o.plant_data?.last_update_time||(d.last_fetch?new Date(d.last_fetch).toLocaleString('en-IN'):'');
 const tbl=r=>`<div class="vgrid">${r.map(([l,u,v])=>`<div class="vcell"><span>${esc(l)}</span><b>${esc(v)}${u&&!String(v).includes(u)?` <small>${u}</small>`:''}</b></div>`).join('')}</div>`;
 const name={GROWATT:'Growatt',PVBLINK:'PVblink',SOLARMAN:'Deye (Solarman)',SUNGROW:'Sungrow'}[d.brand]||d.brand;
 return `<h4>Latest values</h4><div class="sub" style="margin-bottom:6px">Last full reading: <b>${esc(at)}</b> · same list for every company</div>
 ${com.length?tbl(com):'<p class="small">No live electrical values received yet – they arrive while the inverter is running.</p>'}
 ${ex.length?`<h4>Extra from ${name}</h4><div class="sub" style="margin-bottom:6px">Only ${name} sends these</div>${tbl(ex)}`:''}`;}
