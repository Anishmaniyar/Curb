# Curb Load Testing

Load testing suite for the Curb distributed rate-limiting system using Grafana k6.

## Prerequisites

1. **k6** installed: https://k6.io/docs/getting-started/installation/
2. **Docker Compose** stack running with 3 API instances:
   ```bash
   docker compose up -d --build --scale api=3
   ```
3. **Nginx** reverse proxy running (included in compose)
4. Redis and PostgreSQL running (included in compose)

## Running Tests

All tests run against the Nginx entry point (http://localhost by default).

### Set Base URL
```bash
export BASE_URL=http://localhost  # default
```

### Baseline Test (1 VU, 30s)
```bash
k6 run tests/load/baseline.js
```

### Sustained Load Test (10 VUs, 1 min)
```bash
k6 run tests/load/sustained-load.js
```

### Spike Test (10→100 VUs)
```bash
k6 run tests/load/spike.js
```

### Stress Test (50→200 VUs)
```bash
k6 run tests/load/stress.js
```

### Save Results to JSON
```bash
k6 run --out json=results.json tests/load/baseline.js
```

## Scenarios

| Scenario | VUs | Duration | Description |
|----------|-----|----------|-------------|
| Baseline | 1 | 30s | Single user, health endpoint |
| Sustained | 10 | 1 min | Moderate load with rate limiting |
| Spike | 10→100 | ~65s | Rapid traffic increase |
| Stress | 50→200 | ~2.5 min | Gradual increase to find limits |
| 500 VUs | 10→500 | ~8 min | Full load test with throughput + contention scenarios |

## Metrics Captured

- Total requests
- Requests per second (RPS)
- Average, median, p90, p95, p99, max latency
- HTTP 2xx, 429, 5xx responses
- Failed request percentage
- Virtual users
- Test duration

## Rate Limit Configuration

- Algorithm: Token Bucket (Lua script in Redis)
- Capacity: 10 tokens
- Refill rate: 1 token/second
- Refill interval: 1000ms
- Key prefix: `curb:`

## Notes

- HTTP 429 is expected when rate limit is exceeded (not a failure)
- Tests use a shared authenticated user to exercise distributed rate limiting
- Nginx distributes requests across 3 API instances via Docker DNS
- All instances share the same Redis for rate-limit state