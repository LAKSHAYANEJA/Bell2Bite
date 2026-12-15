# k6 Load Test Harness & Benchmark Evidence (Person 1)

## Test Environment & Hardware Specifications
- **Host Hardware:** `Intel(R) Core(TM) i5-8250U CPU @ 1.60GHz` (`4` cores / `8` logical processors), `7.91 GB` RAM, Windows 11
- **Local Services:** Node.js `v24.18.1` (single Core API process), PostgreSQL `18.4` (`PG_POOL_MAX=20`), Redis (local loopback)
- **Important Scope Note:** All benchmarks below are single-host loopback measurements, not production multi-region capacity claims. `RATE_LIMIT_MAX` was raised for throughput tests and validated separately in `rate-limit-check.js` (`RATE_LIMIT_MAX=120`).

## Scripts & Request Mixes
1. `smoke.js` (`10` VUs, `10s`): Equal 25% mix per iteration across `GET /v1/meal-windows?date=2026-12-15`, `GET /v1/timetable`, `GET /v1/open-tables?limit=20&offset=0`, `GET /v1/cravegraph/insights?period=2026-W51` (`http_errors < 1%`, `timetable_calc_ms p95 < 50ms`, `cached_core_read_ms p95 < 150ms`, `open_table_discovery_ms p95 < 200ms`).
2. `normal.js` (`100` VUs, `15s`): Same 4-endpoint read mix at 100 VUs.
3. `db-write-mix.js` (`25` VUs, `15s`): Uncached DB write + live downstream HTTP stub mix (`PUT /v1/timetable`, `POST /v1/events`, and `GET /v1/discovery/restaurants` exercising a 15ms mock HTTP FastAPI + Provider adapter stub).
4. `stress.js` (`0->100->500->0` VUs, `35s`) & `stress-1000.js` (`0->200->500->1000->0` VUs, `50s`): Stress ramp on single-host loopback (`http_errors < 5%`).
5. `rate-limit-check.js` (`1` VU, `130` iterations): Verifies `RATE_LIMIT_MAX=120` returns `200` up to limit and `429 RATE_LIMITED` beyond.

## Raw Observed Outputs (`tests/load/results/`)
- [`tests/load/results/rate-limit-check.txt`](results/rate-limit-check.txt): `118` x `200`, `12` x `429` (`130/130` checks passed).
- [`tests/load/results/smoke.txt`](results/smoke.txt): `1,837` reqs (`179.77 req/s`), `0.00%` error, `cached_core_read p95 = 7.51ms`, `open_table_discovery p95 = 8.36ms`, `timetable_calc p95 = 9.52ms` (all thresholds ✓).
- [`tests/load/results/normal.txt`](results/normal.txt): `13,673` reqs (`894.49 req/s`), `0.00%` error, `cached_core_read p95 = 148.58ms` (<150ms ✓), `open_table_discovery p95 = 147.43ms` (<200ms ✓), `timetable_calc HTTP p95 = 216.94ms` (crossed `150ms` threshold under CPU contention).
- [`tests/load/results/db-write-mix.txt`](results/db-write-mix.txt): `3,739` reqs (`245.90 req/s`), `0.00%` error, `write_event p95 = 20.05ms` (<150ms ✓), `discovery_downstream p95 = 90.45ms` (<250ms ✓, `1,246/1,246` live stub), `write_timetable p95 = 438.22ms` (crossed `200ms` threshold due to 25-VU single-user `FOR UPDATE` row lock contention).
- [`tests/load/results/stress-1000.txt`](results/stress-1000.txt): `64,485` reqs (`1,287.36 req/s`), `0.00%` error (`64,485/64,485` checks ✓), `http_req_duration p95 = 800.55ms`, `cached_core_read p95 = 681.73ms`, `open_table_discovery p95 = 1,105.67ms`.
- [`tests/load/results/metrics-after-write-mix.txt`](results/metrics-after-write-mix.txt): Confirms `bell2bite_intelligence_call_duration_ms_count{outcome="success"} = 1246`, `bell2bite_provider_call_duration_ms_count{mode="live_mcp",outcome="success"} = 1246`, and `bell2bite_db_pool_connections{state="waiting"} = 0`.
