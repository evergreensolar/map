// Evergreen Solar - Field Operations Map (MySQL version, for cPanel Node.js shared hosting)
const fs=require('fs'),path=require('path');
const os=require('os');
const CONFIG_NAME='.evergreen-fieldmap.env';
// Settings file is written to several places OUTSIDE the app folder (Hostinger rebuild replaces the app folder); first one found is read.
const CONFIG_FILES=[...new Set([process.env.FIELDMAP_CONFIG,path.join(os.homedir(),CONFIG_NAME),path.join(__dirname,'..',CONFIG_NAME),path.join(__dirname,'..','..',CONFIG_NAME),path.join(__dirname,'.env')].filter(Boolean).map(f=>path.resolve(f)))];
const CONFIG_FOUND=[];
for(const f of CONFIG_FILES)try{fs.readFileSync(f,'utf8').split(/\r?\n/).forEach(l=>{const m=l.match(/^\s*([\w]+)\s*=\s*(.*?)\s*$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2];});CONFIG_FOUND.push(f);}catch(e){}
console.log('Config files found:',CONFIG_FOUND.join(', ')||'none','| DB from',process.env.DB_NAME?(CONFIG_FOUND.length?'file/env':'env'):'nowhere');
const express=require('express'),session=require('express-session'),MySQLStore=require('express-mysql-session')(session),bcrypt=require('bcryptjs'),mysql=require('mysql2/promise'),multer=require('multer'),XLSX=require('xlsx');
const PORT=process.env.PORT||3000;let ERP_KEY=process.env.ERP_API_KEY||'',CRON_KEY=process.env.CRON_KEY||'';
const DBCFG={host:process.env.DB_HOST||'localhost',port:+(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME};
const pool=mysql.createPool({...DBCFG,connectionLimit:+(process.env.DB_POOL||5),dateStrings:true,charset:'utf8mb4',enableKeepAlive:true,connectTimeout:15000});
// Never let one unexpected error take the whole server down: log it and keep serving
process.on('unhandledRejection',e=>console.error('unhandledRejection',e&&e.message||e));
process.on('uncaughtException',e=>console.error('uncaughtException',e&&e.stack||e));
const q=async(sql,p=[])=>(await pool.query(sql,p))[0];
const one=async(sql,p=[])=>(await q(sql,p))[0]||null;
const now=()=>new Date().toISOString();
const istDay=(o=0)=>new Date(Date.now()+5.5*36e5+o*864e5).toISOString().slice(0,10);
const istHour=()=>new Date(Date.now()+5.5*36e5).getUTCHours();
const SCHEMA=[
`CREATE TABLE IF NOT EXISTS users(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(120),username VARCHAR(60) UNIQUE,password_hash VARCHAR(100),role VARCHAR(20) DEFAULT 'sales',team VARCHAR(60),active TINYINT DEFAULT 1)`,
`CREATE TABLE IF NOT EXISTS pincodes(pincode VARCHAR(10) PRIMARY KEY,lat DOUBLE,lng DOUBLE,area VARCHAR(200),source VARCHAR(20))`,
`CREATE TABLE IF NOT EXISTS enquiries(id INT AUTO_INCREMENT PRIMARY KEY,ext_id VARCHAR(80) UNIQUE,customer VARCHAR(200),phone VARCHAR(30),pincode VARCHAR(10),area VARCHAR(200),source VARCHAR(80),enquiry_date VARCHAR(10),status VARCHAR(40),assigned_to VARCHAR(120),lat DOUBLE,lng DOUBLE,updated_at VARCHAR(30),INDEX(pincode),INDEX(enquiry_date))`,
`CREATE TABLE IF NOT EXISTS projects(id INT AUTO_INCREMENT PRIMARY KEY,ext_id VARCHAR(80) UNIQUE,customer VARCHAR(200),phone VARCHAR(30),address VARCHAR(400),pincode VARCHAR(10),area VARCHAR(200),lat DOUBLE,lng DOUBLE,capacity_kw DOUBLE,stage VARCHAR(40),stage_label VARCHAR(120),stage_date VARCHAR(10),survey_date VARCHAR(10),dispatch_date VARCHAR(10),installation_date VARCHAR(10),completion_date VARCHAR(10),engineer VARCHAR(120),team VARCHAR(60),created_date VARCHAR(10),updated_at VARCHAR(30),INDEX(stage),INDEX(pincode),INDEX(lat,lng))`,
`CREATE TABLE IF NOT EXISTS service(id INT AUTO_INCREMENT PRIMARY KEY,ext_id VARCHAR(80) UNIQUE,type VARCHAR(20),customer VARCHAR(200),phone VARCHAR(30),address VARCHAR(400),pincode VARCHAR(10),area VARCHAR(200),lat DOUBLE,lng DOUBLE,project_ref VARCHAR(80),issue VARCHAR(500),status VARCHAR(30),scheduled_date VARCHAR(10),engineer VARCHAR(120),team VARCHAR(60),created_date VARCHAR(10),updated_at VARCHAR(30),INDEX(status),INDEX(pincode))`,
`CREATE TABLE IF NOT EXISTS settings(k VARCHAR(80) PRIMARY KEY,v TEXT)`,
`CREATE TABLE IF NOT EXISTS rms_devices(id INT AUTO_INCREMENT PRIMARY KEY,project_ext_id VARCHAR(80),brand VARCHAR(20),serial VARCHAR(80) UNIQUE,logger_serial VARCHAR(80),capacity_kw DOUBLE,added_by VARCHAR(60),added_at VARCHAR(30),last_power_kw DOUBLE,today_kwh DOUBLE,total_kwh DOUBLE,online TINYINT,last_fetch VARCHAR(30),last_error VARCHAR(300),fail_count INT DEFAULT 0,INDEX(project_ext_id))`,
`CREATE TABLE IF NOT EXISTS rms_daily(serial VARCHAR(80),day VARCHAR(10),kwh DOUBLE,yld DOUBLE,peer_median DOUBLE,peers INT,expected DOUBLE,ratio DOUBLE,verdict VARCHAR(10),PRIMARY KEY(serial,day),INDEX(day))`,
`CREATE TABLE IF NOT EXISTS alerts(id INT AUTO_INCREMENT PRIMARY KEY,serial VARCHAR(80),project_ext_id VARCHAR(80),type VARCHAR(20),message VARCHAR(600),status VARCHAR(10) DEFAULT 'OPEN',opened_at VARCHAR(30),resolved_at VARCHAR(30),resolved_by VARCHAR(120),engineer VARCHAR(120),last_answer VARCHAR(400),last_answer_by VARCHAR(120),last_answer_at VARCHAR(30),next_ask_at VARCHAR(30),rnd INT DEFAULT 0,INDEX(status),INDEX(serial))`,
`CREATE TABLE IF NOT EXISTS alert_log(id INT AUTO_INCREMENT PRIMARY KEY,alert_id INT,at VARCHAR(30),who VARCHAR(120),question VARCHAR(500),answer VARCHAR(400),note VARCHAR(500),INDEX(alert_id))`,
`CREATE TABLE IF NOT EXISTS web_enquiries(id INT AUTO_INCREMENT PRIMARY KEY,ref VARCHAR(30) UNIQUE,name VARCHAR(120),phone VARCHAR(15),email VARCHAR(120),pincode VARCHAR(10),segment VARCHAR(20),monthly_bill VARCHAR(30),message VARCHAR(600),page VARCHAR(200),ip VARCHAR(60),created_at VARCHAR(30),erp_status VARCHAR(20) DEFAULT 'PENDING',erp_response VARCHAR(300),INDEX(created_at))`,
`CREATE TABLE IF NOT EXISTS kv_state(k VARCHAR(80) PRIMARY KEY,v VARCHAR(200))`,
`CREATE TABLE IF NOT EXISTS routes(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(200),route_date VARCHAR(10),person VARCHAR(120),phone VARCHAR(20),purpose VARCHAR(40),data MEDIUMTEXT,created_by VARCHAR(120),created_at VARCHAR(30),INDEX(route_date))`];
async function initDB(){for(const s of SCHEMA)await q(s);try{await q('ALTER TABLE kv_state MODIFY v VARCHAR(1000)');}catch(e){}setTimeout(()=>seedPincodes().then(purgeGone).catch(()=>{}),2000);
 for(const c of ['plant_id VARCHAR(80)','plant_name VARCHAR(200)','city VARCHAR(120)','site_lat DOUBLE','site_lng DOUBLE','inverters VARCHAR(300)','source VARCHAR(20)','no_alerts TINYINT DEFAULT 0','no_alerts_reason VARCHAR(40)','no_alerts_by VARCHAR(120)','no_alerts_at VARCHAR(30)','offline_since VARCHAR(30)','site_phone VARCHAR(20)','site_address VARCHAR(400)','site_pincode VARCHAR(10)','inverter_sn VARCHAR(80)','raw_plant TEXT','raw_detail TEXT','raw_live MEDIUMTEXT'])try{await q('ALTER TABLE rms_devices ADD COLUMN '+c);}catch(e){}
 for(const c of ['peak_kw DOUBLE','peak_at CHAR(5)','first_power_at CHAR(5)','last_power_at CHAR(5)','temp_max DOUBLE','grid_v_min DOUBLE','grid_v_max DOUBLE'])try{await q('ALTER TABLE rms_daily ADD COLUMN '+c);}catch(e){}
 await q('CREATE TABLE IF NOT EXISTS rms_zdict(id SMALLINT AUTO_INCREMENT PRIMARY KEY,vendor VARCHAR(20),dict MEDIUMBLOB,created_at VARCHAR(30))');
 for(const c of ['raw_z MEDIUMBLOB','dict_id SMALLINT'])try{await q('ALTER TABLE rms_samples ADD COLUMN '+c);}catch(e){}
 await q('CREATE TABLE IF NOT EXISTS rms_monthly(serial VARCHAR(80),month CHAR(7),kwh DOUBLE,days SMALLINT,PRIMARY KEY(serial,month))');
 await q('CREATE TABLE IF NOT EXISTS rms_yearly(serial VARCHAR(80),year SMALLINT,kwh DOUBLE,days SMALLINT,PRIMARY KEY(serial,year))');
 await q('CREATE TABLE IF NOT EXISTS rms_samples(id BIGINT AUTO_INCREMENT PRIMARY KEY,serial VARCHAR(80),at VARCHAR(30),power_kw DOUBLE,today_kwh DOUBLE,total_kwh DOUBLE,online TINYINT,state VARCHAR(200),raw MEDIUMTEXT,INDEX(serial,at),INDEX(at))');
 for(const t of ['projects','enquiries','service'])for(const c of ['src VARCHAR(10)','coordinator VARCHAR(120)','sales_person VARCHAR(120)','extra TEXT'])try{await q(`ALTER TABLE ${t} ADD COLUMN ${c}`);}catch(e){}}
// Bundled India Post pincode locations (West Bengal + Sikkim) – no internet lookup needed for these
async function seedPincodes(){try{const d=JSON.parse(fs.readFileSync(path.join(__dirname,'data','pincodes-wb.json'),'utf8'));const have=(await one("SELECT COUNT(*) n FROM pincodes WHERE source='indiapost'")).n;
 if(have<Object.keys(d).length){const rows=Object.entries(d).map(([p,[la,ln,ar]])=>[p,la,ln,ar,'indiapost']);for(let i=0;i<rows.length;i+=300)await q('INSERT IGNORE INTO pincodes(pincode,lat,lng,area,source) VALUES ?',[rows.slice(i,i+300)]);}
 }catch(e){console.error('pincode seed',e.message);}await fillMissingLocations();}
const GONE_SQL="cancel|delet|reject|lost|drop|void|withdraw|abandon|not interest";
async function countPurged(n){if(!n)return;const o=+((await one("SELECT v FROM kv_state WHERE k='purged_total'"))?.v||0);await q("REPLACE INTO kv_state(k,v) VALUES('purged_total',?)",[String(o+n)]);}
async function purgeGone(){let n=0;n+=(await q("DELETE FROM projects WHERE stage IN ('CANCELLED','DELETED')")).affectedRows;
 n+=(await q(`DELETE FROM enquiries WHERE status REGEXP '${GONE_SQL}'`)).affectedRows;n+=(await q("DELETE FROM service WHERE status IN ('CANCELLED','CANCELED','DELETED','REJECTED')")).affectedRows;await countPurged(n);return n;}
async function fillMissingLocations(){let n=0;for(const t of ['projects','enquiries','service'])n+=(await q(`UPDATE ${t} x JOIN pincodes p ON p.pincode=TRIM(x.pincode) SET x.lat=p.lat,x.lng=p.lng,x.area=COALESCE(x.area,p.area) WHERE x.lat IS NULL AND p.lat IS NOT NULL`)).affectedRows;return n;}
// ---- Stage normalisation (Evergreen workflow) ----
// (kv_state.v widened to 1000 for daily snapshots)
const STAGES=['ENQUIRY','SURVEY_REQUESTED','SURVEY_SCHEDULED','SURVEY_DONE','DESIGN_PENDING','DESIGN_DONE','PROJECT_CREATED','AGREEMENT_PENDING','DISPATCH_PENDING','INSTALLATION_PENDING','INSTALLATION_ONGOING','NET_METERING_PENDING','DOCUMENT_SENDING','COMPLETED','OTHER','CANCELLED','DELETED'];
const GONE_RE=/cancel|reject|\blost\b|drop|delet|void|abandon|withdraw|terminat|not.?interest/i;
// Cancelled / deleted in ERP: flags or words in status/stage -> 'CANCELLED' | 'DELETED' | null
function goneState(x,...fields){const yes=v=>v===true||v===1||v==='1'||String(v).toLowerCase()==='true',no=v=>v===false||v===0||v==='0'||String(v).toLowerCase()==='false';
 if(yes(x.deleted)||yes(x.is_deleted)||yes(x.isDeleted))return 'DELETED';if(yes(x.cancelled)||yes(x.is_cancelled)||yes(x.isCancelled)||no(x.active)||no(x.is_active))return 'CANCELLED';
 const s=fields.map(f=>x[f]).filter(v=>v!=null).join(' ');if(/delet/i.test(s))return 'DELETED';if(GONE_RE.test(s))return 'CANCELLED';return null;}
function normStage(s){const t=String(s||'').toUpperCase().replace(/[^A-Z]+/g,'_');if(STAGES.includes(t))return t;if(/DELET/.test(t))return 'DELETED';if(GONE_RE.test(String(s||'')))return 'CANCELLED';
 if(/NET_?METER/.test(t))return 'NET_METERING_PENDING';if(/DOCUMENT/.test(t))return 'DOCUMENT_SENDING';
 if(/SURVEY/.test(t))return /DONE|SUBMIT|COMPLET/.test(t)?'SURVEY_DONE':/SCHEDUL|ASSIGN|ENGINEER/.test(t)?'SURVEY_SCHEDULED':'SURVEY_REQUESTED';
 if(/DESIGN/.test(t))return /DONE|COMPLET/.test(t)?'DESIGN_DONE':'DESIGN_PENDING';if(/AGREEMENT/.test(t))return 'AGREEMENT_PENDING';
 if(/DISPATCH|MATERIAL|PROCURE|PURCHASE|DELIVER/.test(t))return 'DISPATCH_PENDING';if(/INSTALL/.test(t))return /PROGRESS|ONGOING|ON_GOING|STARTED|WIP|RUNNING|UNDER/.test(t)?'INSTALLATION_ONGOING':/DONE|COMPLET|FINISH/.test(t)?'NET_METERING_PENDING':'INSTALLATION_PENDING';if(/PROJECT_?CREAT|CONFIRM/.test(t))return 'PROJECT_CREATED';
 if(/COMPLET|CLOSED|HANDOVER/.test(t))return 'COMPLETED';if(/ENQUIR|INQUIR|LEAD/.test(t))return 'ENQUIRY';return 'OTHER';}
function toISODate(v){if(!v)return null;if(typeof v==='number'){const d=XLSX.SSF.parse_date_code(v);return d?`${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`:null;}
 const s=String(v).trim();let m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return m[0];
 m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);if(m){let y=+m[3];if(y<100)y+=2000;return `${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;}
 const d=new Date(s);return isNaN(d)?null:d.toISOString().slice(0,10);}
const lookupPin=pin=>pin?one('SELECT * FROM pincodes WHERE pincode=?',[String(pin)]):null;
// ---- Upserts (ERP API + Excel) ----
// Partial update: a field the ERP did not send keeps its saved value; send null explicitly to clear it
// People fields under the names ERPs commonly use, and every other field the ERP sends (kept as "extra" and shown in the map popup)
const pickAny=(x,keys)=>{for(const k of keys){const v=x[k];if(v!=null&&String(v).trim()!=='')return typeof v==='object'?(v.name??JSON.stringify(v)):String(v).trim().slice(0,120);}return null;};
const COORD_KEYS=['coordinator','project_coordinator','coordinator_name','survey_coordinator','pc','pc_name','assigned_coordinator'];
const SALES_KEYS=['sales_person','salesperson','sales_person_name','sales_executive','sales_name','sales_by','sold_by','lead_owner','sales_rep','executive','bde'];
const KNOWN=new Set(['project_id','enquiry_id','ticket_id','ext_id','customer_name','customer','phone','address','pincode','area','lat','lng','capacity_kw','stage','stage_date','survey_date','dispatch_date','installation_date','completion_date','engineer','team','created_date','source','enquiry_date','status','assigned_to','type','issue','scheduled_date','project_ref',...COORD_KEYS,...SALES_KEYS]);
async function peopleExtra(table,ext,x,r){const c=pickAny(x,COORD_KEYS),sp=pickAny(x,SALES_KEYS);if(c)r.coordinator=c;if(sp)r.sales_person=sp;
 const ex={};for(const [k,v] of Object.entries(x||{}))if(!KNOWN.has(k)&&v!=null&&v!==''&&!/password|token|secret|key$/i.test(k))ex[k]=typeof v==='object'?JSON.stringify(v).slice(0,200):String(v).slice(0,200);
 if(Object.keys(ex).length){const old=(await one(`SELECT extra FROM ${table} WHERE ext_id=?`,[ext]))?.extra;let m={};try{m=JSON.parse(old||'{}');}catch(e){}r.extra=JSON.stringify({...m,...ex}).slice(0,6000);}}
async function upsertRow(table,r,src){const upd={};const has=n=>Object.prototype.hasOwnProperty.call(src,n);
 const names=k=>k==='customer'?['customer_name','customer']:k==='stage_label'?['stage']:k==='project_ref'?['project_id','project_ref']:[k];
 for(const [k,v] of Object.entries(r)){if(['status','type','stage','stage_label'].includes(k)&&!names(k).some(has))continue;
  if(v!==null&&v!==undefined){upd[k]=v;continue;}if(names(k).some(n=>has(n)&&src[n]===null))upd[k]=null;}
 await q(`INSERT INTO ${table} SET ? ON DUPLICATE KEY UPDATE ?`,[r,upd]);}
async function upsertEnquiry(e,src){const ext=String(e.enquiry_id??e.ext_id??'').trim();if(!ext)throw new Error('enquiry_id missing');
 if(goneState(e,'status','enquiry_status')){await q('DELETE FROM enquiries WHERE ext_id=?',[ext]);return;} // cancelled / deleted in ERP -> removed here too
 const pin=e.pincode?String(e.pincode).trim():null;const p=await lookupPin(pin);
 const r={ext_id:ext,customer:e.customer_name??e.customer??null,phone:e.phone??null,pincode:pin,area:e.area??p?.area??null,source:e.source??null,enquiry_date:toISODate(e.enquiry_date),status:e.status??'OPEN',assigned_to:e.assigned_to??null,lat:e.lat??p?.lat??null,lng:e.lng??p?.lng??null,updated_at:now()};
 if(src)r.src=src;await peopleExtra('enquiries',ext,e,r);await upsertRow('enquiries',r,e);}
async function upsertProject(x,src){const ext=String(x.project_id??x.ext_id??'').trim();if(!ext)throw new Error('project_id missing');
 if(goneState(x,'status','project_status','stage')){await q('DELETE FROM projects WHERE ext_id=?',[ext]);return;} // cancelled / deleted in ERP -> removed here too
 const pin=x.pincode?String(x.pincode).trim():null;const p=await lookupPin(pin);
 const r={ext_id:ext,customer:x.customer_name??x.customer??null,phone:x.phone??null,address:x.address??null,pincode:pin,area:x.area??p?.area??null,lat:x.lat??p?.lat??null,lng:x.lng??p?.lng??null,
  capacity_kw:x.capacity_kw!=null&&x.capacity_kw!==''?+x.capacity_kw:null,stage:normStage(x.stage),stage_label:x.stage!=null?String(x.stage):null,stage_date:toISODate(x.stage_date),survey_date:toISODate(x.survey_date),
  dispatch_date:toISODate(x.dispatch_date),installation_date:toISODate(x.installation_date),completion_date:toISODate(x.completion_date),engineer:x.engineer??null,team:x.team??null,created_date:toISODate(x.created_date),updated_at:now()};
 if(src)r.src=src;await peopleExtra('projects',ext,x,r);await upsertRow('projects',r,x);}
const normType=t=>{t=String(t||'').toUpperCase();return /CLEAN/.test(t)?'CLEANING':/AMC/.test(t)?'AMC':'MAINTENANCE';};
async function upsertService(x,src){const ext=String(x.ticket_id??x.ext_id??'').trim();if(!ext)throw new Error('ticket_id missing');
 if(goneState(x,'status','ticket_status')){await q('DELETE FROM service WHERE ext_id=?',[ext]);return;}
 const pin=x.pincode?String(x.pincode).trim():null;const p=await lookupPin(pin);
 const r={ext_id:ext,type:normType(x.type),customer:x.customer_name??x.customer??null,phone:x.phone??null,address:x.address??null,pincode:pin,area:x.area??p?.area??null,lat:x.lat??p?.lat??null,lng:x.lng??p?.lng??null,
  project_ref:x.project_id??null,issue:x.issue??null,status:String(x.status||'OPEN').toUpperCase(),scheduled_date:toISODate(x.scheduled_date),engineer:x.engineer??null,team:x.team??null,created_date:toISODate(x.created_date),updated_at:now()};
 if(src)r.src=src;await peopleExtra('service',ext,x,r);await upsertRow('service',r,x);}
async function fillPin(pin,lat,lng){for(const t of ['enquiries','projects','service'])await q(`UPDATE ${t} SET lat=?,lng=? WHERE pincode=? AND lat IS NULL`,[lat,lng,pin]);}
async function upsertPincode(p){await q('REPLACE INTO pincodes(pincode,lat,lng,area,source) VALUES(?,?,?,?,?)',[String(p.pincode),+p.lat,+p.lng,p.area??null,'manual']);await fillPin(String(p.pincode),+p.lat,+p.lng);}
async function bulk(fn,items,src){const errors=[];let ok=0;for(let i=0;i<items.length;i++){try{await fn(items[i],src);ok++;}catch(e){errors.push({index:i,error:e.message});}}return{received:items.length,saved:ok,errors};}
// Inverter sites without coordinates: geocode the city name (Nominatim, cached per city in kv_state)
async function geocodeSites(max=8){const rows=await q("SELECT DISTINCT city FROM rms_devices WHERE site_lat IS NULL AND city IS NOT NULL AND city<>'' LIMIT 40");let done=0;
 for(const {city} of rows){const key='city:'+String(city).toLowerCase().slice(0,70);let v=(await one('SELECT v FROM kv_state WHERE k=?',[key]))?.v;
  if(!v){if(done>=max)continue;done++;try{const j=await (await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(city+', India')}&countrycodes=in&format=json&limit=1`,{headers:{'User-Agent':'EvergreenSolar-FieldMap/1.0'}})).json();
   v=j[0]?`${(+j[0].lat).toFixed(4)},${(+j[0].lon).toFixed(4)}`:'none';await q('REPLACE INTO kv_state(k,v) VALUES(?,?)',[key,v]);}catch(e){continue;}await new Promise(r=>setTimeout(r,1200));}
  if(v&&v!=='none'){const [la,ln]=v.split(',').map(Number);await q('UPDATE rms_devices SET site_lat=?,site_lng=? WHERE city=? AND site_lat IS NULL',[la,ln,city]);}}
 return done;}
// Pincode geocoding via free OpenStreetMap Nominatim (run from cron, max 1 req/sec)
async function geocodeBatch(max=20){const pins=await q(`SELECT DISTINCT pincode FROM (SELECT pincode FROM projects WHERE lat IS NULL UNION SELECT pincode FROM enquiries WHERE lat IS NULL UNION SELECT pincode FROM service WHERE lat IS NULL) x
 WHERE pincode REGEXP '^[0-9]{6}$' AND pincode NOT IN (SELECT pincode FROM pincodes) AND CONCAT('geofail:',pincode) NOT IN (SELECT k FROM kv_state WHERE v>?) LIMIT ?`,[new Date(Date.now()-7*864e5).toISOString(),max]);let done=0;
 for(const {pincode} of pins){try{const r=await fetch(`https://nominatim.openstreetmap.org/search?postalcode=${pincode}&country=India&format=json&limit=1`,{headers:{'User-Agent':'EvergreenSolar-FieldMap/1.0'}});let j=await r.json();
  if(!j[0]){await new Promise(r=>setTimeout(r,1200));j=await (await fetch(`https://nominatim.openstreetmap.org/search?q=${pincode}%20India&countrycodes=in&format=json&limit=1`,{headers:{'User-Agent':'EvergreenSolar-FieldMap/1.0'}})).json();}
  if(!j[0])await q('REPLACE INTO kv_state(k,v) VALUES(?,?)',['geofail:'+pincode,new Date().toISOString()]);
  if(j[0]){const area=(j[0].display_name||'').split(',').slice(0,2).join(',').trim();await q('REPLACE INTO pincodes(pincode,lat,lng,area,source) VALUES(?,?,?,?,?)',[pincode,+j[0].lat,+j[0].lon,area,'osm']);await fillPin(pincode,+j[0].lat,+j[0].lon);done++;}}catch(e){}
  await new Promise(r=>setTimeout(r,1200));}return done;}

// ---- App ----
const app=express();app.set('trust proxy',1);app.disable('x-powered-by');
// ---- Security: headers, AI/scraper bot blocking ----
const AI_BOTS=/GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|Claude-User|anthropic-ai|CCBot|Google-Extended|PerplexityBot|Perplexity-User|Bytespider|Amazonbot|Applebot-Extended|cohere-ai|Diffbot|ImagesiftBot|Omgilibot|FacebookBot|meta-externalagent|YouBot|Timpibot|PetalBot|DataForSeoBot|Scrapy|HTTrack|SiteSucker|WebCopier|WebZIP|Offline Explorer/i,
 TOOLS=/python-requests|python-urllib|aiohttp|httpx|curl\/|wget|Go-http-client|node-fetch|undici|axios|okhttp|libwww|Java\/|HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium/i;
app.use((req,res,next)=>{
 res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy':'same-origin','X-Robots-Tag':req.path==='/'||req.path==='/index.html'?'noai, noimageai':'noindex, nofollow, noarchive, noai, noimageai',
  'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline' https://unpkg.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://*.tile.openstreetmap.org https://unpkg.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"});
 if(req.secure)res.set('Strict-Transport-Security','max-age=31536000; includeSubDomains');
 // Machine clients (scrapers, AI crawlers, copy tools) get nothing – except the cron job and the ERP API
 const ua=req.get('user-agent')||'';
 if(req.path!=='/robots.txt'&&(AI_BOTS.test(ua)||(TOOLS.test(ua)&&!/^\/(cron|erp)\//.test(req.path)&&req.path!=='/'&&req.path!=='/healthz')))return res.status(403).type('text/plain').send('Forbidden');
 next();});
app.get('/robots.txt',(req,res)=>res.type('text/plain').send(`User-agent: GPTBot\nDisallow: /\n\nUser-agent: ChatGPT-User\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: anthropic-ai\nDisallow: /\n\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: Google-Extended\nDisallow: /\n\nUser-agent: PerplexityBot\nDisallow: /\n\nUser-agent: Bytespider\nDisallow: /\n\nUser-agent: *\nAllow: /$\nDisallow: /app.html\nDisallow: /app.js\nDisallow: /api/\nDisallow: /docs/\nDisallow: /erp/\nDisallow: /cron/\n`));
app.use(express.json({limit:'10mb'}));
app.use(session({secret:process.env.SESSION_SECRET||require('crypto').createHash('sha256').update('fieldmap|'+(process.env.DB_PASSWORD||'')+'|'+(process.env.DB_NAME||'')).digest('hex'),resave:false,saveUninitialized:false,store:process.env.DB_NAME?new MySQLStore({...DBCFG,createDatabaseTable:true}):undefined,name:'sev.sid',cookie:{httpOnly:true,secure:'auto',sameSite:'lax',maxAge:12*3600*1000}}));
const W=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(e=>{console.error(e);res.status(500).json({error:e.message});});
const auth=roles=>(req,res,next)=>{const u=req.session.user;if(!u)return res.status(401).json({error:'login required'});if(roles&&!roles.includes(u.role))return res.status(403).json({error:'not allowed'});next();};
// Brute-force protection: 8 wrong tries per username or 20 per IP -> locked for 15 minutes
const FAILS={};const failKey=k=>{const f=FAILS[k];if(f&&Date.now()-f.t>15*60e3)delete FAILS[k];return FAILS[k];};
app.post('/auth/login',W(async(req,res)=>{const un=String(req.body.username||'').slice(0,60).toLowerCase(),ku='u:'+un,ki='i:'+req.ip;
 if((failKey(ku)?.n||0)>=8||(failKey(ki)?.n||0)>=20)return res.status(429).json({error:'Too many wrong attempts. Try again after 15 minutes.'});
 const u=await one('SELECT * FROM users WHERE username=? AND active=1',[un]);
 if(!u||!bcrypt.compareSync(String(req.body.password||''),u.password_hash)){for(const k of [ku,ki]){const f=FAILS[k]||(FAILS[k]={n:0,t:Date.now()});f.n++;}await new Promise(r=>setTimeout(r,600));return res.status(401).json({error:'Wrong username or password'});}
 delete FAILS[ku];await new Promise((ok,no)=>req.session.regenerate(e=>e?no(e):ok())); // new session id after login
 req.session.user={id:u.id,name:u.name,username:u.username,role:u.role,team:u.team};res.json(req.session.user);}));
app.post('/auth/logout',(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get('/auth/me',auth(),(req,res)=>res.json({...req.session.user,office:process.env.OFFICE_LATLNG||'22.6470,88.4400'}));
app.get('/api/users',auth(['admin']),W(async(req,res)=>res.json(await q('SELECT id,name,username,role,team,active FROM users'))));
app.post('/api/users',auth(['admin']),W(async(req,res)=>{const {name,username,password,role,team}=req.body;if(!username||!password)return res.status(400).json({error:'username & password required'});
 try{await q('INSERT INTO users(name,username,password_hash,role,team) VALUES(?,?,?,?,?)',[name,username,bcrypt.hashSync(password,10),role||'sales',team||null]);res.json({ok:true});}catch(e){res.status(400).json({error:e.message});}}));
app.delete('/api/users/:id',auth(['admin']),W(async(req,res)=>{await q('UPDATE users SET active=0 WHERE id=?',[req.params.id]);res.json({ok:true});}));
// ---- Map data ----
app.get('/api/projects',auth(),W(async(req,res)=>{const {stage,from,to,team,engineer,datefield}=req.query;const f=['survey_date','dispatch_date','installation_date','completion_date','stage_date','created_date'].includes(datefield)?datefield:'stage_date';
 let s='SELECT * FROM projects WHERE lat IS NOT NULL',a=[];if(stage){const l=String(stage).split(',');s+=` AND stage IN (?)`;a.push(l);}
 if(from){s+=` AND ${f}>=?`;a.push(from);}if(to){s+=` AND ${f}<=?`;a.push(to);}if(team){s+=' AND team=?';a.push(team);}if(engineer){s+=' AND engineer=?';a.push(engineer);}
 res.json(await q(s,a));}));
app.get('/api/enquiries/by-pincode',auth(),W(async(req,res)=>{const {from,to,source}=req.query;let s='SELECT pincode,MAX(area) area,AVG(lat) lat,AVG(lng) lng,COUNT(*) count FROM enquiries WHERE lat IS NOT NULL',a=[];
 if(from){s+=' AND enquiry_date>=?';a.push(from);}if(to){s+=' AND enquiry_date<=?';a.push(to);}if(source){s+=' AND source=?';a.push(source);}
 res.json(await q(s+' GROUP BY pincode ORDER BY count DESC',a));}));
// Survey requests kept as ENQUIRIES in the ERP (status mentions survey and is not done)
const SURVEY_ENQ="status REGEXP 'survey' AND status NOT REGEXP 'done|complet|submit|cancel|closed|reject|delet|lost|drop|void|withdraw|abandon|not interest'";
app.get('/api/enquiries/survey',auth(),W(async(req,res)=>res.json((await q(`SELECT ext_id,customer,phone,pincode,area,lat,lng,status,enquiry_date,assigned_to,source FROM enquiries WHERE ${SURVEY_ENQ} ORDER BY enquiry_date DESC LIMIT 2000`)).map(e=>({...e,stage:normStage(e.status)})))));
// ---- Map "work layers": every stage split into pending / assigned-ongoing / done; any combination can be shown together ----
const D30=()=>new Date(Date.now()-30*864e5).toISOString().slice(0,10); // "done" layers show the last 30 days
const NOENG="COALESCE(TRIM(engineer),'')=''",NOASG="COALESCE(TRIM(assigned_to),'')=''";
const LAYERS={
 SURVEY_PENDING:{p:()=>`stage='SURVEY_REQUESTED' AND ${NOENG}`,e:()=>`${SURVEY_ENQ} AND status NOT REGEXP 'schedul|assign|allot' AND ${NOASG}`},
 SURVEY_ASSIGNED:{p:()=>`(stage='SURVEY_SCHEDULED' OR (stage='SURVEY_REQUESTED' AND NOT ${NOENG}))`,e:()=>`${SURVEY_ENQ} AND (status REGEXP 'schedul|assign|allot' OR NOT ${NOASG})`},
 SURVEY_DONE:{p:()=>`(stage='SURVEY_DONE' OR (survey_date>='${D30()}' AND stage NOT IN ('SURVEY_REQUESTED','SURVEY_SCHEDULED','CANCELLED','DELETED')))`,e:()=>`status REGEXP 'survey' AND status REGEXP 'done|complet|submit' AND COALESCE(enquiry_date,'9999')>='${D30()}'`,since:'survey_date'},
 DISPATCH_PENDING:{p:()=>`stage='DISPATCH_PENDING' AND (dispatch_date IS NULL OR dispatch_date>'${istDay()}')`}, // a dispatch date today or earlier = already dispatched
 DISPATCHED:{p:()=>`(stage IN ('INSTALLATION_PENDING','INSTALLATION_ONGOING') OR (stage='DISPATCH_PENDING' AND dispatch_date<='${istDay()}') OR (dispatch_date>='${D30()}' AND stage NOT IN ('DISPATCH_PENDING','CANCELLED','DELETED')))`,since:'dispatch_date'},
 INSTALL_PENDING:{p:()=>`stage='INSTALLATION_PENDING'`},
 INSTALL_ONGOING:{p:()=>`stage='INSTALLATION_ONGOING'`},
 INSTALL_DONE:{p:()=>`((installation_date>='${D30()}' AND stage NOT IN ('DISPATCH_PENDING','INSTALLATION_PENDING','INSTALLATION_ONGOING','CANCELLED','DELETED')) OR (stage='NET_METERING_PENDING' AND installation_date IS NULL))`,since:'installation_date'},
 DESIGN:{p:()=>`stage IN ('DESIGN_PENDING','DESIGN_DONE')`},AGREEMENT:{p:()=>`stage IN ('PROJECT_CREATED','AGREEMENT_PENDING')`},
 NETMETER:{p:()=>`stage='NET_METERING_PENDING'`},DOCS:{p:()=>`stage='DOCUMENT_SENDING'`},COMPLETED:{p:()=>`stage='COMPLETED'`},OTHER:{p:()=>`stage IN ('OTHER','ENQUIRY')`},
 ENQUIRY:{e:()=>`NOT (${SURVEY_ENQ}) AND COALESCE(status,'') NOT REGEXP 'closed|lost|cancel|reject|convert|won|survey|delet|drop|void|withdraw|abandon|not interest'`},SERVICE:{s:true}};
const daysSince=d=>d?Math.max(0,Math.floor((Date.now()-Date.parse(String(d).slice(0,10)+'T00:00:00+05:30'))/864e5)):null;
async function bucketItems(c){const L=LAYERS[c];if(!L)return[];let out=[];
 if(L.p)out=(await q(`SELECT ext_id ref,customer name,phone,address,area,pincode,lat,lng,stage,stage_label,COALESCE(${L.since?L.since+',':''}stage_date,created_date) since,engineer,team,capacity_kw,coordinator,sales_person,extra,src FROM projects WHERE ${L.p()}`)).map(x=>({kind:'Project',...x}));
 if(L.e)out=out.concat((await q(`SELECT ext_id ref,customer name,phone,NULL address,area,pincode,lat,lng,status,enquiry_date since,assigned_to engineer,source,coordinator,sales_person,extra FROM enquiries WHERE ${L.e()}`)).map(x=>({kind:'Enquiry',...x,stage:c==='ENQUIRY'?'ENQUIRY':normStage(x.status),stage_label:x.status})));
 if(L.s)out=(await q("SELECT ext_id ref,customer name,phone,address,area,pincode,lat,lng,type stage_label,status,COALESCE(scheduled_date,created_date) since,engineer,issue,coordinator,sales_person,extra FROM service WHERE status NOT IN ('CLOSED','DONE','COMPLETED','CANCELLED','CANCELED','DELETED','REJECTED')")).map(x=>({kind:'Service',...x,stage:'SERVICE'}));
 if(L.e&&L.p){const ph=v=>String(v||'').replace(/\D/g,'').slice(-10),pp=new Set((await q("SELECT phone FROM projects WHERE phone IS NOT NULL AND stage NOT IN ('CANCELLED','DELETED')")).map(r=>ph(r.phone)).filter(Boolean));out=out.filter(x=>x.kind!=='Enquiry'||!ph(x.phone)||!pp.has(ph(x.phone)));} // same customer as a project -> show once
 out.forEach(x=>{x.days=daysSince(x.since);x.layer=c;});return out.sort((a,b)=>(b.days??-1)-(a.days??-1));}
app.get('/api/map/bucket',auth(),W(async(req,res)=>{const ls=String(req.query.c||'SURVEY_PENDING').toUpperCase().split(',').filter(k=>LAYERS[k]).slice(0,20);res.json((await Promise.all(ls.map(bucketItems))).flat());}));
app.get('/api/map/counts',auth(),W(async(req,res)=>{const out={};
 for(const c of Object.keys(LAYERS)){const l=await bucketItems(c);out[c]={n:l.length,located:l.filter(x=>x.lat!=null).length};}
 // daily snapshot -> change since the previous day (e.g. dispatched projects leave "Dispatch pending")
 const day=istDay(),snap=Object.fromEntries(Object.entries(out).map(([k,v])=>[k,v.n]));await q('REPLACE INTO kv_state(k,v) VALUES(?,?)',['snap:'+day,JSON.stringify(snap).slice(0,400)]);
 const prev=await one("SELECT k,v FROM kv_state WHERE k LIKE 'snap:%' AND k<? ORDER BY k DESC LIMIT 1",['snap:'+day]);
 if(prev){try{const p=JSON.parse(prev.v);for(const k in out)if(p[k]!=null)out[k].delta=out[k].n-p[k];out._since=prev.k.slice(5);}catch(e){}}
 res.json(out);}));
// Data check for admins: what arrived, what has no location, which stages were not recognised
app.get('/api/data-status',auth(['admin','manager']),W(async(req,res)=>{const c=async(t)=>(await one(`SELECT COUNT(*) n,SUM(lat IS NOT NULL) located FROM ${t}`));
 const push={};for(const r of await q("SELECT k,v FROM kv_state WHERE k LIKE 'erp_push_%'"))push[r.k.slice(9)]=JSON.parse(r.v);
 res.json({projects:await c('projects'),enquiries:await c('enquiries'),service:await c('service'),
  survey_enquiries:(await one(`SELECT COUNT(*) n FROM enquiries WHERE ${SURVEY_ENQ}`)).n,
  purged_total:+((await one("SELECT v FROM kv_state WHERE k='purged_total'"))?.v||0),
  project_stages:await q('SELECT stage,COUNT(*) n FROM projects GROUP BY stage ORDER BY n DESC'),
  unrecognised_stages:await q("SELECT stage_label,COUNT(*) n FROM projects WHERE stage='OTHER' GROUP BY stage_label ORDER BY n DESC LIMIT 20"),
  enquiry_statuses:await q('SELECT status,COUNT(*) n FROM enquiries GROUP BY status ORDER BY n DESC LIMIT 20'),
  no_location_pincodes:await q(`SELECT pincode,COUNT(*) n FROM (SELECT pincode FROM projects WHERE lat IS NULL UNION ALL SELECT pincode FROM enquiries WHERE lat IS NULL UNION ALL SELECT pincode FROM service WHERE lat IS NULL) x GROUP BY pincode ORDER BY n DESC LIMIT 25`),
  erp_last_push:push,erp_pull:(await one("SELECT v FROM kv_state WHERE k='erp_pull_last'"))?.v||null});}));
app.post('/api/data-status/fix-locations',auth(['admin','manager']),W(async(req,res)=>{await seedPincodes();res.json({ok:true,located:await fillMissingLocations()});}));
app.get('/api/summary',auth(),W(async(req,res)=>{
 const byArea=await q(`SELECT COALESCE(pincode,'-') pincode,MAX(area) area,SUM(stage IN ('SURVEY_REQUESTED','SURVEY_SCHEDULED')) survey_pending,SUM(stage IN ('DESIGN_PENDING','DESIGN_DONE')) design_pending,
  SUM(stage='AGREEMENT_PENDING') agreement_pending,SUM(stage='DISPATCH_PENDING') dispatch_pending,SUM(stage='INSTALLATION_PENDING') install_pending,SUM(stage='NET_METERING_PENDING') netmeter_pending,
  SUM(stage IN ('DOCUMENT_SENDING','COMPLETED')) completed,COUNT(*) total FROM projects WHERE stage NOT IN ('CANCELLED','DELETED') GROUP BY pincode ORDER BY survey_pending DESC,total DESC`);
 const em=Object.fromEntries((await q('SELECT pincode,COUNT(*) c FROM enquiries GROUP BY pincode')).map(e=>[e.pincode,e.c]));
 const sm=Object.fromEntries((await q("SELECT pincode,COUNT(*) c FROM service WHERE status NOT IN ('CLOSED','DONE','COMPLETED','CANCELLED','CANCELED','DELETED','REJECTED') GROUP BY pincode")).map(e=>[e.pincode,e.c]));
 const svm=Object.fromEntries((await q(`SELECT pincode,COUNT(*) c FROM enquiries WHERE ${SURVEY_ENQ} GROUP BY pincode`)).map(e=>[e.pincode,e.c]));
 const known=new Set(byArea.map(r=>String(r.pincode)));for(const [pin,c] of Object.entries(em))if(!known.has(String(pin))){const a=(await one('SELECT area FROM pincodes WHERE pincode=?',[pin]))?.area||null;byArea.push({pincode:pin||'-',area:a,survey_pending:0,design_pending:0,agreement_pending:0,dispatch_pending:0,install_pending:0,netmeter_pending:0,completed:0,total:0});}
 byArea.forEach(r=>{for(const k in r)if(typeof r[k]==='string'&&/^\d+$/.test(r[k])&&k!=='pincode')r[k]=+r[k];r.enquiries=em[r.pincode]||0;r.service_open=sm[r.pincode]||0;r.survey_pending=(+r.survey_pending||0)+(svm[r.pincode]||0);});
 byArea.sort((a,b)=>b.survey_pending-a.survey_pending||b.total-a.total||b.enquiries-a.enquiries);
 const col=async s=>(await q(s)).map(r=>Object.values(r)[0]);
 res.json({byArea,filters:{teams:await col('SELECT DISTINCT team FROM projects WHERE team IS NOT NULL'),engineers:await col('SELECT DISTINCT engineer FROM projects WHERE engineer IS NOT NULL'),sources:await col('SELECT DISTINCT source FROM enquiries WHERE source IS NOT NULL')},
  totalEnquiries:(await one('SELECT COUNT(*) c FROM enquiries')).c,ungeocoded:(await one("SELECT COUNT(DISTINCT pincode) c FROM projects WHERE lat IS NULL")).c});}));
app.get('/api/nearby',auth(),W(async(req,res)=>{const lat=+req.query.lat,lng=+req.query.lng,km=+(req.query.km||3),d=km/111;
 const rows=await q(`SELECT * FROM projects WHERE stage IN ('NET_METERING_PENDING','DOCUMENT_SENDING','COMPLETED') AND lat BETWEEN ? AND ? AND lng BETWEEN ? AND ?`,[lat-d,lat+d,lng-d*1.1,lng+d*1.1]);
 rows.forEach(r=>r.distance_km=+dist(lat,lng,r.lat,r.lng).toFixed(2));res.json(rows.filter(r=>r.distance_km<=km).sort((a,b)=>a.distance_km-b.distance_km));}));
app.get('/api/service',auth(),W(async(req,res)=>{const {type,from,to}=req.query;let s="SELECT * FROM service WHERE lat IS NOT NULL AND status NOT IN ('CLOSED','DONE','COMPLETED','CANCELLED','CANCELED','DELETED','REJECTED')",a=[];
 if(type){s+=' AND type IN (?)';a.push(String(type).split(','));}if(from){s+=' AND scheduled_date>=?';a.push(from);}if(to){s+=' AND scheduled_date<=?';a.push(to);}res.json(await q(s,a));}));
// ---- Excel import ----
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:20e6}});
app.post('/api/import/:type',auth(['admin','manager']),upload.single('file'),W(async(req,res)=>{const fn={projects:upsertProject,enquiries:upsertEnquiry,service:upsertService,pincodes:upsertPincode}[req.params.type];
 if(!fn||!req.file)return res.status(400).json({error:'bad request'});const wb=XLSX.read(req.file.buffer);const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:null});
 res.json(await bulk(fn,rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[String(k).trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,''),v])))));}));
// ---- ERP integration API (header X-API-Key) ----
const erp=(req,res,next)=>ERP_KEY&&req.get('X-API-Key')===ERP_KEY?next():res.status(401).json({error:'invalid API key'});
const logPush=async(t,r)=>{const o=JSON.parse((await one('SELECT v FROM kv_state WHERE k=?',['erp_push_'+t]))?.v||'{}');await q('REPLACE INTO kv_state(k,v) VALUES(?,?)',['erp_push_'+t,JSON.stringify({at:now(),received:r.received,saved:r.saved,failed:r.errors.length,total_received:(o.total_received||0)+r.received}).slice(0,200)]);};
const arr=b=>Array.isArray(b)?b:(Array.isArray(b?.data)?b.data:[b]);
app.post('/erp/v1/enquiries',erp,W(async(req,res)=>{const r=await bulk(upsertEnquiry,arr(req.body),'ERP');await logPush('enquiries',r);fillMissingLocations().catch(()=>{});res.json(r);}));
app.post('/erp/v1/projects',erp,W(async(req,res)=>{const r=await bulk(upsertProject,arr(req.body),'ERP');await logPush('projects',r);fillMissingLocations().catch(()=>{});res.json(r);}));
app.post('/erp/v1/service',erp,W(async(req,res)=>{const r=await bulk(upsertService,arr(req.body),'ERP');await logPush('service',r);fillMissingLocations().catch(()=>{});res.json(r);}));
app.post('/erp/v1/pincodes',erp,W(async(req,res)=>res.json(await bulk(upsertPincode,arr(req.body)))));
for(const [t,col] of [['projects','projects'],['enquiries','enquiries'],['service','service']])app.delete(`/erp/v1/${t}/:id`,erp,W(async(req,res)=>{await q(`DELETE FROM ${col} WHERE ext_id=?`,[req.params.id]);res.json({ok:true});}));
// Health check for a load balancer / uptime monitor: 200 when the app and the database answer
app.get('/healthz',W(async(req,res)=>{const t=Date.now();try{await q('SELECT 1');res.json({ok:true,db_ms:Date.now()-t,uptime_s:Math.round(process.uptime()),mem_mb:Math.round(process.memoryUsage().rss/1048576)});}catch(e){res.status(503).json({ok:false,error:e.message});}}));
app.get('/erp/v1/health',erp,(req,res)=>res.json({ok:true,time:now()}));
const DOC=path.join(__dirname,'API_DOCUMENTATION.md');
app.get('/docs/download',auth(),(req,res)=>res.download(DOC,'Evergreen_FieldMap_API_Spec.md'));
app.get('/docs/raw',auth(),(req,res)=>res.type('text/plain').send(fs.readFileSync(DOC,'utf8')));

// ---- RMS ----
const RMS=require('./rms');
const loadSettings=async()=>RMS.setSettings(Object.fromEntries((await q('SELECT k,v FROM settings')).map(x=>[x.k,x.v])));
const SECRET=/SECRET|PASSWORD|TOKEN|ACCESS_KEY/;
app.get('/api/rms/settings',auth(['admin']),W(async(req,res)=>{const sv=Object.fromEntries((await q('SELECT k,v FROM settings')).map(x=>[x.k,x.v]));
 res.json(RMS.BRANDS.map(b=>({brand:b,configured:RMS.configured(b),fields:RMS.connectors[b].env.map(k=>({key:k,secret:SECRET.test(k),set:!!(sv[k]||process.env[k]),value:SECRET.test(k)?'':(sv[k]||process.env[k]||'')}))})));}));
app.post('/api/rms/settings',auth(['admin']),W(async(req,res)=>{const ok=new Set(RMS.BRANDS.flatMap(b=>RMS.connectors[b].env));
 for(const [k,v] of Object.entries(req.body||{}))if(ok.has(k)&&v!==''&&v!=null)await q('REPLACE INTO settings(k,v) VALUES(?,?)',[k,String(v).trim()]);await loadSettings();res.json({ok:true});}));
// ---- Pull from ERP (when the ERP offers GET/list URLs). Same field names as the push API. ----
const ERP_PULL_KEYS=['ERP_PULL_BASE','ERP_PULL_KEY','ERP_PULL_HEADER','ERP_PULL_PROJECTS','ERP_PULL_ENQUIRIES','ERP_PULL_SERVICE','ERP_PULL_EVERY']
// Scheduled pull at fixed India times: every N hours from midnight (6 -> 00:00, 06:00, 12:00, 18:00 IST)
const pullEvery=async()=>{const v=+((await one("SELECT v FROM settings WHERE k='ERP_PULL_EVERY'"))?.v||6);return [1,2,3,4,6,8,12,24].includes(v)?v:6;};
const pullSlot=(h)=>{const t=new Date(Date.now()+5.5*36e5);return t.toISOString().slice(0,10)+'#'+Math.floor(t.getUTCHours()/h);};
async function nextPullAt(){const h=await pullEvery(),t=new Date(Date.now()+5.5*36e5),nh=(Math.floor(t.getUTCHours()/h)+1)*h;const d=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth(),t.getUTCDate(),nh)-5.5*36e5);return d.toISOString();};
async function erpGetAll(path){const base=String((await one("SELECT v FROM settings WHERE k='ERP_PULL_BASE'"))?.v||'').trim().replace(/\/+$/,'');if(!base)throw new Error('ERP pull URL not set');
 const key=(await one("SELECT v FROM settings WHERE k='ERP_PULL_KEY'"))?.v||'',hdr=(await one("SELECT v FROM settings WHERE k='ERP_PULL_HEADER'"))?.v||'X-API-Key';
 let url=/^https?:/.test(path)?path:base+(path.startsWith('/')?path:'/'+path);const out=[];let first=null;
 for(let page=0;page<200&&url;page++){const r=await fetch(url,{headers:{[hdr]:hdr.toLowerCase()==='authorization'&&!/^(bearer|basic|token) /i.test(key)?'Bearer '+key:key,'Accept':'application/json','User-Agent':'SmartEvergreen-FieldMap/1.0'},signal:AbortSignal.timeout(30000)});
  const txt=await r.text();let j;try{j=JSON.parse(txt);}catch(e){throw new Error(`HTTP ${r.status} from ERP, not JSON: ${txt.replace(/\s+/g,' ').slice(0,160)}`);}
  if(!r.ok)throw new Error(`HTTP ${r.status} from ERP: ${JSON.stringify(j).slice(0,160)}`);
  const list=Array.isArray(j)?j:(j.data||j.items||j.results||j.records||j.rows||[]);out.push(...list);first=first||list[0]||null;
  const nx=!Array.isArray(j)&&(j.next||j.next_page_url||j.links?.next||j.meta?.next);url=nx?(/^https?:/.test(nx)?nx:base+nx):null;}
 return{list:out,first};}
async function erpPull(){const cfg=Object.fromEntries((await q("SELECT k,v FROM settings WHERE k LIKE 'ERP_PULL_%'")).map(x=>[x.k,x.v]));if(!cfg.ERP_PULL_BASE)return null;const res={};
 for(const [t,fn,def] of [['projects',upsertProject,'/projects'],['enquiries',upsertEnquiry,'/enquiries'],['service',upsertService,'/service']]){
  const path=cfg['ERP_PULL_'+t.toUpperCase()]??def;if(!path||path==='-')continue;
  try{const {list,first}=await erpGetAll(path);const r=await bulk(fn,list,'ERP');res[t]={...r,errors:r.errors.slice(0,5),sample_fields:first?Object.keys(first).slice(0,30):[]};
   // Full list received -> records the ERP no longer has are marked "deleted in ERP" (safety: skipped if the list looks incomplete)
   const idk={projects:'project_id',enquiries:'enquiry_id',service:'ticket_id'}[t],ids=list.map(x=>String(x[idk]??x.ext_id??'').trim()).filter(Boolean);
   const have=(await one(`SELECT COUNT(*) n FROM ${t} WHERE src='ERP'`)).n;
   if(ids.length&&r.errors.length===0&&ids.length>=have*0.7){res[t].removed=(await q(`DELETE FROM ${t} WHERE src='ERP' AND ext_id NOT IN (?)`,[ids])).affectedRows;await countPurged(res[t].removed);}
   else if(ids.length)res[t].removed_skipped=`not marking missing records: got ${ids.length} of ${have} known${r.errors.length?' and '+r.errors.length+' errors':''}`;}catch(e){res[t]={error:e.message};}}
 await q("REPLACE INTO kv_state(k,v) VALUES('erp_pull_last',?)",[JSON.stringify({at:now(),res}).slice(0,200)]);return res;}
app.get('/api/erp-pull',auth(['admin']),W(async(req,res)=>{const sv=Object.fromEntries((await q("SELECT k,v FROM settings WHERE k LIKE 'ERP_PULL_%'")).map(x=>[x.k,x.v]));
 res.json({fields:ERP_PULL_KEYS.map(k=>({key:k,set:!!sv[k],value:k==='ERP_PULL_KEY'?'':(sv[k]||'')})),every:await pullEvery(),next:sv.ERP_PULL_BASE?await nextPullAt():null,last:(await one("SELECT v FROM kv_state WHERE k='erp_pull_last'"))?.v||null});}));
app.post('/api/erp-pull/settings',auth(['admin']),W(async(req,res)=>{for(const [k,v] of Object.entries(req.body||{}))if(ERP_PULL_KEYS.includes(k)&&v!=null&&v!=='')await q('REPLACE INTO settings(k,v) VALUES(?,?)',[k,String(v).trim()]);res.json({ok:true});}));
app.post('/api/erp-pull/run',auth(['admin']),W(async(req,res)=>{const r=await erpPull();res.json(r||{error:'Enter the ERP URL first'});}));
app.post('/api/rms/test/:brand',auth(['admin']),W(async(req,res)=>{const c=RMS.connectors[req.params.brand];if(!c)return res.status(404).json({error:'unknown'});
 try{if(!RMS.configured(req.params.brand))throw new Error('credentials not set');let msg='Connected';if(c.testInfo)msg=await c.testInfo();else if(c.token)await c.token();res.json({ok:true,message:msg});}catch(e){res.json({ok:false,message:e.message});}}));
app.get('/api/rms/brands',auth(),(req,res)=>res.json(RMS.BRANDS.map(b=>({brand:b,configured:RMS.configured(b),can_import:!!RMS.connectors[b].discover}))));
// One day of 5-minute readings with every numeric field (for the multi-line chart with tick boxes)
const VHIST={};// vendor day history cache: past days 24 h, today 10 min
app.get('/api/rms/devices/:id/series',auth(),W(async(req,res)=>{const d=await one('SELECT id,serial,brand,plant_id,logger_serial,capacity_kw FROM rms_devices WHERE id=?',[req.params.id]);if(!d)return res.status(404).json({error:'not found'});
 const day=/^\d{4}-\d{2}-\d{2}$/.test(req.query.date||'')?req.query.date:istDay();const a=new Date(Date.parse(day+'T00:00:00+05:30')).toISOString(),b=new Date(Date.parse(day+'T00:00:00+05:30')+864e5).toISOString();
 const rows=await q('SELECT at,power_kw,today_kwh,raw_z,dict_id,raw FROM rms_samples WHERE serial=? AND at>=? AND at<? ORDER BY at',[d.serial,a,b]);
 const flat=(o,p='',out={})=>{for(const [k,v] of Object.entries(o||{})){if(['devices','plant_list_entry','decision','power_from','activePower','powerGenerationForTheDay','dailyProduction','production','today_energy','current_power'].includes(k))continue;/* already in power_kw / today_kwh */const n=p&&!['plant_data','inverter_live'].includes(p)?p+'.'+k:k;
  if(v&&typeof v==='object'&&!Array.isArray(v))flat(v,k,out);else{const x=parseFloat(String(v).replace('%',''));if(isFinite(x)&&!/date|time|on$|serial|number|version|sn$|id$/i.test(k))out[n]=x;}}return out;};
 const pts=[];let vendor=null;
 // Fill the day from the company's own 5-min history when our readings do not cover it (before install, missed hours, morning).
 // Growatt: full inverter records (V, A, MPPT, temp). PVblink: AC power only. Cached so the vendor is not called on every view.
 const firstLocal=rows.length?new Date(Date.parse(rows[0].at)+5.5*36e5).toISOString().slice(11,16):null,isToday=day===istDay();
 const needFill=req.query.vendor==='1'||!rows.length||firstLocal>'07:30';const C=RMS.connectors[d.brand];
 if(needFill&&C&&C.dayHistory&&(d.brand==='GROWATT'||d.brand==='PVBLINK')){const ck=d.id+'|'+day,hit=VHIST[ck];
  if(hit&&Date.now()-hit.t<(isToday?10*60e3:24*36e5)&&req.query.vendor!=='1')vendor=hit.v,pts.push(...hit.p);
  else{try{const l=await C.dayHistory(d,day);const vp=[];
   for(const x of l){const ts=String(x.time||x.calendar?.time||Object.values(x).find(v=>typeof v==='string'&&/\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(v))||'');const m=ts.match(/(\d{2}):(\d{2})/);if(!m)continue;
    if(d.brand==='PVBLINK'){vp.push({t:m[1]+':'+m[2],power_kw:x.production!=null?+x.production:null,today_kwh:null});continue;}
    const w=parseFloat(x.pac??x.ppv??x.plant_power);vp.push({t:m[1]+':'+m[2],_w:isFinite(w)?w:null,today_kwh:parseFloat(x.eacToday??x.energyToday??x.eToday)||null,...flat(x)});}
   if(d.brand==='GROWATT'){const cap=+d.capacity_kw||0,mx=Math.max(0,...vp.map(p=>p._w||0)),f=mx>(cap?cap*1.5:100)?1/1000:1;vp.forEach(p=>{p.power_kw=p._w!=null?+(p._w*f).toFixed(3):null;delete p._w;delete p.plant_power;});} // W or kW: decided for the whole day
   vp.sort((a,b)=>a.t<b.t?-1:1);vendor={brand:d.brand,records:l.length,notes:l.notes||[]};VHIST[ck]={t:Date.now(),v:vendor,p:vp};pts.push(...vp);}catch(e){vendor={brand:d.brand,error:e.message};if(!e.rate)VHIST[ck]={t:Date.now()-(isToday?0:24*36e5-10*60e3),v:vendor,p:[]};}}}
 const vt=new Set(pts.map(p=>p.t)),tm=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};const local=[];for(const r of rows){let raw=r.raw_z?await unzipRaw(r.raw_z,r.dict_id):null;if(!raw&&r.raw)try{raw=JSON.parse(r.raw);}catch(e){}
  local.push({t:new Date(Date.parse(r.at)+5.5*36e5).toISOString().slice(11,16),power_kw:r.power_kw,today_kwh:r.today_kwh,...flat(raw)});}
 // keep vendor points where we have no reading; our own readings win (they carry more fields for PVblink)
 const lt=new Set(local.map(p=>p.t));for(let i=pts.length-1;i>=0;i--)if(lt.has(pts[i].t)&&d.brand==='PVBLINK')pts.splice(i,1);
 const near=t=>{const m=tm(t);let b=null,bd=6;for(const p of pts){const dd=Math.abs(tm(p.t)-m);if(dd<bd){bd=dd;b=p;}}return b;};
 for(const p of local){const v=d.brand==='GROWATT'&&vendor&&!vendor.error?near(p.t):null;if(v){for(const [k,x] of Object.entries(p))if(v[k]==null&&k!=='t')v[k]=x;}else if(!(d.brand==='GROWATT'&&vt.has(p.t)))pts.push(p);}pts.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:0);
 const keys={};pts.forEach(p=>Object.entries(p).forEach(([k,v])=>{if(k==='t'||typeof v!=='number')return;const s=keys[k]||(keys[k]={min:v,max:v});s.min=Math.min(s.min,v);s.max=Math.max(s.max,v);}));
 res.json({day,vendor,points:pts,keys:Object.entries(keys).map(([k,s])=>({k,min:s.min,max:s.max,constant:s.min===s.max}))});}));
// Daily bars of one month for one inverter
app.get('/api/rms/devices/:id/month',auth(),W(async(req,res)=>{const d=await one('SELECT serial FROM rms_devices WHERE id=?',[req.params.id]);if(!d)return res.status(404).json({error:'not found'});
 const m=/^\d{4}-\d{2}$/.test(req.query.m||'')?req.query.m:istDay().slice(0,7);res.json({month:m,days:await q('SELECT day,kwh FROM rms_daily WHERE serial=? AND day LIKE ? ORDER BY day',[d.serial,m+'%'])});}));
// 5-minute history of one inverter with EVERY field the company sent (CSV, for Excel / later customer reports)
app.get('/api/rms/devices/:id/samples.csv',auth(),W(async(req,res)=>{const d=await one('SELECT id,serial,brand FROM rms_devices WHERE id=?',[req.params.id]);if(!d)return res.status(404).end();
 const days=Math.min(+(req.query.days||7),90),from=new Date(Date.now()-days*864e5).toISOString();
 const rows=await q('SELECT at,power_kw,today_kwh,total_kwh,online,state,raw_z,dict_id,raw FROM rms_samples WHERE serial=? AND at>=? ORDER BY at',[d.serial,from]);
 const flat=(o,p='',out={})=>{for(const [k,v] of Object.entries(o||{})){const n=p?p+'.'+k:k;if(v&&typeof v==='object'&&!Array.isArray(v))flat(v,n,out);else out[n]=Array.isArray(v)?JSON.stringify(v):v;}return out;};
 const recs=[];const keys=new Set();for(const r of rows){let raw=r.raw_z?await unzipRaw(r.raw_z,r.dict_id):null;if(!raw&&r.raw)try{raw=JSON.parse(r.raw);}catch(e){}
  const f=flat(raw);Object.keys(f).forEach(k=>keys.add(k));recs.push({time_ist:new Date(Date.parse(r.at)+5.5*36e5).toISOString().slice(0,19).replace('T',' '),power_kw:r.power_kw,today_kwh:r.today_kwh,total_kwh:r.total_kwh,online:r.online,state:r.state,...f});}
 const cols=['time_ist','power_kw','today_kwh','total_kwh','online','state',...[...keys].filter(k=>!['power_kw','today_kwh','total_kwh','online','state'].includes(k))];
 const esc=v=>{v=v==null?'':String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
 res.set('Content-Disposition',`attachment; filename="${d.brand}-${d.serial}-5min-${days}d.csv"`).type('text/csv').send('\ufeff'+cols.join(',')+'\n'+recs.map(r=>cols.map(c=>esc(r[c])).join(',')).join('\n'));}));
// One inverter: details + last 30 days + alert history (for the detail panel)
app.get('/api/rms/devices/:id/history',auth(),W(async(req,res)=>{const d=await one('SELECT d.*,COALESCE(p.customer,d.plant_name) customer,COALESCE(p.phone,d.site_phone) phone,COALESCE(p.pincode,d.site_pincode) pincode,COALESCE(p.address,d.site_address) address,COALESCE(p.area,d.city) area,COALESCE(d.capacity_kw,p.capacity_kw) kw FROM rms_devices d LEFT JOIN projects p ON p.ext_id=d.project_ext_id WHERE d.id=?',[req.params.id]);
 if(!d)return res.status(404).json({error:'not found'});const from=new Date(Date.now()-30*864e5).toISOString().slice(0,10);
 res.json({device:d,days:await q('SELECT day,kwh,yld,peer_median,verdict,peak_kw,peak_at,first_power_at,last_power_at,temp_max,grid_v_min,grid_v_max FROM rms_daily WHERE serial=? AND day>=? ORDER BY day',[d.serial,from]),flags:deviceFlags(d,d.raw_live,null),months:await q('SELECT month,kwh,days FROM rms_monthly WHERE serial=? ORDER BY month DESC LIMIT 12',[d.serial]),years:await q('SELECT year,kwh,days FROM rms_yearly WHERE serial=? ORDER BY year DESC',[d.serial]),
  alerts:await q('SELECT id,type,message,status,opened_at,resolved_at,resolved_by,engineer FROM alerts WHERE serial=? ORDER BY opened_at DESC LIMIT 20',[d.serial])});}));
app.get('/api/rms/devices',auth(),W(async(req,res)=>res.json((await q('SELECT d.*,COALESCE(p.customer,d.plant_name) customer,COALESCE(p.phone,d.site_phone) phone,COALESCE(p.pincode,d.site_pincode) pincode,COALESCE(p.area,d.city,(SELECT pc.area FROM pincodes pc WHERE pc.pincode=d.site_pincode)) area,COALESCE(p.lat,d.site_lat) lat,COALESCE(p.lng,d.site_lng) lng,COALESCE(d.capacity_kw,p.capacity_kw) kw,(SELECT GROUP_CONCAT(DISTINCT a.type) FROM alerts a WHERE a.serial=d.serial AND a.status=\'OPEN\') alerts FROM rms_devices d LEFT JOIN projects p ON p.ext_id=d.project_ext_id ORDER BY d.project_ext_id IS NULL DESC,d.id DESC')).map((x,_,all)=>{all._ctx=all._ctx||peerCtx(all);const {raw_plant,raw_detail,raw_live,...y}=x;y.flags=deviceFlags(x,raw_live,all._ctx);return y;}))));
app.post('/api/rms/devices',auth(['admin','manager']),W(async(req,res)=>{let {project_ext_id,brand,serial,logger_serial,capacity_kw,customer,phone,pincode}=req.body;
 serial=String(serial||'').trim();if(!serial||!RMS.BRANDS.includes(brand))return res.status(400).json({error:'brand and serial required'});
 if(project_ext_id){if(!await one('SELECT 1 x FROM projects WHERE ext_id=?',[project_ext_id]))return res.status(400).json({error:'Project ID not found'});}
 else{ // ERP not connected yet: create a temporary project from manual details
  if(!customer)return res.status(400).json({error:'Select a project OR enter customer name'});
  project_ext_id='TMP-'+serial;const pin=pincode?String(pincode).trim():null;const p=await lookupPin(pin);
  const r={ext_id:project_ext_id,customer,phone:phone||null,pincode:pin,area:p?.area??null,lat:p?.lat??null,lng:p?.lng??null,capacity_kw:capacity_kw?+capacity_kw:null,stage:'COMPLETED',stage_label:'Linked manually (RMS)',updated_at:now()};
  await q('INSERT INTO projects SET ? ON DUPLICATE KEY UPDATE ?',[r,r]);}
 try{await q('INSERT INTO rms_devices(project_ext_id,brand,serial,logger_serial,capacity_kw,added_by,added_at) VALUES(?,?,?,?,?,?,?)',[project_ext_id,brand,serial,logger_serial||null,capacity_kw?+capacity_kw:null,req.session.user.username,now()]);res.json({ok:true,project_ext_id});}
 catch(e){res.status(400).json({error:e.message});}}));
// Re-link a device to the real ERP project later (temporary project is removed)
app.put('/api/rms/devices/:id',auth(['admin','manager']),W(async(req,res)=>{const d=await one('SELECT * FROM rms_devices WHERE id=?',[req.params.id]);if(!d)return res.status(404).json({error:'not found'});
 const {project_ext_id,logger_serial,capacity_kw}=req.body;
 if(project_ext_id&&project_ext_id!==d.project_ext_id){if(!await one('SELECT 1 x FROM projects WHERE ext_id=?',[project_ext_id]))return res.status(400).json({error:'Project ID not found'});
  await q('UPDATE rms_devices SET project_ext_id=? WHERE id=?',[project_ext_id,d.id]);await q('UPDATE alerts SET project_ext_id=? WHERE serial=?',[project_ext_id,d.serial]);
  if(String(d.project_ext_id).startsWith('TMP-')&&!await one('SELECT 1 x FROM rms_devices WHERE project_ext_id=?',[d.project_ext_id]))await q('DELETE FROM projects WHERE ext_id=?',[d.project_ext_id]);}
 if(logger_serial!=null)await q('UPDATE rms_devices SET logger_serial=? WHERE id=?',[logger_serial||null,d.id]);
 if(capacity_kw!=null&&capacity_kw!=='')await q('UPDATE rms_devices SET capacity_kw=? WHERE id=?',[+capacity_kw,d.id]);
 res.json({ok:true});}));
app.delete('/api/rms/devices/:id',auth(['admin','manager']),W(async(req,res)=>{await q('DELETE FROM rms_devices WHERE id=?',[req.params.id]);res.json({ok:true});}));
app.get('/api/projects/search',auth(),W(async(req,res)=>{const s='%'+(req.query.q||'')+'%';res.json(await q('SELECT ext_id,customer,phone,pincode,capacity_kw FROM projects WHERE customer LIKE ? OR ext_id LIKE ? OR phone LIKE ? LIMIT 20',[s,s,s]));}));
app.get('/api/rms/area',auth(),W(async(req,res)=>{const days=+(req.query.days||30),from=istDay(-days);
 const rows=await q(`SELECT p.pincode,MAX(p.area) area,AVG(p.lat) lat,AVG(p.lng) lng,COUNT(DISTINCT d.serial) systems,SUM(COALESCE(d.capacity_kw,p.capacity_kw)) kw,
  (SELECT SUM(r.kwh) FROM rms_daily r JOIN rms_devices d2 ON d2.serial=r.serial JOIN projects p2 ON p2.ext_id=d2.project_ext_id WHERE p2.pincode=p.pincode AND r.day>=?) kwh
  FROM rms_devices d JOIN projects p ON p.ext_id=d.project_ext_id WHERE p.lat IS NOT NULL GROUP BY p.pincode`,[from]);
 res.json(rows.map(r=>({...r,kw:+r.kw||0,kwh:+r.kwh||0,kwh_per_kw_day:r.kw&&r.kwh?+(r.kwh/r.kw/days).toFixed(2):null})));}));
// ---- Auto-import (dealer account: all inverters with one token) ----
async function discoverBrand(brand,maxMs=200000){await loadSettings();const c=RMS.connectors[brand];
 const known=new Set(brand==='PVBLINK'?(await q("SELECT CONCAT(plant_id,'|',logger_serial) k FROM rms_devices WHERE brand='PVBLINK' AND raw_detail IS NOT NULL")).map(r=>r.k)
  :(await q('SELECT plant_id FROM rms_devices WHERE brand=? AND plant_id IS NOT NULL',[brand])).map(r=>String(r.plant_id)));
 const {list,complete}=await c.discover(known,maxMs);let added=0,updated=0,linked=0;const ph=v=>String(v||'').replace(/\D/g,'').slice(-10);
 for(const x of list){let loc=[x.lat||null,x.lng||null];
  const pin=(String(x.address||'').match(/\b[1-9]\d{5}\b/)||[])[0]||null;if(pin&&loc[0]==null){const p=await lookupPin(pin);if(p&&p.lat!=null)loc=[p.lat,p.lng];}
  const extra=[x.phone?ph(x.phone):null,x.address?String(x.address).slice(0,400):null,pin,x.raw_plant?JSON.stringify(x.raw_plant).slice(0,60000):null,x.raw_detail?JSON.stringify(x.raw_detail).slice(0,60000):null];
  if(!x.serial&&brand!=='PVBLINK'){await q('UPDATE rms_devices SET plant_name=?,city=?,site_lat=COALESCE(?,site_lat),site_lng=COALESCE(?,site_lng),capacity_kw=COALESCE(capacity_kw,?),raw_plant=COALESCE(?,raw_plant) WHERE brand=? AND plant_id=?',[x.plant_name,x.city,...loc,x.capacity_kw,extra[3],brand,x.plant_id]);updated++;continue;}
  // PVblink: one row per logger; reuse the row already linked to that logger
  const ex=x.serial?await one('SELECT id,project_ext_id FROM rms_devices WHERE serial=?',[x.serial]):await one('SELECT id,project_ext_id FROM rms_devices WHERE brand=? AND logger_serial=?',[brand,x.logger_serial]);
  const serial=x.serial||('PVB-'+x.logger_serial);let id;
  if(ex){id=ex.id;await q(`UPDATE rms_devices SET plant_id=?,plant_name=?,city=COALESCE(?,city),site_lat=COALESCE(?,site_lat),site_lng=COALESCE(?,site_lng),inverters=COALESCE(?,inverters),logger_serial=COALESCE(logger_serial,?),capacity_kw=COALESCE(?,capacity_kw),
   site_phone=COALESCE(?,site_phone),site_address=COALESCE(?,site_address),site_pincode=COALESCE(?,site_pincode),raw_plant=COALESCE(?,raw_plant),raw_detail=COALESCE(?,raw_detail) WHERE id=?`,[x.plant_id,x.plant_name,x.city||null,...loc,x.inverters||null,x.logger_serial,x.capacity_kw,...extra,ex.id]);updated++;}
  else{const r=await q('INSERT INTO rms_devices(project_ext_id,brand,serial,logger_serial,capacity_kw,plant_id,plant_name,city,site_lat,site_lng,inverters,source,added_by,added_at,site_phone,site_address,site_pincode,raw_plant,raw_detail) VALUES(NULL,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[brand,serial,x.logger_serial,x.capacity_kw,x.plant_id,x.plant_name,x.city||null,...loc,x.inverters||null,'AUTO','system',now(),...extra]);id=r.insertId;added++;}
  // Auto-link to the ERP project with the same customer mobile number
  if(x.phone&&!(ex&&ex.project_ext_id)){const pr=(await q("SELECT ext_id,phone FROM projects WHERE phone IS NOT NULL AND stage NOT IN ('CANCELLED','DELETED')")).find(p=>ph(p.phone)===ph(x.phone));
   if(pr){await q('UPDATE rms_devices SET project_ext_id=? WHERE id=? AND project_ext_id IS NULL',[pr.ext_id,id]);linked++;}}}
 return{found:list.length,added,updated,linked,complete};}
async function discoverDaily(){const day=istDay();await loadSettings();const res={};
 for(const b of RMS.BRANDS){if(!RMS.connectors[b].discover||!RMS.configured(b))continue;const k='discover_day_'+b;
  if((await one('SELECT v FROM kv_state WHERE k=?',[k]))?.v===day)continue; // once per day per company (first round after 12 am)
  try{const r=await discoverBrand(b,90000);res[b]=r;if(r.complete)await q('REPLACE INTO kv_state(k,v) VALUES(?,?)',[k,day]);}catch(e){res[b]={error:e.message};}}
 return Object.keys(res).length?res:null;}
app.post('/api/rms/discover/:brand',auth(['admin','manager']),W(async(req,res)=>{const b=req.params.brand;await loadSettings();
 if(!RMS.connectors[b]?.discover)return res.status(400).json({error:'Auto-import not available for '+b});if(!RMS.configured(b))return res.status(400).json({error:'Enter the '+b+' token first'});
 const r=await discoverBrand(b,40000);if(b==='PVBLINK')pollPvblink().catch(()=>{}); // live data straight away
 res.json(r);}));
// ---- Generation page data (separate from enquiry/project map) ----
app.get('/api/gen/map',auth(),W(async(req,res)=>res.json(await q(`SELECT d.id,d.brand,d.serial,d.plant_name,d.city,d.project_ext_id,COALESCE(p.customer,d.plant_name) name,p.phone,
 COALESCE(d.capacity_kw,p.capacity_kw) kw,COALESCE(p.lat,d.site_lat) lat,COALESCE(p.lng,d.site_lng) lng,d.today_kwh,d.last_power_kw,d.total_kwh,d.online,d.last_fetch,d.last_error,d.no_alerts,
 (SELECT GROUP_CONCAT(DISTINCT a.type) FROM alerts a WHERE a.serial=d.serial AND a.status='OPEN') alerts
 FROM rms_devices d LEFT JOIN projects p ON p.ext_id=d.project_ext_id`))));
// ---- Alerts: open / auto-resolve ----
const GRID_WAIT=+(process.env.GRID_FAULT_WAIT_HOURS||12),FOLLOW_HRS=+(process.env.ALERT_FOLLOWUP_HOURS||24);
async function openAlert(d,type,msg){if(await one("SELECT 1 x FROM alerts WHERE serial=? AND type=? AND status='OPEN'",[d.serial,type]))return;
 if(await one('SELECT 1 x FROM rms_devices WHERE serial=? AND no_alerts=1',[d.serial]))return; // out of warranty – no alerts
 const ask=type==='GRID'?new Date(Date.now()+GRID_WAIT*36e5).toISOString():now();
 const r=await q('INSERT INTO alerts(serial,project_ext_id,type,message,opened_at,next_ask_at) VALUES(?,?,?,?,?,?)',[d.serial,d.project_ext_id,type,String(msg).slice(0,600),now(),ask]);
 await q('INSERT INTO alert_log(alert_id,at,who,note) VALUES(?,?,?,?)',[r.insertId,now(),'SYSTEM','Alert opened: '+String(msg).slice(0,480)]);}
async function autoResolve(id,why){await q("UPDATE alerts SET status='RESOLVED',resolved_at=?,resolved_by='AUTO' WHERE id=? AND status='OPEN'",[now(),id]);await q('INSERT INTO alert_log(alert_id,at,who,note) VALUES(?,?,?,?)',[id,now(),'SYSTEM','Auto-resolved: '+why]);}
async function evalAlerts(d,r,err,fails){const hr=istHour(),daylight=hr>=9&&hr<=16,want={};
 if(err){if(fails>=3&&!/key|token|login|unauthor|credential|not configured/i.test(err))want.OFFLINE='No data from inverter/logger: '+err;}
 else{if(r.alarm){if(/grid|no.?grid|mains|island|ac.?volt|ac.?freq|utility/i.test(r.alarm))want.GRID=r.alarm;else want.FAULT=r.alarm;}
  const offMin=d.offline_since?(Date.now()-Date.parse(d.offline_since))/60000:0; // must stay offline 45 min before an alert (no false alarms from one bad reading)
  if(r.online===false&&daylight&&!want.GRID&&offMin>=+(process.env.OFFLINE_ALERT_MINUTES||45))want.OFFLINE='Inverter offline / not running in daytime for '+Math.round(offMin)+' min';}
 for(const [t,m] of Object.entries(want))await openAlert(d,t,m);
 for(const a of await q("SELECT * FROM alerts WHERE serial=? AND status='OPEN' AND type IN ('FAULT','GRID','OFFLINE')",[d.serial])){
  if(want[a.type])continue;if(a.type==='OFFLINE'&&r&&r.online===false)continue; // still offline – keep the alert (and its follow-up history)
  if(err&&a.type!=='OFFLINE')continue;if(err&&fails>=3)continue;await autoResolve(a.id,'inverter back to normal');}}
// Save one reading: latest values on the device, every field the cloud returned (raw_live), a 5-minute sample, daily kWh, alerts
// Run fn over items with at most n in flight; stop starting new ones after a rate-limit reply
async function runPool(items,n,fn){let i=0,stop=false;const run=async()=>{while(!stop&&i<items.length){const it=items[i++];try{await fn(it);}catch(e){if(e&&e.rate)stop=true;}}};
 await Promise.all(Array.from({length:Math.max(1,Math.min(n,items.length))},run));return !stop;}
// How many requests at the same time per company (Growatt blocks parallel callers, so 1)
const CONC=b=>+(process.env[b+'_CONCURRENCY']||{GROWATT:1,PVBLINK:6,SOLARMAN:5,SUNGROW:5}[b]||3);
// Read a number from any vendor's raw data (PVblink live fields, Growatt plant data / inverter live data)
function rawNum(raw,keys){if(!raw)return null;const o=typeof raw==='string'?(()=>{try{return JSON.parse(raw)}catch(e){return null}})():raw;if(!o)return null;
 const L=(o.plant_data||o.inverter_live)?{...(o.plant_data||{}),...(o.inverter_live||{})}:o;for(const k of keys){const v=parseFloat(L[k]);if(!isNaN(v))return v;}return null;}
const T_KEYS=['inverterTemperature','temperature','temp1'],GV_KEYS=['gridVoltage','aphaseGridVoltage','vacr','vac1'],HZ_KEYS=['gridHz','aphaseGridFrequency','fac'];
// "Suspicious" checks on the latest full data of one inverter -> [{lvl:'high'|'warn', t:'…'}]
function deviceFlags(d,raw,ctx){const f=[],n=k=>rawNum(raw,k),on=d.online===1;let o=null;try{o=typeof raw==='string'?JSON.parse(raw):raw;}catch(e){}
 const t=n(T_KEYS);if(t!=null){if(t>=75)f.push({lvl:'high',t:`Inverter very hot: ${t} °C`});else if(t>=65)f.push({lvl:'warn',t:`Inverter warm: ${t} °C`});}
 const gv=n(GV_KEYS);if(on&&gv!=null&&gv>0){if(gv>260)f.push({lvl:'high',t:`Grid voltage high: ${gv} V`});else if(gv<190)f.push({lvl:'high',t:`Grid voltage low: ${gv} V`});else if(gv>250)f.push({lvl:'warn',t:`Grid voltage near limit: ${gv} V`});}
 const hz=n(HZ_KEYS);if(on&&hz!=null&&hz>0&&(hz<49.5||hz>50.5))f.push({lvl:'warn',t:`Grid frequency ${hz} Hz`});
 const iso=n(['iso']);if(iso!=null&&iso>0&&iso<0.5)f.push({lvl:'high',t:`Low insulation ${iso} MΩ (leakage risk)`});
 const mp=[1,2,3,4].map(i=>({i,v:n([`pv${i}Voltage`,`vpv${i}`]),a:n([`pv${i}Amp`,`ipv${i}`])})).filter(x=>x.v!=null&&x.v>80&&x.a!=null);
 if(on&&mp.length>=2){const a=mp.map(x=>x.a),mx=Math.max(...a);if(mx>=2&&Math.min(...a)<mx*0.6)f.push({lvl:'warn',t:'MPPT imbalance: '+mp.map(x=>`PV${x.i} ${x.a} A`).join(' / ')});}
 const st=[1,2,3,4,5,6].map(i=>({i,a:n([`st${i}Current`,`currentString${i}`])})).filter(x=>x.a!=null&&x.a>=0);
 if(on&&st.length>=2){const a=st.map(x=>x.a),mx=Math.max(...a);if(mx>=2&&Math.min(...a)<mx*0.6)f.push({lvl:'warn',t:'String imbalance: '+st.map(x=>`S${x.i} ${x.a} A`).join(' / ')});}
 const lim=o&&parseFloat(String(o.statusPercentageOutputPower||'').replace('%',''));if(lim&&lim<100)f.push({lvl:'warn',t:`Output limited to ${lim}%`});
 if(on&&o&&o.createdOn){const ts=Date.parse(String(o.createdOn).replace(' ','T')+'+05:30');if(!isNaN(ts)&&Date.now()-ts>45*60e3)f.push({lvl:'warn',t:'Inverter data is old (last reading '+String(o.createdOn).slice(11,16)+')'});}
 if(ctx&&ctx.median&&d.kw&&d.today_kwh!=null&&on){const y=d.today_kwh/d.kw;if(y<ctx.median*0.6)f.push({lvl:'warn',t:`Low today: ${y.toFixed(2)} kWh/kW vs ${ctx.median.toFixed(2)} for others`});}
 return f;}
function peerCtx(devs){const h=new Date(Date.now()+5.5*36e5).getUTCHours();if(h<13)return{};const y=devs.filter(x=>x.online===1&&x.kw&&x.today_kwh!=null).map(x=>x.today_kwh/x.kw).sort((a,b)=>a-b);
 return{median:y.length>=5?y[y.length>>1]:null};}
// Every field of every 5-minute reading is kept (90 days), compressed with a per-company dictionary of field names (~6x smaller)
const zlib=require('zlib');const ZD={};
async function zdict(vendor,sampleJson){if(ZD[vendor])return ZD[vendor];let r=await one('SELECT id,dict FROM rms_zdict WHERE vendor=? ORDER BY id LIMIT 1',[vendor]);
 if(!r&&sampleJson){const dict=Buffer.from(sampleJson+sampleJson);const ins=await q('INSERT INTO rms_zdict(vendor,dict,created_at) VALUES(?,?,?)',[vendor,dict,now()]);r={id:ins.insertId,dict};}
 return r?(ZD[vendor]={id:r.id,dict:Buffer.from(r.dict)}):null;}
const zByIdCache={};async function unzipRaw(buf,dictId){if(!buf)return null;let d=zByIdCache[dictId];if(!d){const r=await one('SELECT dict FROM rms_zdict WHERE id=?',[dictId]);d=zByIdCache[dictId]=r?Buffer.from(r.dict):Buffer.alloc(0);}
 try{return JSON.parse(zlib.inflateRawSync(Buffer.from(buf),{dictionary:d}).toString());}catch(e){return null;}}
async function saveReading(d,r){d.offline_since=r.online===false?(d.offline_since||now()):null;
 if(d.brand==='GROWATT'&&r.raw&&!r.raw.inverter_live){try{const old=d.raw_live?JSON.parse(d.raw_live):(await one('SELECT raw_live FROM rms_devices WHERE id=?',[d.id]).then(x=>x&&x.raw_live?JSON.parse(x.raw_live):null));if(old&&old.inverter_live){r.raw={...r.raw,inverter_live:old.inverter_live,inverter_live_from:old.inverter_live_from||old.at||'earlier'};}}catch(e){}}
 if(d.brand==='GROWATT'&&r.raw&&r.raw.inverter_live&&!r.raw.inverter_live_from)r.raw.at=now();const raw=r.raw?JSON.stringify(r.raw).slice(0,200000):null;
 let z=null,zid=null;if(raw){const zd=await zdict(d.brand,raw);if(zd){z=zlib.deflateRawSync(raw,{level:9,dictionary:zd.dict});zid=zd.id;}}
 await q('UPDATE rms_devices SET last_power_kw=?,today_kwh=?,total_kwh=COALESCE(?,total_kwh),online=?,last_fetch=?,last_error=?,fail_count=0,offline_since=?,raw_live=COALESCE(?,raw_live),inverter_sn=COALESCE(?,inverter_sn) WHERE id=?',
  [r.power_kw!=null?+(+r.power_kw).toFixed(3):null,r.today_kwh,r.total_kwh,r.online==null?null:(r.online?1:0),now(),r.alarm?('ALARM: '+r.alarm).slice(0,300):null,d.offline_since,r.keepLive?null:raw,r.inverter_sn||null,d.id]); // keepLive: offline reply has no live fields – keep the last full reading
 await q('INSERT INTO rms_samples(serial,at,power_kw,today_kwh,total_kwh,online,state,raw_z,dict_id) VALUES(?,?,?,?,?,?,?,?,?)',[d.serial,now(),r.power_kw,r.today_kwh,r.total_kwh,r.online==null?null:(r.online?1:0),String(r.raw?.workingState||r.alarm||'').slice(0,200)||null,z,zid]);
 if(r.today_kwh!=null){const hm=new Date(Date.now()+5.5*36e5).toISOString().slice(11,16),pk=+r.power_kw>0?+r.power_kw:null,tc=rawNum(r.raw,T_KEYS),gv=rawNum(r.raw,GV_KEYS);
  await q(`INSERT INTO rms_daily(serial,day,kwh,peak_kw,peak_at,first_power_at,last_power_at,temp_max,grid_v_min,grid_v_max) VALUES(?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE kwh=VALUES(kwh),
   peak_at=IF(COALESCE(VALUES(peak_kw),0)>COALESCE(peak_kw,0),VALUES(peak_at),peak_at),peak_kw=GREATEST(COALESCE(peak_kw,0),COALESCE(VALUES(peak_kw),0)),
   first_power_at=COALESCE(first_power_at,VALUES(first_power_at)),last_power_at=COALESCE(VALUES(last_power_at),last_power_at),
   temp_max=IF(VALUES(temp_max) IS NULL,temp_max,GREATEST(COALESCE(temp_max,-99),VALUES(temp_max))),
   grid_v_min=IF(VALUES(grid_v_min) IS NULL,grid_v_min,LEAST(COALESCE(grid_v_min,9999),VALUES(grid_v_min))),grid_v_max=IF(VALUES(grid_v_max) IS NULL,grid_v_max,GREATEST(COALESCE(grid_v_max,0),VALUES(grid_v_max)))`,
   [d.serial,istDay(),r.today_kwh,pk,pk?hm:null,pk?hm:null,pk?hm:null,tc,gv>0?gv:null,gv>0?gv:null]);}
 await evalAlerts(d,r,null,0);}
async function saveError(d,e){const f=(d.fail_count||0)+1;await q('UPDATE rms_devices SET last_error=?,last_fetch=?,fail_count=? WHERE id=?',[String(e.message).slice(0,300),now(),f,d.id]);await evalAlerts(d,null,e.message,f);}
const PVB_FAST=()=>process.env.INTERNAL_SCHEDULER!=='0'; // PVblink has its own 5-minute loop
// Idle inverters (off / 0 kW) are read less often: 10 min by day, 15 min from 7 pm to 5:30 am (IST). Force = read now.
const isNightIST=()=>{const t=new Date(Date.now()+5.5*36e5),h=t.getUTCHours()+t.getUTCMinutes()/60;return h>=19||h<5.5;};
function idleWait(){return +(process.env[isNightIST()?'IDLE_POLL_NIGHT_MIN':'IDLE_POLL_DAY_MIN']||(isNightIST()?15:10));}
function dueNow(d,force,listRow){if(force||!d.last_fetch)return true;const idle=!(+d.last_power_kw>0);if(!idle)return true;
 if(listRow&&listRow.isOnline===true&&d.online!==1)return true; // cloud says it came back -> read now
 return (Date.now()-new Date(d.last_fetch))/60000>=idleWait()-0.5;}
async function pollRMS(maxMs=240000,force=false){const t0=Date.now();await loadSettings();
 const devs=await q('SELECT * FROM rms_devices ORDER BY COALESCE(last_fetch,"") ASC');let n=0;
 const byBrand={};devs.forEach(d=>(byBrand[d.brand]=byBrand[d.brand]||[]).push(d));
 await Promise.all(Object.entries(byBrand).map(async([brand,list])=>{if(!RMS.configured(brand)||(brand==='PVBLINK'&&PVB_FAST()))return;
  const c=CONC(brand);
  const ok=await runPool(list.filter(d=>dueNow(d,force)),c,async d=>{if(Date.now()-t0>maxMs)return;
   try{const r=await RMS.connectors[brand].fetchDevice(d.serial,d);await saveReading(d,r);n++;}
   catch(e){if(e.rate)throw e;await saveError(d,e);}
   if(c===1)await new Promise(r=>setTimeout(r,800));});
  if(!ok)console.log(brand+': rate limited, stopped this round');}));return n;}
// PVblink every 5 minutes: 1 call for the whole plant list + live data per logger
let pvbRunning=false;
async function pollPvblink(force=false){if(pvbRunning)return null;await loadSettings();if(!RMS.configured('PVBLINK'))return null;pvbRunning=true;const c=RMS.connectors.PVBLINK;let n=0,errs=0;
 try{const list=await c.listAll();const byPid={};list.forEach(p=>byPid[String(p.id??p.plantId)]=p);
  const t0=Date.now(),all=await q("SELECT * FROM rms_devices WHERE brand='PVBLINK'"),devs=all.filter(d=>dueNow(d,force,byPid[String(d.plant_id)]));
  // loggers in parallel (6 in flight by default – PVblink times out when asked too fast; PVBLINK_CONCURRENCY to change)
  const ok=await runPool(devs,CONC('PVBLINK'),async d=>{const row=byPid[String(d.plant_id)];
   if(row)await q('UPDATE rms_devices SET raw_plant=? WHERE id=?',[JSON.stringify(row).slice(0,60000),d.id]);
   try{const r=await c.fetchDevice(d.serial,d,row);await saveReading(d,r);n++;}
   catch(e){if(e.rate)throw e;errs++;await saveError(d,e);}});
  await q("REPLACE INTO kv_state(k,v) VALUES('pvb_last',?)",[JSON.stringify({at:now(),plants:list.length,devices:all.length,due:devs.length,idle_skipped:all.length-devs.length,read:n,errors:errs,seconds:Math.round((Date.now()-t0)/1000),rate_limited:!ok})]);}
 catch(e){console.error('pvblink poll',e.message);}finally{pvbRunning=false;}return n;}
// Keep the 5-minute history small: full raw data 7 days, numbers 180 days
// Retention: 5-minute readings kept 90 days (full raw JSON 7 days); daily / monthly / yearly totals kept forever.
// Deletes run in small batches so the table is never locked for long, even with crores of rows.
const KEEP_SAMPLES=()=>+(process.env.SAMPLE_KEEP_DAYS||90),KEEP_RAW=()=>+(process.env.RAW_KEEP_DAYS||90);
async function compressOldRaw(){const brand={};(await q('SELECT serial,brand FROM rms_devices')).forEach(x=>brand[x.serial]=x.brand);
 for(let round=0;round<50;round++){const rows=await q('SELECT id,serial,raw FROM rms_samples WHERE raw IS NOT NULL LIMIT 2000');if(!rows.length)break;
  for(const r of rows){const zd=await zdict(brand[r.serial]||'OTHER',r.raw);await q('UPDATE rms_samples SET raw_z=?,dict_id=?,raw=NULL WHERE id=?',[zlib.deflateRawSync(r.raw,{level:9,dictionary:zd.dict}),zd.id,r.id]);}}}
async function pruneSamples(){const rawCut=new Date(Date.now()-KEEP_RAW()*864e5).toISOString(),cut=new Date(Date.now()-KEEP_SAMPLES()*864e5).toISOString();let n=0,r;
 if(KEEP_RAW()<KEEP_SAMPLES())do{r=await q('UPDATE rms_samples SET raw=NULL,raw_z=NULL WHERE raw_z IS NOT NULL AND at<? LIMIT 20000',[rawCut]);}while(r.affectedRows===20000);
await compressOldRaw(); // rows saved by the older version: compress them, never throw the data away
 do{r=await q('DELETE FROM rms_samples WHERE at<? LIMIT 20000',[cut]);n+=r.affectedRows;}while(r.affectedRows===20000);return n;}
// Monthly and yearly generation per inverter, rebuilt every night from rms_daily
async function rollupTotals(full){const from=full?'0000-00-00':(()=>{const t=new Date(Date.now()+5.5*36e5);t.setUTCDate(1);t.setUTCMonth(t.getUTCMonth()-1);return t.toISOString().slice(0,10);})();
 await q('REPLACE INTO rms_monthly(serial,month,kwh,days) SELECT serial,LEFT(day,7),ROUND(SUM(kwh),3),COUNT(*) FROM rms_daily WHERE day>=? AND kwh IS NOT NULL GROUP BY serial,LEFT(day,7)',[from]);
 await q('REPLACE INTO rms_yearly(serial,year,kwh,days) SELECT serial,LEFT(month,4),ROUND(SUM(kwh),3),SUM(days) FROM rms_monthly WHERE month>=? GROUP BY serial,LEFT(month,4)',[full?'0000':from.slice(0,4)]);}
// ---- Smart performance: nearby systems + weather (Open-Meteo, free) + own 30-day normal ----
function dist(a,b,c,d){const t=Math.PI/180,x=Math.sin((c-a)*t/2)**2+Math.cos(a*t)*Math.cos(c*t)*Math.sin((d-b)*t/2)**2;return 12742*Math.asin(Math.sqrt(x));}
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const wx={};async function sunHours(lat,lng,day){const k=`${lat.toFixed(1)},${lng.toFixed(1)},${day}`;if(k in wx)return wx[k];
 try{const j=await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=shortwave_radiation_sum&timezone=Asia%2FKolkata&start_date=${day}&end_date=${day}`)).json();
  const mj=j.daily?.shortwave_radiation_sum?.[0];return wx[k]=mj!=null?mj/3.6:null;}catch(e){return wx[k]=null;}}
async function evalPerformance(day){const PR=+(process.env.EXPECTED_PR||0.75),CLEAN=+(process.env.CLEANING_RATIO||0.85),LOW=+(process.env.LOWGEN_RATIO||0.6),DAYS=+(process.env.CLEANING_DAYS||2),KM=+(process.env.PEER_RADIUS_KM||10);
 const bad=new Set((await q("SELECT serial FROM alerts WHERE status='OPEN' AND type IN ('FAULT','GRID','OFFLINE')")).map(r=>r.serial));
 const rows=(await q('SELECT r.serial,r.kwh,d.project_ext_id,COALESCE(d.capacity_kw,p.capacity_kw) kw,COALESCE(p.lat,d.site_lat) lat,COALESCE(p.lng,d.site_lng) lng FROM rms_daily r JOIN rms_devices d ON d.serial=r.serial LEFT JOIN projects p ON p.ext_id=d.project_ext_id WHERE r.day=?',[day])).filter(x=>x.kw>0&&x.kwh!=null);
 rows.forEach(x=>x.y=x.kwh/x.kw);
 for(const x of rows){if(bad.has(x.serial))continue;
  const peers=x.lat==null?[]:rows.filter(o=>o.serial!==x.serial&&!bad.has(o.serial)&&o.lat!=null&&dist(x.lat,x.lng,o.lat,o.lng)<=KM).map(o=>o.y);
  const pm=peers.length>=3?median(peers):null,psh=x.lat!=null?await sunHours(x.lat,x.lng,day):null,exp=psh!=null?psh*PR:null;
  const hist=median((await q("SELECT yld FROM rms_daily WHERE serial=? AND day<? AND day>=? AND yld IS NOT NULL AND verdict<>'CLOUDY'",[x.serial,day,new Date(new Date(day)-30*864e5).toISOString().slice(0,10)])).map(r=>r.yld));
  const ref=pm??exp,ratio=ref?x.y/ref:null,cloudy=psh!=null&&psh<3.0;let v='OK';
  if(ratio!=null&&!cloudy){if(ratio<LOW)v='LOW';else if(ratio<CLEAN)v='DIRTY';}
  if(v==='OK'&&hist&&!cloudy&&x.y<hist*CLEAN&&(pm==null||x.y<pm*0.95))v='DIRTY';
  await q('UPDATE rms_daily SET yld=?,peer_median=?,peers=?,expected=?,ratio=?,verdict=? WHERE serial=? AND day=?',[+x.y.toFixed(2),pm,peers.length,exp,ratio,cloudy?'CLOUDY':v,x.serial,day]);
  const last=(await q("SELECT verdict FROM rms_daily WHERE serial=? AND day<=? AND verdict<>'CLOUDY' ORDER BY day DESC LIMIT ?",[x.serial,day,DAYS])).map(r=>r.verdict);
  const info=`${x.y.toFixed(2)} kWh/kW; nearby avg ${pm?pm.toFixed(2):'n/a'} (${peers.length} systems); weather-expected ${exp?exp.toFixed(2):'n/a'}; own normal ${hist?hist.toFixed(2):'n/a'}`;
  if(last.length>=DAYS&&last.every(z=>z==='LOW'))await openAlert(x,'LOW_GEN',`Generation far below nearby systems for ${DAYS} days – check strings/MPPT/shading. ${info}`);
  else if(last.length>=DAYS&&last.every(z=>z==='DIRTY'||z==='LOW'))await openAlert(x,'CLEANING',`Panels likely dusty – below normal for ${DAYS} days in good weather. Suggest cleaning / AMC. ${info}`);
  if(v==='OK'&&!cloudy)for(const a of await q("SELECT id FROM alerts WHERE serial=? AND status='OPEN' AND type IN ('CLEANING','LOW_GEN')",[x.serial]))await autoResolve(a.id,'generation back to normal ('+info+')');}}
// ---- Alert follow-up Q&A ----
async function questionFor(a){
 if(a.type==='GRID'){const same=a.pincode?(await one("SELECT COUNT(*) c FROM alerts x JOIN projects p ON p.ext_id=x.project_ext_id WHERE x.type='GRID' AND x.status='OPEN' AND p.pincode=?",[a.pincode])).c:1;
  const h=Math.round((Date.now()-new Date(a.opened_at))/36e5);
  return{q:`Grid fault for ${h} hours${same>1?` (${same} systems in this pincode also down – likely area power cut)`:' (only this system – nearby systems running)'}. No engineer needed for a power cut. Call the customer: is there electricity at the house?`,
   options:['Area power cut – wait','Customer MCB / isolator was off – switched on','Meter / DISCOM issue – customer to contact DISCOM','Power is there but inverter shows grid fault – send engineer']};}
 if(a.type==='CLEANING'&&!a.last_answer)return{q:'Panels likely need cleaning. What action?',options:['Customer has AMC – cleaning scheduled','Offered paid cleaning / AMC','Customer will clean themselves','Customer declined','Checked – not dust (shading / other issue)']};
 if(!a.last_answer)return{q:'Has a service engineer been assigned for this alert?',options:['Yes – engineer assigned','No – will assign today','Fixed remotely / customer guided','Customer-side issue (Wi-Fi / power cut / MCB off)','Not needed – false alert']};
 const h=Math.round((Date.now()-new Date(a.last_answer_at))/36e5);
 return{q:`Last time ${a.last_answer_by} answered "${a.last_answer}" (${h} hours ago). The alert is still not resolved – why?`,
  options:['Engineer visited – spare part awaited','Engineer not reached yet – visit scheduled','Customer not available','Need to reassign engineer','Escalate to inverter company','Issue fixed – waiting for data to update']};}
app.get('/api/alerts',auth(),W(async(req,res)=>{const st=req.query.status==='RESOLVED'?'RESOLVED':'OPEN',t=now();
 const rows=await q('SELECT a.*,COALESCE(p.customer,d.plant_name) customer,p.phone,p.pincode,COALESCE(p.area,d.city) area,d.brand FROM alerts a LEFT JOIN projects p ON p.ext_id=a.project_ext_id LEFT JOIN rms_devices d ON d.serial=a.serial WHERE a.status=? ORDER BY a.opened_at DESC LIMIT 500',[st]);
 for(const a of rows){a.round=a.rnd;a.due=a.status==='OPEN'&&a.next_ask_at<=t;if(a.status==='OPEN')a.question=await questionFor(a);a.age_hrs=Math.round((Date.now()-new Date(a.opened_at))/36e5);}
 res.json(rows.sort((x,y)=>(y.due-x.due)||(y.rnd-x.rnd)));}));
app.get('/api/alerts/count',auth(),W(async(req,res)=>{const r=await one("SELECT COUNT(*) open,SUM(next_ask_at<=?) due FROM alerts WHERE status='OPEN'",[now()]);res.json({open:+r.open,due:+(r.due||0)});}));
app.get('/api/alerts/:id/log',auth(),W(async(req,res)=>res.json(await q('SELECT * FROM alert_log WHERE alert_id=? ORDER BY at',[req.params.id]))));
app.post('/api/alerts/:id/answer',auth(),W(async(req,res)=>{const a=await one('SELECT a.*,p.pincode FROM alerts a LEFT JOIN projects p ON p.ext_id=a.project_ext_id WHERE a.id=?',[req.params.id]);
 if(!a||a.status!=='OPEN')return res.status(400).json({error:'alert not open'});const {answer,note,engineer}=req.body;if(!answer)return res.status(400).json({error:'answer required'});
 const u=req.session.user.name||req.session.user.username,qq=(await questionFor(a)).q;
 await q('INSERT INTO alert_log(alert_id,at,who,question,answer,note) VALUES(?,?,?,?,?,?)',[a.id,now(),u,qq.slice(0,500),answer,note||null]);
 const next=new Date(Date.now()+(a.type==='GRID'&&/power cut|wait/i.test(answer)?GRID_WAIT:FOLLOW_HRS)*36e5).toISOString();
 await q('UPDATE alerts SET last_answer=?,last_answer_by=?,last_answer_at=?,next_ask_at=?,rnd=rnd+1,engineer=COALESCE(?,engineer) WHERE id=?',[(answer+(note?' – '+note:'')).slice(0,400),u,now(),next,engineer||null,a.id]);
 res.json({ok:true,next_ask_at:next});}));
// Out of warranty: stop all alerts for this inverter (data is still collected). out=false turns alerts back on.
app.post('/api/rms/warranty',auth(['admin','manager']),W(async(req,res)=>{const {serial,out}=req.body||{};const u=req.session.user.name||req.session.user.username;
 if(!serial||!await one('SELECT 1 x FROM rms_devices WHERE serial=?',[serial]))return res.status(404).json({error:'inverter not found'});
 await q('UPDATE rms_devices SET no_alerts=?,no_alerts_reason=?,no_alerts_by=?,no_alerts_at=? WHERE serial=?',[out?1:0,out?'OUT_OF_WARRANTY':null,u,now(),serial]);let closed=0;
 if(out)for(const a of await q("SELECT id FROM alerts WHERE serial=? AND status='OPEN'",[serial])){await q("UPDATE alerts SET status='RESOLVED',resolved_at=?,resolved_by=? WHERE id=?",[now(),u,a.id]);
  await q('INSERT INTO alert_log(alert_id,at,who,note) VALUES(?,?,?,?)',[a.id,now(),u,'Out of warranty – alerts stopped for this inverter']);closed++;}
 res.json({ok:true,closed});}));
app.post('/api/alerts/:id/resolve',auth(['admin','manager','engineer']),W(async(req,res)=>{const u=req.session.user.name||req.session.user.username;
 await q("UPDATE alerts SET status='RESOLVED',resolved_at=?,resolved_by=? WHERE id=? AND status='OPEN'",[now(),u,req.params.id]);
 await q('INSERT INTO alert_log(alert_id,at,who,note) VALUES(?,?,?,?)',[req.params.id,now(),u,'Manually resolved: '+(req.body.note||'')]);res.json({ok:true});}));
// Diagnose one inverter: shows the raw reply from the inverter company
app.get('/api/rms/debug/:id',auth(['admin','manager']),W(async(req,res)=>{await loadSettings();const d=await one('SELECT * FROM rms_devices WHERE id=?',[req.params.id]);if(!d)return res.status(404).json({error:'not found'});
 if(!RMS.configured(d.brand))return res.json({ok:false,message:d.brand+' credentials not saved'});
 try{const r=await RMS.connectors[d.brand].fetchDevice(d.serial,d);res.json({ok:true,used:d.plant_id?'plant '+d.plant_id:'serial '+d.serial,power_kw:r.power_kw,today_kwh:r.today_kwh,total_kwh:r.total_kwh,raw:JSON.stringify(r.raw).slice(0,1500)});}
 catch(e){res.json({ok:false,used:d.plant_id?'plant '+d.plant_id:'serial '+d.serial,message:e.message});}}));
app.post('/api/rms/refresh',auth(['admin','manager']),(req,res)=>{pollRMS(240000,true).catch(console.error);pollPvblink(true).catch(console.error);res.json({ok:true});});
app.post('/api/rms/devices/:id/refresh',auth(['admin','manager','engineer']),W(async(req,res)=>{await loadSettings();const d=await one('SELECT * FROM rms_devices WHERE id=?',[req.params.id]);if(!d)return res.status(404).json({error:'not found'});
 if(!RMS.configured(d.brand))return res.json({ok:false,message:'API key for '+d.brand+' not set'});
 try{const r=await RMS.connectors[d.brand].fetchDevice(d.serial,d);await saveReading(d,r);res.json({ok:true,power_kw:r.power_kw,today_kwh:r.today_kwh,online:r.online});}
 catch(e){await saveError(d,e);res.json({ok:false,message:e.message});}}));
app.post('/api/rms/evaluate',auth(['admin','manager']),W(async(req,res)=>{const day=req.body?.day||istDay();await evalPerformance(day);res.json({ok:true,day});}));
// ---- CRON (shared hosting: app sleeps, so cPanel cron calls this every 15 min) ----
let running=false;
app.get('/api/admin/keys',auth(['admin']),(req,res)=>{const host=req.get('host');res.json({cron_command:`curl -s "https://${host}/cron/tick?key=${CRON_KEY}" > /dev/null`,erp_api_key:ERP_KEY,erp_base_url:`https://${host}/erp/v1`});});
app.get('/api/bg-status',auth(),W(async(req,res)=>{const r=await one("SELECT v FROM kv_state WHERE k='last_tick'");res.json({last_tick:r?r.v:null});}));
async function runTick(force){if(running)return{skipped:'already running'};running=true;
 try{const lt=await one("SELECT v FROM kv_state WHERE k='last_tick'");if(lt&&Date.now()-Date.parse(lt.v)<12*60e3&&!force){running=false;return({skipped:'ran '+Math.round((Date.now()-Date.parse(lt.v))/60000)+' min ago'});}}catch(e){running=false;throw e;}
 const out={},t0=Date.now();try{await q("REPLACE INTO kv_state(k,v) VALUES('last_tick',?)",[new Date().toISOString()]);out.discovered=await discoverDaily();out.polled=await pollRMS(Math.max(30000,(+(process.env.CRON_MAX_SECONDS||240))*1000-(Date.now()-t0)));out.purged=await purgeGone();{const rd=await one("SELECT v FROM kv_state WHERE k='rollup_day'");if(istHour()>=1&&rd?.v!==istDay()){await q("REPLACE INTO kv_state(k,v) VALUES('rollup_day',?)",[istDay()]);
   const full=!(await one('SELECT 1 x FROM rms_monthly LIMIT 1'));await rollupTotals(full).catch(e=>console.error('rollup',e.message));out.pruned=await pruneSamples().catch(()=>0);}}out.located=await fillMissingLocations();out.geocoded=await geocodeBatch(15);out.sites_geocoded=await geocodeSites(8);
  {const slot=pullSlot(await pullEvery()),lp=await one("SELECT v FROM kv_state WHERE k='erp_pull_slot'");if(!lp||lp.v!==slot){await q("REPLACE INTO kv_state(k,v) VALUES('erp_pull_slot',?)",[slot]);try{out.erp_pull=await erpPull();}catch(e){out.erp_pull={error:e.message};}}}for(const e of await q("SELECT * FROM web_enquiries WHERE erp_status='FAILED' AND created_at>? LIMIT 20",[new Date(Date.now()-3*864e5).toISOString()]))await pushToERP(e);
  const day=istDay(),done=await one("SELECT v FROM kv_state WHERE k='perf_day'");
  if(istHour()>=19&&(!done||done.v!==day)){await evalPerformance(day);await q("REPLACE INTO kv_state(k,v) VALUES('perf_day',?)",[day]);out.performance=day;}}
 finally{running=false;}return out;}
app.get('/cron/tick',W(async(req,res)=>{if(!CRON_KEY||req.query.key!==CRON_KEY)return res.status(401).json({error:'bad key'});res.json({ok:true,...await runTick(!!req.query.force)});}));
// ---- Public enquiry form (website) -> saved here + pushed to ERP ----
const hits={};
async function pushToERP(e){const url=process.env.ERP_ENQUIRY_WEBHOOK;if(!url)return;
 try{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-API-Key':process.env.ERP_WEBHOOK_KEY||''},body:JSON.stringify({ref:e.ref,customer_name:e.name,phone:e.phone,email:e.email,pincode:e.pincode,segment:e.segment,monthly_bill:e.monthly_bill,message:e.message,source:'Smart Evergreen website',created_at:e.created_at})});
  const t=(await r.text()).slice(0,300);await q('UPDATE web_enquiries SET erp_status=?,erp_response=? WHERE ref=?',[r.ok?'SENT':'FAILED',t,e.ref]);}
 catch(err){await q("UPDATE web_enquiries SET erp_status='FAILED',erp_response=? WHERE ref=?",[String(err.message).slice(0,300),e.ref]);}}
app.post('/public/enquiry',W(async(req,res)=>{const clean=v=>typeof v==='string'?v.replace(/[<>`\u0000-\u001f]/g,' ').trim():v;const b=Object.fromEntries(Object.entries(req.body||{}).map(([k,v])=>[k,clean(v)])),ip=req.ip;
 if(b.website)return res.json({ok:true}); // honeypot – bots fill hidden field
 const k=ip+':'+istDay();hits[k]=(hits[k]||0)+1;if(hits[k]>5)return res.status(429).json({error:'Too many requests today. Please call 7074833525.'});
 const phone=String(b.phone||'').replace(/\D/g,'').slice(-10)||null,pin=String(b.pincode||'').replace(/\D/g,''),email=String(b.email||'').trim().toLowerCase();
 if(!b.name||String(b.name).trim().length<2)return res.status(400).json({error:'Please enter your name'});
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return res.status(400).json({error:'Please enter a valid email address'});
 if(!phone||!/^[6-9]\d{9}$/.test(phone))return res.status(400).json({error:'Please enter a valid 10-digit mobile number'});
 const bill=String(b.monthly_bill||'').replace(/[^\d]/g,'');if(!bill||+bill<100)return res.status(400).json({error:'Please enter your average monthly electricity bill'});
 if(!/^\d{6}$/.test(pin))return res.status(400).json({error:'Please enter a valid 6-digit pincode'});
 const e={ref:'WEB-'+Date.now().toString(36).toUpperCase(),name:String(b.name).trim().slice(0,120),phone,email:email.slice(0,120),pincode:pin,segment:b.segment==='COMMERCIAL'?'COMMERCIAL':'DOMESTIC',
  monthly_bill:bill,message:String(b.message||'').slice(0,600)||null,page:String(req.get('referer')||'').slice(0,200),ip,created_at:now()};
 await q('INSERT INTO web_enquiries SET ?',[e]);
 await upsertEnquiry({enquiry_id:e.ref,customer_name:e.name,phone:e.phone,pincode:e.pincode,source:'Smart website',enquiry_date:istDay(),status:'OPEN'}); // shows on map immediately
 pushToERP(e);res.json({ok:true,ref:e.ref});}));
// ERP can also PULL website enquiries
app.get('/erp/v1/web-enquiries',erp,W(async(req,res)=>{const since=req.query.since||'1970-01-01';res.json(await q('SELECT ref,name customer_name,phone,email,pincode,segment,monthly_bill,message,created_at FROM web_enquiries WHERE created_at>? ORDER BY created_at LIMIT 500',[since]));}));
app.post('/erp/v1/web-enquiries/ack',erp,W(async(req,res)=>{const refs=arr(req.body).map(x=>x.ref||x).filter(Boolean);let n=0;if(refs.length)n=(await q("UPDATE web_enquiries SET erp_status='SENT',erp_response='pulled by ERP' WHERE ref IN (?)",[refs])).affectedRows;res.json({ok:true,acknowledged:n,received:refs.length,unknown:refs.length-n});}));
app.get('/api/web-enquiries',auth(['admin','manager','sales']),W(async(req,res)=>res.json(await q('SELECT * FROM web_enquiries ORDER BY created_at DESC LIMIT 300'))));
app.post('/api/web-enquiries/retry',auth(['admin']),W(async(req,res)=>{const l=await q("SELECT * FROM web_enquiries WHERE erp_status<>'SENT' LIMIT 100");for(const e of l)await pushToERP(e);res.json({ok:true,retried:l.length});}));
// ---- Public stats for landing page (aggregates only, no customer names/addresses) ----
let pubCache={t:0,v:null};
app.get('/public/stats',W(async(req,res)=>{if(Date.now()-pubCache.t<5*60e3&&pubCache.v)return res.json(pubCache.v);const day=istDay();
 const sys=await one('SELECT COUNT(*) n,SUM(COALESCE(d.capacity_kw,p.capacity_kw)) kw,SUM(d.total_kwh) life,SUM(d.last_power_kw) live FROM rms_devices d LEFT JOIN projects p ON p.ext_id=d.project_ext_id');
 const today=await one('SELECT SUM(kwh) k FROM rms_daily WHERE day=?',[day]);
 const proj=await one("SELECT COUNT(*) n,SUM(capacity_kw) kw FROM projects WHERE stage IN ('NET_METERING_PENDING','DOCUMENT_SENDING','COMPLETED')");
 const al=await one("SELECT COUNT(*) n,SUM(resolved_by='AUTO') auto,AVG(TIMESTAMPDIFF(MINUTE,STR_TO_DATE(LEFT(opened_at,19),'%Y-%m-%dT%H:%i:%s'),STR_TO_DATE(LEFT(resolved_at,19),'%Y-%m-%dT%H:%i:%s'))) mins FROM alerts WHERE status='RESOLVED' AND opened_at>=?",[new Date(Date.now()-30*864e5).toISOString()]);
 const openA=await one("SELECT COUNT(*) n FROM alerts WHERE status='OPEN'");
 // Area map: linked AND not-yet-linked inverters (site location from the inverter cloud / city). Grouped into ~25 km clusters; only cells with 3+ systems are shown (privacy).
 const pts=await q(`SELECT COALESCE(p.lat,d.site_lat) lat,COALESCE(p.lng,d.site_lng) lng,COALESCE(p.area,d.city) area,COALESCE(d.capacity_kw,p.capacity_kw) kw,d.today_kwh FROM rms_devices d LEFT JOIN projects p ON p.ext_id=d.project_ext_id WHERE COALESCE(p.lat,d.site_lat) IS NOT NULL`);
 const cl=[];for(const x of pts){let c=cl.find(c=>dist(c.lat/c.n,c.lng/c.n,+x.lat,+x.lng)<=25);if(!c){c={n:0,lat:0,lng:0,kw:0,today:0,kwToday:0,names:{}};cl.push(c);}
  c.n++;c.lat+=+x.lat;c.lng+=+x.lng;c.kw+=+x.kw||0;if(x.today_kwh!=null&&x.kw){c.today+=+x.today_kwh;c.kwToday+=+x.kw;}const nm=String(x.area||'').split(',')[0].trim();if(nm)c.names[nm]=(c.names[nm]||0)+1;}
 const areas=cl.filter(c=>c.n>=3).map(c=>({area:Object.entries(c.names).sort((a,b)=>b[1]-a[1])[0]?.[0]||'',lat:+(c.lat/c.n).toFixed(2),lng:+(c.lng/c.n).toFixed(2),systems:c.n,kw:Math.round(c.kw),kwh_per_kw:c.kwToday?+(c.today/c.kwToday).toFixed(2):null}));
 const life=+sys.life||0;
 pubCache={t:Date.now(),v:{systems_monitored:+sys.n||0,monitored_kw:Math.round(+sys.kw||0),live_kw:+(+sys.live||0).toFixed(1),today_kwh:Math.round(+today.k||0),lifetime_mwh:+(life/1000).toFixed(1),
  co2_tonnes:+(life*0.82/1000).toFixed(1),trees:Math.round(life*0.82/21),installed_projects:+proj.n||0,installed_kw:Math.round(+proj.kw||0),
  alerts_resolved_30d:+al.n||0,auto_resolved_30d:+(al.auto||0),avg_resolve_hours:al.mins?+(al.mins/60).toFixed(1):null,open_alerts:+openA.n||0,areas,updated:now()}};res.json(pubCache.v);}));
app.get('/app.js',auth(),(req,res)=>{res.set('Cache-Control','no-store');res.type('application/javascript').sendFile(path.join(__dirname,'private','app.js'));});
app.use(express.static(path.join(__dirname,'public'),{dotfiles:'deny',index:'index.html'}));
// ---- Start / CLI / First-run setup wizard ----
const crypto=require('crypto');
function setupApp(errMsg){const sa=express();sa.use(express.urlencoded({extended:false}));
 const page=(msg='',ok=false)=>`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Evergreen Field Map – Setup</title>
 <style>body{font-family:Arial;background:#1b7a3a;display:flex;justify-content:center;padding:30px}form,div.c{background:#fff;padding:24px;border-radius:8px;width:360px}label{display:block;font-size:13px;margin-top:8px}input{width:100%;padding:7px;box-sizing:border-box}button{margin-top:14px;width:100%;padding:9px;background:#1b7a3a;color:#fff;border:0;border-radius:4px}.e{color:#c62828}.s{color:#2e7d32}</style></head><body>
 ${ok?`<div class="c"><h2>Setup complete ✅</h2><p class="s">${msg}</p><p>Wait 10 seconds, then <a href="/">open the app</a> and login.</p></div>`:
 `<form method="post" action="/setup"><h2 style="color:#1b7a3a;margin-top:0">Evergreen Field Map<br><small>Database connection</small></h2>
 ${msg?`<p class="e">${msg}</p>`:''}<b>MySQL database (from cPanel)</b>
 <label>Database host</label><input name="DB_HOST" value="localhost"><label>Database name</label><input name="DB_NAME" required>
 <label>Database user</label><input name="DB_USER" required><label>Database password</label><input name="DB_PASSWORD" type="password" required>
 ${process.env.DB_PASSWORD?'<label>CURRENT saved database password (security check)</label><input name="CUR_PASS" type="password" required>':''}
 <br><br><b>Admin login</b> <small>(leave empty if you already created one – your data is kept)</small><label>Your name</label><input name="ADMIN_NAME" value="Suva"><label>Username</label><input name="ADMIN_USER">
 <label>Password (min 8 characters)</label><input name="ADMIN_PASS" type="password" minlength="8">
 <label>Office location (lat,lng)</label><input name="OFFICE_LATLNG" value="22.6470,88.4400"><button>Save &amp; start</button></form>`}</body></html>`;
 sa.get('*',(req,res)=>res.send(page((errMsg&&!/missing/i.test(errMsg)?'Database connection failed: '+errMsg:'')+`<br><small style="color:#555">Settings files looked for: ${CONFIG_FILES.map(f=>f+(CONFIG_FOUND.includes(f)?' ✅':' ✗')).join('<br>')}</small>`)));
 sa.post('/setup',async(req,res)=>{const b=req.body;
  // Settings already exist (DB just unreachable): only someone who knows the CURRENT database password may change them
  if(process.env.DB_PASSWORD&&b.CUR_PASS!==process.env.DB_PASSWORD)return res.send(page('Settings already exist. Enter the CURRENT database password to change them (protects against takeover).'));const cfg={host:b.DB_HOST||'localhost',port:3306,user:b.DB_USER,password:b.DB_PASSWORD,database:b.DB_NAME};
  try{const c=await mysql.createConnection(cfg);for(const sql of SCHEMA)await c.query(sql);
   const admins=(await c.query("SELECT COUNT(*) n FROM users WHERE role='admin' AND active=1"))[0][0].n;
   let adminMsg='Existing admin login kept.';
   if(b.ADMIN_USER&&b.ADMIN_PASS){await c.query('REPLACE INTO users(name,username,password_hash,role,active) VALUES(?,?,?,?,1)',[b.ADMIN_NAME||b.ADMIN_USER,b.ADMIN_USER,bcrypt.hashSync(b.ADMIN_PASS,10),'admin']);adminMsg=`Admin "${b.ADMIN_USER}" saved.`;}
   else if(!admins){await c.end();return res.send(page('This is a new database – please enter an admin username and password.'));}
   const rnd=()=>crypto.randomBytes(24).toString('hex');
   const key=async k=>{const r=(await c.query('SELECT v FROM kv_state WHERE k=?',[k]))[0][0];if(r)return{v:r.v,old:true};const v=rnd();await c.query('REPLACE INTO kv_state(k,v) VALUES(?,?)',[k,v]);return{v,old:false};};
   const cron=await key('cfg_cron_key'),erpk=await key('cfg_erp_key');await c.end();
   const lines=[`DB_HOST=${cfg.host}`,`DB_NAME=${cfg.database}`,`DB_USER=${cfg.user}`,`DB_PASSWORD=${cfg.password}`,`OFFICE_LATLNG=${b.OFFICE_LATLNG||'22.6470,88.4400'}`].join('\n')+'\n';
   const saved=[];for(const f of CONFIG_FILES){try{fs.writeFileSync(f,lines,{mode:0o600});saved.push(f);}catch(e){}}const where=saved.join('<br>');
   const host=req.get('host');
   res.send(page(`Database connected. ${adminMsg}<br>${cron.old?'<b>Your existing cron command and ERP key are unchanged</b> – nothing to update.':'<b>New keys created – copy these:</b>'}<br><br>Cron command (every 15 min):<br><code style="font-size:11px;word-break:break-all">curl -s "https://${host}/cron/tick?key=${cron.v}" &gt; /dev/null</code><br><br>ERP API key: <code style="word-break:break-all">${erpk.v}</code><br><br><small>Admins can see these any time in the app: API Docs tab.<br>Settings saved to:<br>${where||'(could not save – use Hostinger environment variables)'}<br><b>Safest:</b> also add DB_HOST, DB_NAME, DB_USER, DB_PASSWORD as Environment variables in Hostinger app settings – then this page never comes back.</small>`,true));
   setTimeout(()=>process.exit(0),1500);
  }catch(e){res.send(page('Could not connect: '+e.message+'. Check database name, user and password (user must be added to the database with ALL PRIVILEGES).'));}});
 sa.listen(PORT,()=>console.log('Setup wizard running on port',PORT));}
(async()=>{
 if(!process.env.DB_NAME||!process.env.DB_USER)return setupApp('missing');
 // Settings exist: a DB hiccup right after redeploy must NOT show the setup page – retry for ~1 minute first
 for(let i=1;;i++){try{await initDB();break;}catch(e){console.error('DB failed (try '+i+'):',e.message);
  if(i>=6||/access denied|unknown database/i.test(e.message))return setupApp(e.message);await new Promise(r=>setTimeout(r,10000));}}
 await loadSettings();
 const keyFromDB=async(k,envv)=>{const r=await one('SELECT v FROM kv_state WHERE k=?',[k]);if(envv){if(!r||r.v!==envv)await q('REPLACE INTO kv_state(k,v) VALUES(?,?)',[k,envv]);return envv;}
  if(r)return r.v;const v=crypto.randomBytes(24).toString('hex');await q('REPLACE INTO kv_state(k,v) VALUES(?,?)',[k,v]);return v;};
 CRON_KEY=await keyFromDB('cfg_cron_key',process.env.CRON_KEY);ERP_KEY=await keyFromDB('cfg_erp_key',process.env.ERP_API_KEY);
 if(process.argv.includes('--create-admin')){const [u,pw,name]=process.argv.slice(process.argv.indexOf('--create-admin')+1);
  if(!u||!pw){console.log('Usage: node server.js --create-admin <username> <password> "<Full Name>"');process.exit(1);}
  await q('REPLACE INTO users(name,username,password_hash,role,active) VALUES(?,?,?,?,1)',[name||u,u,bcrypt.hashSync(pw,10),'admin']);console.log('Admin created:',u);process.exit(0);}
 app.listen(PORT,()=>console.log('Evergreen Field Map running on port',PORT));
 // Built-in timer (default ON): keeps fetching data while the server runs, even if nobody has the app open. Hostinger cron is the backup.
 if(process.env.INTERNAL_SCHEDULER!=='0'){const tick=()=>runTick(false).catch(e=>console.error('tick',e.message));setTimeout(tick,8e3);setInterval(tick,5*60e3); // first fetch soon after the app wakes up
  const pvb=()=>pollPvblink().catch(e=>console.error('pvb',e.message));setTimeout(pvb,90e3);setInterval(pvb,5*60e3);}
})().catch(e=>{console.error('Startup failed:',e.message);setupApp(e.message);});
