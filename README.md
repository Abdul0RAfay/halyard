# Halyard

Workflow automation for small operations teams. Support replies, lead intake, incoming email, and a Monday report run as workflows you can open, pause, and read afterwards.

## Setup

Node 20 or newer.

```bash
npm install
cp .env.example .env.local
```

`MONGODB_URI` should point at a database on your Atlas cluster and include the database name, for example `mongodb+srv://user:pass@cluster.example.net/halyard`. If the URI already names a database, that name is used. Set `MONGODB_DB` only to override it.

`AUTH_SECRET` signs the session. `CRON_SECRET` authorises `GET /api/cron`. The production build does not need any of these.

Optional mail and Google Sheets variables are listed in `.env.example`. Leave them empty to use the in-app outbox and the in-app tables.

## Seed

```bash
npm run seed
```

The script replaces only the workspaces `marlow-finch` and `cedar-home`. It does not drop the rest of the database. It exits with an error if `MONGODB_URI` is missing.

Password for every sample account: `Demo#2026`

| Name | Email | Role | Workspace |
| --- | --- | --- | --- |
| Helen Marlow | owner@marlowfinch.demo | Owner | Marlow & Finch |
| Sami Qureshi | operator@marlowfinch.demo | Operator | Marlow & Finch |
| Ruth Ellison | viewer@marlowfinch.demo | Viewer | Marlow & Finch |
| Adeel Rahman | owner@cedarhome.demo | Owner | Cedar Home Services |

The sign-in page can fill these in.

Marlow keeps a webhook key labelled Yard office. The secret is `hl_live_demo_marlow_7f3a`. Only the hash is stored. It works on a live workflow whose trigger is a webhook:

```bash
curl -X POST http://localhost:3000/api/hooks/WORKFLOW_ID \
  -H "Authorization: Bearer hl_live_demo_marlow_7f3a" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: yard-1" \
  -d '{"email":"ops@northline.example","message":"Webhook check from the yard office."}'
```

An owner of either sample workspace can reload both from Settings. Sign in again afterwards if the session belonged to a user that was replaced.

## Scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
npm test
npm run seed
```

## How a run works

Publishing checks the graph: one trigger, every step reachable, no loop, required fields filled, and both paths of each condition connected. The published copy is a version. Draft edits do not change it. Test run executes the draft. Run now and incoming triggers execute the published version.

The same idempotency key cannot create a second run of a workflow. Forms send a submission id. Webhooks use the `Idempotency-Key` header, or a hash of the body when the header is absent. A schedule slot is one key, so a later check does not run the same Monday report twice. Run now uses its own key and does not consume the slot.

A retry continues from steps that failed. Steps that already succeeded are not called again. Leads, rows, messages, tasks, and outbox emails are also unique per run and step, so a crash between the write and the step log does not duplicate them.

A condition follows exactly one of Yes or No. Steps that can only be reached from the other path are stored as skipped, not failed.

A paused workflow records a skipped run and does not execute. A draft or archived workflow ignores live triggers. Archiving keeps old runs readable.

A wait step marks the run waiting and stores a resume time. It does not hold the request. `GET /api/cron`, and opening the run after that time, continues it once.

## Integrations

Classification uses keyword rules on help articles and email rules. No model is called.

Without `RESEND_API_KEY` or SMTP settings, a send step writes to the Outbox, marks it delivered in the app, and succeeds. If a provider is configured and then fails, the step fails and can be retried. The outbox row is not duplicated.

Without the Google service-account variables, a table step writes only to the in-app table and succeeds. A Sheets error is noted on the step and does not fail the run.

The connections page states which of these modes is active.

## Routes

Public: `/`, `/product`, `/templates`, `/pricing`, `/contact`, `/login`, `/f/[workspace]/lead`, `/f/[workspace]/support`.

The contact form submits into Marlow & Finch through the lead intake workflow, with source `contact`.

Signed-in: `/app`, `/app/workflows`, `/app/workflows/[id]`, `/app/runs`, `/app/runs/[id]`, `/app/support`, `/app/support/[id]`, `/app/support/articles`, `/app/leads`, `/app/leads/[id]`, `/app/email`, `/app/email/[id]`, `/app/email/rules`, `/app/reports`, `/app/reports/[id]`, `/app/tasks`, `/app/tables`, `/app/tables/[id]`, `/app/outbox`, `/app/connections`, `/app/settings`.

API: `/api/auth/[...nextauth]`, `/api/hooks/[workflowId]`, `/api/cron`, `/api/reports/[id]/csv`.

`vercel.json` calls `GET /api/cron` once a day at 03:00 UTC with `Authorization: Bearer CRON_SECRET`. If the secret is unset, the route returns 503. The job looks up the most recent schedule slot for each live workflow, in that workspace's timezone. The slot key is unchanged, so the same Monday report is not created twice. Marlow & Finch uses `Asia/Karachi`, so the weekly report is Monday 08:00 PKT. A wait step also resumes when the job runs, or when the run is opened after its resume time. An hourly schedule only receives the latest hour at that daily check.

Owners can build and publish, change connections, and invite people. Operators can run workflows and work the queues. Viewers can read. A user in Cedar Home Services cannot open Marlow records by URL or API.
