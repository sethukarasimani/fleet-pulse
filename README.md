# Fleet Pulse — Real-Time Ops Dashboard

A runnable starter implementation for the Fleet Pulse take-home assignment. It contains an Angular 21 frontend and a Node.js mock backend.

> **Important honesty note:** This repository is a functional baseline, not a verified full-score submission. The main screens and core API/stream flows are implemented, but several detailed requirements still need completion and testing before submission. Do not claim performance targets or test coverage until you have measured them yourself.

## Requirements
- Node.js 22 or newer (Node 22 LTS recommended)
- npm 10+
- Docker Desktop / Docker Engine with Compose (optional)

## Run locally

Terminal 1 — backend:

```bash
cd backend
npm install
npm start
```

Backend: http://localhost:4000/health

Terminal 2 — frontend:

```bash
cd frontend
npm install
npm start
```

Frontend: http://localhost:4200

Demo accounts (password for both: `pulse123`):
- `operator@pulse.dev` — operator permissions
- `viewer@pulse.dev` — read-only permissions

## Run with Docker

From the repository root:

```bash
docker compose up --build
```

Frontend: http://localhost:4200 · Backend: http://localhost:4000

## Chaos switches

The mock backend exposes unauthenticated chaos controls:

```bash
curl http://localhost:4000/chaos
curl -X POST http://localhost:4000/chaos -H 'Content-Type: application/json' -d '{"ws":"down"}'
curl -X POST http://localhost:4000/chaos -H 'Content-Type: application/json' -d '{"ws":"down","sse":"down","rate":2000}'
curl -X POST http://localhost:4000/chaos -H 'Content-Type: application/json' -d '{"chaos":"shuffle,dupe"}'
curl -X POST http://localhost:4000/chaos -H 'Content-Type: application/json' -d '{"token_ttl":5}'
curl -X DELETE http://localhost:4000/chaos
```

Supported baseline switches: `rate`, `ws=down|silent|drop:<pct>`, `sse=down`, `chaos=dupe|garbage:<pct>`, `token_ttl`, and `http=429|500:<pct>|slow:<ms>`. Some assignment switches (notably exact shuffle ordering, periodic kill, per-connection override parity, and full gap recovery) are not yet complete.

## Architecture

```text
REST snapshot/history + WebSocket (primary) / SSE / polling
                         |
                  StreamService
            parse + validate + de-duplicate
                         |
                RxJS event Subject
                         |
       Angular Signals / dashboard and detail views
```

- `auth.service.ts`: in-memory access and refresh token state.
- `auth.interceptor.ts`: bearer token and shared refresh promise for parallel 401s.
- `stream.service.ts`: stream connection, fallback and event validation.
- `dashboard.component.ts`: service list, search/filter/sort and URL state.
- `service-detail.component.ts`: service history and bounded chart series.
- `rules.component.ts`: rule editor and operator-only route.
- `backend/server.js`: mock auth, services, metrics, rules, streaming and chaos endpoints.

## Resilience decisions and known gaps

- **Authentication:** access and refresh tokens are held in memory. The interceptor shares one refresh promise across concurrent 401s. Add tests for the 10-request refresh storm and preserve the original navigation URL after a failed refresh.
- **Transport fallback:** WebSocket is attempted first, then SSE, then polling. Production-grade reconnect backoff, heartbeat timeout detection, climb-back probing and cancellation should be completed and unit tested.
- **Data integrity:** events are validated and per-service duplicate sequence numbers are dropped. The complete 1-second reorder buffer, global-offset gap detection, `/metrics/replay` recovery, and 410 snapshot reset remain to be implemented.
- **HTTP resilience:** the mock supports error chaos. Add a dedicated interceptor for GET-only retry (network/429/502/503/504), Retry-After, idempotent POST policy and 10-second timeout.
- **Rules:** CRUD, unique-name check and idempotency key are present. Complete duration-window evaluation, incident de-duplication, async name validator UX, cross-field validator, unsaved-change guard and settings template-driven form.
- **UI:** the dashboard limits rendered rows to 50 at a time. Add virtual scrolling, explicit stale-data banner, status-cell flash, robust chart error boundaries and accessible status announcements.
- **Backend:** the API endpoints used by the baseline are present. Verify every failure drill against the exact assignment contract before submission.

## Performance
No performance measurements are claimed by this starter. Measure in Chrome DevTools at 4× CPU throttle using `rate=2000`. Record FPS, long tasks, search/sort latency, DOM row count, heap at 5 and 30 minutes, and the production gzipped initial bundle size. Use those measured values in this section before submitting.

## Tests and lint
Add and run unit tests for transport fallback, refresh single-flight, ordering/replay, retry policy, validators, chart point reduction and alert evaluation. The starter does not yet include the full required test suite or ESLint configuration; do not state that `npm test` or `ng lint` passes until configured and verified.

## AI usage
Disclose the AI tools used to draft and review code. Be prepared to explain every file and make a live change during the review call.
