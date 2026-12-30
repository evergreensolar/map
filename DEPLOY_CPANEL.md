# Evergreen Field Map – Deploy on cPanel shared hosting (Node.js + MySQL)

## Step 1 – Subdomain
cPanel > Domains (or Subdomains) > create e.g. `smart.evergreensolar.co.in`. Turn on free SSL (cPanel > SSL/TLS Status > Run AutoSSL).

## Step 2 – MySQL database
cPanel > MySQL Databases:
1. Create database, e.g. `fieldmap` (cPanel makes it `cpaneluser_fieldmap`).
2. Create user with a strong password.
3. Add user to database > tick **ALL PRIVILEGES**.
Tables are created automatically on first start.

## Step 3 – Upload files
cPanel > File Manager > create folder `fieldmap` in your home directory (NOT inside public_html).
Upload the zip into it and **Extract**. Do not upload `node_modules`.

## Step 4 – Node.js app
cPanel > **Setup Node.js App** > Create Application:
- Node.js version: **18 or higher** (20 recommended)
- Application mode: Production
- Application root: `fieldmap`
- Application URL: smart.evergreensolar.co.in
- Application startup file: `server.js`
Click Create, then **Run NPM Install**, then **Restart**.

## Step 5 – First-time setup in the browser (no file editing)
Open https://smart.evergreensolar.co.in – a **Setup** form appears.
Enter the database name, user and password from Step 2, and your admin username/password. Click **Save & start**.
The app tests the database, creates all tables, creates your admin login, and writes its own settings file with secure random keys.
**Copy the cron command and ERP API key shown on the success screen.**

## Step 6 – Cron job (very important on shared hosting)
cPanel > **Cron Jobs** > "Every 15 minutes" > paste the cron command from Step 5.

## Step 7 – Login
Wait 10 seconds and open the site again, then login.

## Step 8 – Set up inside the app
1. Open the subdomain, login as admin.
2. **Users** tab: add staff (admin / manager / engineer / sales).
3. **RMS / Generation** tab: enter Growatt, Deye (Solarman), Sungrow, PVblink keys > Save > Test connection.
4. **Import** tab: upload projects Excel until the ERP API is live.
5. **API Docs** tab: download spec and give to the ERP team with the ERP_API_KEY and URL `https://smart.evergreensolar.co.in/erp/v1`.

## Limits to know
- Each cron run polls inverters for up to 4 minutes. ~1000 inverters may need 2-3 runs to cover all; that is fine every 15 minutes. If your host kills long requests, lower CRON_MAX_SECONDS to 100.
- After changing `.env` or files, click **Restart** in Setup Node.js App.
- Back up the MySQL database weekly (cPanel > Backup).

## If something fails
- Blank page / 503: Setup Node.js App > check the log file (stderr.log in app folder). Most common: wrong DB password or Node version below 18.
- "Startup failed": database details in `.env` are wrong.

## Public page & WordPress
- https://smart.evergreensolar.co.in = public "Smart Evergreen Assistant" page (live totals, area map, no customer names).
- Staff login: https://smart.evergreensolar.co.in/app.html
- WordPress: create a page (e.g. /smart-monitoring) with a button or menu link to https://smart.evergreensolar.co.in, or use a redirect plugin.
- Area circles appear only where 3+ systems are monitored, for customer privacy.

## Rebuild / redeploy (Hostinger)
- Settings are saved outside the app folder (~/.evergreen-fieldmap.env) and keys are stored in the database, so a rebuild keeps everything.
- If the "Database connection" page ever appears after a rebuild: enter the same database name/user/password, leave the admin fields empty. All data stays; cron command and ERP key stay the same.
- The Setup page now lists every place it looked for the settings file (✅ found / ✗ not found), and the Setup-complete page lists where it saved it.
- If the database is briefly unreachable right after a redeploy, the app retries for about 1 minute before showing the Setup page.
- **Permanent fix (recommended):** in Hostinger's Web App settings, add Environment variables DB_HOST, DB_NAME, DB_USER, DB_PASSWORD once. Those are kept on every redeploy, so the Setup page never comes back.
- Admins can see the cron command and ERP key any time in the API Docs tab.

## Background data (app closed)
- The server fetches inverter data by itself every 15 min while it runs (built-in timer, `INTERNAL_SCHEDULER=1` by default).
- Keep the Hostinger cron as a backup (it wakes the app if Hostinger ever puts it to sleep). Both together never double-fetch: a run is skipped if one happened in the last 12 min.
- The app header shows "Inverter data updated X min ago". If it turns orange (over 40 min), the background job has stopped – check the Hostinger cron.

## Growatt online / offline
- Offline when: Growatt marks the device "lost", OR in daytime (9:30–16:30 IST) the plant shows 0 kW and 0 kWh today / kWh not rising.
- Online when: power > 0 (plant, plant list or the inverter itself) or today's kWh is rising.
- Night: shown as "Idle (night)" – no alerts at night.
- Growatt rate limit: calls are spaced 1.5 s apart (`GROWATT_GAP_MS`). If Growatt still says error_frequently_access, that round stops and old data is kept – no false "No data".
- The Test button shows the reason ("decision") for each inverter.
- An OFFLINE alert opens only after 45 minutes offline in daytime (`OFFLINE_ALERT_MINUTES`).

## Security / anti-copy (what is in place)
- Staff app code lives in `private/app.js` and is sent only to logged-in users (`/app.js`). The public `app.html` is just the login screen + a tiny loader. Keep the `private` folder in every zip / deploy.
- AI crawlers (GPTBot, ClaudeBot, CCBot, Google-Extended, PerplexityBot, Bytespider …) and website-copier tools (HTTrack, curl, wget, python, headless browsers …) get 403. Exceptions: the home page `/`, `/cron/…` (Hostinger cron uses curl) and `/erp/…` (ERP team).
- robots.txt blocks AI bots; pages send `noai, noimageai` and the staff pages `noindex`.
- Security headers: CSP, X-Frame-Options DENY (no embedding), nosniff, HSTS on HTTPS, no X-Powered-By.
- Login: 8 wrong passwords per username (or 20 per IP) → locked 15 min; new session id after login; cookie httpOnly + SameSite + Secure on HTTPS.
- Setup page: when settings already exist, the CURRENT database password is required to change them (stops a takeover if the DB is briefly down).
- Website enquiry form: HTML characters are stripped (stops script injection into the staff app).
- Server code (server.js, rms.js), database and inverter keys are never sent to browsers.
- Honest limit: anything a browser receives (HTML/CSS of the public page, the staff UI after login) can still be seen by a logged-in user or copied by a determined person. Protect logins: strong passwords, remove users who leave.

## Route planner (➜ Route planner tab)
- Start point: office, any searched place (village / town / pincode via OpenStreetMap) or a click on the map.
- Sites: search projects, enquiries, service tickets and inverter sites (name, phone, ID, pincode) or any address; reorder with ▲▼ or "Shortest order".
- Road distance and time come from the free OSRM service (router.project-osrm.org); if it is down, a straight-line estimate is shown.
- "Send route on WhatsApp" opens WhatsApp with numbered stops, phone, address, a map link per stop and the full Google Maps route (long routes are split into parts of 10 stops – a Google Maps limit).
- Routes can be saved and reopened; the Today board has "➜ Plan route" per area.

## Locations & data check
- `data/pincodes-wb.json`: India Post pincode locations for West Bengal + Sikkim (1,066 pincodes, from the MIT-licensed india-post-pincode package data). Loaded into the `pincodes` table at start; every record pushed by ERP without lat/lng gets its location from its pincode immediately. Keep the `data` folder in every deploy.
- Other pincodes: looked up on OpenStreetMap by the background job; pincodes that cannot be found are retried after 7 days.
- Survey requests that the ERP keeps as **enquiries** (status contains "survey" and not done/cancelled) are shown on the Map ("Survey requests" layer) and counted as survey pending in Area summary.
- Import tab → **Data check**: totals, how many are on the map, last ERP push per type, stage names not recognised, enquiry status values, pincodes without location, and a "Fill missing locations" button.

## PVblink (whole dealer account, automatic)
- Every night at 12 am (first background round of the day) the app calls PVblink "plant list" once: every plant and logger of the dealer account is created/updated automatically. "Import all PVblink plants now" (RMS tab) does the same on demand.
- For new plants it also reads "plant detail": customer phone and address. The phone is matched with ERP projects (same mobile) and the inverter is linked automatically; the pincode in the address gives the map location.
- Live data every 5 minutes (built-in timer): 1 plant-list call + 1 live call per logger. Offline plants (no live data) are taken from the plant list.
- Everything PVblink returns is stored: latest plant-list row, plant detail and live data on the inverter (shown in the inverter panel → "All data from the inverter cloud"), plus a 5-minute history in `rms_samples` (full raw data kept 7 days, numbers 180 days).
- Login token is reused (12 h) – a new login only when the keys change.

## Removed (planning now lives in PVERP)
Route planner, Today board, Weekly planner and Area summary tabs were removed (code and APIs). The app now opens on ⚡ Generation. RMS tab shows a per-company table: total inverters, mapped to ERP project, data coming in the last hour, online now, last data.

## Parallel reading (many inverters)
- Inverter data is read by a pool of workers that take the next inverter from the queue as soon as one reply comes back (no waiting for a whole batch).
- Workers at the same time: PVblink 15, Deye 5, Sungrow 5, Growatt 1 (Growatt blocks parallel callers; its plant list is 1 call anyway). Change with Hostinger environment variables `PVBLINK_CONCURRENCY`, `SOLARMAN_CONCURRENCY`, `SUNGROW_CONCURRENCY`, `GROWATT_CONCURRENCY`; PVblink plant details for new plants: `PVBLINK_DETAIL_CONCURRENCY` (10).
- Test: 260 PVblink plants with 0.3 s per reply → all read in 6 s, one login. 5,000 plants ≈ 100 s at 15 workers.
- If a company answers "too many requests" (HTTP 429 / error_frequently_access) the round stops and continues next round.

## Idle inverters are read less often
- An inverter that is off or gives 0 kW is read every 10 min by day and every 15 min from 7 pm to 5:30 am (IST); running inverters every 5 min. PVblink: if its plant list says an idle plant is online again, it is read at once.
- Change with `IDLE_POLL_DAY_MIN` / `IDLE_POLL_NIGHT_MIN`.
- "Refresh now" (RMS tab) reads every inverter immediately, idle ones too; "↻" on a row or in the inverter panel reads that one inverter now.

## Company page & suspicious checks
- RMS tab → click a company in the table → its own page: KPIs, all its inverters, filters (incl. "Suspicious"), search, Import / Test / Refresh. "← All companies" goes back; the page survives refresh (#rmsPage/PVBLINK).
- Suspicious checks on each inverter's latest full data: inverter temperature ≥65 °C (≥75 high), grid voltage >250/260 V or <190 V, grid frequency outside 49.5–50.5 Hz, insulation <0.5 MΩ, MPPT or string current imbalance (one <60 % of the strongest), output power limited, inverter data older than 45 min, today's kWh/kW <60 % of other systems (after 1 pm).
- rms_daily now also keeps peak kW and time, first/last power time, max inverter temperature, min/max grid voltage.

## Inverter page (3D energy flow, hover details, day picker)
- Clicking an inverter now opens its own page (`#device/<id>`, survives refresh, ← Back returns to the list).
- **3D energy flow** (three.js, loaded from unpkg in the browser – nothing to install on the server): house, roof panels, inverter + DB on the wall, grid pole. Sky, sun and lights follow India time (night shows lit windows + moon). Glowing particles run down the DC cable – more and faster with more kW. Home load and grid stay "?" (no CT). Buttons: **☀ Daylight view / 🕒 Real time**, **3D / 2D** (2D = the old drawing, for slow phones).
- **Latest values** table: last full reading of MPPT voltage/current, strings, grid V/Hz, temperature, insulation.
- **Generation chart**: hover shows time, power at that moment, kWh generated until then, plus every ticked value; ◀ ▶ / Today buttons step through any of the last 90 days.
- Company page: **Hide no data** (on by default) and **Highest generation first** with rank #1, #2 …
- PVblink offline replies no longer overwrite the last full reading.

## Energy-flow labels, Growatt inverter data, column sorting
- 3D scene: verandah fan + bulb (house is using power), amber particles DB → house always, DB → grid while solar runs, grid → house when it does not. Labels in English + Bengali say the kW of home load and grid are not known (no CT).
- Growatt: the inverter's own live data (MPPT volts/amps, temperature, grid V/Hz) is now read on every poll from 06:00 to 18:30, not only when the plant showed 0 kW. One extra Growatt call per inverter per round.
- Growatt day chart: **⬇ Full day from Growatt** button fetches that day's 5-minute inverter history straight from Growatt (`/device/tlx/tlx_data`, `/device/inverter/data` or `/device/max/max_data`), so past days show volts / amps / temperature too.
- Chart tick boxes now list every field, also ones that did not change that day.
- Company list: click any column heading (Today, Now, Size, Yield, Status …) to sort; click again to reverse. Rank #1, #2 … shown.

## Company-specific extra values on the inverter page
- **Latest values** shows the same list for every company (AC power, today / total kWh, PF, MPPT V/A/kW, grid V/A/Hz, inverter and heat-sink temperature, state), mapped from each company's own field names.
- **Extra from Growatt** appears only on Growatt inverters (MPPT energy today, DC total, running hours, month / year kWh, plant size, city, fault / warning code, model, datalogger, last update).
- **Extra from PVblink** appears only on PVblink inverters (apparent / reactive power, output limit, export / import when a meter exists, peak sun hours, kWh per kW, insulation, leakage, DC injection, running time, strings, rated power, alarms, versions, reading time).
- Field list: `docs/vendor-data-fields.html`.

## Day chart fills the whole day from the company
- If our own 5-minute readings do not cover a day (before install, missed hours, morning of the install day), the chart fills the gaps from the company's own history: **PVblink** `/plant/s/production/detail/{plant}/{logger}/day` (AC power every 5 min), **Growatt** inverter data (all fields). Cached 10 min for today, 24 h for past days.
- Chart now uses a real time axis (gaps stay gaps) and one axis per unit (kW, V, A, °C …), like the vendor portals.
- Growatt: the cached plant-list power is no longer used after 17:30 (it caused a false 2 kW after sunset).

## Device page – dashboard layout
- Left: status, System output today (bar = % of best day), last 30 days, today's running hours, checks. Centre: simple daylight 3D house (or 2D) with a strip of lifetime / size / best day / CO₂. Below: Generation chart card, then Latest values.
- Day chart shows only the generation window (first to last reading with power, ±30 min).
