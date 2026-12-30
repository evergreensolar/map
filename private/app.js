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
  gLayer=L.markerClusterGroup({disableClusteringAtZoom:14});GMAP.addLayer(gLayer);$('gLeg').innerHTML=GLEG.map(([c,t])=>`<div class="leg"><span class="dot" style="background:${c}"></span>${t}</div>`).join('');}
 setTimeout(()=>GMAP.invalidateSize(),60);GDATA=await api('/api/gen/map');genDraw(true);}
function genDraw(fit){const b=$('gBrand').value,f=$('gFilter').value,qq=$('gQ').value.toLowerCase();
 const l=GDATA.filter(x=>(!b||x.brand===b)&&(!f||(f==='ALERT'?!!x.alerts:f==='OK'?!x.alerts:!x.project_ext_id))&&(!qq||`${x.name||''} ${x.serial} ${x.city||''}`.toLowerCase().includes(qq)));
 gLayer.clearLayers();let kw=0,today=0,live=0,al=0,nl=0;const pts=[];
 l.forEach(x=>{kw+=+x.kw||0;today+=+x.today_kwh||0;live+=+x.last_power_kw||0;if(x.alerts)al++;const [c,t]=gColor(x);
  if(x.lat==null){nl++;return;}pts.push([x.lat,x.lng]);
  L.circleMarker([x.lat,x.lng],{radius:x.alerts?10:7,color:'#222',weight:1,fillColor:c,fillOpacity:.9}).bindPopup(`<b>${x.name||x.serial}</b>${x.project_ext_id?'':' <i style="color:#ef6c00">(not mapped)</i>'}<br>${x.brand==='SOLARMAN'?'DEYE':x.brand} · SN ${x.serial}<br>${x.kw?x.kw+' kW · ':''}Now ${x.last_power_kw??'-'} kW<br>Today ${x.today_kwh??'-'} kWh ${x.kw&&x.today_kwh!=null?'('+(x.today_kwh/x.kw).toFixed(2)+' kWh/kW)':''}<br>Lifetime ${x.total_kwh!=null?Math.round(x.total_kwh)+' kWh':'-'}<br>Status: <b style="color:${c}">${t}</b>${x.alerts?'<br>Open alerts: <b>'+x.alerts+'</b>':''}${x.no_alerts?'<br><i>Out of warranty – no alerts</i>':''}${x.phone?'<br>'+x.phone:''}<br><a href="#" onclick="dev(${x.id});return false">Open details »</a><br><small>${x.city||''} · updated ${x.last_fetch?new Date(x.last_fetch).toLocaleString('en-IN'):'-'}</small>`).addTo(gLayer);});
 $('gTot').innerHTML=`Systems: <b>${l.length}</b> · ${kw.toFixed(0)} kW<br>Live power: <b>${live.toFixed(1)} kW</b><br>Today: <b>${today.toFixed(0)} kWh</b>${kw?` (${(today/kw).toFixed(2)} kWh/kW)`:''}<br>With open alerts: <b style="color:#c62828">${al}</b>${nl?`<br><span style="color:#ef6c00">${nl} systems have no location yet</span>`:''}`;
 $('gList').innerHTML=l.filter(x=>x.alerts).slice(0,80).map(x=>`<div style="padding:4px 0;border-bottom:1px solid #ddd"><span style="color:${gColor(x)[0]}">●</span> ${x.name||x.serial} – ${x.alerts}</div>`).join('')||'No open alerts 🎉';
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
 $('dBody').innerHTML=`<div class="dtop"><div class="dscene">${devFlow(d)}</div><div class="dside"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="pill p-${st}">${label}</span>${d.no_alerts?'<span class="tag">Out of warranty</span>':''}${d.project_ext_id?`<span class="tag">${d.project_ext_id}</span>`:'<span class="tag warn">Not linked</span>'}
  ${d.phone?`<a class="mini" style="text-decoration:none" href="tel:${d.phone}">📞 ${d.phone}</a><a class="mini" style="text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/91${String(d.phone).slice(-10)}">WhatsApp</a>`:''}</div>
 <div class="kv"><div><b>${f2(d.kw,2)}</b><span>System kW</span></div><div><b>${f2(d.last_power_kw,2)}</b><span>Now kW</span></div><div><b>${f2(d.today_kwh)}</b><span>Today kWh</span></div>
  <div><b>${avg?avg.toFixed(1):'–'}</b><span>Avg kWh/day</span></div><div><b>${best?best.toFixed(1):'–'}</b><span>Best day</span></div><div><b>${month?Math.round(month):'–'}</b><span>Last 30 days</span></div></div>
 ${(r.flags||[]).length?`<h4>Suspicious – please check</h4>${r.flags.map(f=>`<div><span class="flag ${f.lvl}">${esc(f.t)}</span></div>`).join('')}`:'<h4>Checks</h4><p class="small">Nothing suspicious in the latest data ✓</p>'}
 ${(()=>{const t=days[days.length-1];return t&&(t.peak_kw||t.first_power_at)?`<p class="small">Today: peak <b>${f2(t.peak_kw,2)} kW</b>${t.peak_at?' at '+t.peak_at:''} · running ${t.first_power_at||'–'} → ${t.last_power_at||'–'}${t.temp_max!=null?' · max temp '+f2(t.temp_max)+' °C':''}${t.grid_v_min!=null?' · grid '+f2(t.grid_v_min)+'–'+f2(t.grid_v_max)+' V':''}</p>`:'';})()}
 </div></div>
 ${devValues(d)}
 <h4>Generation</h4><div id="dCharts"></div>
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
function devFlow2D(d){const p=+d.last_power_kw||0,on=p>0,st=rState(d)[1];let raw={};try{raw=JSON.parse(d.raw_live||'{}');}catch(e){}
 const exp=raw.actualExportPower!=null&&+raw.actualExportPower>0?+raw.actualExportPower:null; // only if the inverter has a CT / meter
 const anim=on?'class="flowline on"':'class="flowline"';
 return `<div class="flow"><svg viewBox="0 0 520 250" width="100%">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(62,199,255,.15)"/><stop offset="1" stop-color="rgba(62,199,255,0)"/></linearGradient></defs>
  <rect x="0" y="0" width="520" height="250" fill="url(#sky)" rx="12"/>
  <circle cx="40" cy="38" r="16" fill="${on?'#ffc34d':'#7f9aa3'}" opacity="${on?1:.4}"/>${on?'<g stroke="#ffc34d" stroke-width="2" opacity=".7"><line x1="40" y1="12" x2="40" y2="4"/><line x1="66" y1="38" x2="74" y2="38"/><line x1="58" y1="20" x2="64" y2="14"/><line x1="58" y1="56" x2="64" y2="62"/></g>':''}
  <!-- house -->
  <polygon points="90,110 170,60 250,110" fill="none" stroke="var(--muted)" stroke-width="2"/>
  <rect x="104" y="110" width="132" height="100" fill="none" stroke="var(--muted)" stroke-width="2"/>
  <rect x="160" y="160" width="24" height="50" fill="none" stroke="var(--muted)" stroke-width="2"/>
  <g transform="translate(118,70) skewY(-31)"><rect width="78" height="26" fill="#1565c0" stroke="#90caf9" stroke-width="1.5" rx="2"/><line x1="26" y1="0" x2="26" y2="26" stroke="#90caf9"/><line x1="52" y1="0" x2="52" y2="26" stroke="#90caf9"/><line x1="0" y1="13" x2="78" y2="13" stroke="#90caf9"/></g>
  <text x="300" y="40" text-anchor="middle" font-size="15" font-weight="700" style="fill:${on?'var(--neon)':'var(--muted)'}">${f2(p,2)} kW</text><text x="300" y="56" text-anchor="middle" font-size="10" style="fill:var(--muted)">solar power now</text>
  <text x="170" y="236" text-anchor="middle" font-size="11" style="fill:var(--muted)">Solar · today ${f2(d.today_kwh)} kWh</text>
  <!-- solar -> DB -->
  <path d="M200 84 L330 84 L330 150" ${anim} fill="none"/>
  <!-- DB box -->
  <rect x="300" y="150" width="60" height="44" rx="6" fill="var(--card)" stroke="var(--neon)" stroke-width="2"/><text x="330" y="170" text-anchor="middle" font-size="10" font-weight="700" style="fill:var(--ink)">DB /</text><text x="330" y="183" text-anchor="middle" font-size="10" font-weight="700" style="fill:var(--ink)">busbar</text>
  <!-- DB -> grid -->
  <path d="M360 172 L430 172" ${exp!=null?anim:'class="flowline unknown"'} fill="none"/>
  <!-- grid tower -->
  <g stroke="var(--muted)" stroke-width="2" fill="none"><path d="M450 205 L470 110 L490 205"/><path d="M458 165 L482 165 M462 140 L478 140 M444 118 L496 118"/></g>
  <text x="470" y="100" text-anchor="middle" font-size="11" font-weight="700" style="fill:var(--ink)">Grid</text>
  <text x="395" y="162" text-anchor="middle" font-size="12" font-weight="700" style="fill:${exp!=null?'var(--neon)':'var(--amber)'}">${exp!=null?f2(exp,2)+' kW':'?'}</text>
  <!-- DB -> home load -->
  <path d="M300 185 L236 185" class="flowline unknown" fill="none"/>
  <text x="268" y="178" text-anchor="middle" font-size="12" font-weight="700" style="fill:var(--amber)">?</text>
  <text x="170" y="140" text-anchor="middle" font-size="10" style="fill:var(--muted)">Home load</text><text x="170" y="153" text-anchor="middle" font-size="13" font-weight="700" style="fill:var(--amber)">? kW</text>
  <text x="470" y="225" text-anchor="middle" font-size="10" style="fill:var(--muted)">to / from grid: ?</text>
  <text x="330" y="214" text-anchor="middle" font-size="10" style="fill:var(--muted)">Inverter: ${st}</text>
 </svg><div class="sub">No CT / energy meter on this system, so the home load and the power going to the grid are not known (<b style="color:var(--amber)">?</b>). Solar power and daily generation are measured by the inverter.</div></div>`;}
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
async function devCharts(d){DC={id:d.id,tab:'day',date:new Date(Date.now()+5.5*36e5).toISOString().slice(0,10),month:new Date(Date.now()+5.5*36e5).toISOString().slice(0,7),sel:DC.sel||['power_kw'],data:null,dev:d};dcDraw();}
async function dcDraw(){const el=$('dCharts');if(!el)return;const tabs=[['day','Day'],['month','Month'],['year','Year'],['total','Total']];
 let head=`<div class="dctabs">${tabs.map(([k,t])=>`<button class="mini ${DC.tab===k?'on':''}" onclick="DC.tab='${k}';dcDraw()">${t}</button>`).join('')}
  ${DC.tab==='day'?`<span style="margin-left:auto;display:flex;gap:4px;align-items:center"><button class="mini" title="Previous day" onclick="dcDay(-1)">◀</button><input type="date" value="${DC.date}" min="${dcMin()}" max="${dcToday()}" onchange="DC.date=this.value;DC.data=null;dcDraw()" style="width:auto;margin:0;padding:4px 8px"><button class="mini" title="Next day" onclick="dcDay(1)" ${DC.date>=dcToday()?'disabled':''}>▶</button><button class="mini" onclick="DC.date=dcToday();DC.data=null;dcDraw()">Today</button>${F3DEV&&F3DEV.brand==='GROWATT'?`<button class="mini" title="Fetch this day's 5-minute inverter history (volts, amps, MPPT, temperature) directly from Growatt" onclick="DC.vendor=1;DC.data=null;dcDraw()">⬇ Full day from Growatt</button>`:''}</span>`:DC.tab==='month'?`<input type="month" value="${DC.month}" onchange="DC.month=this.value;dcDraw()" style="width:auto;margin:0 0 0 auto;padding:4px 8px">`:''}</div>`;
 if(DC.tab==='day'){if(!DC.data||DC.data.day!==DC.date){el.innerHTML=head+'<p class="small">Loading…</p>';DC.data=await api(`/api/rms/devices/${DC.id}/series?date=${DC.date}${DC.vendor?'&vendor=1':''}`);DC.vendor=0;}
  if(DC.data.vendor)el.dataset.v=1;
  const D=DC.data,keys=D.keys;const vmsg=D.vendor?(D.vendor.error?`<p class="small" style="color:var(--red)">Growatt history: ${esc(D.vendor.error)}</p>`:`<p class="small">Showing ${D.vendor.records} records fetched from Growatt for this day.</p>`):'';head+=vmsg;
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
function dcToggle(k){const i=DC.sel.indexOf(k);if(i>=0)DC.sel.splice(i,1);else DC.sel.push(k);dcDraw();}
// each selected line is scaled to its own range (different units), the tooltip shows real values
function dcLine(P,sel){const W=600,H=220,x0=40,w=560,y0=14,h=176,n=Math.max(1,P.length-1),X=i=>x0+i/n*w;let ax0=null;
 const lines=sel.map((k,j)=>{const v=P.map(p=>p[k]).filter(x=>typeof x==='number');if(!v.length)return'';const mn=Math.min(0,...v),mx=Math.max(...v)||1,Y=x=>y0+h-(x-mn)/((mx-mn)||1)*h;
  const d=P.map((p,i)=>typeof p[k]==='number'?`${X(i).toFixed(1)},${Y(p[k]).toFixed(1)}`:null).filter(Boolean).join(' ');
  if(j===0)ax0=[mn,mx];return `<polyline data-k="${k}" points="${d}" fill="none" stroke="${SCOL[j%SCOL.length]}" stroke-width="2" stroke-linejoin="round"/>${j===0?`<polygon points="${x0},${y0+h} ${d} ${X(P.length-1)},${y0+h}" fill="${SCOL[0]}" opacity=".12"/>`:''}`;}).join('');
 const ticks=[0,.25,.5,.75,1].map(f=>{const i=Math.round(f*n);return `<text x="${X(i)}" y="${H-8}" text-anchor="middle" font-size="10" style="fill:var(--muted)">${P[i]?.t||''}</text>`;}).join('');
 return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="cursor:crosshair">${[0,.5,1].map(f=>`<line x1="${x0}" x2="${x0+w}" y1="${y0+h-f*h}" y2="${y0+h-f*h}" stroke="rgba(127,154,163,.18)"/>`).join('')}${lines}${ticks}${ax0?[0,.5,1].map(f=>`<text x="${x0-4}" y="${y0+h-f*h+3}" text-anchor="end" font-size="9" style="fill:${SCOL[0]}">${+(ax0[0]+(ax0[1]-ax0[0])*f).toFixed(ax0[1]<10?1:0)}</text>`).join(''):''}<line id="dcCur" y1="${y0}" y2="${y0+h}" stroke="var(--muted)" stroke-dasharray="3 3" style="display:none"/></svg>`;}
function dcBars(rows,unit){if(!rows.length)return '<p class="small">No data yet.</p>';const W=600,H=220,x0=40,w=556,y0=14,h=176,mx=Math.max(...rows.map(r=>r.v),1)*1.1,bw=w/rows.length;
 return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" width="100%">${[0,.5,1].map(f=>`<line x1="${x0}" x2="${x0+w}" y1="${y0+h-f*h}" y2="${y0+h-f*h}" stroke="rgba(127,154,163,.18)"/><text x="4" y="${y0+h-f*h+4}" font-size="10" style="fill:var(--muted)">${f2(mx*f,0)}</text>`).join('')}
  ${rows.map((r,i)=>{const bh=r.v/mx*h;return `<rect x="${(x0+i*bw+bw*.15).toFixed(1)}" y="${(y0+h-bh).toFixed(1)}" width="${(bw*.7).toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="var(--neon)" opacity=".85"><title>${r.l}: ${f2(r.v,2)}</title></rect>${rows.length<=31?`<text x="${(x0+i*bw+bw/2).toFixed(1)}" y="${H-8}" text-anchor="middle" font-size="9" style="fill:var(--muted)">${r.l}</text>`:''}`;}).join('')}</svg><div class="sub">${unit} · total ${f2(rows.reduce((a,r)=>a+r.v,0),1)}</div></div>`;}

// Hover box inside the chart: time, power at that moment, generated until then, and every ticked value
function dcHover(D){const box=$('dcPlot'),svg=box&&box.querySelector('svg');if(!svg)return;const tip=document.createElement('div');tip.className='dctip';box.appendChild(tip);
 const pick=e=>{const r=svg.getBoundingClientRect(),cx=(e.touches?e.touches[0].clientX:e.clientX),x=(cx-r.left)/r.width*600,n=D.points.length,i=Math.max(0,Math.min(n-1,Math.round((x-40)/560*(n-1))));return{i,r,cx};};
 const move=e=>{const {i,r,cx}=pick(e),pt=D.points[i];if(!pt)return;const X=40+i/Math.max(1,D.points.length-1)*560,ln=svg.querySelector('#dcCur');if(ln){ln.setAttribute('x1',X);ln.setAttribute('x2',X);ln.style.display='';}
  svg.querySelectorAll('.dcdot').forEach(c=>c.remove());DC.sel.forEach((k,j)=>{const y=svg.querySelector(`polyline[data-k="${k}"]`);if(!y)return;const pts=y.getAttribute('points').split(' ');const m=pts.find(p=>Math.abs(+p.split(',')[0]-X)<0.6);if(!m)return;
   const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('class','dcdot');c.setAttribute('cx',m.split(',')[0]);c.setAttribute('cy',m.split(',')[1]);c.setAttribute('r',4);c.setAttribute('fill',SCOL[j%SCOL.length]);c.setAttribute('stroke','#fff');svg.appendChild(c);});
  tip.innerHTML=`<div class="tt">${pt.t}</div><div><span>Power at this time</span><b>${f2(pt.power_kw,2)} kW</b></div><div><span>Generated until then</span><b>${f2(pt.today_kwh,2)} kWh</b></div>`+
   DC.sel.filter(k=>k!=='power_kw'&&k!=='today_kwh').map((k,j)=>`<div><span style="color:${SCOL[(DC.sel.indexOf(k))%SCOL.length]}">${SLAB[k]||k}</span><b>${pt[k]??'–'}</b></div>`).join('');
  tip.style.display='block';const bx=box.getBoundingClientRect();let left=cx-bx.left+14;if(left+tip.offsetWidth>bx.width)left=cx-bx.left-tip.offsetWidth-14;tip.style.left=Math.max(4,left)+'px';tip.style.top='10px';
  $('dcTip').innerHTML='';};
 svg.addEventListener('mousemove',move);svg.addEventListener('touchmove',move,{passive:true});svg.addEventListener('mouseleave',()=>{tip.style.display='none';svg.querySelectorAll('.dcdot').forEach(c=>c.remove());});}
// ---------- Energy flow: realistic 3D scene (three.js) with a 2D fallback ----------
const F3MODE=()=>{try{return localStorage.getItem('ef_flow')||'3d';}catch(e){return '3d';}};
function devFlow(d){const m=F3MODE();return `<div class="flowwrap"><div class="flow3d" id="flow3d" style="display:${m==='3d'?'':'none'}"><div class="flowbar"><button class="mini" title="Show the scene at noon / at the real time" onclick="flowTime()">${F3T()==='day'?'🕒 Real time':'☀ Daylight view'}</button><button class="mini on">3D</button><button class="mini" onclick="flowMode('2d')">2D</button></div><div class="vig"></div><div id="f3labels"></div>
 <div class="f3note"><span style="color:#7ffcf0">●</span> ${+d.last_power_kw>0?'Solar '+f2(d.last_power_kw,2)+' kW (measured by inverter)':'No solar power now – house runs from grid'} &nbsp; <span style="color:#ffc34d">●</span> Not measured – no CT / meter (home load, grid)<br>${+d.last_power_kw>0?'সোলার থেকে যা তৈরি হচ্ছে, আগে বাড়িতে লাগছে, বাকিটা গ্রিডে যাচ্ছে।':'এখন সোলার বন্ধ – বাড়ির লাইট-ফ্যান গ্রিড থেকে চলছে।'} বাড়িতে কত kW চলছে আর গ্রিডে কত যাচ্ছে / আসছে, CT মিটার না থাকায় জানা যাচ্ছে না (?)। · Drag to rotate, scroll to zoom.</div></div>
 <div id="flow2d" style="display:${m==='3d'?'none':''};position:relative"><div class="flowbar"><button class="mini" onclick="flowMode('3d')">3D</button><button class="mini on">2D</button></div>${devFlow2D(d)}</div></div>`;}
let F3=null,F3DEV=null;
const F3T=()=>{try{return localStorage.getItem('ef_flowt')||'now';}catch(e){return 'now';}};
function flowTime(){try{localStorage.setItem('ef_flowt',F3T()==='day'?'now':'day');}catch(e){}const b=document.querySelector('#flow3d .flowbar .mini');if(b)b.textContent=F3T()==='day'?'🕒 Real time':'☀ Daylight view';if(F3DEV)flow3dStart(F3DEV);}
function flowMode(m){try{localStorage.setItem('ef_flow',m);}catch(e){}if(!F3DEV)return;$('flow3d').style.display=m==='3d'?'':'none';$('flow2d').style.display=m==='3d'?'none':'';if(m==='3d')flow3dStart(F3DEV);else flow3dStop();}
function flowInit(d){F3DEV=d;if(F3MODE()==='3d')flow3dStart(d);}
function flow3dStop(){if(!F3)return;F3.stop=true;cancelAnimationFrame(F3.raf);try{F3.ro&&F3.ro.disconnect();F3.renderer.dispose();F3.renderer.forceContextLoss();F3.renderer.domElement.remove();}catch(e){}F3=null;const l=$('f3labels');if(l)l.innerHTML='';}
async function flow3dStart(d){flow3dStop();const host=$('flow3d');if(!host)return;let T,OC,SkyC,EC,RP,UBP,OP;
 try{T=await import('three');OC=(await import('three/addons/controls/OrbitControls.js')).OrbitControls;SkyC=(await import('three/addons/objects/Sky.js')).Sky;
  EC=(await import('three/addons/postprocessing/EffectComposer.js')).EffectComposer;RP=(await import('three/addons/postprocessing/RenderPass.js')).RenderPass;
  UBP=(await import('three/addons/postprocessing/UnrealBloomPass.js')).UnrealBloomPass;OP=(await import('three/addons/postprocessing/OutputPass.js')).OutputPass;}
 catch(e){console.warn('3D load failed',e);flowMode('2d');return;}
 if(!$('flow3d')||F3DEV!==d)return;
 const W=host.clientWidth||800,H=host.clientHeight||480,power=+d.last_power_kw||0,on=power>0;
 // time of day (India) -> sun height, colour grading, night
 const t=new Date(Date.now()+5.5*36e5),dayView=F3T()==='day',hr=dayView?12.5:t.getUTCHours()+t.getUTCMinutes()/60,elev=65*Math.sin(Math.PI*(hr-6)/12),night=elev<-2,dusk=!night&&elev<12;
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));renderer.setSize(W,H);
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=night?0.9:dusk?0.6:0.62;renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 host.insertBefore(renderer.domElement,host.firstChild);
 const scene=new T.Scene();scene.fog=new T.FogExp2(night?0x16233a:dusk?0xd9b48f:0xcfe0ec,night?0.012:0.006); // volumetric-looking haze
 const cam=new T.PerspectiveCamera(38,W/H,0.1,2000);cam.position.set(12,7.5,15);
 const ctl=new OC(cam,renderer.domElement);ctl.target.set(0,1.8,0);ctl.enableDamping=true;ctl.autoRotate=true;ctl.autoRotateSpeed=0.35;ctl.minDistance=8;ctl.maxDistance=28;ctl.maxPolarAngle=1.42;
 // HDRI-like physical sky
 const sky=new SkyC();sky.scale.setScalar(4500);scene.add(sky);const su=sky.material.uniforms;su.turbidity.value=night?2:dusk?8:2.5;su.rayleigh.value=night?0.3:dusk?3:2.2;su.mieCoefficient.value=0.005;su.mieDirectionalG.value=0.82;
 const sun=new T.Vector3().setFromSphericalCoords(1,T.MathUtils.degToRad(90-Math.max(elev,-8)),T.MathUtils.degToRad(200-((hr-6)/12)*140));su.sunPosition.value.copy(sun);
 if(night){const g=new T.BufferGeometry(),n=900,pos=new Float32Array(n*3);for(let i=0;i<n;i++){const v=new T.Vector3().setFromSphericalCoords(900,Math.acos(Math.random()*0.9),Math.random()*Math.PI*2);pos.set([v.x,Math.abs(v.y),v.z],i*3);}g.setAttribute('position',new T.BufferAttribute(pos,3));scene.add(new T.Points(g,new T.PointsMaterial({color:0xffffff,size:1.6,sizeAttenuation:false,fog:false})));}
 // lights: sun (soft shadows ~ ambient occlusion under objects) + sky fill
 scene.add(new T.HemisphereLight(night?0x5b77a8:0xcfe8ff,night?0x1a2230:0x5a6b45,night?1.1:0.75));
 if(night){const pl=new T.PointLight(0xffc27a,6,9,1.6);pl.position.set(0,2.9,3.2);scene.add(pl);const moon=new T.Mesh(new T.SphereGeometry(14,24,24),new T.MeshBasicMaterial({color:0xf2f0e6,fog:false}));moon.position.set(-260,300,-700);scene.add(moon);}
 const dl=new T.DirectionalLight(night?0xa9c4ff:dusk?0xffc18a:0xfff4e0,night?1.1:dusk?1.6:2.6);if(night)dl.position.set(-9,16,6);else dl.position.copy(sun.clone().multiplyScalar(30)).setY(Math.max(6,sun.y*30));dl.castShadow=true;dl.shadow.mapSize.set(2048,2048);dl.shadow.camera.left=-14;dl.shadow.camera.right=14;dl.shadow.camera.top=14;dl.shadow.camera.bottom=-14;dl.shadow.bias=-0.0004;dl.shadow.radius=4;scene.add(dl);
 const M=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:0.85,...o});const box=(w,h,dd,m,x,y,z)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,dd),m);b.position.set(x,y,z);b.castShadow=b.receiveShadow=true;scene.add(b);return b;};
 // ground, lawn, path (roughness differences)
 const ground=new T.Mesh(new T.CircleGeometry(60,64),M(night?0x34482c:0x5d7a3e,{roughness:0.97}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
 const path=new T.Mesh(new T.PlaneGeometry(1.6,9),M(0x9b958a,{roughness:0.6}));path.rotation.x=-Math.PI/2;path.position.set(0,0.01,6.2);path.receiveShadow=true;scene.add(path);
 // house
 box(6.4,0.35,5.2,M(0x8c877d),0,0.17,0);const wall=M(0xeee6d4,{roughness:0.8});box(6,3.2,4.8,wall,0,1.95,0);
 box(1.1,2.1,0.08,M(0x6b3d24,{roughness:0.5}),0,1.4,2.42);
 const winM=new T.MeshStandardMaterial({color:0x9fc4e0,roughness:0.08,metalness:0.6,emissive:night?0xffb35c:0x000000,emissiveIntensity:night?1.2:0});
 [[-1.9,2.2],[1.9,2.2]].forEach(([x,y])=>{box(1.2,1,0.06,winM,x,y,2.42);box(1.36,0.08,0.12,M(0xffffff),x,y-0.56,2.44);});box(0.06,1,1.2,winM,3.02,2.2,0);
 // roof (two slopes, clay red) – panels on the front slope
 const roofM=M(0x8b3a2b,{roughness:0.7}),pitch=0.5,rw=3.05/Math.cos(pitch);
 const r1=box(6.8,0.14,rw,roofM,0,3.55+Math.sin(pitch)*rw/2-0.02,1.32);r1.rotation.x=pitch;const r2=box(6.8,0.14,rw,roofM,0,3.55+Math.sin(pitch)*rw/2-0.02,-1.32);r2.rotation.x=-pitch;
 // solar panels: dark glass with clearcoat shine + aluminium frames
 const glass=new T.MeshPhysicalMaterial({color:0x0b2a66,metalness:0.25,roughness:0.12,clearcoat:1,clearcoatRoughness:0.04,reflectivity:0.6});const frame=M(0xc4ccd4,{metalness:0.9,roughness:0.3});
 const panelGroup=new T.Group();scene.add(panelGroup);
 for(let row=0;row<2;row++)for(let col=0;col<4;col++){const g=new T.Group();const f=new T.Mesh(new T.BoxGeometry(1.32,0.05,0.9),frame);const gl=new T.Mesh(new T.BoxGeometry(1.24,0.06,0.82),glass);gl.position.y=0.006;
  // cell lines
  for(let k=1;k<6;k++){const ln=new T.Mesh(new T.BoxGeometry(0.008,0.062,0.82),M(0x30487a,{roughness:0.4}));ln.position.set(-0.62+k*0.207,0.008,0);g.add(ln);}
  g.add(f,gl);f.castShadow=gl.castShadow=true;g.position.set(-2.1+col*1.4,0,-0.55+row*0.98);panelGroup.add(g);}
 scene.remove(panelGroup);r1.add(panelGroup);panelGroup.position.set(0,0.1,0);
 // inverter + DB box on the side wall
 const inv=box(0.55,0.75,0.2,M(0xf2f2f2,{roughness:0.4}),3.12,1.9,1.2);inv.rotation.y=Math.PI/2;const led=box(0.12,0.06,0.02,new T.MeshStandardMaterial({color:on?0x38f0c8:0xff5d6c,emissive:on?0x38f0c8:0xff5d6c,emissiveIntensity:2}),3.23,2.05,1.2);led.rotation.y=Math.PI/2;
 const db=box(0.5,0.6,0.18,M(0x9aa3ab,{metalness:0.5,roughness:0.4}),3.12,1.6,-0.6);db.rotation.y=Math.PI/2;
 // grid pole and overhead line
 const pole=new T.Mesh(new T.CylinderGeometry(0.09,0.13,7,12),M(0x7a7f85,{roughness:0.6}));pole.position.set(9,3.5,-3);pole.castShadow=true;scene.add(pole);box(1.6,0.1,0.1,M(0x55595e),9,6.6,-3);
 const tube=(pts,col,r=0.035,em=0)=>{const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));const m=new T.Mesh(new T.TubeGeometry(c,120,r,8,false),new T.MeshStandardMaterial({color:col,roughness:0.5,emissive:col,emissiveIntensity:em}));m.castShadow=true;scene.add(m);return c;};
 // DC cable: panels -> down the wall -> inverter -> DB
 const dc=tube([[2.75,4.55,1.1],[3.0,4.1,1.6],[3.15,3.55,1.5],[3.2,2.6,1.2],[3.25,2.27,1.2],[3.25,1.53,1.2],[3.2,1.3,0.6],[3.22,1.6,-0.35]],0x1a1a1a,0.04);
 // grid line (unknown flow without CT) and to-home line
 const gridC=tube([[3.22,1.75,-0.85],[3.5,3.6,-1.2],[6.2,5.4,-2.4],[9,6.55,-3]],0xffb347,0.03,0.25);
 const homeC=tube([[3.22,1.4,-0.6],[3.1,0.9,-0.2],[2.6,0.75,1.6],[1.2,0.75,2.45],[0.7,1.2,2.5]],0xffb347,0.025,0.25);
 // verandah over the door: ceiling fan + bulb, always running (the house uses power – how much is unknown)
 box(2.6,0.1,1.4,M(0xd9d2c2),0,3.0,3.1);[-1.2,1.2].forEach(x=>box(0.1,2.8,0.1,M(0xeeeeee),x,1.55,3.75));
 const fan=new T.Group();fan.position.set(-0.45,2.75,3.1);scene.add(fan);const rod=new T.Mesh(new T.CylinderGeometry(0.02,0.02,0.2,6),M(0x333333));rod.position.y=0.12;fan.add(rod);
 const hub=new T.Mesh(new T.CylinderGeometry(0.09,0.09,0.06,16),M(0x5b4636,{roughness:0.4}));fan.add(hub);for(let k=0;k<3;k++){const bl=new T.Mesh(new T.BoxGeometry(0.62,0.015,0.12),M(0x6d5240,{roughness:0.5}));bl.position.set(Math.cos(k*2.094)*0.34,0,Math.sin(k*2.094)*0.34);bl.rotation.y=-k*2.094;fan.add(bl);}
 const bulb=new T.Mesh(new T.SphereGeometry(0.08,12,12),new T.MeshStandardMaterial({color:0xfff2c0,emissive:0xffd27a,emissiveIntensity:night?2.5:1.2}));bulb.position.set(0.5,2.82,3.1);scene.add(bulb);
 const bl2=new T.PointLight(0xffd27a,night?2.5:1.2,5,1.8);bl2.position.copy(bulb.position);scene.add(bl2);
 // energy particles along the DC cable: count and speed follow the power (particle system)
 const nP=on?Math.round(Math.min(70,8+power*12)):0,pm=new T.MeshBasicMaterial({color:0x7ffcf0}),pg=new T.SphereGeometry(0.055,8,8),parts=new T.InstancedMesh(pg,pm,Math.max(1,nP));parts.count=nP;scene.add(parts);
 // amber particles = flows we cannot measure (no CT): DB -> home always; DB -> grid while solar runs, grid -> DB when it does not
 const mkFlow=(curve,n,sp,rev)=>{const im=new T.InstancedMesh(new T.SphereGeometry(0.045,8,8),new T.MeshBasicMaterial({color:0xffc34d}),n);scene.add(im);return{curve,n,sp,rev,im,off:[...Array(n)].map((_,i)=>i/n)};};
 const flows=[mkFlow(homeC,14,0.12,false),mkFlow(gridC,on?22:16,on?0.09:0.07,!on)];
 const off=[...Array(nP)].map((_,i)=>i/nP),speed=0.05+Math.min(power,8)*0.03,dummy=new T.Object3D();
 // glow on the panels while generating
 if(on){const glow=new T.PointLight(0x38f0c8,Math.min(6,power),6);glow.position.set(0,5.4,2.4);scene.add(glow);}
 // post-processing: bloom (glow), tone-mapped output
 const comp=new EC(renderer);comp.addPass(new RP(scene,cam));const bloom=new UBP(new T.Vector2(W,H),night?0.9:0.35,0.55,night?0.6:0.85);comp.addPass(bloom);comp.addPass(new OP());
 // HTML labels that follow the 3D points
 const L=$('f3labels');const lab=[[new T.Vector3(0,6.4,1.2),`<b>${f2(power,2)} kW</b><small>Solar now · today ${f2(d.today_kwh)} kWh</small><small>সোলার এখন ${f2(power,2)} kW · আজ ${f2(d.today_kwh)} kWh</small>`,''],
  [new T.Vector3(3.3,2.6,1.2),`Inverter<small>${rState(d)[1]}</small>`,''],
  [new T.Vector3(-1.9,1.2,3.4),`<b>? kW</b><small>Home load – lights, fan running</small><small>বাড়িতে কত চলছে জানা নেই (CT নেই)</small>`,'q'],
  [new T.Vector3(8.2,7.6,-3),on?`<b>? kW →</b><small>Extra solar going to grid</small><small>গ্রিডে যাচ্ছে – কত, জানা নেই</small>`:`<b>← ? kW</b><small>House running from grid</small><small>গ্রিড থেকে আসছে – কত, জানা নেই</small>`,'q']];
 L.innerHTML=lab.map((x,i)=>`<div class="f3l ${x[2]}" id="f3l${i}">${x[1]}</div>`).join('');
 const v=new T.Vector3();let last=performance.now();
 const loop=now=>{if(!F3||F3.stop)return;const dt=Math.max(0,Math.min(0.05,(now-last)/1000));last=now;ctl.update();
  for(let i=0;i<nP;i++){off[i]=((off[i]+dt*speed)%1+1)%1;dummy.position.copy(dc.getPointAt(off[i]));const s=0.7+0.5*Math.sin((off[i]*30)+now/200);dummy.scale.setScalar(s);dummy.updateMatrix();parts.setMatrixAt(i,dummy.matrix);}parts.instanceMatrix.needsUpdate=true;fan.rotation.y+=dt*9;
  flows.forEach(f=>{for(let i=0;i<f.n;i++){f.off[i]=((f.off[i]+dt*f.sp)%1+1)%1;dummy.position.copy(f.curve.getPointAt(f.rev?1-f.off[i]:f.off[i]));dummy.scale.setScalar(1);dummy.updateMatrix();f.im.setMatrixAt(i,dummy.matrix);}f.im.instanceMatrix.needsUpdate=true;});
  comp.render();const w=host.clientWidth,h=host.clientHeight;lab.forEach((x,i)=>{v.copy(x[0]).project(cam);const el=document.getElementById('f3l'+i);if(!el)return;el.style.display=v.z<1?'':'none';const hw=el.offsetWidth/2;el.style.left=Math.max(hw+6,Math.min(w-hw-6,(v.x+1)/2*w))+'px';el.style.top=Math.max(el.offsetHeight+50,Math.min(h-70,(1-v.y)/2*h))+'px';});
  F3.raf=requestAnimationFrame(loop);};
 const ro=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h);comp.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();});ro.observe(host);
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
  ['Fault type','','faultType'],['Warning code','','warnCode'],['Inverter model','','devices.0.model'],['Inverter type','','devices.0.type'],['Datalogger','','devices.0.datalogger_sn'],
  ['Last update (Growatt)','','plant_data.last_update_time']]};
function devValues(d){let o={};try{o=JSON.parse(d.raw_live||'{}');}catch(e){}const g=d.brand==='GROWATT';const live=g?{...o,...(o.inverter_live||{})}:(o.plant?{...o.plant}:o);
 const get=path=>{let div=1;if(path.includes('/')){[path,div]=[path.split('/')[0],+path.split('/')[1]];}let v=path.split('.').reduce((a,k)=>a==null?a:a[k],live);if(v==null||v===''||typeof v==='object')return null;const n=parseFloat(v);return isFinite(n)&&String(v).trim()===String(n)?+(n/div).toFixed(3):(div===1?v:null);};
 const first=ps=>{for(const p of ps){const v=get(p);if(v!=null)return v;}return null;};
 const com=VCOMMON.map(([l,u,pk,gk])=>[l,u,first(g?gk:pk)]).filter(x=>x[2]!=null);
 const ex=(VEXTRA[d.brand]||[]).map(([l,u,k])=>[l,u,k.includes('|')?k.split('|').map(get).filter(v=>v!=null).join(' V / ')+(k.split('|').some(x=>get(x)!=null)?' A':''):get(k)]).filter(x=>x[2]!=null&&x[2]!==''&&x[2]!=='{}');
 const at=live.createdOn||live.time||o.plant_data?.last_update_time||(d.last_fetch?new Date(d.last_fetch).toLocaleString('en-IN'):'');
 const tbl=r=>`<div class="vgrid">${r.map(([l,u,v])=>`<div class="vcell"><span>${esc(l)}</span><b>${esc(v)}${u&&!String(v).includes(u)?` <small>${u}</small>`:''}</b></div>`).join('')}</div>`;
 const name={GROWATT:'Growatt',PVBLINK:'PVblink',SOLARMAN:'Deye (Solarman)',SUNGROW:'Sungrow'}[d.brand]||d.brand;
 return `<h4>Latest values</h4><div class="sub" style="margin-bottom:6px">Last full reading: <b>${esc(at)}</b> · same list for every company</div>
 ${com.length?tbl(com):'<p class="small">No live electrical values received yet – they arrive while the inverter is running.</p>'}
 ${ex.length?`<h4>Extra from ${name}</h4><div class="sub" style="margin-bottom:6px">Only ${name} sends these</div>${tbl(ex)}`:''}`;}
