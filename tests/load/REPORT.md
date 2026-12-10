# Curb Distributed Rate Limiter — Test Report

## Test Environment

| Component | Version/Config |
|-----------|---------------|
| Docker | Compose v2 |
| Node.js | 22 (Alpine) |
| PostgreSQL | 17 (Alpine) |
| Redis | 7 (Alpine) |
| Nginx | 1.28 (Alpine) |
| k6 | Latest |
| API Instances | 3 (scaled via `--scale api=3`) |

## Infrastructure Configuration

- **API instances**: 3 (curb-api-1, curb-api-2, curb-api-3)
- **Nginx**: Reverse proxy on port 80, upstream via Docker DNS (`api:8000 resolve`)
- **Redis**: Shared instance, port 6379
- **PostgreSQL**: Port 5433 (host) / 5432 (container)
- **Rate limit**: Token Bucket, capacity=10, refillRate=1, refillInterval=1000ms, keyPrefix="curb"

## Infrastructure Verification

| # | Check | Status |
|---|-------|--------|
| 1 | Nginx container starts | PASSED |
| 2 | Nginx config passes `nginx -t` | NOT TESTED (no local nginx binary) |
| 3 | Nginx resolves API via Docker DNS | PASSED (all 3 instances hit) |
| 4 | All 3 API instances running | PASSED |
| 5 | API instances listening on 0.0.0.0:8000 | PASSED |
| 6 | Nginx forwards requests | PASSED (health endpoint returns 200) |
| 7 | All instances connect to same Redis | PASSED (shared bucket verified) |
| 8 | All instances connect to PostgreSQL | PASSED (auth endpoints work) |
| 9 | Requests distributed across all 3 instances | PASSED (diagnostic endpoint confirmed) |

## Unit & Integration Tests

| Suite | Tests | Status |
|-------|-------|--------|
| Unit (rate-limiter.test.ts) | 5/5 | PASSED |
| Redis Integration | 4/4 | PASSED |
| API Integration | 2/2 | PASSED |
| Concurrency Integration | 4/4 | PASSED |
| **Total** | **15/15** | **PASSED** |

## Distributed Correctness

| # | Check | Status |
|---|-------|--------|
| 1 | Requests below limit allowed | PASSED |
| 2 | Requests exceeding limit get 429 | PASSED |
| 3 | Remaining-token count correct | PASSED (X-RateLimit-Remaining header) |
| 4 | Tokens refill per configured rate | PASSED (1 token/sec observed) |
| 5 | Different users have independent buckets | PASSED |
| 6 | Same user shares bucket across instances | PASSED (Redis-backed) |
| 7 | Requests across instances cannot bypass limit | PASSED (Lua atomicity) |
| 8 | Redis stores expected key structure | PASSED (`curb:<userId>` hash with currentToken, lastRefill) |
| 9 | Redis errors follow error policy | INCONCLUSIVE (request hangs, no 500 returned; see Known Limitations) |
| 10 | Concurrent requests can't exceed budget | PASSED (10 accepted out of 15/50/100) |

### Lua Script Review

- **Fractional refill**: PRESERVED — Lua uses double-precision numbers; `tokensGenerated = (timePassed / refillInterval) * refillRate` produces fractional tokens; stored as string and parsed back with `tonumber()`.
- **Elapsed time tracking**: NOT DISCARDED — `lastRefill` is updated to `now` on every request (both accepted and rejected), so elapsed time between any two requests is used for refill calculation.
- **Atomicity**: The entire token bucket logic runs as a single `EVAL` command, ensuring atomicity across concurrent requests from multiple API instances.

## Concurrency Results

| Concurrent Requests | Accepted | Rejected | Budget (10 + refill) |
|--------------------|----------|----------|---------------------|
| 15 | 10 | 5 | 10 (+~0-1 refill) |
| 50 | 10 | 40 | 10 (+~0-1 refill) |
| 100 | 10 | 90 | 10 (+~0-1 refill) |

- **Race conditions**: None detected (Lua script atomicity in Redis)
- **Remaining-token consistency**: Verified (currentToken ≈ 0 after burst)
- **Multiple instances**: Cannot independently consume quota (shared Redis key)

## Failure Testing

| # | Scenario | Status | Observation |
|---|----------|--------|-------------|
| 1 | Stop one API instance during traffic | PASSED | Requests continue through remaining 2 instances; no 5xx |
| 2 | Nginx routes to healthy instances | PASSED (with caveat) | Nginx does NOT auto-remove unhealthy upstreams; Docker DNS re-resolves every 10s; failed requests may hit down instance until DNS refresh |
| 3 | Restart stopped instance | PASSED | Instance recovers and rejoins pool within ~10s |
| 4 | Redis unavailable | INCONCLUSIVE | Request hangs (HTTP 000 / timeout); Redis client logs ECONNREFUSED but request is not properly error-handled; no 500 returned |
| 5 | Restarting API instance doesn't reset bucket | PASSED | Bucket state stored in Redis; instance restart has no effect |

### Key Limitation
Docker HEALTHCHECK does NOT automatically remove unhealthy containers from Nginx upstreams. Nginx relies on DNS re-resolution (every 10s per config) and will attempt to route to down instances until DNS refreshes, causing transient connection failures.

## k6 Load Test Results

### Baseline (1 VU, 30s)
| Metric | Value |
|--------|-------|
| Total requests | 30 |
| RPS | 0.99 |
| Avg latency | 6.46ms |
| p90 | 12.44ms |
| p95 | 13.95ms |
| p99 | ~24.61ms (max) |
| Max latency | 24.61ms |
| HTTP 2xx | 30 |
| HTTP 429 | 0 |
| HTTP 5xx | 0 |
| Failed % | 0% |

### Sustained Load (10 VUs, 1 min)
| Metric | Value |
|--------|-------|
| Total requests | 990 |
| RPS | 16.21 |
| Avg latency | 12.51ms |
| p90 | 23.1ms |
| p95 | 56.88ms |
| p99 | ~88.08ms |
| Max latency | 312.03ms |
| HTTP 2xx | ~71 |
| HTTP 429 | ~919 |
| HTTP 5xx | 0 |
| Failed % | 0% (429 is expected) |

### Spike Test (10→100 VUs, ~65s)
| Metric | Value |
|--------|-------|
| Total requests | 26,548 |
| RPS | 405.83 |
| Avg latency | 45.61ms |
| p90 | 102.43ms |
| p95 | 138.64ms |
| p99 | ~190.44ms |
| Max latency | 380.25ms |
| HTTP 2xx | ~76 |
| HTTP 429 | ~26,472 |
| HTTP 5xx | 0 |
| Failed % | 0% (429 is expected) |

### Stress Test (50→200 VUs, 2.5 min)
| Metric | Value |
|--------|-------|
| Total requests | 102,601 |
| RPS | 683.11 |
| Avg latency | 42.62ms |
| p90 | 99.47ms |
| p95 | 130.85ms |
| p99 | ~194.78ms |
| Max latency | 385.92ms |
| HTTP 2xx | ~160 |
| HTTP 429 | ~102,441 |
| HTTP 5xx | 0 |
| Failed % | 0% (429 is expected) |
| Max VUs | 200 |

### Resource Consumption (during 100 VU load)
| Container | CPU % | Memory |
|-----------|-------|--------|
| curb-api-1 | 65.63% | 126.8 MiB |
| curb-api-2 | 65.26% | 75.72 MiB |
| curb-api-3 | 70.67% | 74.62 MiB |
| curb-reverse-proxy-1 (Nginx) | 45.72% | 6.41 MiB |
| curb-redis-1 | 13.12% | 6.00 MiB |
| curb-postgres-1 | 0.00% | 22.65 MiB |

### Highest Sustainable Load
- **Stable at**: 200 VUs with p95 latency of 130.85ms (well under 2000ms threshold)
- **No 5xx errors** at any load level tested
- **Bottleneck**: CPU on API instances (~65-70% at 100 VUs) and Nginx (~46% at 100 VUs)
- **Redis**: Low CPU (13%), not a bottleneck
- **PostgreSQL**: 0% CPU during rate-limited traffic (auth only at startup)

## Security & Cleanup

| # | Check | Status |
|---|-------|--------|
| 1 | Remove `/debug/hostname` endpoint | PASSED (removed) |
| 2 | Express proxy trust config | PASSED (default: no trust proxy; `req.ip` returns direct connection IP; rate limiter uses JWT user ID, not IP) |
| 3 | `pnpm config set ignore-scripts true` review | PASSED (all deps are pure JS; no native compilation or lifecycle scripts needed; production install also works) |

## Identified Bottlenecks

1. **API instance CPU**: ~65-70% at 100 VUs; likely becomes limiting factor at higher loads
2. **Nginx CPU**: ~46% at 100 VUs; proxy overhead increases with connection count
3. **Redis round-trip**: Each rate-limited request requires a Redis EVAL; network latency adds ~1-2ms per request

## Known Limitations

1. **Redis failure handling**: When Redis is unavailable, requests hang (HTTP 000/timeout) instead of returning a proper 500 error. The Redis client's error handler logs the error but doesn't propagate it to the Express error handler in a way that produces a response.
2. **Nginx upstream health**: Docker HEALTHCHECK does not auto-remove unhealthy containers from Nginx. Transient failures occur until DNS re-resolves (10s interval).
3. **No graceful degradation**: Rate limiter has no fallback when Redis is unavailable (fails open would be safer than hanging).
4. **Single Redis instance**: No Redis clustering or failover; single point of failure.
5. **Token bucket precision**: Uses client-side `Date.now()` for refill calculation; clock skew between API instances could cause minor inconsistencies.

## Remaining Bugs

1. **Redis error handling**: `redisClient.eval()` rejects on connection failure, but the rate limit middleware's `catch` block calls `next(error)` which may not produce a timely HTTP response due to the Redis client being in a disconnected state.
2. **Nginx upstream resolution**: The `resolve` parameter with `valid=10s` means down instances remain in the pool for up to 10 seconds.

## Recommendations

1. Implement a circuit breaker or timeout for Redis calls in the rate limiter
2. Add Redis connection retry logic with exponential backoff
3. Consider using Nginx `health_check` directive for active upstream health monitoring
4. Add rate limit headers (X-RateLimit-Limit, X-RateLimit-Reset) for better client UX
5. Implement a fail-open policy when Redis is unavailable (allow requests rather than hanging)
6. Add request ID tracking for distributed tracing across instances