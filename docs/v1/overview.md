# Curb — V1 Overview

## Project Overview

Curb is a distributed rate limiter for HTTP APIs. It enforces per-client request limits across multiple stateless application instances by keeping rate-limit state in a shared Redis store.

V1 establishes the first production-shaped baseline of the project: a runnable stack with a load balancer, multiple Curb instances, and a shared Redis backend, plus the project structure and documentation model that later versions will build on.

## What This Version Aims to Achieve

- Prove that rate limits stay correct when requests are spread across several application instances.
- Deliver a reusable rate-limit module built around the Token Bucket algorithm.
- Provide a local environment that reproduces distributed behaviour with Docker Compose.
- Establish a versioned documentation format (`overview.md` + `decisions.md`) for future versions.

## Main Objectives and Implementation Scope

V1 covers:

- A Token Bucket enforcement path for incoming HTTP requests.
- Per-identity, per-method, per-endpoint rate-limit keys.
- Stateless Curb instances behind a single Nginx load balancer.
- Shared rate-limit state in one Redis instance, updated through atomic operations.
- Local multi-instance orchestration with Docker Compose.
- Mock identity resolution (no real authentication).
- A health endpoint for operational checks.
- Feature-based module structure under `src/modules/`.

The existing Fixed Window Counter, Sliding Window Counter, and Sliding Window Log implementations are retained in the rate-limit module as reference implementations. They are not part of the V1 enforcement path; Token Bucket is the V1 policy.

## Functional Requirements

1. The system must identify the caller for each request using the mock authentication mechanism.
2. The system must derive a rate-limit key from the caller identity, HTTP method, and endpoint.
3. The system must enforce a Token Bucket policy with a configurable capacity and refill rate.
4. Token consumption and refill must be consistent even when concurrent requests reach different instances.
5. The system must allow requests that have an available token and reject requests that do not.
6. Rejected requests must return HTTP `429 Too Many Requests`.
7. Responses should expose the remaining token budget where available.
8. The system must expose a health endpoint.
9. Rate-limit policy values must be configurable through environment/configuration files.
10. The same limit must apply to a caller regardless of which Curb instance handles the request.

## Non-Functional Requirements

- **Consistency:** Atomicity of the read-modify-write cycle across instances.
- **Scalability:** Curb instances are stateless and can be scaled horizontally.
- **Performance:** Rate-limit checks should add minimal latency through fast Redis operations.
- **Maintainability:** Clear feature-based modules with infrastructure concerns isolated.
- **Portability:** The full local stack must run through Docker Compose.
- **Observability:** Logging and health checks provide basic operational visibility.
- **Simplicity:** V1 favours a small, understandable implementation over production-grade resilience.

Redis is a required dependency in V1. High-availability behaviour during a Redis outage is not in scope for this version.

## Actors

| Actor | Role |
| --- | --- |
| API Client | Sends requests that are subject to rate limiting. |
| Nginx | Distributes incoming traffic across Curb instances. |
| Curb Instance | Applies the rate-limit policy to each request. |
| Redis | Stores shared rate-limit state (token buckets). |

## High-Level Architecture

```text
            ┌──────────────┐
            │ API Clients  │
            └──────┬───────┘
                   │
                   v
            ┌──────────────┐
            │    Nginx     │  load balancer
            └──┬───────┬───┘
               │       │
       ┌───────v─┐   ┌─v────────┐
       │ Curb #1 │   │ Curb #N  │  stateless instances
       └────┬────┘   └────┬─────┘
            │             │
            └──────┬──────┘
                   v
            ┌──────────────┐
            │    Redis     │  shared rate-limit state
            └──────────────┘
```

## Overall Request Flow

1. A client sends a request to Nginx.
2. Nginx forwards the request to one of the running Curb instances.
3. The Curb instance resolves the caller identity through the mock authentication mechanism.
4. The rate-limit middleware builds the key from identity, method, and endpoint.
5. The rate-limit service runs the Token Bucket operation against Redis.
6. Redis atomically refills and consumes a token, then reports whether the request is allowed.
7. If allowed, the request continues to the route handler.
8. If rejected, the service returns `429 Too Many Requests`.
9. The response travels back through Nginx to the client.

## Components and Technologies

| Area | Technology |
| --- | --- |
| Language | TypeScript on Node.js |
| HTTP framework | Express |
| Shared state | Redis |
| Atomic rate-limit operations | Redis Lua scripts |
| Load balancing | Nginx |
| Local orchestration | Docker Compose |
| Configuration | Environment variables via `dotenv` |
| Code organisation | Feature-based modules |

## Features Included in V1

- Token Bucket rate limiting.
- Shared state across multiple application instances.
- Nginx load balancing in front of Curb instances.
- Docker Compose environment with Redis, Nginx, and multiple Curb instances.
- Configurable capacity and refill rate.
- Rate-limit keying by identity, method, and endpoint.
- `429` responses for rejected requests.
- Remaining-budget information in results.
- Health endpoint.
- Versioned documentation (`overview.md`, `decisions.md`).

## Features Deliberately Out of Scope

- Real user accounts and a complete authentication system.
- Redis replication, Sentinel, Cluster, or other high-availability setup.
- Admin dashboard or admin API.
- Frontend application.
- E-commerce database or domain models.
- Persistent historical analytics of rate-limit events.
- Dynamic per-tenant policy management.
- Multi-region or geo-distributed deployments.
- Advanced observability dashboards (Prometheus/Grafana scaffolding may exist, but is not a V1 deliverable).
- Using Fixed Window, Sliding Window Counter, or Sliding Window Log as the enforced V1 policy.

## Expected End Result

At the end of V1:

- The project runs locally with Docker Compose.
- Nginx distributes traffic across multiple Curb instances.
- All instances share one Redis-backed Token Bucket state.
- A caller receives a consistent rate limit regardless of which instance serves the request.
- Allowed requests proceed normally and rejected requests receive `429`.
- The code is organised into feature-based modules with infrastructure isolated.
- The `docs/versions/v1/` directory contains exactly `overview.md` and `decisions.md`.
