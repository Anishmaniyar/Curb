<<<<<<< HEAD
# Curb — Distributed Rate Limiter

Curb enforces API rate limits across stateless application instances using shared Redis state.

## Documentation

All documentation is versioned. Each version contains exactly **two** files:

```text
docs/
└── versions/
    └── v1/
        ├── overview.md   # What we are building in this version
        └── decisions.md  # Engineering decisions and why we made them
```

| Version | Status | Overview | Decisions |
| --- | --- | --- | --- |
| v1 | current | [overview](docs/versions/v1/overview.md) | [decisions](docs/versions/v1/decisions.md) |

When a new version is introduced, create `docs/versions/vN/` with the same two files. Do not add separate `architecture/`, `requirements/`, `decisions/`, or `implementation-plan/` folders.

## V1 at a Glance

- Token Bucket rate limiting.
- Shared state in Redis using atomic Lua operations.
- Nginx load balancer in front of multiple Curb instances.
- Docker Compose for the local multi-instance stack.
- Mock authentication (real auth is out of scope).
- Redis replication/high availability deferred.
=======
# Curb

A Redis-backed rate limiting toolkit for Node.js/TypeScript. Each algorithm is implemented as an atomic Redis Lua script, invoked through a standalone async function that takes an identifier, HTTP method, endpoint, and policy, and returns an allow/deny decision.

> **Status:** Early implementation. The four rate-limiting algorithms are implemented and exercised via console test scripts. They are not yet wired into the Express app as middleware — the app currently exposes only a health-check endpoint.

## Overview

Curb runs rate-limit checks entirely in Redis via Lua scripts, so the read, decision, and write for a given check happen as a single atomic operation. Each algorithm is keyed per identifier/method/endpoint and can be called independently with its own policy (limit, window, capacity, etc.).

At this stage, the algorithms exist as standalone functions exercised by manual test scripts — they are not yet attached to the Express app as request middleware.

## Features

- Four rate-limiting algorithms, each atomic via a single Redis `EVAL`
- Per `identifier:method:endpoint` keying
- Consistent `{ allowed, remaining, ... }` decision shape
- Redis running via Docker Compose (`redis:alpine`)
- Express 5 app with a `GET /health` endpoint

## Tech Stack

| Category | Technology |
| --- | --- |
| Language | TypeScript |
| Runtime | Node.js |
| API framework | Express 5 |
| Redis client | node-redis v6 |
| Atomicity | Redis Lua scripts (`EVAL`) |
| Local Redis | Docker Compose (`redis:alpine`) |
| Env config | dotenv |
| Dev/build | tsx (dev), tsc (build) |

`zod` is present in the dependencies but is not currently used anywhere in the codebase.

## Architecture

```mermaid
flowchart TD
    A["index.ts (server startup)"] --> B["app.ts — Express, GET /health"]
    A --> C["env.config.ts — PORT, REDIS_URL"]
    A --> D["redis/client.ts"]
    T["test scripts (console)"] --> E["rate-limit/algorithms"]
    E --> D
    D --> R[("Redis")]
```

`index.ts` starts the server, connects the Redis client, and mounts the Express app. The rate-limit algorithms are separate modules that talk to Redis directly; they are currently only invoked by the console test scripts, not by any Express route.

## Rate Limiting Algorithms

### Fixed Window Counter

`fixed-widow-counter.ts` — `INCR`s a counter on key `id:method:endpoint`; on the first increment in a window (`count == 1`) it sets `EXPIRE` for the window duration. A request is allowed while the count stays at or below the configured max. The window resets when the key's TTL expires.

### Sliding Window Counter

`sliding-window-counter.ts` — maintains two counters, for the current and previous window buckets (`base:windowNumber` keys). It estimates the request count as a weighted sum: `previous * (1 - elapsedRatio) + current`. On an allowed request it increments the current counter and sets `EXPIRE` to twice the window length.

### Sliding Window Log

`sliding-window-log.ts` — uses a Redis sorted set of request timestamps. Each check runs `ZREMRANGEBYSCORE` to prune entries older than the window, `ZCARD` to count remaining entries, and `ZADD` with a unique `now:uuid` member if the request is allowed. `EXPIRE` is set to twice the window length.

### Token Bucket

`token-bucket.ts` — stores `currentToken` and `lastRefill` in a Redis hash. Tokens are lazily refilled based on elapsed time (`elapsed / 1000 * refillRate`, capped at capacity) rather than on a timer. A request consumes one token if at least one is available. TTL is set to `capacity / refillRate`.

All four algorithms run as a single `EVAL` call per check — none of them currently preload scripts with `SCRIPT LOAD` / `EVALSHA`.

## Redis Usage

| Concern | Detail |
| --- | --- |
| Client | `node-redis` v6, created from `REDIS_URL`, connects on server startup, logs connection errors |
| Data structures | Strings (`INCR`/`GET`) for counters, sorted set (`ZADD`/`ZCARD`/`ZREMRANGEBYSCORE`) for the log algorithm, hash (`HGET`/`HSET`) for the token bucket |
| Atomicity | Each algorithm's read-decide-write sequence runs as one Lua script via `EVAL` |
| Key scheme | `id:method:endpoint`, with an additional `:windowNumber` segment for the sliding window counter |
| TTLs | Set inside the Lua scripts themselves (`EXPIRE`) |
| Timestamps | Passed into scripts from Node (`Date.now()`) as `ARGV`, not computed in Lua |

## Project Structure

```
src/
├── app.ts                        # Express app, GET /health
├── index.ts                      # Startup: connect Redis, listen
├── config/
│   └── env.config.ts             # PORT, REDIS_URL
├── redis/
│   └── client.ts                 # Redis client
├── rate-limit/
│   ├── algorithms/
│   │   ├── fixed-widow-counter.ts
│   │   ├── sliding-window-counter.ts
│   │   ├── sliding-window-log.ts
│   │   └── token-bucket.ts
│   └── types/
│       └── rate-limit.types.ts   # currently empty
└── tests/
    ├── fixed-window-tests.ts     # console test script
    └── token-bucket-test.ts      # console test script
docker-compose.yml                # redis:alpine
```

## Current Status

- Server bootstraps, connects to Redis, and serves `GET /health`.
- All four rate-limiting algorithms are implemented and individually exercised through console test scripts.
- Algorithms are **not yet wired into Express as middleware** — there is no route currently protected by a rate limit.
- No automated test framework (no Jest/Vitest) — testing is limited to the two manual console scripts.
- `rate-limit.types.ts` is currently empty.
- `zod` is declared as a dependency but is not used anywhere in the code yet.
>>>>>>> c821c5519011c79ca1bce691cdd8a29f23a49c3e
