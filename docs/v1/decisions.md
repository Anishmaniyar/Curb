# Curb — V1 Engineering Decisions

This document records the engineering and implementation decisions made for V1. Each entry states the decision, the reasoning, the alternatives considered, the trade-offs, and the implementation goals that follow from it.

## 1. Use Token Bucket for V1 enforcement

**Decision:** Token Bucket is the rate-limiting algorithm used on the V1 request path.

**Why:** Token Bucket allows controlled bursts up to a configured capacity while enforcing an average refill rate. It fits API traffic better than a hard fixed-window cutoff and has a simple, predictable model.

**Alternatives considered:**
- Fixed Window Counter.
- Sliding Window Counter.
- Sliding Window Log.

**Advantages and trade-offs:**
- Allows short bursts, which is often desirable for real clients.
- Constant memory per key (`O(1)`).
- Requires two parameters (capacity and refill rate), which is slightly more to configure.
- Does not provide perfectly smooth pacing; tokens are consumed per request.

**Implementation goals:**
- Expose configurable `capacity` and `refillRate`.
- Key state by identity, HTTP method, and endpoint.
- Return whether the request is allowed and how many tokens remain.
- Keep the other algorithms available as reference implementations, not as the V1 enforcement path.

## 2. Use Redis for shared rate-limit state

**Decision:** All rate-limit state is stored in Redis, shared by every Curb instance.

**Why:** The application instances must remain stateless so that any instance can serve any request while still enforcing a single consistent limit. Redis provides a fast, shared, in-memory store that supports this.

**Alternatives considered:**
- In-memory state per instance.
- Sticky sessions to pin clients to an instance.
- A relational database.
- A dedicated external rate-limit service.

**Advantages and trade-offs:**
- Gives one source of truth across horizontally scaled instances.
- Low-latency reads and writes.
- Adds an external dependency and a network hop.
- In V1, Redis is a single point of failure.

**Implementation goals:**
- Centralise the Redis client under `src/infrastructure/redis/`.
- Connect to Redis during bootstrap before serving traffic.
- Namespace keys by identity, method, and endpoint.

## 3. Use atomic Redis Lua scripts for limit operations

**Decision:** Each rate-limit check is performed as a single Redis Lua script.

**Why:** Enforcing a limit is a read-modify-write operation (read current state, refill, consume, write back). If separate commands were issued, concurrent requests handled by different instances could race and over-allow traffic. Redis executes a Lua script atomically.

**Alternatives considered:**
- Multiple Redis commands from the application.
- `WATCH`/`MULTI`/`EXEC` with retries.
- Distributed locks in the application.

**Advantages and trade-offs:**
- Removes cross-instance races.
- Reduces network round trips per check.
- Lua is harder to read, test, and debug than application code.
- Logic split between TypeScript and Lua must be kept consistent.

**Implementation goals:**
- Keep one Lua script per algorithm.
- Pass policy values through `ARGV` and keys through `KEYS`.
- Cover the scripts with integration tests against a real Redis instance.

## 4. Use Nginx as the load balancer

**Decision:** Nginx sits in front of the Curb instances and distributes traffic across them.

**Why:** A reverse proxy is the simplest way to reproduce a realistic multi-instance deployment locally and to keep load-balancing concerns out of the application.

**Alternatives considered:**
- Node.js cluster mode.
- HAProxy.
- A managed cloud load balancer.
- Client-side round-robin.

**Advantages and trade-offs:**
- Proven, lightweight, and easy to configure.
- Keeps the application focused on rate limiting.
- Adds another container and configuration to maintain.
- Unnecessary in a single-instance setup.

**Implementation goals:**
- Configure an Nginx upstream containing the Curb instances.
- Distribute requests across instances by default.
- Forward the original client information needed for identity resolution.

## 5. Organise code by feature-based modules

**Decision:** Code is organised by feature/domain under `src/modules/`, with shared infrastructure under `src/infrastructure/` and cross-cutting primitives under `src/shared/`.

**Why:** The rate-limit domain is the core of the product. Keeping its algorithms, middleware, services, and types together makes the module easier to understand, extend, and reuse as new features arrive.

**Alternatives considered:**
- Layer-based structure (controllers, services, repositories).
- A flat source directory.

**Advantages and trade-offs:**
- High cohesion and clear module boundaries.
- Easier navigation as the project grows.
- Requires discipline to avoid leaking infrastructure into modules.
- Can introduce light duplication across modules in the long run.

**Implementation goals:**
- Keep `rate-limit` self-contained under `src/modules/rate-limit/`.
- Keep Redis and observability concerns under `src/infrastructure/`.
- Expose the module through its own `index.ts`.

## 6. Use Docker Compose for multiple local instances

**Decision:** The local environment runs Redis, Nginx, and multiple Curb instances through Docker Compose.

**Why:** The core problem in V1 is distributed behaviour. Running several instances locally is necessary to demonstrate and test that the shared Redis state produces consistent limits.

**Alternatives considered:**
- Running processes manually.
- Kubernetes or kind.
- Testing only with a single instance.
- A hosted environment.

**Advantages and trade-offs:**
- Reproducible, one-command environment.
- Makes multi-instance behaviour visible during development.
- Increases local resource usage.
- Docker Compose is a local orchestration tool, not a production deployment strategy.

**Implementation goals:**
- Keep `docker-compose.yml` at the project root.
- Define Redis, Nginx, and Curb services.
- Support scaling the Curb service to multiple instances.

## 7. Defer Redis replication and high availability

**Decision:** V1 uses a single Redis node. Replication, Sentinel, and Cluster are deferred.

**Why:** V1 is about proving correct distributed rate limiting, not operating a highly available data tier. A single Redis node is sufficient to validate the design and keeps the scope focused.

**Alternatives considered:**
- Redis Sentinel.
- Redis Cluster.
- Managed Redis with replication.
- Adding replication directly in V1.

**Advantages and trade-offs:**
- Simpler setup and faster delivery.
- Fewer moving parts to debug.
- No automatic failover; Redis is a single point of failure.
- Suitable for development and demonstration, not production resilience.

**Implementation goals:**
- Access Redis only through the infrastructure client module so the topology can change later.
- Document the single-node limitation clearly.
- Avoid claiming high availability in V1.

## 8. Use mock authentication instead of a full authentication system

**Decision:** V1 resolves the caller identity through a simple mock authentication mechanism rather than implementing real authentication.

**Why:** Rate limiting needs an identity to key on, but building user accounts, credentials, and sessions is outside the goal of V1. A mock identity keeps the focus on the rate-limiting problem.

**Alternatives considered:**
- JWT or OAuth authentication.
- Session cookies.
- API keys.
- IP-only rate limiting.
- No identity at all.

**Advantages and trade-offs:**
- Minimal implementation and easy testing.
- Keeps V1 scoped to rate limiting.
- Not secure or production-ready; identities can be spoofed.
- Must be replaced before public deployment.

**Implementation goals:**
- Resolve identity from an agreed mock source (for example, a request header).
- Mark the mechanism clearly as mock in code and documentation.
- Keep identity resolution isolated so it can be replaced by real authentication later.
