# 🐳 Module 11: Docker, Kubernetes, Redis, Kafka
### What each one does · why and where to use it · pros and cons · interview questions

> **Be accurate about what I used.** Second Brain has a **Dockerfile and docker-compose.yml** for the server. The live backend on Render does **not** run from them (it uses `npm run build` and `npm start`). Second Brain does **not** use Redis, Kafka or Kubernetes. For those, say *"I've studied it, and here is where I would add it."*

---

## 🧩 At a glance

| Tool | In one line | Problem it solves |
|------|-------------|-------------------|
| **Docker** | Packages an app with everything it needs | "Works on my machine" |
| **Kubernetes** | Runs and manages many containers across machines | Scaling, self-healing, rollouts |
| **Redis** | In-memory key-value data store | Slow or repeated reads, shared state |
| **Kafka** | Distributed, durable event log | Moving many events between services |

---

# 1. 🐳 Docker

## What it is
Docker packages code, runtime and dependencies into an **image**. A running image is a **container**. The same image runs the same way on a laptop, in CI and on a server.

## Key terms
| Term | Meaning |
|------|---------|
| **Dockerfile** | Recipe to build an image |
| **Image** | Read-only template made of layers |
| **Container** | Running instance of an image |
| **Registry** | Where images are stored (Docker Hub, GHCR) |
| **Volume** | Data that survives container removal |
| **Network** | Lets containers reach each other by name |
| **Compose** | One YAML file to run one or more containers |

## Container vs virtual machine
A VM includes a **full guest OS**. A container **shares the host kernel** and isolates processes (Linux **namespaces** for isolation, **cgroups** for resource limits). Containers are smaller and start faster; VMs isolate more strongly.

## Our Dockerfile, explained
- **Multi-stage build:** the first stage compiles TypeScript; the final image gets only `dist/` and production dependencies, so it is smaller.
- **Copy `package*.json` before `src`:** Docker caches layers, so dependencies are reinstalled only when those files change.
- **`npm ci`:** installs exactly what the lock file says.
- **`USER node`:** the app does not run as root.
- **`.dockerignore`:** keeps `.env` and `node_modules` out of the build.
- **`env_file` in Compose:** secrets are supplied at run time, not baked into the image.
- **No database container:** the app relies on MongoDB Atlas Vector Search.

## Commands
```bash
docker compose up --build      # build and run
docker compose down            # stop and remove
docker ps                      # running containers
docker logs <container>        # output
docker exec -it <container> sh # shell inside
```

## Pros and cons
| ✅ Pros | ❌ Cons |
|--------|--------|
| Same environment everywhere | Extra layer to learn and debug |
| Fast start, lightweight | Weaker isolation than VMs |
| Easy to ship and roll back | Data is lost without volumes |
| Fits CI/CD | Images can grow large and carry vulnerabilities |

**Use it** for consistent setups, deployments and CI. **Skip it** for a static site or when a platform already builds your app well enough.

## Interview questions
- **Image vs container?** Template vs running instance.
- **`CMD` vs `ENTRYPOINT`?** `ENTRYPOINT` is the fixed executable; `CMD` is the default command or arguments, easily overridden.
- **`COPY` vs `ADD`?** `ADD` also unpacks local archives and fetches URLs; prefer `COPY`.
- **How do you shrink an image?** Slim base, multi-stage build, `.dockerignore`, production dependencies only.
- **Container exits immediately?** Check `docker logs`, the exit code, env variables and the start command.
- **`depends_on` enough for startup order?** It only orders startup. Use a health check with `condition: service_healthy` to wait for readiness.

---

# 2. ☸️ Kubernetes (K8s)

## What it is
An orchestrator. You declare the **desired state** ("3 copies of this app") and Kubernetes keeps reality matching it.

## Key terms
| Term | Meaning |
|------|---------|
| **Cluster** | Control plane plus worker nodes |
| **Node** | A machine that runs pods |
| **Pod** | Smallest unit; one or more containers sharing network and storage |
| **Deployment** | Manages replicas and rolling updates of stateless apps |
| **StatefulSet** | For apps needing stable identity and storage (databases, Kafka) |
| **Service** | Stable address and load balancing for pods |
| **Ingress** | HTTP routing from outside into Services |
| **ConfigMap / Secret** | Configuration and sensitive values |
| **HPA** | Adds or removes pods based on load |

**Control plane:** API server (front door), etcd (stores state), scheduler (picks a node), controller manager (fixes drift). Each node runs a **kubelet** and a **container runtime**.

## Where Second Brain would need care
Several replicas would break live sync: an event emitted on one pod does not reach sockets on another. It needs the **Socket.IO Redis adapter**, plus **sticky sessions** if HTTP long-polling stays enabled.

## Pros and cons
| ✅ Pros | ❌ Cons |
|--------|--------|
| Self-healing and autoscaling | Steep learning curve |
| Rolling updates and rollbacks | Operational overhead and cost |
| Portable across clouds | Overkill for small apps |

**Use it** for many services with real scaling needs. **Skip it** for one small app; Render or a single server is simpler.

## Interview questions
- **Docker vs Kubernetes?** Docker builds and runs containers; Kubernetes manages many of them across machines.
- **Pod vs container?** A pod wraps one or more containers that share an IP.
- **Liveness vs readiness probe?** Liveness failure restarts the container; readiness failure stops sending it traffic.
- **Are Secrets encrypted?** By default they are only base64-encoded in etcd. Enable encryption at rest and restrict access with RBAC.
- **Requests vs limits?** Requests guide scheduling; limits cap usage (exceeding memory gets the container killed).
- **Pod in `CrashLoopBackOff`?** `kubectl describe pod`, then `kubectl logs --previous`.

---

# 3. 🔴 Redis

## What it is
An **in-memory** key-value store, so reads and writes are very fast (typically sub-millisecond on the server).

## Data types
**String** (cache, counters) · **Hash** (objects) · **List** (simple queues) · **Set** (unique items) · **Sorted set** (leaderboards) · **Stream** (event log)

## Where to use it
Caching, sessions, rate limiting, leaderboards, pub/sub, distributed locks, job queues (BullMQ). In Second Brain it could rate limit AI calls or back the Socket.IO adapter.

## Cache-aside pattern
```
read  → check Redis → hit: return it
                    → miss: read DB → store in Redis with TTL → return
write → update DB → delete the cached key
```

## Persistence and eviction
- **RDB:** periodic snapshots; compact, but recent writes can be lost.
- **AOF:** logs each write; safer, larger files.
- **Eviction:** when memory is full, a policy such as `allkeys-lru` or `allkeys-lfu` removes keys; `noeviction` rejects writes.

## Pros and cons
| ✅ Pros | ❌ Cons |
|--------|--------|
| Very fast | RAM is expensive |
| Rich data types, TTL built in | Cached data can go stale |
| Simple to use | Can lose recent writes; usually not the main database |

## Interview questions
- **Why is it fast?** Data in memory, efficient structures, and commands run on a single main thread, so no lock contention.
- **Is one command atomic?** Yes. For several, use `MULTI`/`EXEC` or a Lua script.
- **Cache stampede?** Many requests miss at once. Use a lock, or add randomness to TTLs.
- **Penetration vs avalanche?** Penetration: repeated lookups for missing data (cache the "not found"). Avalanche: many keys expire together (jitter TTLs).
- **Pub/sub vs streams?** Pub/sub drops messages if nobody is listening; streams keep them and support consumer groups.
- **Redis vs Memcached?** Redis has more data types, persistence and replication; Memcached is a simpler cache.

---

# 4. 📨 Apache Kafka

## What it is
A distributed **append-only log**. Producers write events; consumers read them at their own pace. Events stay for a set retention period even after being read.

## Key terms
| Term | Meaning |
|------|---------|
| **Topic** | Named stream of events |
| **Partition** | Ordered slice of a topic; the unit of parallelism |
| **Offset** | Position of a message in a partition |
| **Producer / Consumer** | Writes / reads events |
| **Consumer group** | Consumers sharing the work; each partition goes to one member |
| **Broker** | A Kafka server |
| **Replication** | Copies of partitions on several brokers (leader and followers) |
| **KRaft** | Kafka's built-in metadata management; replaced ZooKeeper (removed in 4.0) |

## Where to use it
Event-driven microservices, activity tracking, log pipelines, stream processing. In Second Brain it could queue embedding jobs when notes are saved, but a simple Redis queue would be enough at this size.

## Pros and cons
| ✅ Pros | ❌ Cons |
|--------|--------|
| Very high throughput | Complex to run |
| Durable and replayable | Overkill for small apps |
| Scales by partitions, many independent consumers | Ordering only within a partition |

## Interview questions
- **How is order guaranteed?** Per partition. Messages with the same key go to the same partition (while the partition count is unchanged).
- **More consumers than partitions?** The extra ones sit idle.
- **Delivery guarantees?** At-most-once, at-least-once, exactly-once (idempotent producer plus transactions, within Kafka). With at-least-once, make consumers **idempotent**.
- **`acks=0 / 1 / all`?** No wait, leader only, all in-sync replicas.
- **Consumer lag?** How far consumers are behind the newest offset.
- **Rebalancing?** Partitions are reassigned when consumers join or leave.
- **Kafka vs RabbitMQ?** Kafka is a replayable log for high-volume streams; RabbitMQ is a message broker with flexible routing for task queues.

---

## 🎯 Lines to say in an interview
- **Docker:** *"I wrote a multi-stage Dockerfile and a Compose file for the Second Brain server, running as a non-root user with secrets supplied at run time."* Say this only after running it.
- **Redis, Kafka, Kubernetes:** *"I haven't used it in this project. I understand what it solves, and here is where I'd add it."*
