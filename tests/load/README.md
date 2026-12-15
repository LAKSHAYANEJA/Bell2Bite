# k6 Load Test Harness (Person 1)

Tests Core API endpoints gradually (10 VUs smoke -> 100 VUs normal -> 500 VUs stress).  
Note: Remember `RATE_LIMIT_MAX` in `.env`: set a generous load-test limit when testing high single-IP VU counts against localhost!

## Run Commands
```bash
# 1. Smoke test (10 virtual users)
k6 run tests/load/smoke.js

# 2. Normal-use test (100 virtual users)
k6 run tests/load/normal.js

# 3. Stress test (ramps to 500 virtual users)
k6 run tests/load/stress.js
```
