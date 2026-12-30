# Inverter monitoring (RMS) inside PVERP – database design & integration guide

**For:** the developer (or Claude session) building PVERP.
**From:** the Smart Evergreen Field Map project (this repository: `server.js`, `rms.js`).
**Goal:** move the inverter monitoring (Growatt, PVblink, Deye/Solarman, Sungrow and later Microtek) into PVERP **without slowing down any other part of PVERP**. Business data such as projects, enquiries, invoices and stock must stay as fast as it is today.

---

## 1. What the monitoring does (so you know the load)

| Job | How often | What it does |
|---|---|---|
| **Plant discovery** | Daily at 12 am IST, plus a manual button | Calls each vendor's "plant list" (PVblink `GET /plant/s/list`, Growatt `/plant/list`). It creates or updates every plant and logger of the dealer account. For new PVblink plants it also calls `GET /plant/s/detail/{plantId}/{logger}` to get the customer phone and address. |
| **Live polling** | Every 5 min for running inverters. Idle ones (0 kW / offline) every 10 min by day and 15 min from 7 pm to 5:30 am | Reads the latest values of each inverter (PVblink `GET /plant/s/live/{plantId}/{logger}`). It runs in parallel: PVblink 15 at once, Deye/Sungrow 5, Growatt 1, because Growatt blocks parallel callers. |
| **Alerts** | After every reading | Opens FAULT / GRID / OFFLINE alerts and closes them automatically. OFFLINE opens only after 45 min offline in daytime. "Out of warranty" inverters never alert. |
| **Performance check** | Every evening, after 7 pm | Compares kWh/kW with nearby systems (10 km median) and the weather. Opens LOW_GEN or CLEANING alerts after 2 bad days. |

**Volume at 5,000 inverters:**
- **Readings:** 5,000 × 288 per day = **1.44 million readings a day**.
- **Numbers only:** about 60 bytes a row, so roughly **90 MB a day**.
- **Full raw JSON from the vendor:** about 2 KB, so roughly **3 GB a day**. Never keep raw JSON for every reading for long (see §5).

---

## 2. Golden rules (these keep PVERP fast)

1. **Separate schema.** Put every monitoring table in its own MySQL database (schema), e.g. `pverp_rms`, on the same server, or on another server later. PVERP's main schema (`pverp`) is not touched except for one optional link column (§4).
2. **Separate process.** Polling and discovery run in a **background worker process**, never inside the web request handlers. The web app only **reads** small summary tables.
3. **Separate DB user and pool.** The worker uses its own MySQL user (rights only on `pverp_rms`) and a small connection pool (5–10 connections). This way a slow vendor API or a burst of writes can never use up PVERP's connections.
4. **Write in batches.** Each polling round builds one multi-row `INSERT … VALUES (…),(…),…` of up to 500 rows per statement. Never one INSERT per inverter per round in a transaction that holds locks.
5. **Append-only telemetry, partitioned by time.** Delete old data by **dropping a partition**. That is instant, with no locks and no slow `DELETE … WHERE ts < …`.
6. **Hot table stays small.** One row per inverter holds the latest state (`rms_device_state`). Every screen that lists inverters reads only that table, never the big readings table.
7. **No raw JSON in list queries.** Raw vendor JSON lives in separate columns or tables and is read only when a user opens one inverter.
8. **Use proper types.** Use `DATETIME(3)` in UTC, `DECIMAL` or `DOUBLE` for numbers, and indexed normalised phone numbers. The current Field Map stores times as strings; do not copy that.
9. **No foreign-key constraints from the telemetry tables into PVERP tables.** Keep a plain indexed `project_id` column instead. Constraints add locks on PVERP's busy tables.

---

## 3. Tables (MySQL 8 / MariaDB 10.6+)

```sql
CREATE DATABASE IF NOT EXISTS pverp_rms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE pverp_rms;

-- 3.1 Vendor accounts (API keys). Encrypt secrets at application level (AES-GCM with a key from env).
CREATE TABLE rms_vendor_account (
  id            SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vendor        VARCHAR(20)  NOT NULL,          -- PVBLINK | GROWATT | SOLARMAN | SUNGROW | MICROTEK
  label         VARCHAR(80)  NOT NULL,          -- "Evergreen dealer account"
  base_url      VARCHAR(200) NULL,
  credentials   VARBINARY(2048) NOT NULL,       -- encrypted JSON {client_id, client_secret, email, password | token}
  concurrency   TINYINT UNSIGNED NOT NULL DEFAULT 5,
  active        TINYINT(1) NOT NULL DEFAULT 1,
  last_discovery_at DATETIME(3) NULL,
  last_error    VARCHAR(300) NULL,
  UNIQUE KEY uq_vendor_label (vendor, label)
) ENGINE=InnoDB;

-- 3.2 Plants = one customer site as the vendor sees it
CREATE TABLE rms_plant (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_id      SMALLINT UNSIGNED NOT NULL,
  vendor_plant_id VARCHAR(80)  NOT NULL,        -- PVblink "id", Growatt "plant_id"
  name            VARCHAR(200) NULL,
  capacity_kw     DECIMAL(8,3) NULL,
  phone_norm      CHAR(10)     NULL,            -- last 10 digits, for matching PVERP customers
  address         VARCHAR(400) NULL,
  pincode         CHAR(6)      NULL,
  lat             DECIMAL(9,6) NULL,
  lng             DECIMAL(9,6) NULL,
  project_id      BIGINT UNSIGNED NULL,         -- PVERP projects.id (NO FK constraint – see rule 9)
  link_source     ENUM('AUTO_PHONE','MANUAL') NULL,
  out_of_warranty TINYINT(1) NOT NULL DEFAULT 0,-- no alerts when 1
  raw_list        JSON NULL,                    -- latest plant-list row, everything the vendor sends
  raw_detail      JSON NULL,                    -- latest plant-detail response
  first_seen_at   DATETIME(3) NOT NULL,
  last_seen_at    DATETIME(3) NOT NULL,         -- updated by every discovery
  removed_at      DATETIME(3) NULL,             -- vendor no longer lists it
  UNIQUE KEY uq_account_plant (account_id, vendor_plant_id),
  KEY ix_project (project_id),
  KEY ix_phone (phone_norm),
  KEY ix_pincode (pincode)
) ENGINE=InnoDB;

-- 3.3 Devices = one logger / inverter inside a plant (a PVblink plant can have several loggers)
CREATE TABLE rms_device (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  plant_id       INT UNSIGNED NOT NULL,
  vendor         VARCHAR(20)  NOT NULL,
  logger_serial  VARCHAR(80)  NULL,
  inverter_serial VARCHAR(80) NULL,
  model          VARCHAR(80)  NULL,
  rated_kw       DECIMAL(8,3) NULL,
  created_at     DATETIME(3) NOT NULL,
  UNIQUE KEY uq_vendor_logger (vendor, logger_serial),
  KEY ix_plant (plant_id),
  KEY ix_inverter (inverter_serial)
) ENGINE=InnoDB;

-- 3.4 HOT table: exactly one row per device, latest values + polling schedule.
--     Every list / map / dashboard reads only this (5,000 rows = a few hundred KB).
CREATE TABLE rms_device_state (
  device_id      INT UNSIGNED PRIMARY KEY,
  power_kw       DECIMAL(9,3) NULL,
  today_kwh      DECIMAL(10,3) NULL,
  total_kwh      DECIMAL(14,3) NULL,
  online         TINYINT(1)   NULL,
  working_state  VARCHAR(40)  NULL,             -- PVblink: Running | Alarm | Severe Fault
  alarm_text     VARCHAR(300) NULL,
  temp_c         DECIMAL(5,1) NULL,
  offline_since  DATETIME(3)  NULL,
  last_reading_at DATETIME(3) NULL,             -- vendor's own timestamp (PVblink createdOn)
  last_fetch_at  DATETIME(3)  NULL,
  next_poll_at   DATETIME(3)  NOT NULL,         -- scheduling: running +5 min, idle +10/+15 min
  fail_count     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  last_error     VARCHAR(300) NULL,
  lease_until    DATETIME(3)  NULL,             -- for several workers (see §6)
  raw_live       JSON NULL,                     -- latest full live response (all ~90 PVblink fields)
  KEY ix_next_poll (next_poll_at)
) ENGINE=InnoDB;

-- 3.5 Telemetry: append-only, numbers only, partitioned by month.
CREATE TABLE rms_reading (
  device_id  INT UNSIGNED NOT NULL,
  ts         DATETIME(0)  NOT NULL,             -- UTC, rounded to the minute
  power_kw   DECIMAL(9,3) NULL,
  today_kwh  DECIMAL(10,3) NULL,
  total_kwh  DECIMAL(14,3) NULL,
  online     TINYINT(1)   NULL,
  state_code TINYINT UNSIGNED NULL,             -- 1 running, 2 alarm, 3 fault, 0 off
  PRIMARY KEY (device_id, ts)                   -- partition column must be in the PK
) ENGINE=InnoDB
PARTITION BY RANGE COLUMNS (ts) (
  PARTITION p2026_12 VALUES LESS THAN ('2027-01-01'),
  PARTITION p2027_01 VALUES LESS THAN ('2027-02-01'),
  PARTITION pmax     VALUES LESS THAN (MAXVALUE)
);
-- A nightly job adds next month's partition (REORGANIZE pmax) and DROPs partitions older than 6–12 months.

-- 3.6 Raw vendor JSON per reading – EVERYTHING the vendor returned, kept N days (default 7, setting), partitioned by day.
CREATE TABLE rms_reading_raw (
  device_id INT UNSIGNED NOT NULL,
  ts        DATETIME(0)  NOT NULL,
  raw       JSON NOT NULL,
  PRIMARY KEY (device_id, ts)
) ENGINE=InnoDB
PARTITION BY RANGE COLUMNS (ts) (
  PARTITION d20261230 VALUES LESS THAN ('2026-12-31'),
  PARTITION d20261231 VALUES LESS THAN ('2027-01-01'),
  PARTITION pmax      VALUES LESS THAN (MAXVALUE)
);
-- Nightly: add tomorrow's partition, DROP partitions older than N days. Optional – set N=0 to disable.

-- 3.7 Daily energy + performance verdict (small: 5,000 × 365 = 1.8 M rows/year)
CREATE TABLE rms_daily (
  device_id   INT UNSIGNED NOT NULL,
  day         DATE NOT NULL,
  kwh         DECIMAL(10,3) NULL,
  kwh_per_kw  DECIMAL(6,3) NULL,
  peer_median DECIMAL(6,3) NULL,                -- median kWh/kW of systems within 10 km
  peers       SMALLINT UNSIGNED NULL,
  expected    DECIMAL(10,3) NULL,
  ratio       DECIMAL(6,3) NULL,
  verdict     ENUM('OK','CLOUDY','DIRTY','LOW') NULL,
  PRIMARY KEY (device_id, day),
  KEY ix_day (day)
) ENGINE=InnoDB;

-- 3.8 Alerts and follow-up log
CREATE TABLE rms_alert (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id    INT UNSIGNED NOT NULL,
  project_id   BIGINT UNSIGNED NULL,            -- copy of rms_plant.project_id at opening time
  type         ENUM('FAULT','GRID','OFFLINE','LOW_GEN','CLEANING') NOT NULL,
  message      VARCHAR(600) NULL,
  status       ENUM('OPEN','RESOLVED') NOT NULL DEFAULT 'OPEN',
  opened_at    DATETIME(3) NOT NULL,
  resolved_at  DATETIME(3) NULL,
  resolved_by  VARCHAR(120) NULL,               -- 'AUTO' or user name
  engineer     VARCHAR(120) NULL,
  next_ask_at  DATETIME(3) NULL,                -- follow-up question every 24 h; GRID waits 12 h
  round        SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  KEY ix_open (status, next_ask_at),
  KEY ix_device_status (device_id, status),
  KEY ix_project (project_id)
) ENGINE=InnoDB;

CREATE TABLE rms_alert_log (
  id        BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  alert_id  INT UNSIGNED NOT NULL,
  at        DATETIME(3) NOT NULL,
  who       VARCHAR(120) NOT NULL,
  question  VARCHAR(500) NULL,
  answer    VARCHAR(400) NULL,
  note      VARCHAR(500) NULL,
  KEY ix_alert (alert_id)
) ENGINE=InnoDB;

-- 3.9 Ready-made summary for dashboards (rebuilt by the worker after each round; the web reads only this)
CREATE TABLE rms_summary_vendor (
  vendor        VARCHAR(20) PRIMARY KEY,
  total         INT UNSIGNED NOT NULL,
  mapped        INT UNSIGNED NOT NULL,          -- plants with project_id
  data_coming   INT UNSIGNED NOT NULL,          -- fetched in last 60 min without API error
  online_now    INT UNSIGNED NOT NULL,
  live_kw       DECIMAL(12,3) NOT NULL,
  today_kwh     DECIMAL(14,3) NOT NULL,
  open_alerts   INT UNSIGNED NOT NULL,
  last_data_at  DATETIME(3) NULL,
  top_error     VARCHAR(300) NULL,
  updated_at    DATETIME(3) NOT NULL
) ENGINE=InnoDB;

-- 3.10 Job bookkeeping (replaces kv_state)
CREATE TABLE rms_job (
  name        VARCHAR(60) PRIMARY KEY,          -- 'discover:PVBLINK', 'performance', 'prune'
  last_run_at DATETIME(3) NULL,
  last_ok_at  DATETIME(3) NULL,
  last_result JSON NULL
) ENGINE=InnoDB;
```

---

## 4. Link to PVERP projects (the only touch point)

- `rms_plant.project_id` holds PVERP's `projects.id`. Use a plain index, **no foreign key**.
- **Automatic link:** when discovery reads a plant's phone (PVblink plant detail), it normalises it to the last 10 digits. It then looks up PVERP's project with the same customer mobile number and sets `project_id` + `link_source='AUTO_PHONE'`. Only plants with `project_id IS NULL` are touched, so a manual link is never overwritten.
  - **PVERP side:** add, if not present, an indexed column `customer_phone_norm CHAR(10)` on the customers or projects table. A generated column works: `GENERATED ALWAYS AS (RIGHT(REGEXP_REPLACE(phone,'[^0-9]',''),10)) STORED`. The lookup is then one indexed query, never a scan.
- **Manual link:** a screen in PVERP lists `rms_plant WHERE project_id IS NULL`. The user picks a project and the app sets `link_source='MANUAL'`.
- **Showing monitoring on a PVERP project page:** one query by `project_id` on `rms_plant` → `rms_device` → `rms_device_state`. That is three primary-key or index lookups, which are instant.
- **Cancelled / deleted projects in PVERP:** set `rms_plant.project_id = NULL` (a PVERP hook or a nightly check). Never delete monitoring history.

---

## 5. Store EVERYTHING the vendors send – and stay fast

**Rule from the business:** every field every vendor returns is stored. Nothing is thrown away because "we don't show it yet". The screens decide later what to show. This is done without slowing anything:
- **Latest full data per device, always:** `rms_device_state.raw_live`, plus `rms_plant.raw_list` and `raw_detail`.
- **Full data of every reading for N days:** `rms_reading_raw`, default 7 days, a setting. At 5,000 inverters that is about 3 GB a day, so keep N at what the disk allows.
- **One full snapshot per device per day, forever:** `rms_daily_raw`.
  ```sql
  CREATE TABLE rms_daily_raw (device_id INT UNSIGNED NOT NULL, day DATE NOT NULL, raw JSON NOT NULL, PRIMARY KEY(device_id, day)) ENGINE=InnoDB;
  ```
- **Numbers of every reading for 6–12 months:** `rms_reading`.
- For Growatt the stored raw holds the plant list row, the plant data, the full device list and the inverter's own live data. For PVblink it holds the plant list row, the plant detail and the live data (~90 fields).
- Raw JSON is never read by list screens, only when one inverter is opened, so its size does not slow the app.

### Size and speed rules

| Data | Keep | How |
|---|---|---|
| `rms_device_state.raw_live` | Always (latest only) | Overwritten every reading |
| `rms_reading_raw` (full JSON per reading) | **7 days** by default (setting – raise if disk allows) | DROP daily partition |
| `rms_daily_raw` (one full JSON snapshot per device per day, at the evening reading) | Forever (5,000 × 2 KB ≈ 10 MB/day) | – |
| `rms_reading` (numbers, 5-min) | **6–12 months** | DROP monthly partition |
| `rms_daily` | Forever (small) | – |
| `rms_alert` / `rms_alert_log` | Forever (small) | – |

- **Charts beyond a few days:** read `rms_daily`, or an hourly roll-up (`rms_hourly`, optional), not 5-minute rows.
- **Don't recompute dashboard totals on page load:** the worker writes `rms_summary_vendor` after each round. Pages read 5 rows.
- **One upsert per round for the hot table:** use `INSERT INTO rms_device_state (…) VALUES (…),(…) ON DUPLICATE KEY UPDATE …` for the whole round, in chunks of 500.
- **Connection settings for the worker:** `innodb_flush_log_at_trx_commit` stays default, so no server change is needed. Batching alone removes the write pressure.

---

## 6. Polling engine (scales to thousands without Redis)

**1. Pick due devices**
```sql
SELECT device_id FROM rms_device_state
WHERE next_poll_at <= NOW(3) AND (lease_until IS NULL OR lease_until < NOW(3))
ORDER BY next_poll_at LIMIT 1000 FOR UPDATE SKIP LOCKED;
```
Then `UPDATE … SET lease_until = NOW(3) + INTERVAL 2 MINUTE` in the same transaction. `SKIP LOCKED` lets several worker processes share the queue safely. MySQL 8.0+ and MariaDB 10.6+ support it.

**2. Run a worker pool per vendor**
- At most `rms_vendor_account.concurrency` requests in flight: PVblink 15, Deye/Sungrow 5, Growatt 1.
- As soon as one reply returns, the next device starts.
- 5,000 PVblink devices at about 0.3 s per reply with 15 workers take about **100 s**.

**3. Bulk first**
- PVblink's plant list (1 call) already gives `isOnline`, `dailyProduction` and `alert` for **all** plants.
- Update every device's online state and today's kWh from it.
- Call the per-device live API only for devices that are due.

**4. Schedule the next poll**
- **Running** (power > 0): `next_poll_at = now + 5 min`.
- **Idle** (off or 0 kW): `now + 10 min` by day, `+ 15 min` from 19:00 to 05:30 IST.
- **Came back online:** if the plant list says an idle plant is online again, set `next_poll_at = now`.
- **Errors:** back off `min(60, 5 × 2^fail_count)` minutes.

**5. Rate limits**
- On HTTP 429, or Growatt `error_frequently_access`, stop that vendor for this round and keep the old values.
- Never mark devices as "no data" because of a rate limit.

**6. One shared login per vendor**
- Reuse the token: PVblink tokens last 12 h (`expiration` seconds in the reply).
- Make parallel requests wait for the same login promise.

**7. Manual refresh**
- **"Refresh all":** sets `next_poll_at = NOW()` for all devices.
- **"Refresh one":** polls that device immediately via an API endpoint.

Redis or another queue is only needed when there are several separate servers. Until then the `rms_device_state` table **is** the queue.

---

## 7. Vendor notes (verified against the vendors' docs)

**PVblink** – base `https://api-cloud.pvblink.com/api/pvblinkdata/v1`
- **Token:** `POST /user/exchange/token`
  - Header `Authorization: Basic base64(ClientID:ClientSecret)`.
  - Body `{"email": "...", "password": base64(password)}`.
  - Response `data.token`, `data.expiration` (seconds, 43200).
  - An unknown email returns HTTP 500 with `"user" is null`. Show that to the user as "wrong email".
- **Plant list:** `GET /plant/s/list` with header `Authorization: <token>` (raw token, no "Bearer").
  - Response `data.list[]`: `id`, `name`, `capacity`, `loggerNo[]` (array), `dailyProduction`, `totalProduction`, `powerNormalization`, `peakHoursToday`, `alert`, `dealerName`, `noOfDevice`, `isOnline`, `loggerVersionNo`, `updatedOn`.
- **Plant detail:** `GET /plant/s/detail/{id}/{logger}` returns `phone`, `address`, `monthTotal`, `yearTotal`, `total`, `powerGenerationForTheDay`, `totalGenerationInverter`.
- **Live:** `GET /plant/s/live/{id}/{logger}`
  - Returns about 90 fields: `activePower` (kW), `powerGenerationForTheDay` (kWh), `totalPowerGeneration` (kWh), `workingState` (Running / Alarm / Severe Fault), `statusErrorMessage` (JSON such as `{"32":"NoGrid"}`), `srNumber` (inverter serial), `inverterTemperature`, grid voltages and currents, `createdOn`, and more.
  - Works only while the plant is online. Otherwise use the plant-list row.
- **History:** `GET /plant/s/production/detail/{id}/{logger}/{day|month|year|total}?year=&month=&day=`.

**Growatt** – OpenAPI v1 `https://openapi.growatt.com/v1`
- **Auth:** header `token`.
- **Endpoints:** `/plant/list` (all plants, paged), `/device/list?plant_id=`, `/plant/data?plant_id=`, and per device `/device/tlx/tlx_last_data` (MIN/MIC), `/device/inverter/last_new_data`, `/device/max/max_last_data`.
- **Rate limits:**
  - Growatt blocks frequent calls (`error_code 10012`).
  - Keep at least 1.5 s between calls and do not run calls in parallel.
  - Cache the plant list for 10 min and the device list for 30 min.
- **Online/offline:** a device's `lost` flag is often missing.
  - Daytime, 0 kW and 0 kWh today → offline.
  - Power > 0, or today's kWh rising → online.

**Microtek** – API requested from Microtek (Solar Smart / Solar View / DE Cloud). Add it as a new connector with the same interface when the spec arrives.

**Connector interface** (one module per vendor; this is what `rms.js` already does):
```
listAll()            -> all plants of the account (1 call where possible)
discover(known)      -> [{vendor_plant_id, name, capacity_kw, logger_serial, phone, address, raw_list, raw_detail}]
fetchDevice(device)  -> {power_kw, today_kwh, total_kwh, online, working_state, alarm, temp_c, inverter_serial, raw}
testInfo()           -> human-readable "Connected – N plants"
```

---

## 8. Moving the data from Smart Evergreen (this app) into PVERP

| Smart Evergreen table / column | PVERP RMS table / column |
|---|---|
| `settings` (GROWATT_TOKEN, PVBLINK_* …) | `rms_vendor_account.credentials` (encrypted) |
| `rms_devices.brand, plant_id, plant_name, capacity_kw, site_phone, site_address, site_pincode, site_lat/lng, raw_plant, raw_detail, no_alerts` | `rms_plant` (one row per vendor plant) |
| `rms_devices.serial, logger_serial, inverter_sn` | `rms_device` |
| `rms_devices.project_ext_id` | `rms_plant.project_id` (look up PVERP `projects.id` by the ERP project code) |
| `rms_devices.last_power_kw, today_kwh, total_kwh, online, offline_since, last_fetch, last_error, fail_count, raw_live` | `rms_device_state` |
| `rms_samples` | `rms_reading` (+ `rms_reading_raw` for the last 2 days) |
| `rms_daily (serial, day, …)` | `rms_daily (device_id, day, …)` |
| `alerts`, `alert_log` | `rms_alert`, `rms_alert_log` (`serial` → `device_id`) |
| `kv_state` (discover_day_*, pvb_last, snapshots) | `rms_job` |

**Migration steps**
1. Create `pverp_rms` and its tables.
2. Run a one-off script that copies vendor accounts, plants, devices, state, daily and alerts.
3. Start the PVERP worker with polling **off** for one hour.
4. Compare the counts with the Field Map's RMS company table.
5. Switch polling on in PVERP and off in the Field Map (`INTERNAL_SCHEDULER=0`, remove the Hostinger cron).

---

## 9. Screens / API PVERP needs (read-only, all from small tables)

| Screen | Query source |
|---|---|
| Company table (total, mapped, data coming, online, last data, top error, Import / Test buttons) | `rms_summary_vendor` |
| Inverter list with filters (online/offline/alerts/not linked/out of warranty), search, CSV | `rms_device_state` ⨝ `rms_device` ⨝ `rms_plant` (5,000 rows, indexed) |
| Inverter panel: 30-day chart, nearby median, alert history, "All data from the inverter cloud", ↻ refresh, link to project | `rms_daily`, `rms_alert`, `rms_device_state.raw_live`, `rms_plant.raw_*` |
| Generation map (colour by health) | `rms_plant.lat/lng` + `rms_device_state` |
| Alerts with follow-up questions, "Out of warranty – stop alerts" | `rms_alert`, `rms_alert_log`, `rms_plant.out_of_warranty` |
| Project page widget "Solar system live" | by `project_id` (§4) |

**Checklist for "does not slow PVERP":** separate schema ✔, separate worker process ✔, separate DB user + small pool ✔, batch writes ✔, partitions + DROP instead of DELETE ✔, hot table + summary table for screens ✔, no raw JSON in lists ✔, no FK into PVERP tables ✔, indexed phone match ✔.
