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
