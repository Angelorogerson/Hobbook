# Deployment (free tier)

Target setup: **Cloudflare Workers** (frontend) + **Render** free web service (API) + **MongoDB Atlas** M0 (database). All three have free plans. Their terms and limits change, so check them on the day you sign up.

Known limits of this setup:

- The Render free instance sleeps after about 15 minutes without requests. The Worker's cron trigger (step 4) calls it every 10 minutes to prevent that. Render grants 750 free hours per month and workspace, enough for exactly one service that never sleeps; do not run a second free service next to it. After a deploy the first request can still take up to a minute. The app then shows a "Server startet gerade" notice.
- Atlas M0 has 512 MB of storage and no automatic backups. `.github/workflows/backup.yml` exports the data weekly, encrypted (step 6).
- Render's free plan has no fixed outgoing IP address, so Atlas must accept connections from any address. The database password is then the only protection: make it long and random.

## 1. Secrets (do this first)

Earlier versions of this repository contained a database connection string and a JWT secret. Treat both as public.

1. In Atlas → Database Access: delete the old database user or change its password. Create a user with a new random password (40+ characters, letters and digits only so it needs no URL encoding).
2. Generate a new JWT secret:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

3. Never put these values in a file that is committed. They go into the hosting provider's settings (steps 3 and 4) and into your local `backend/.env`, which git ignores.

## 2. Database (MongoDB Atlas)

1. Use a cluster in Frankfurt (`eu-central-1`) so the data stays in the EU.
2. Network Access → allow `0.0.0.0/0` (see the limit above).
3. Copy the connection string and add a database name, e.g. `...mongodb.net/hobbook?retryWrites=true&w=majority`.
4. If the database still holds old test data from the venue/booking version, the simplest path is a fresh database name. To keep old events instead, run the migration first as a dry run:

   ```bash
   cd backend
   npm run migrate:events
   ```

## 3. API (Render)

1. New → Web Service → connect the GitHub repository.
2. Settings:

   | Setting | Value |
   |---|---|
   | Root directory | `backend` |
   | Build command | `npm ci --omit=dev` |
   | Start command | `node server.js` |
   | Region | Frankfurt |
   | Instance type | Free |
   | Health check path | `/health` |

3. Environment variables:

   | Name | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `MONGODB_URI` | the Atlas connection string |
   | `JWT_SECRET` | the generated secret |
   | `CLIENT_URL` | the frontend address from step 4, e.g. `https://hobbook.<your-account>.workers.dev` (several addresses: comma-separated, no trailing slash) |
   | `TRUST_PROXY` | `1` |
   | `NODE_VERSION` | `22` |
   | `DEMO_ENABLED` | optional: `false` switches "Demo ansehen" off and removes all examples |

4. After the deploy, open `https://<your-service>.onrender.com/health`. It must answer `{"status":"OK","db":"up",...}`.

The server refuses to start in production without `JWT_SECRET` or with a weak one. That is intended.

## 4. Frontend (Cloudflare Workers)

1. Workers & Pages → Create → import the GitHub repository. `wrangler.jsonc` in the repository holds the rest of the setup.
2. Build settings:

   | Setting | Value |
   |---|---|
   | Root directory | `/` |
   | Build command | `cd frontend && npm ci && npm run build` |
   | Deploy command | `npx wrangler deploy` |

3. Build variables:

   | Name | Value |
   |---|---|
   | `NODE_VERSION` | `22` |
   | `VITE_API_URL` | `https://<your-service>.onrender.com/api` |
   | `VITE_OPERATOR_NAME` | your full name (imprint) |
   | `VITE_OPERATOR_ADDRESS` | street, postal code and city, lines separated by `;`, e.g. `Musterstr. 1;12345 Musterstadt` |
   | `VITE_OPERATOR_EMAIL` | contact address |
   | `VITE_SUPPORT_URL` | optional: your donation page (must start with `https://`) |

   The three `VITE_OPERATOR_*` values fill the imprint and the privacy page. While one is missing, both pages show a visible "not filled in yet" warning.

4. In `wrangler.jsonc`, set `API_URL` to `https://<your-service>.onrender.com/api`. `worker/index.js` uses it for link previews and for the cron trigger. In `frontend/index.html`, `frontend/public/robots.txt` and `frontend/public/sitemap.xml`, replace the address with yours.
5. Go back to Render and set `CLIENT_URL` to the final frontend address, otherwise the browser blocks API calls (CORS).

6. Workers & Pages → hobbook → Settings → Variables and Secrets: add the **secret** `JOB_SECRET` with the same value as in Render (step 4b). Without it the Worker only keeps the API awake. Runs and errors are listed under Observability.

## 4b. Weekly games: jobs, email, push

The Stammspiel loop (open next week's game, invite, remind non-responders, decide at the deadline, remind 2 h before, weather) runs as idempotent jobs.

1. **Jobs.** Add `JOB_SECRET` (long random value) to Render. The API runs the jobs itself every 5 minutes while it is awake (`JOBS_INTERVAL_MIN`). For the time the free instance sleeps:
   - The Worker's cron trigger calls `POST /api/jobs/run` every 10 minutes (step 4, point 6).
   - Backup trigger: GitHub → Settings → Secrets and variables → Actions → add `API_URL` (`https://<your-service>.onrender.com/api`) and `JOB_SECRET`. `.github/workflows/jobs.yml` then does the same every hour. Overlapping calls are safe.
2. **Email (Brevo, free tier).** Create an account, verify a sender address (Senders & IP → Senders), create an API key (SMTP & API → API keys). In Render set `MAIL_DRIVER=brevo`, `BREVO_API_KEY`, `MAIL_FROM` (the verified address), `MAIL_FROM_NAME=Hobbook` and `PUBLIC_APP_URL` (the frontend address, used for links in emails). Check Brevo's current daily limit before inviting large groups. Without these values no emails are sent; the in-app bell still works.
3. **Push (optional).** Run `npx web-push generate-vapid-keys` once and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (e.g. `mailto:you@example.org`) in Render. People can then switch on push per device in their profile.
4. **Check:** create a Stammspiel, open the invite link in a private window, join with a second account, and run the jobs once by hand (Actions → Weekly-game jobs → Run workflow). The second account should get an invite email whose "Ich bin dabei" button works without signing in.

## 5. First admin account

Register normally on the live site, then give that account the moderation role from your computer:

```bash
cd backend
MONGODB_URI="<atlas connection string>" npm run make-admin -- you@example.org
```

## 6. Backups

The weekly backup is encrypted before it leaves the workflow, because artifacts of a public repository can be downloaded by any signed-in GitHub user.

1. Create a key pair on your computer:

   ```bash
   cd backend
   npm run backup:keygen -- ../../hobbook-backup-key.pem
   ```

   This writes the private key next to the project folder, not into it. Move it to a password manager. Without it no backup can be opened, by nobody.
2. GitHub → Settings → Secrets and variables → Actions: add the secret `MONGODB_URI` and the **variable** `BACKUP_PUBLIC_KEY`.
3. Start it once by hand (Actions → Database backup → Run workflow) and check that a `.hbk` file appears.
4. Try a restore, at first and then once in a while. The script writes only into an empty database; see the comment at the top of `backend/scripts/restore.js`.

## 7. Check the live site

- `/health` answers `OK` with `db: up`.
- Landing page, discover list and map tiles load.
- Register (with the 16+ box), create an event, join it with a second account, cancel it.
- Open an event link directly in a new tab (tests deep links); an unknown address such as `/gibt-es-nicht` answers with status 404.
- Imprint and privacy page show your details and no warning.
- Repeat the main flow on one iPhone and one Android phone.
- Paste a Stammspiel invite link into WhatsApp: the preview shows its name and time.
- "Demo ansehen" opens the filled start page.
- Render → Logs: the request lines show `"hops"`. If it is not 1, set `TRUST_PROXY` to that number.

## Moving to other hosting later

Nothing in the code is tied to these providers. The API is a plain Node.js server configured by environment variables, the frontend is a static build. `worker/index.js` and `_headers` are for Cloudflare; on another host, configure the fallback to `index.html`, the cron call and the headers there.

## Legal reminders (need your own check)

- The imprint and privacy texts describe what the code does. They are not legal advice.
- The privacy page names Cloudflare, Render and MongoDB Atlas. Update `frontend/src/pages/legal/LegalPages.tsx` if you host elsewhere.
- Donations to a private person can have tax consequences. Check this before enabling the support link.

## Error reports

Crashes in the app and server errors appear under Moderation → "Fehler". To see which version an error came from, set `VITE_RELEASE` (e.g. the commit) in the Cloudflare build variables.
