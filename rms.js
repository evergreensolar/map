// RMS (inverter remote monitoring) connectors.
// Each connector: async fetchDevice(serial, cfg) -> {power_kw, today_kwh, total_kwh, online, raw}
// NOTE: endpoint paths follow each vendor's public OpenAPI docs; verify against the docs/keys you receive.
const crypto=require('crypto');
const num=v=>{const n=parseFloat(v);return isNaN(n)?null:n;};
const tokens={};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let SETTINGS={};const E=k=>SETTINGS[k]||process.env[k]||'';
let SETKEY='';function setSettings(o){SETTINGS=o||{};const k=JSON.stringify(SETTINGS);if(k!==SETKEY){SETKEY=k;for(const t in tokens)delete tokens[t];}} // log in again only when keys change
const connectors={
 GROWATT:{ // Growatt OpenAPI v1 – one dealer/installer token gives ALL plants
  env:['GROWATT_TOKEN','GROWATT_BASE'],
  base(){let b=(E('GROWATT_BASE')||'https://openapi.growatt.com/v1').trim().replace(/\/+$/,'');if(!/\/v1$/.test(b))b+='/v1';return b;},
  lastRaw:null,
  lastCall:0,
  async get(path,retry=1,post=false){let r,txt;const gap=+(E('GROWATT_GAP_MS')||1500),w=this.lastCall+gap-Date.now();if(w>0)await sleep(w);this.lastCall=Date.now(); // Growatt blocks fast callers (error_frequently_access)
   try{const [pp,qs]=path.split('?');r=await fetch(this.base()+(post?pp:path),post?{method:'POST',headers:{token:String(E('GROWATT_TOKEN')).trim(),'Content-Type':'application/x-www-form-urlencoded'},body:qs||'',signal:AbortSignal.timeout(25000)}:{headers:{token:String(E('GROWATT_TOKEN')).trim()},signal:AbortSignal.timeout(25000)});txt=await r.text();}
   catch(e){throw new Error('Growatt: cannot reach '+this.base()+' ('+(e.name==='TimeoutError'?'timeout':e.message)+')');}
   let j;try{j=JSON.parse(txt);}catch(e){const t=(txt.match(/<title>([^<]*)<\/title>/i)||[])[1];const er=new Error('Growatt: HTTP '+r.status+(t?' ('+t.replace(/^HTTP Status \d+\s*[–-]\s*/,'')+')':', not JSON: '+txt.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').slice(0,120)));er.status=r.status;throw er;}
   this.lastRaw=j;const code=j.error_code!=null?+j.error_code:0;
   if(code===10012&&retry>0){await sleep(8000);return this.get(path,retry-1,post);} // error_frequently_access
   if(code===10012){const e=new Error('Growatt: rate limit (error_frequently_access) – will retry next round');e.rate=true;throw e;}
   if(code!==0){const hint={10011:' (token wrong, or account is on another Growatt server – check GROWATT_BASE)',10012:' (too many requests – Growatt rate limit, try again in a few minutes)'}[code]||'';
    throw new Error('Growatt '+code+': '+(j.error_msg||'error')+hint);}
   if(!r.ok)throw new Error('Growatt: HTTP '+r.status);return j.data||{};},
  pid(p){return String(p.plant_id??p.plantId??p.id);},
  list(d,...keys){if(Array.isArray(d))return d;for(const k of keys)if(Array.isArray(d[k]))return d[k];return [];},
  async pages(path,keys){const out=[];for(let page=1;page<200;page++){const d=await this.get(`${path}${path.includes('?')?'&':'?'}page=${page}&perpage=100`);const l=this.list(d,...keys);out.push(...l);
    if(!l.length||l.length<100||(d.count&&out.length>=+d.count))break;await sleep(600);}return out;},
  // Installer/dealer accounts: /plant/list can be empty – then go through end users (/user/c_user_list -> /plant/user_plant_list)
  async plants(){let out=await this.pages('/plant/list',['plants','plant_list','list']);if(out.length)return out;
   let users=[];try{users=await this.pages('/user/c_user_list',['c_user','users','list']);}catch(e){return out;}
   const seen=new Set();for(const u of users){const uid=u.c_user_id??u.user_id??u.id;if(uid==null)continue;
    try{for(const p of await this.pages(`/plant/user_plant_list?user_id=${uid}`,['plants','plant_list','list'])){const k=this.pid(p);if(!seen.has(k)){seen.add(k);out.push(p);}}}catch(e){}
    await sleep(600);}
   return out;},
  async token(){await this.get('/plant/list?page=1&perpage=1');return true;},
  async testInfo(){const l=await this.plants();
   if(!l.length)return 'Token accepted, but Growatt returned 0 plants. Raw reply: '+JSON.stringify(this.lastRaw).slice(0,400);
   const p=l[0];return `Connected – ${l.length} plants found. First: ${p.name||p.plant_name||p.plantName||'?'} (id ${this.pid(p)}). Fields: ${Object.keys(p).join(', ').slice(0,300)}`;},
  async discover(known,maxMs=200000){const t0=Date.now(),l=await this.plants(),out=[];let complete=true;
   for(const p of l){const pid=this.pid(p);const lat=num(p.latitude??p.lat),lng=num(p.longitude??p.lng);
    const rec={plant_id:pid,plant_name:p.name||p.plant_name||p.plantName||null,city:p.city||null,lat:lat||null,lng:lng||null,capacity_kw:num(p.peak_power??p.nominal_power??p.nominalPower),raw_plant:p};
    if(known.has(pid)){out.push(rec);continue;}
    if(Date.now()-t0>maxMs){complete=false;break;}
    const sns=[];try{const d=await this.get(`/device/list?plant_id=${pid}&page=1&perpage=100`);rec.raw_detail={devices:this.list(d,'devices','device_list','list')};this.list(d,'devices','device_list','list').forEach(x=>{const sn=x.device_sn??x.deviceSn??x.sn;if(sn)sns.push({sn,logger:x.datalogger_sn??x.dataloggerSn??null});});}catch(e){}
    rec.serial=sns[0]?.sn||('GW-'+pid);rec.logger_serial=sns[0]?.logger||null;rec.inverters=sns.map(x=>x.sn).join(',').slice(0,300)||null;out.push(rec);await sleep(600);}
   return{list:out,complete};},
  async dayHistory(dev,day){const errs=[],byT={};const put=(x,ts)=>{const m=String(ts||'').match(/(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/);if(!m||m[1]!==day)return;const k=m[2]+':'+m[3];byT[k]={...(byT[k]||{}),...x,time:day+' '+k+':00'};};
   // 1) plant power curve of the day (5-min) – works for every inverter type
   if(dev.plant_id){try{const d=await this.get(`/plant/power?plant_id=${dev.plant_id}&date=${day}`);const l=this.list(d,'powers','datas','list');l.forEach(x=>put({plant_power:num(x.power)},x.time||x.date));if(!l.length)errs.push('plant/power: empty');}catch(e){if(e.rate)throw e;errs.push('plant/power: '+e.message);}}
   // 2) inverter records of the day (volts, amps, MPPT, temperature) – endpoint depends on the inverter type
   let devs=[];try{devs=dev.plant_id?this.list(await this.get(`/device/list?plant_id=${dev.plant_id}&page=1&perpage=100`),'devices','device_list','list'):[];}catch(e){if(e.rate)throw e;errs.push('device/list: '+e.message);}
   const x0=devs.find(v=>(v.device_sn??v.deviceSn??v.sn)===dev.serial)||devs[0]||{device_sn:dev.serial};const sn=x0.device_sn??x0.deviceSn??x0.sn,t=+x0.type;
   const eps=t===7?['/device/tlx/tlx_data?tlx_sn=']:t===4?['/device/max/max_data?max_sn=']:t===1?['/device/inverter/data?device_sn=']:['/device/tlx/tlx_data?tlx_sn=','/device/inverter/data?device_sn='];
   for(const ep of eps){let got=0;try{for(let page=1;page<=6;page++){const u=`${ep}${encodeURIComponent(sn)}&start_date=${day}&end_date=${day}&page=${page}&perpage=100`;let d;try{d=await this.get(u);}catch(e){if(e.status!==405)throw e;d=await this.get(u,1,true);}
      const l=this.list(d,'datas','data','list','tlx_data','inverter_data','max_data');l.forEach(r=>put(r,r.time||r.calendar?.time||r.lastUpdateTimeText||Object.values(r).find(v=>typeof v==='string'&&/\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(v))));got+=l.length;if(l.length<100)break;}
     if(got)break;errs.push(ep.split('?')[0]+': empty');}catch(e){if(e.rate)throw e;errs.push(ep.split('?')[0]+': '+e.message);}}
   const out=Object.values(byT).sort((a,b)=>a.time<b.time?-1:1);out.notes=errs;if(!out.length)throw new Error('Growatt sent no history for '+day+' ('+errs.join('; ').slice(0,300)+')');return out;},
  isLost(x){const v=x.lost;return v===true||v===1||v==='1'||String(v).toLowerCase()==='true';},
  // device-level live data by Growatt device type (1=inverter, 4=MAX, 7=MIN/MIC/TL-X); returns AC power in W or null
  async devPower(x){const sn=x.device_sn??x.deviceSn??x.sn;if(!sn)return null;const t=+x.type;
   const order=t===7?['tlx']:t===4?['max']:t===1?['inv']:['tlx','inv'];
   const ep={tlx:`/device/tlx/tlx_last_data?tlx_sn=`,inv:`/device/inverter/last_new_data?device_sn=`,max:`/device/max/max_last_data?max_sn=`};
   for(const k of order){try{const d=await this.get(ep[k]+encodeURIComponent(sn));const v=num(d.pac??d.ppv??d.pacToGridTotal);if(v!=null)return{w:v,raw:d};}catch(e){}}return null;},
  async fetchDevice(sn,dev){
   if(dev?.plant_id){const d=await this.get(`/plant/data?plant_id=${dev.plant_id}`);let p=num(d.current_power??d.currentPower??d.power);const cap=dev.capacity_kw||null;
    const toKw=w=>w!=null&&(cap?w>cap*1.5:w>100)?w/1000:w; // W -> kW
    p=toKw(p);
    const today=num(d.today_energy??d.todayEnergy??d.eToday),total=num(d.total_energy??d.totalEnergy??d.eTotal);
    // Plant list (1 call for ALL plants, cached 10 min) – same list the Growatt portal shows
    let pl=null;try{if(!this.plCache||Date.now()-this.plCache.t>10*60e3){const m={};(await this.plants()).forEach(x=>m[this.pid(x)]=x);this.plCache={t:Date.now(),m};}pl=this.plCache.m[String(dev.plant_id)]||null;}catch(e){if(e.rate)throw e;}
    if(!p&&pl&&(((Date.now()/36e5)+5.5)%24)>=6.5&&(((Date.now()/36e5)+5.5)%24)<17.5){const v=toKw(num(pl.current_power??pl.currentPower));if(v)p=v;} // plant list is cached – not used after sunset
    // Device list (cached 30 min per plant) – serials, type and the "lost" flag when Growatt sends it
    this.dlCache=this.dlCache||{};let dc=this.dlCache[dev.plant_id];
    if(!dc||Date.now()-dc.t>30*60e3){try{dc={t:Date.now(),l:this.list(await this.get(`/device/list?plant_id=${dev.plant_id}&page=1&perpage=100`),'devices','device_list','list')};this.dlCache[dev.plant_id]=dc;}catch(e){if(e.rate)throw e;dc=dc||{l:[]};}}
    const devs=dc.l,lostKnown=devs.filter(x=>x.lost!=null&&x.lost!==''),allLost=lostKnown.length&&lostKnown.length===devs.length&&devs.every(x=>this.isLost(x));
    const h=((Date.now()/36e5)+5.5)%24,day=h>=9.5&&h<16.5,sunUp=h>=6&&h<18.5,prev=dev.today_kwh!=null?+dev.today_kwh:null;
    let src='plant';
    let devLive=null;if(!allLost&&sunUp&&devs.length){const x=devs.find(x=>!this.isLost(x));if(x){try{const r=await this.devPower(x);if(r){devLive=r.raw;if(!p&&r.w>0){p=toKw(r.w);src='device';}}}catch(e){if(e.rate)throw e;}}} // inverter live data = MPPT V/A, temperature, grid V/Hz
    // Decision (shown in Test): lost=true -> offline; daytime with no power and nothing generated today -> offline; power or rising kWh -> online
    let online,why;
    if(allLost){online=false;why='Growatt says lost (offline)';}
    else if(p>0){online=true;why='power '+p+' kW';}
    else if(day&&(!today||today===0)){online=false;why='daytime, 0 kW and 0 kWh today';}
    else if(day&&today>0&&prev!=null&&today>prev){online=true;why='kWh rising '+prev+' -> '+today;}
    else if(day){online=false;why='daytime, 0 kW and kWh not rising';}
    else{online=null;why='night / early morning';}
    return{power_kw:p,today_kwh:today,total_kwh:total,online,
     raw:{decision:why,power_from:src,plant_data:d,plant_list_entry:pl,devices:devs,inverter_live:devLive}};} // everything Growatt returned
   // No plant id yet (added manually by serial): try the standard inverter endpoint, then MIN/TL-X models
   let d,err;for(const p of [`/device/inverter/last_new_data?device_sn=`,`/device/tlx/tlx_last_data?tlx_sn=`]){try{d=await this.get(p+encodeURIComponent(sn));if(d&&Object.keys(d).length)break;}catch(e){err=e;d=null;}}
   if(!d||!Object.keys(d).length)throw err||new Error('Growatt: no data for '+sn+' – use "Import all Growatt plants now"');
   const pac=num(d.pac??d.ppv);return{power_kw:pac!=null?pac/1000:null,today_kwh:num(d.eToday??d.e_today??d.eacToday),total_kwh:num(d.eTotal??d.e_total??d.eacTotal),online:d.status!=null?String(d.status)!=='0':null,raw:d};}},
 SOLARMAN:{ // Deye via Solarman OpenAPI – appId/appSecret + account login
  env:['SOLARMAN_APP_ID','SOLARMAN_APP_SECRET','SOLARMAN_EMAIL','SOLARMAN_PASSWORD','SOLARMAN_BASE'],
  async token(){const t=tokens.SOLARMAN;if(t&&t.exp>Date.now())return t.v;const base=(E('SOLARMAN_BASE')||'https://globalapi.solarmanpv.com');
   const r=await fetch(`${base}/account/v1.0/token?appId=${E('SOLARMAN_APP_ID')}&language=en`,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({appSecret:E('SOLARMAN_APP_SECRET'),email:E('SOLARMAN_EMAIL'),password:crypto.createHash('sha256').update((E('SOLARMAN_PASSWORD')||'')).digest('hex')})});
   const j=await r.json();if(!j.access_token)throw new Error('Solarman login failed: '+(j.msg||''));tokens.SOLARMAN={v:j.access_token,exp:Date.now()+(+j.expires_in||3600)*900};return j.access_token;},
  async fetchDevice(sn){const base=(E('SOLARMAN_BASE')||'https://globalapi.solarmanpv.com');const tk=await this.token();
   const r=await fetch(`${base}/device/v1.0/currentData?language=en`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'bearer '+tk},body:JSON.stringify({deviceSn:sn})});
   const j=await r.json();if(j.success===false)throw new Error('Solarman: '+j.msg);const m={};(j.dataList||[]).forEach(x=>m[x.key]=x.value);
   const p=num(m.APo_t1??m.PG_Pt1??m.Pac);return{power_kw:p!=null?p/1000:null,today_kwh:num(m.Etdy_ge1??m.Etdy_ge0),total_kwh:num(m.Et_ge0??m.Et_ge1),online:j.deviceState!=null?j.deviceState===1:null,raw:m};}},
 SUNGROW:{ // iSolarCloud OpenAPI – appkey + x-access-key + account login
  env:['SUNGROW_APPKEY','SUNGROW_ACCESS_KEY','SUNGROW_USER','SUNGROW_PASSWORD','SUNGROW_BASE'],
  async call(path,body){const base=(E('SUNGROW_BASE')||'https://gateway.isolarcloud.com.hk');
   const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','x-access-key':E('SUNGROW_ACCESS_KEY'),sys_code:'901'},body:JSON.stringify({appkey:E('SUNGROW_APPKEY'),lang:'_en_US',...body})});
   const j=await r.json();if(j.result_code!=='1')throw new Error('Sungrow: '+(j.result_msg||j.result_code));return j.result_data;},
  async token(){const t=tokens.SUNGROW;if(t&&t.exp>Date.now())return t.v;const d=await this.call('/openapi/login',{user_account:E('SUNGROW_USER'),user_password:E('SUNGROW_PASSWORD')});
   tokens.SUNGROW={v:d.token,exp:Date.now()+6*3600e3};return d.token;},
  async fetchDevice(sn){const tk=await this.token();const d=await this.call('/openapi/getPVInverterRealTimeData',{token:tk,sn_list:[sn],point_id_list:['24','1','2']});
   const x=(d.device_point_list||[])[0]?.device_point||{};
   return{power_kw:num(x.p24)!=null?num(x.p24)/1000:null,today_kwh:num(x.p1)!=null?num(x.p1)/1000:null,total_kwh:num(x.p2)!=null?num(x.p2)/1000:null,online:x.dev_status!=null?String(x.dev_status)==='1':null,raw:x};}},
 PVBLINK:{ // PVblink Open API v1 (cloud.pvblink.com/pvblinkdata-api-details): token -> plant list (all dealer plants) -> detail + live per plant/logger
  env:['PVBLINK_CLIENT_ID','PVBLINK_CLIENT_SECRET','PVBLINK_EMAIL','PVBLINK_PASSWORD','PVBLINK_BASE'],
  base(){return (E('PVBLINK_BASE')||'https://api-cloud.pvblink.com/api/pvblinkdata/v1').trim().replace(/\/+$/,'');},
  _login:null, // one login shared by all parallel requests
  async token(){const t=tokens.PVBLINK;if(t&&t.exp>Date.now())return t.v;if(this._login)return this._login;this._login=this._token().finally(()=>{this._login=null;});return this._login;},
  async _token(){
   const basic=Buffer.from(`${String(E('PVBLINK_CLIENT_ID')).trim()}:${String(E('PVBLINK_CLIENT_SECRET')).trim()}`).toString('base64');
   const r=await fetch(this.base()+'/user/exchange/token',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Basic '+basic},signal:AbortSignal.timeout(25000),
    body:JSON.stringify({email:String(E('PVBLINK_EMAIL')).trim(),password:Buffer.from((E('PVBLINK_PASSWORD')||'')).toString('base64')})});
   if(r.status===429){const e=new Error('PVblink: rate limit on login');e.rate=true;throw e;}
   const txt=await r.text();let j;try{j=JSON.parse(txt);}catch(e){throw new Error('PVblink login: HTTP '+r.status+' '+txt.slice(0,150));}
   const d=j.data||{};if(!d.token){const m=String(j.error?.message||j.error?.debugMessage||j.message||(typeof j.error==='string'?j.error:'')||'').slice(0,200);
    const hint=/user"? is null|user not found/i.test(m)?' → PVblink does not know this EMAIL. Enter the exact login email of the PVblink account that owns this Client ID (no spaces).'
     :/password|credential|invalid|unauthor/i.test(m)||r.status===401?' → check Client ID, Client Secret and password.':'';
    throw new Error(`PVblink login failed (HTTP ${r.status}): ${m||'no message'}${hint}`);}
   tokens.PVBLINK={v:d.token,exp:Date.now()+((+d.expiration||43200)-300)*1000};return d.token;},
  async get(path,retry=1,tries=2){const tk=await this.token();let r;
   try{r=await fetch(this.base()+path,{headers:{Authorization:tk,'Content-Type':'application/json'},signal:AbortSignal.timeout(30000)});} // raw token, no "Bearer" (as in the docs)
   catch(e){if(tries>1){await sleep(3000+Math.random()*3000);return this.get(path,retry,tries-1);} // one more try after a short pause (PVblink is often slow for a moment)
    throw new Error('PVblink: cannot reach server ('+(e.name==='TimeoutError'?'timeout after 2 tries':e.message)+')');}
   if(r.status===401&&retry>0){delete tokens.PVBLINK;return this.get(path,retry-1);}
   if(r.status===429){const e=new Error('PVblink: rate limit (HTTP 429) – will retry next round');e.rate=true;throw e;}
   const txt=await r.text();let j;try{j=JSON.parse(txt);}catch(e){throw new Error('PVblink: HTTP '+r.status+' '+txt.replace(/\s+/g,' ').slice(0,150));}
   if(!r.ok)throw new Error('PVblink: HTTP '+r.status+' '+String(j.error?.message||j.message||(typeof j.error==='string'?j.error:JSON.stringify(j))).slice(0,180));return j.data??j;},
  plants:null,plantsAt:0,
  // ONE call returns every plant of the dealer account
  async listAll(){const d=await this.get('/plant/s/list');const l=Array.isArray(d)?d:(d.list||d.plants||d.records||[]);this.plants=l;this.plantsAt=Date.now();return l;},
  loggers(p){const v=p.loggerNo??p.loggerNumber??p.loggerSerialNumber;return (Array.isArray(v)?v:[v]).filter(x=>x!=null&&x!=='').map(String);},
  async testInfo(){const l=await this.listAll();if(!l.length)return 'Login OK, but PVblink returned 0 plants.';const p=l[0];
   return `Connected – ${l.length} plants found. First: ${p.name||'?'} (${this.loggers(p).join(', ')}). Fields: ${Object.keys(p).join(', ').slice(0,300)}`;},
  async plantId(logger){if(!this.plants||Date.now()-this.plantsAt>6*3600e3)await this.listAll();
   const p=this.plants.find(x=>this.loggers(x).includes(String(logger)));if(!p)throw new Error('PVblink: logger '+logger+' not found in plant list');return p.id??p.plantId;},
  // Daily: every plant + logger; plant detail gives customer phone and address (used to link to ERP projects)
  async discover(known,maxMs=200000){const t0=Date.now(),l=await this.listAll(),out=[];let complete=true,stop=false;
   for(const p of l)for(const lg of this.loggers(p)){const pid=String(p.id??p.plantId);out.push({plant_id:pid,plant_name:p.name||null,capacity_kw:num(p.capacity),logger_serial:lg,serial:null,raw_plant:p,_new:!known.has(pid+'|'+lg)});}
   // plant detail (phone, address) only for new plants – 10 at the same time
   const todo=out.filter(r=>r._new);let i=0;const n=+(E('PVBLINK_DETAIL_CONCURRENCY')||10);
   await Promise.all(Array.from({length:Math.min(n,todo.length)},async()=>{while(!stop&&i<todo.length){const rec=todo[i++];if(Date.now()-t0>maxMs){complete=false;return;}
    try{const d=await this.get(`/plant/s/detail/${rec.plant_id}/${rec.logger_serial}`);rec.raw_detail=d;rec.phone=d.phone||null;rec.address=d.address||null;}catch(e){if(e.rate){stop=true;complete=false;}}}}));
   out.forEach(r=>delete r._new);return{list:out,complete};},
  async dayHistory(dev,day){const logger=dev?.logger_serial||dev?.serial;const pid=dev?.plant_id||await this.plantId(logger);if(!pid||!logger)return[];const [y,m,dd]=day.split('-').map(Number);
   const r=await this.get(`/plant/s/production/detail/${encodeURIComponent(pid)}/${encodeURIComponent(logger)}/day?year=${y}&month=${m}&day=${dd}`);const l=Array.isArray(r)?r:Array.isArray(r?.data)?r.data:(r?.data?.list||r?.list||[]);
   return l.map(x=>({time:new Date(+x.createdOn+5.5*36e5).toISOString().slice(0,19).replace('T',' '),production:x.production})).sort((a,b)=>a.time<b.time?-1:1);}, // 5-min AC power (kW) for any past day
  async fetchDevice(sn,dev,plantRow){const logger=dev?.logger_serial||sn;const pid=dev?.plant_id||await this.plantId(logger);let d;
   try{d=await this.get(`/plant/s/live/${pid}/${logger}`);}
   catch(e){if(e.rate)throw e;const p=plantRow||(this.plants||[]).find(x=>String(x.id)===String(pid));
    // live data exists only while the plant is online -> fall back to the plant list row
    if(p&&p.isOnline===false)return{power_kw:0,today_kwh:num(p.dailyProduction),total_kwh:null,online:false,alarm:null,keepLive:true,raw:{plant:p,live_error:e.message}};throw e;}
   let p=num(d.activePower??d.gridPower);if(p!=null&&p>100)p=p/1000; // W -> kW
   const state=String(d.workingState||'');let err=null;try{const e=typeof d.statusErrorMessage==='string'?JSON.parse(d.statusErrorMessage):d.statusErrorMessage;const v=Object.values(e||{});if(v.length)err=v.join(', ');}catch(_){}
   const row=plantRow||{};
   return{power_kw:p,today_kwh:num(d.powerGenerationForTheDay??d.dailyProduction??row.dailyProduction),total_kwh:num(d.totalPowerGeneration),inverter_sn:d.srNumber||null,
    online:state?/running|alarm|fault/i.test(state)||p>0:(row.isOnline!=null?!!row.isOnline:null),alarm:/alarm|fault/i.test(state)?(state+(err?': '+err:'')):(err||null),temp_c:num(d.inverterTemperature),raw:d};}}
};
function configured(brand){const c=connectors[brand];return !!c&&c.env.filter(e=>!/BASE$/.test(e)).every(e=>E(e));}
module.exports={connectors,configured,setSettings,BRANDS:Object.keys(connectors)};
