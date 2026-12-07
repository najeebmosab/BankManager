# Demo deployment guide (Render + MongoDB Atlas, both free)

Nothing in this guide buys anything. Never choose a paid plan or add a payment method. Never
paste a password or a connection string into chat, an issue, or a file in this repository.

## 1. Gates (do not deploy until all are true)

- [ ] The December 2026 Node.js security release is published and verified at
      https://nodejs.org/en/blog/vulnerability (expected on or shortly after 2026-12-09).
- [ ] `NODE_VERSION` in `render.yaml` is changed to that release (it must satisfy `^24.22.3`
      and contain the fixes), and the local runtime and the CI matrix are updated to match
      (CLAUDE.md: `engines.node`, `.nvmrc`, CI matrix change together).
- [ ] Every GitHub Actions job passed on the updated branch, **including the informational
      UI suite** (it does not block a deployment by itself).
- [ ] The branch `demo/live-preparation` was merged to `main` after
      your explicit approval.
- [ ] You accept `docs/demo/DEMO_SECURITY_REVIEW.md`, sections 2 and 3.

## 2. MongoDB Atlas (https://www.mongodb.com/cloud/atlas/register)

1. Create an account and a project (no card is needed for the Free cluster; if Atlas asks for
   a payment method, stop and do not enter one).
2. Create a **Free** cluster (M0), any region near the Render region (Frankfurt).
3. Database Access → add a user named for example `bankmanager_demo_app` with a generated
   password (keep it in your password manager only). Privileges: **Specific privileges**
   `readWrite` and `dbAdmin` on database `bankmanager_demo` only. Do not grant Atlas admin.
4. Network Access → keep it limited to known addresses: your own while you run the check, and
   later Render's outbound ranges (section 3, step 5). **Never add `0.0.0.0/0`.**
5. Connect → Drivers → note the cluster host (`cluster0.xxxxx.mongodb.net`). Do not copy the
   full connection string anywhere.

## 2a. Verify the cluster from your computer (before Render)

Your current address must be in Atlas Network Access. In your own PowerShell window (not
through a chat or agent tool), from the repository root:

```powershell
. <dev-root>/tools/use-bankmanager-node.ps1
npm run demo:check-atlas
```

It asks for the cluster host, the database username, and the password (hidden). Nothing is
read from or written to a file or the environment, and no local database is used. It checks
TLS, authentication, transaction support, that the user holds only `readWrite` and
`dbAdmin` on `bankmanager_demo`, the schema, the synthetic seed, deposit, withdrawal,
transfer, replay and key reuse, overdraft refusal, concurrent withdrawals, abort, and ledger
consistency. It writes synthetic data and empties the application collections afterwards, and
refuses a database holding anything else. **Do not run it against a database that a deployed
demo is using.** Every line must be `PASS`.

## 3. Render (https://render.com), only after every gate in section 1

1. Sign in with GitHub; the Render app may access `najeebmosab/BankManager` only.
2. Preferred: **New → Blueprint**, repository, branch `main`. `render.yaml` supplies every
   setting below and generates the two signing secrets. A manual **New → Web Service** ignores
   `render.yaml`, so each value must be typed. Either way, the final button deploys.
3. Settings:

   | Field | Value |
   | --- | --- |
   | Name | `bankmanager-demo` |
   | Language | Node |
   | Branch | `main` (it holds the demo only after the approved merge) |
   | Region | Frankfurt (EU Central) |
   | Root Directory | empty |
   | Build Command | `npm ci --include=dev && npm run build` |
   | Start Command | `npm run start --workspace server` |
   | Instance Type | **Free** ($0). Never add a payment method, disk, or dedicated IP |
   | Health Check Path | `/health` |
   | Auto-Deploy | After CI checks pass |
   | Other advanced settings | leave empty (no secret files, no pre-deploy command) |

4. Environment variables:

   | Key | Value |
   | --- | --- |
   | `NODE_VERSION` | the patched 24.x release (gate 1); **not** 24.22.3 for a public launch |
   | `VITE_DEMO_MODE` | `true` |
   | `NODE_ENV` | `production` |
   | `DEPLOYMENT_PROFILE` | `demo` |
   | `HOST` | `0.0.0.0` (the listening address, not an Atlas rule) |
   | `LOG_LEVEL` | `info` |
   | `TRUSTED_PROXY_HOPS` | `1` |
   | `CLIENT_ORIGIN`, `APP_BASE_URL` | the same: the service's real URL, no trailing slash |
   | `JWT_ISSUER` | `bankmanager-demo` |
   | `JWT_AUDIENCE` | `bankmanager-demo-client` |
   | `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_HMAC_SECRET` | two **different** values from Render's Generate button (at least 32 bytes) |
   | `BCRYPT_COST` | `12` |
   | `PASSWORD_BLOCKLIST_MODE` | `rules-only` |
   | `MAIL_TRANSPORT` | `disabled` |
   | `MONGODB_DEMO_SRV_HOST` | the cluster host only (no `mongodb+srv://`) |
   | `MONGODB_DEMO_DATABASE` | `bankmanager_demo` |
   | `MONGODB_DEMO_USERNAME`, `MONGODB_DEMO_PASSWORD` | the Atlas database user |

   Do not set `PORT` (Render sets it). Type the database credentials only into Render's fields,
   from your password manager: never into chat, a file, an issue, or a screenshot.
5. Outbound addresses. They are shown only once the service exists, so the first deploy is
   expected to fail with `DATABASE_UNREACHABLE` (the server never listens). Then: service page →
   **Connect → Outbound**, add **each** listed range in Atlas Network Access, and choose
   **Manual Deploy**. The ranges are shared by all Render services in the region, so the
   restricted database user and its long random password remain the main protection
   (https://render.com/docs/outbound-ip-addresses).

## 4. First-deployment checks (record the results in `DEMO_TEST_REPORT.md`)

1. The service log shows `demo profile`, `demo database ready`, and `server listening`. If it
   shows `DATABASE_TRANSACTIONS_UNAVAILABLE`, Atlas Free does not support transactions in this
   configuration: stop. The demo cannot run without them (no fallback exists by design).
2. `https://<service>/` shows "Explore the demo"; `http://` redirects to https.
3. Choose a role: the dashboard shows data; make a deposit; refresh a deep link such as
   `/customers`; the browser console shows no CSP violation.
4. Sign-in from two networks: the rate limiter must key on the real address (more than 20 role
   entries in 15 minutes from one address end with a 429 and not a server error; repeat from a
   second network to prove the two addresses are counted separately).
5. Try a refused action (Administrator → Employees → add): the demo notice appears.

## 5. Operations

- **Cold start**: the first load after 15 minutes idle takes about a minute.
- **Reset**: automatic (6 hours, or 1,500 transactions). To force one, empty the collections
  in Atlas Data Explorer (or drop the database); the next check (within 10 minutes, or at
  restart) seeds again. There is deliberately no public reset endpoint.
- **Atlas pause**: a Free cluster with zero connections for 30 days is paused; resume it in
  Atlas. Visiting the demo monthly avoids it.
- **Stop the demo**: Render → Suspend service. Delete the Atlas cluster to remove the data.
- **Updating**: push to `main`; Render deploys when the checks pass.

## 6. Environment variables

See `render.yaml`. The profile accepts only: `NODE_ENV=production`, `DEPLOYMENT_PROFILE=demo`,
`HOST`, `PORT` (set by Render), `CLIENT_ORIGIN`, `APP_BASE_URL`, `TRUSTED_PROXY_HOPS`,
`JWT_*`, `REFRESH_TOKEN_HMAC_SECRET`, `BCRYPT_COST`, `PASSWORD_BLOCKLIST_MODE=rules-only`,
`MAIL_TRANSPORT=disabled`, `MONGODB_DEMO_*`. Any other combination is refused at startup with
the names (never the values) of the invalid variables.

## 7. Shutdown and limits

`SIGTERM` stops the maintenance timer, closes the server, and drains background work (existing
shutdown path, 10 second limit). Memory: Bcrypt cost 12 and one Node process fit in 512 MB; the
reset and the seed run one operation at a time.
