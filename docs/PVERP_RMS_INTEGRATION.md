# PVERP – Inverter Monitoring (RMS) Database Design

**For:** the PVERP database / backend team (or the Claude session building PVERP).
**Scope of this document:** the **database only**: tables, columns, data types, keys, partitions, row counts, storage and retention. Screens and UI come later in a separate document.
**Source:** working system "Smart Evergreen Field Map" (`server.js`, `rms.js` in this repository). It already pulls Growatt, PVblink, Deye (Solarman) and Sungrow. Microtek will be added later.

---

## 0. Business rules this design follows

1. **Keep everything the inverter companies send.** Every field (power, volts, amps per MPPT and string, grid per phase, temperatures, faults…) is stored. Nothing is dropped because "we don't show it yet".
2. **5-minute readings are kept for 90 days**, with every field.
3. **After 90 days only totals remain:** generation per **day**, per **month** and per **year**, kept forever.
4. **Scale target:** today about 500 inverters, design for **5,000 or more**. The design is for crores of rows without slowing PVERP.
5. **PVERP must never slow down** because of monitoring. Monitoring has its own schema, its own worker process and its own DB user (§6).

---

## 1. Table overview

| # | Table | One row = | Rows (500 devices) | Rows (5,000 devices) | Kept |
|---|---|---|---|---|---|
| 1 | `rms_vendor_account` | one API account (PVblink dealer, Growatt dealer …) | < 10 | < 10 | forever |
| 2 | `rms_plant` | one customer site as the vendor lists it | ~500 | ~5,000 | forever |
| 3 | `rms_device` | one logger / inverter | ~550 | ~5,500 | forever |
| 4 | `rms_device_state` | latest values of one device (**hot table**) | ~550 | ~5,500 | 1 row per device, overwritten |
| 5 | `rms_reading` | one 5-minute reading, **all fields** | ~92,000 / day → **8.3 M** at 90 days | ~920,000 / day → **83 M** at 90 days | **90 days** (daily partitions) |
| 6 | `rms_daily` | one device × one day | 182,500 / year | 1.8 M / year | forever |
| 7 | `rms_monthly` | one device × one month | 6,000 / year | 60,000 / year | forever |
| 8 | `rms_yearly` | one device × one year | 500 / year | 5,000 / year | forever |
| 9 | `rms_alert` | one fault / offline / low-generation event | ~10–50 / day | ~100–500 / day | forever |
| 10 | `rms_alert_log` | one follow-up answer / note | small | small | forever |
| 11 | `rms_zdict` | compression dictionary per vendor | < 20 | < 20 | forever (never change a used one) |
| 12 | `rms_job` | background job bookkeeping | < 50 | < 50 | forever |
| 13 | `rms_summary_vendor` | ready-made dashboard numbers per vendor | < 10 | < 10 | overwritten |

**Readings per device per day.** A running inverter is read every 5 min. An idle one (off or 0 kW) is read every 10 min by day and every 15 min from 7 pm to 5:30 am. That gives about **185 readings per device per day** (at most 288).
- **500 devices:** 92,500 rows a day, 8.3 M rows in 90 days.
- **5,000 devices:** 925,000 rows a day, **83 M rows in 90 days**. This never grows beyond that, because day 91 is dropped every night.

---

## 2. Database and users

```sql
CREATE DATABASE pverp_rms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- web app: read-only on monitoring
CREATE USER 'pverp_rms_read'@'%'  IDENTIFIED BY '…';  GRANT SELECT ON pverp_rms.* TO 'pverp_rms_read'@'%';
-- background worker: read/write on monitoring only (never on PVERP's main schema)
CREATE USER 'pverp_rms_worker'@'%' IDENTIFIED BY '…';  GRANT SELECT,INSERT,UPDATE,DELETE,ALTER,DROP ON pverp_rms.* TO 'pverp_rms_worker'@'%';
```
**Requirements:**
- MySQL 8.0+ or MariaDB 10.6+, for partitions, `JSON` and `FOR UPDATE SKIP LOCKED`.
- InnoDB, all times in **UTC**.

---

## 3. Tables (DDL with every column)

### 3.1 `rms_vendor_account` – API accounts (10 columns)
```sql
CREATE TABLE rms_vendor_account (
  id                 SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vendor             VARCHAR(20)  NOT NULL,              -- PVBLINK | GROWATT | SOLARMAN | SUNGROW | MICROTEK
  label              VARCHAR(80)  NOT NULL,              -- e.g. 'Evergreen dealer'
  base_url           VARCHAR(200) NULL,
  credentials_enc    VARBINARY(2048) NOT NULL,           -- AES-GCM encrypted JSON (client id/secret, email, password or token)
  concurrency        TINYINT UNSIGNED NOT NULL DEFAULT 5,-- parallel requests (PVblink 15, Growatt 1)
  active             TINYINT(1) NOT NULL DEFAULT 1,
  last_discovery_at  DATETIME(3) NULL,
  last_error         VARCHAR(300) NULL,
  created_at         DATETIME(3) NOT NULL,
  UNIQUE KEY uq_vendor_label (vendor, label)
) ENGINE=InnoDB;
```

### 3.2 `rms_plant` – customer site (20 columns)
```sql
CREATE TABLE rms_plant (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_id       SMALLINT UNSIGNED NOT NULL,
  vendor_plant_id  VARCHAR(80)  NOT NULL,                -- PVblink "id", Growatt "plant_id"
  name             VARCHAR(200) NULL,
  capacity_kw      DECIMAL(8,3) NULL,
  phone_norm       CHAR(10)     NULL,                    -- last 10 digits of customer mobile (for auto-link)
  address          VARCHAR(400) NULL,
  city             VARCHAR(120) NULL,
  pincode          CHAR(6)      NULL,
  lat              DECIMAL(9,6) NULL,
  lng              DECIMAL(9,6) NULL,
  project_id       BIGINT UNSIGNED NULL,                 -- PVERP projects.id  (indexed, NO foreign key)
  link_source      ENUM('AUTO_PHONE','MANUAL') NULL,
  out_of_warranty  TINYINT(1) NOT NULL DEFAULT 0,        -- 1 = never raise alerts
  raw_list         JSON NULL,                            -- latest plant-list row, every field
  raw_detail       JSON NULL,                            -- latest plant-detail reply, every field
  first_seen_at    DATETIME(3) NOT NULL,
  last_seen_at     DATETIME(3) NOT NULL,                 -- set by every nightly discovery
  removed_at       DATETIME(3) NULL,                     -- vendor no longer lists it
  updated_at       DATETIME(3) NOT NULL,
  UNIQUE KEY uq_account_plant (account_id, vendor_plant_id),
  KEY ix_project (project_id), KEY ix_phone (phone_norm), KEY ix_pincode (pincode)
) ENGINE=InnoDB;
```

### 3.3 `rms_device` – logger / inverter (11 columns)
```sql
CREATE TABLE rms_device (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  plant_id         INT UNSIGNED NOT NULL,
  vendor           VARCHAR(20)  NOT NULL,
  logger_serial    VARCHAR(80)  NULL,
  inverter_serial  VARCHAR(80)  NULL,
  model            VARCHAR(80)  NULL,
  device_type      VARCHAR(20)  NULL,                    -- Growatt type 1/4/7 etc.
  rated_kw         DECIMAL(8,3) NULL,
  mppt_count       TINYINT UNSIGNED NULL,
  phases           TINYINT UNSIGNED NULL,                -- 1 or 3
  created_at       DATETIME(3) NOT NULL,
  UNIQUE KEY uq_vendor_logger (vendor, logger_serial),
  KEY ix_plant (plant_id), KEY ix_inverter (inverter_serial)
) ENGINE=InnoDB;
```

### 3.4 `rms_device_state` – latest values, the HOT table (22 columns)
Every list, map and dashboard reads **only this table**: about 5,500 rows, a few MB. Each reading overwrites the device's row.
```sql
CREATE TABLE rms_device_state (
  device_id        INT UNSIGNED PRIMARY KEY,
  power_kw         FLOAT NULL,
  today_kwh        FLOAT NULL,
  total_kwh        DOUBLE NULL,
  online           TINYINT(1) NULL,
  state_code       TINYINT UNSIGNED NULL,                -- 0 off, 1 running, 2 alarm, 3 fault
  working_state    VARCHAR(40)  NULL,                    -- vendor text, e.g. 'Running', 'Severe Fault'
  alarm_text       VARCHAR(300) NULL,                    -- e.g. 'NoGrid, GridVoltFault'
  temp_inverter_c  FLOAT NULL,
  offline_since    DATETIME(3) NULL,
  reading_at       DATETIME(3) NULL,                     -- vendor's own timestamp of the data
  fetched_at       DATETIME(3) NULL,                     -- when we fetched it
  next_poll_at     DATETIME(3) NOT NULL,                 -- scheduler: +5 min running, +10/15 min idle
  fail_count       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  last_error       VARCHAR(300) NULL,
  lease_owner      VARCHAR(40) NULL,                     -- worker id holding this device (multi-server)
  lease_until      DATETIME(3) NULL,
  open_alert_types VARCHAR(80) NULL,                     -- 'FAULT,OFFLINE' – denormalised for fast lists
  raw_live         JSON NULL,                            -- latest full live reply (every field)
  updated_at       DATETIME(3) NOT NULL,
  KEY ix_next_poll (next_poll_at),
  KEY ix_online (online)
) ENGINE=InnoDB;
```

### 3.5 `rms_reading` – every 5-minute reading, ALL fields, 90 days (56 columns)
- **Typed columns** hold every electrical value the vendors send. That makes charts and reports fast, with no JSON parsing.
- **Anything vendor-specific** that has no column goes into `extra_z`: compressed JSON, nothing lost.
- `FLOAT` (4 bytes) is accurate enough for telemetry and half the size of `DOUBLE`.
```sql
CREATE TABLE rms_reading (
  device_id        INT UNSIGNED NOT NULL,
  ts               DATETIME NOT NULL,                    -- UTC, rounded to the minute
  -- status
  online           TINYINT(1) NULL,
  state_code       TINYINT UNSIGNED NULL,                -- 0 off,1 running,2 alarm,3 fault
  alarm_bits       INT UNSIGNED NULL,                    -- vendor fault codes as bitmask (PVblink statusErrorMessage keys)
  -- AC output / energy
  ac_power_kw      FLOAT NULL,                           -- activePower / pac
  apparent_kva     FLOAT NULL,
  reactive_kvar    FLOAT NULL,
  power_factor     FLOAT NULL,
  output_limit_pct FLOAT NULL,
  today_kwh        FLOAT NULL,
  total_kwh        DOUBLE NULL,
  export_today_kwh FLOAT NULL,
  import_today_kwh FLOAT NULL,
  export_total_kwh DOUBLE NULL,
  import_total_kwh DOUBLE NULL,
  export_power_kw  FLOAT NULL,
  -- PV input per MPPT (up to 4)
  pv1_v FLOAT NULL, pv1_a FLOAT NULL, pv1_kw FLOAT NULL,
  pv2_v FLOAT NULL, pv2_a FLOAT NULL, pv2_kw FLOAT NULL,
  pv3_v FLOAT NULL, pv3_a FLOAT NULL, pv3_kw FLOAT NULL,
  pv4_v FLOAT NULL, pv4_a FLOAT NULL, pv4_kw FLOAT NULL,
  -- strings (up to 6)
  st1_v FLOAT NULL, st1_a FLOAT NULL, st2_v FLOAT NULL, st2_a FLOAT NULL, st3_v FLOAT NULL, st3_a FLOAT NULL,
  st4_v FLOAT NULL, st4_a FLOAT NULL, st5_v FLOAT NULL, st5_a FLOAT NULL, st6_v FLOAT NULL, st6_a FLOAT NULL,
  -- grid per phase
  grid_v_a FLOAT NULL, grid_v_b FLOAT NULL, grid_v_c FLOAT NULL,
  grid_a_a FLOAT NULL, grid_a_b FLOAT NULL, grid_a_c FLOAT NULL,
  grid_hz  FLOAT NULL,
  grid_kw  FLOAT NULL,
  -- inverter health
  temp_inverter_c  FLOAT NULL,
  temp_heatsink_c  FLOAT NULL,
  iso_mohm         FLOAT NULL,                           -- isolation resistance
  gfci_ma          FLOAT NULL,                           -- leakage current
  dci_ma           FLOAT NULL,                           -- DC injection
  -- everything else the vendor sent (vendor-specific fields), compressed
  extra_z          VARBINARY(4000) NULL,                 -- zlib deflateRaw with rms_zdict dictionary
  dict_id          SMALLINT UNSIGNED NULL,
  PRIMARY KEY (device_id, ts)                           -- partition column must be part of the PK
) ENGINE=InnoDB ROW_FORMAT=COMPRESSED KEY_BLOCK_SIZE=8
PARTITION BY RANGE COLUMNS (ts) (
  PARTITION p20261230 VALUES LESS THAN ('2026-12-31'),
  PARTITION p20261231 VALUES LESS THAN ('2027-01-01'),
  PARTITION pmax      VALUES LESS THAN (MAXVALUE)
);
```
- **Daily partitions:** about 90 live partitions. A nightly job adds tomorrow's partition and drops the one older than 90 days (§4).
- **The only index is the primary key `(device_id, ts)`.** Every query is "one device, a time range" (charts, CSV export), and that index serves it. Do **not** add more indexes; each one costs about 40 % more space and write time at 83 M rows.
- **`ROW_FORMAT=COMPRESSED`** is optional; it saves about 40–50 % disk. Skip it on MariaDB if `innodb_file_per_table` is off.

### 3.6 `rms_daily` – one row per device per day, forever (22 columns)
Written at every reading (upsert of today's row) and finalised the next morning.
```sql
CREATE TABLE rms_daily (
  device_id         INT UNSIGNED NOT NULL,
  day               DATE NOT NULL,                       -- India date
  kwh               FLOAT NULL,                          -- generation of the day
  kwh_per_kw        FLOAT NULL,                          -- kwh / capacity
  peak_kw           FLOAT NULL,
  peak_at           TIME NULL,
  first_power_at    TIME NULL,                           -- inverter woke up
  last_power_at     TIME NULL,                           -- inverter went to sleep
  gen_minutes       SMALLINT UNSIGNED NULL,              -- minutes with power > 0
  offline_minutes   SMALLINT UNSIGNED NULL,              -- daytime minutes offline
  alarm_minutes     SMALLINT UNSIGNED NULL,
  export_kwh        FLOAT NULL,
  import_kwh        FLOAT NULL,
  grid_v_min        FLOAT NULL,
  grid_v_max        FLOAT NULL,
  temp_max_c        FLOAT NULL,
  peer_median       FLOAT NULL,                          -- median kWh/kW of systems within 10 km
  peers             SMALLINT UNSIGNED NULL,
  expected_kwh      FLOAT NULL,                          -- from weather (Open-Meteo) and own 30-day normal
  ratio             FLOAT NULL,
  verdict           ENUM('OK','CLOUDY','DIRTY','LOW','NO_DATA') NULL,
  snapshot_z        VARBINARY(4000) NULL,                -- one full raw snapshot of the day (evening), compressed
  PRIMARY KEY (device_id, day),
  KEY ix_day (day)
) ENGINE=InnoDB;
```

### 3.7 `rms_monthly` and `rms_yearly` – totals, forever (9 columns each)
Rebuilt every night from `rms_daily`: the current and previous month or year are recalculated.
```sql
CREATE TABLE rms_monthly (
  device_id     INT UNSIGNED NOT NULL,
  month         DATE NOT NULL,                           -- first day of month, e.g. 2026-12-01
  kwh           DOUBLE NULL,
  days_with_data TINYINT UNSIGNED NULL,
  avg_kwh_per_kw FLOAT NULL,
  best_day_kwh  FLOAT NULL,
  peak_kw       FLOAT NULL,
  export_kwh    DOUBLE NULL,
  import_kwh    DOUBLE NULL,
  PRIMARY KEY (device_id, month), KEY ix_month (month)
) ENGINE=InnoDB;

CREATE TABLE rms_yearly (
  device_id     INT UNSIGNED NOT NULL,
  year          SMALLINT UNSIGNED NOT NULL,
  kwh           DOUBLE NULL,
  days_with_data SMALLINT UNSIGNED NULL,
  avg_kwh_per_kw FLOAT NULL,
  best_month_kwh DOUBLE NULL,
  peak_kw       FLOAT NULL,
  export_kwh    DOUBLE NULL,
  import_kwh    DOUBLE NULL,
  PRIMARY KEY (device_id, year)
) ENGINE=InnoDB;
```

### 3.8 `rms_alert` and `rms_alert_log` (14 + 7 columns)
```sql
CREATE TABLE rms_alert (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  device_id    INT UNSIGNED NOT NULL,
  project_id   BIGINT UNSIGNED NULL,                     -- copy at opening time
  type         ENUM('FAULT','GRID','OFFLINE','LOW_GEN','CLEANING') NOT NULL,
  message      VARCHAR(600) NULL,
  status       ENUM('OPEN','RESOLVED') NOT NULL DEFAULT 'OPEN',
  opened_at    DATETIME(3) NOT NULL,
  resolved_at  DATETIME(3) NULL,
  resolved_by  VARCHAR(120) NULL,                        -- 'AUTO' or user
  engineer     VARCHAR(120) NULL,
  next_ask_at  DATETIME(3) NULL,                         -- follow-up every 24 h (GRID waits 12 h)
  round        SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  last_answer  VARCHAR(400) NULL,
  updated_at   DATETIME(3) NOT NULL,
  KEY ix_open (status, next_ask_at), KEY ix_device (device_id, status), KEY ix_project (project_id)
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
```

### 3.9 Support tables
```sql
-- Compression dictionaries: one per vendor. NEVER modify a row once readings use it (add a new one instead).
CREATE TABLE rms_zdict (id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, vendor VARCHAR(20) NOT NULL, dict BLOB NOT NULL, created_at DATETIME(3) NOT NULL) ENGINE=InnoDB;

-- Job bookkeeping (nightly discovery per vendor, rollups, partition maintenance)
CREATE TABLE rms_job (name VARCHAR(60) PRIMARY KEY, last_run_at DATETIME(3) NULL, last_ok_at DATETIME(3) NULL, last_result JSON NULL) ENGINE=InnoDB;

-- Dashboard numbers, rewritten by the worker after each round (web reads 5 rows instead of scanning)
CREATE TABLE rms_summary_vendor (
  vendor VARCHAR(20) PRIMARY KEY, total INT UNSIGNED NOT NULL, mapped INT UNSIGNED NOT NULL, data_coming INT UNSIGNED NOT NULL,
  online_now INT UNSIGNED NOT NULL, live_kw DOUBLE NOT NULL, today_kwh DOUBLE NOT NULL, open_alerts INT UNSIGNED NOT NULL,
  last_data_at DATETIME(3) NULL, top_error VARCHAR(300) NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB;
```

---

## 4. Retention jobs (nightly, run by the worker, never by the web app)

| Time (IST) | Job | SQL idea |
|---|---|---|
| 00:05 | Add tomorrow's reading partition | `ALTER TABLE rms_reading REORGANIZE PARTITION pmax INTO (PARTITION pYYYYMMDD VALUES LESS THAN ('…'), PARTITION pmax VALUES LESS THAN (MAXVALUE));` |
| 00:10 | Drop readings older than 90 days | `ALTER TABLE rms_reading DROP PARTITION pYYYYMMDD;`. It is **instant**, with no row-by-row DELETE and no lock on other days. |
| 00:15 | Finalise yesterday in `rms_daily` | Aggregate yesterday's rows of `rms_reading` per device: peak, minutes, min/max, plus one snapshot. |
| 00:20 | Monthly and yearly totals | `REPLACE INTO rms_monthly … SELECT … FROM rms_daily WHERE day >= first day of previous month GROUP BY device_id, month`, then the same into `rms_yearly`. |
| 00:30 | Plant discovery per vendor | Plant list (1 call per account), plus detail for new plants only. Auto-link by `phone_norm`. |

`rms_daily`, `rms_monthly`, `rms_yearly`, `rms_alert*`, `rms_plant` and `rms_device` are **never deleted**.

---

## 5. Storage estimate

**`rms_reading`:**
- **Typed columns:** about 52 × 4 bytes = 210 bytes.
- **`extra_z`:** about 100–250 bytes (PVblink's ~90 fields compress about 6× with the dictionary).
- **Row overhead:** about 30 bytes.
- **Total:** about **350–450 bytes a row**, or about 250 bytes with `ROW_FORMAT=COMPRESSED`.

| | 500 devices | 5,000 devices |
|---|---|---|
| `rms_reading` rows (90 days) | 8.3 M | 83 M |
| `rms_reading` size (90 days) | **3–4 GB** (≈2 GB compressed) | **30–40 GB** (≈20 GB compressed) |
| `rms_daily` per year | 182,500 rows ≈ 60 MB (with snapshot) | 1.8 M rows ≈ 600 MB |
| `rms_monthly` + `rms_yearly` per year | < 1 MB | ≈ 5 MB |
| Everything else | < 50 MB | < 300 MB |
| **Disk to plan (data + indexes + binlog + 30 % free)** | **≈ 10 GB** | **≈ 80–100 GB** |

**Hosting note:** shared hosting (Hostinger web plans) usually limits a MySQL database to a few GB. From roughly 500–1,000 devices with 90-day full data, use a **VPS or managed MySQL** (e.g. 4 vCPU / 8–16 GB RAM / 200 GB SSD for 5,000 devices) with `innodb_buffer_pool_size` ≈ 60 % of RAM.

---

## 6. Never crash, never slow PVERP – database side

1. **Separate schema `pverp_rms`.** Monitoring never locks or fills PVERP's main tables. The only link is `rms_plant.project_id`, an index without a foreign key.
2. **Write path:**
   - Only the **worker** writes.
   - It writes in **batches**: one multi-row `INSERT INTO rms_reading VALUES (…),(…)…` of up to 500 rows, and one multi-row upsert into `rms_device_state` per round.
   - The worker's connection pool is small (5–10), so it can never use up PVERP's connections.
3. **Read path:** web servers read only `rms_device_state`, `rms_summary_vendor`, `rms_daily`, `rms_monthly`, `rms_yearly` and alerts. These tables are small and indexed. `rms_reading` is read only for one device and one time range (chart / CSV).
4. **Many servers:**
   - **Web servers are stateless,** with sessions in DB or Redis. They sit behind a load balancer, so add servers as traffic grows.
   - **Worker servers share the device queue** through the table itself:
     ```sql
     SELECT device_id FROM rms_device_state
     WHERE next_poll_at <= NOW(3) AND (lease_until IS NULL OR lease_until < NOW(3))
     ORDER BY next_poll_at LIMIT 500 FOR UPDATE SKIP LOCKED;
     ```
     Then `UPDATE … SET lease_owner=?, lease_until=NOW(3)+INTERVAL 2 MINUTE` in the same transaction.
   - Two or more workers never read the same device. If one worker dies, its lease expires and another takes over.
   - No Redis is needed for this.
5. **Database high availability:**
   - Run **one primary plus one read replica**. Web reads can go to the replica, and the worker writes to the primary.
   - Take daily backups (`mysqldump --single-transaction` or snapshots) and binlog point-in-time recovery.
   - Back up `rms_reading` less often, or not at all. It is re-creatable history that expires after 90 days anyway. Back up everything else daily.
6. **Protection:**
   - Set a per-query timeout for web reads (`SET SESSION MAX_EXECUTION_TIME=5000` in MySQL, or `max_statement_time` in MariaDB).
   - Monitor partition count and disk space, and alert at 70 % disk.

---

## 7. Vendor field → column mapping

| Column | PVblink live field | Growatt field |
|---|---|---|
| `ac_power_kw` | `activePower` (kW) | `pac` (W ÷ 1000) / plant `current_power` |
| `apparent_kva` / `reactive_kvar` | `apparentPower` / `reactivePower` | – |
| `power_factor` | `statusPfValue` | `pf` |
| `output_limit_pct` | `statusPercentageOutputPower` | – |
| `today_kwh` / `total_kwh` | `powerGenerationForTheDay` / `totalPowerGeneration` | `eacToday` / `eacTotal` (plant: `today_energy` / `total_energy`) |
| `export_today_kwh` / `import_today_kwh` | `dayOfExportGeneration` / `dayOfPowerPurchase` | – |
| `export_total_kwh` / `import_total_kwh` | `totalExportGeneration` / `totalPurchasedElectricity` | – |
| `export_power_kw` | `actualExportPower` | – |
| `pv1_v … pv4_kw` | `pv1Voltage`, `pv1Amp`, `pv1Power` … `pv3*` | `vpv1`, `ipv1`, `ppv1` … |
| `st1_v … st6_a` | `st1Voltage`, `st1Current` … `st6*` | `vString1`, `currentString1` … |
| `grid_v_a/b/c`, `grid_a_a/b/c` | `aphaseGridVoltage` / `gridVoltage`, `aphaseGridCurrent` / `gridAmp` … `c*` | `vacr`, `vacs`, `vact`, `iacr` … |
| `grid_hz` / `grid_kw` | `gridHz` / `gridPower` | `fac` / – |
| `temp_inverter_c` / `temp_heatsink_c` | `inverterTemperature` / `heatSinkTemperature` | `temperature` / `ipmTemperature` |
| `iso_mohm` / `gfci_ma` / `dci_ma` | `iso` / `gfciRms` / `dciValue` | – |
| `state_code` / `alarm_bits` | `workingState` (Running / Alarm / Severe Fault) / keys of `statusErrorMessage` (e.g. `{"32":"NoGrid"}`) | `status` / fault codes |
| `extra_z` | all other fields (`outputPowerLimit`, versions, `reserve1-3`, `createdOn`, `srNumber` …) | plant data, device list row, all other fields |

**Rules for the mapping:**
- If a vendor sends a field that has no column, it goes into `extra_z`. Nothing is lost.
- When a new vendor (Microtek) arrives, map its fields to the same columns and put the rest in `extra_z`. Do not create new tables per vendor.

---

## 8. Moving data from the current Field Map

| Current table / columns | New table |
|---|---|
| `settings` (GROWATT_TOKEN, PVBLINK_* …) | `rms_vendor_account.credentials_enc` |
| `rms_devices` (brand, plant_id, plant_name, capacity_kw, site_phone/address/pincode/lat/lng, raw_plant, raw_detail, no_alerts, project_ext_id) | `rms_plant` (`project_ext_id` → PVERP `projects.id`) |
| `rms_devices` (serial, logger_serial, inverter_sn) | `rms_device` |
| `rms_devices` (last_power_kw, today_kwh, total_kwh, online, offline_since, last_fetch, last_error, fail_count, raw_live) | `rms_device_state` |
| `rms_samples` (at, power_kw, today_kwh, total_kwh, online, state, raw_z + dict_id) | `rms_reading` (decompress `raw_z` and fill the typed columns; rest → `extra_z`) |
| `rms_zdict` | `rms_zdict` (copy as is – old readings need the same dictionary) |
| `rms_daily`, `rms_monthly`, `rms_yearly` | same names (`serial` → `device_id`, `month` text → DATE) |
| `alerts`, `alert_log` | `rms_alert`, `rms_alert_log` |
