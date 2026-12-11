# Curb — Engineering Decisions

**Project:** Curb Distributed Rate Limiting Engine  
**Current Release:** v1.0.0  
**Status:** Released  
**Architecture:** Distributed Token Bucket Rate Limiter

## 1. Project Objective

Build a reusable, Redis-backed rate-limiting engine with Express middleware integration.

The system should enforce consistent rate limits across multiple API instances, handle concurrent requests safely, and demonstrate horizontal scaling through a Docker-based environment.

## 2. Architecture Decisions

### 2.1 Token Bucket Algorithm

**Decision:** Use the Token Bucket algorithm.

**Why:**
- Allows controlled bursts of traffic.
- Supports continuous token replenishment.
- Provides a balance between flexibility and traffic control.
- Suitable for API rate limiting.

**Implementation:** Token consumption and refill calculations are handled through a Redis Lua script.

### 2.2 Redis as Shared State

**Decision:** Use one shared Redis instance for all API replicas.

**Why:**
- API instances must not maintain independent rate-limit counters.
- Users should have one consistent quota regardless of which instance handles their request.
- Redis provides fast shared state.

**Key design:** Rate-limit state is stored using a user-specific key with the `curb:` prefix.

### 2.3 Lua for Atomic Operations

**Decision:** Execute token-bucket operations using a Redis Lua script.

**Why:**
Concurrent requests could otherwise read and modify the same bucket simultaneously, causing race conditions.

Lua ensures the read, refill, token consumption, and state update execute atomically within Redis.

Fractional refill progress is preserved through elapsed-time tracking.

### 2.4 Express Middleware Integration

**Decision:** Keep the rate-limiting engine separate from Express-specific middleware.

**Why:**
- Keeps the core rate-limiting logic reusable.
- Separates HTTP concerns from rate-limit calculations.
- Allows authentication, rate limiting, and route handling to remain independent.

**Request order:**

Authentication → Curb Middleware → Application Routes

Authenticated requests use the user identity as their rate-limit identifier.

### 2.5 Nginx Reverse Proxy and Load Balancing

**Decision:** Place Nginx in front of the API instances.

**Why:**
- Provides a single entry point.
- Distributes incoming requests.
- Hides individual API containers from external clients.
- Allows API instances to scale independently.

**Load-balancing algorithm:** Round Robin, Nginx's default upstream balancing method.

No explicit `round_robin` directive is required.

### 2.6 Dynamic API Discovery

**Decision:** Use Docker DNS with Nginx dynamic upstream resolution.

**Configuration concepts:**
- Docker DNS resolver: `127.0.0.11`
- API service: `api:8000`
- Dynamic upstream resolution: `resolve`
- Shared upstream memory zone: `64k`

**Why:**
Avoid hardcoding container IP addresses. Nginx can refresh the API service's resolved addresses as the environment changes.

### 2.7 Horizontal Scaling

**Decision:** Run multiple replicas of the same Express API service using Docker Compose.

**Example:**

`docker compose up -d --scale api=3`

**Why:**
- Distributes traffic across API instances.
- Demonstrates horizontal scaling.
- Keeps application instances stateless with respect to rate-limit state.
- Avoids host-port conflicts between replicas.

All replicas run the same application code and share Redis and PostgreSQL.

### 2.8 PostgreSQL

**Decision:** Use PostgreSQL as the shared relational database.

**Why:**
Provides persistent relational storage for application data.

API containers connect through the Docker network using the PostgreSQL service name and internal container port `5432`.

### 2.9 Docker Compose

**Decision:** Use Docker Compose to orchestrate the local demonstration environment.

**Components:**
- Nginx reverse proxy
- Multiple API replicas
- Redis
- PostgreSQL

**Why:**
Provides a reproducible local environment for demonstrating distributed behavior.

### 2.10 Stateless API Instances

**Decision:** Keep API instances stateless.

**Why:**
- Rate-limit state lives in Redis, not in application memory.
- Any instance can handle any request.
- Instances can be restarted or scaled without losing quota state.

### 2.11 Failure Handling

**Decision:** Use a fail-open approach when Redis is unavailable.

**Why:**
- Rate limiting is a secondary concern; availability takes priority.
- Requests are allowed rather than rejected when the rate limiter cannot function.
- A 1-second command timeout prevents indefinite hangs.

**Trade-off:** During Redis outages, rate limiting is effectively disabled.

### 2.12 Error Handling

**Decision:** Log Redis errors and allow requests through (fail-open).

**Why:**
- Prevents a Redis outage from cascading into a full service outage.
- The rate limiter should degrade gracefully.

## 3. Rate-Limit Configuration

| Parameter | Value |
|-----------|-------|
| Algorithm | Token Bucket |
| Capacity | 10 tokens |
| Refill Rate | 1 token/second |
| Refill Interval | 1000ms |
| Key Prefix | `curb:` |
| Storage | Redis (Lua script) |
| Atomicity | Single EVAL command |

## 4. Test Coverage

| Suite | Tests | Status |
|-------|-------|--------|
| Unit | 5 | PASSED |
| Redis Integration | 4 | PASSED |
| API Integration | 2 | PASSED |
| Concurrency | 4 | PASSED |
| Distributed | 4 | PASSED |
| **Total** | **19** | **PASSED** |

## 5. Load Test Results Summary

| Scenario | VUs | RPS | p95 Latency | 5xx |
|----------|-----|-----|-------------|-----|
| Baseline | 1 | 0.99 | 13.95ms | 0 |
| Sustained | 10 | 16.21 | 56.88ms | 0 |
| Spike | 100 | 405.83 | 138.64ms | 0 |
| Stress | 200 | 683.11 | 130.85ms | 0 |

## 6. Known Limitations

1. Single Redis instance (no clustering/failover)
2. Nginx does not auto-remove unhealthy upstreams (DNS re-resolves every 10s)
3. Rate limiter uses client-side `Date.now()` (clock skew possible)
4. No graceful degradation beyond fail-open
5. Token bucket TTL is 10s (keys expire after inactivity)