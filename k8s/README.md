# Running the API on Kubernetes

This folder takes the same app you run with Docker and runs it on a local
Kubernetes cluster: a **Deployment** keeps the API pod alive, and a **Service**
gives it one stable address. Postgres runs the same way.

```
┌─────────────────────────── cluster ───────────────────────────┐
│                                                                │
│  Service: wa-api  ──routes to──►  Pod: wa-api (NestJS, :3000)  │
│   (stable name)                        │                       │
│                                        │ DATABASE_URL          │
│                                        ▼                       │
│  Service: wa-postgres  ──routes to──►  Pod: wa-postgres (:5432)│
│                                                                │
└────────────────────────────────────────────────────────────────┘
   ▲ kubectl port-forward brings wa-api to http://localhost:3000
```

## What you need

- A local cluster: **Docker Desktop** (enable Kubernetes), **minikube**, or **kind**.
- `kubectl` pointing at it: `kubectl config current-context`.

## Quick path

```bash
# 1. Build the API image (run from the REPOSITORY ROOT, not this folder)
docker build -f apps/api/Dockerfile -t whatsapp-ai-assistant-api:local .

# 2. Make the image visible to the cluster
#    - Docker Desktop: nothing to do, it shares your Docker images.
#    - minikube:  minikube image load whatsapp-ai-assistant-api:local
#    - kind:      kind load docker-image whatsapp-ai-assistant-api:local

# 3. Apply the manifests (order does not matter; Kubernetes reconciles)
kubectl apply -f k8s/

# 4. Watch the pods come up (wait for both to be Running / Ready 1/1)
kubectl get pods -w

# 5. Reach the API from your machine
kubectl port-forward svc/wa-api 3000:3000
```

Then, in another terminal:

```bash
# Public endpoint — no auth needed
curl -X POST http://localhost:3000/simulator/messages \
  -H 'content-type: application/json' \
  -d '{"from":"573001112233","text":"Hola, ¿cuánto cuesta una limpieza?"}'

# Admin endpoint — uses the ADMIN_TOKEN from k8s/config.yaml
curl http://localhost:3000/metrics -H 'authorization: Bearer dev-token'
```

## What each file does

| File | Kubernetes objects | Purpose |
|------|--------------------|---------|
| `config.yaml` | ConfigMap + Secret | Non-secret settings and sensitive values, injected as env vars |
| `postgres.yaml` | Deployment + Service | The database and its stable address `wa-postgres` |
| `api.yaml` | Deployment + Service | The API pods and their stable address `wa-api` |

## Useful commands while learning

```bash
kubectl get deploy,svc,pods          # the whole picture
kubectl describe pod -l app=wa-api   # events: scheduling, probes, restarts
kubectl logs -l app=wa-api -f        # API logs (migrations run at startup)
kubectl delete -f k8s/               # tear it all down
```

## Things worth understanding

### Why only 1 replica?

The API runs its database migrations **at startup**
(`apps/api/src/database/database.module.ts`). With several pods booting at once,
they would all try to migrate the same database and race each other. So `api.yaml`
pins `replicas: 1`.

To scale past one, take migrations out of the boot path:

1. Set `PERSISTENCE=postgres` and run migrations once as a **Kubernetes Job**
   (`drizzle-kit migrate`) before rolling out the app, or as an **initContainer**
   that only the first pod needs.
2. Then raise `replicas` and Kubernetes load-balances across pods via the Service.

This is a real production concern, not a toy detail — it's a common interview question.

### emptyDir vs a real volume

`postgres.yaml` stores data in an `emptyDir`, which is **wiped when the pod
restarts**. That's deliberate for a demo (zero setup). For data that must
survive, use a `PersistentVolumeClaim` and a `StatefulSet` instead of a
Deployment — that's the standard way to run a stateful database on Kubernetes.

### The three probes

- **startupProbe** — "has it finished booting?" Guards the slow first start
  (migrations) before the other probes run.
- **livenessProbe** — "is it still alive?" If it fails, Kubernetes restarts the pod.
- **readinessProbe** — "can it take traffic?" If it fails, the Service stops
  routing to it, without a restart.

They check the TCP port because the API has no `/health` route yet. Adding one
with [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md) — so
readiness also checks the database — is a clean next improvement.

## Next steps (to keep learning)

- [ ] Add a `/health` endpoint and switch the probes to `httpGet`.
- [ ] Move migrations to a Job and run `replicas: 2+`.
- [ ] Swap Postgres's `emptyDir` for a `PersistentVolumeClaim` + `StatefulSet`.
- [ ] Put an `Ingress` in front of the `wa-api` Service instead of port-forward.
- [ ] Group everything under a dedicated `Namespace`.
