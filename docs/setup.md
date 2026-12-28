# Set up Manabi

**Prerequisites:** [Docker](https://docs.docker.com/get-docker/) with Compose v2, and a Sarvam API key from
[Indus, Sarvam's dashboard](https://indus.sarvam.ai/key-management). Nothing else — Node, Python and Postgres
run inside the containers. The only required setting is the API key; everything else has a working default in
[`.env.example`](../.env.example).

## Step 1 — Clone

```bash
git clone https://github.com/SwarritSrivastava/Year_End_Hackathon.git
cd Year_End_Hackathon
```

## Step 2 — Add your Sarvam API key

```bash
cp .env.example .env
# edit .env and set:  SARVAM_API_KEY=<your key from Indus>
```

`.env` is git-ignored — never commit it. (No key handy? The app still starts and the sample students work;
live AI answers, voice and translation need the key.)

## Step 3 — Start everything with one script

```bash
./scripts/quickstart.sh
```

This builds and starts all five services (web app, backend API, Postgres, the Python student-intelligence
service, and the LiteLLM proxy to Sarvam), waits until the app answers, and prints `Manabi is up:
http://localhost:3000`. The first start takes a few minutes.

Manual equivalent, if you prefer: `docker compose up --build -d`, then open http://localhost:3000.

## Step 4 — Open the app (no account needed for a first look)

Open **http://localhost:3000**. On the sign-in page, choose a sample student — **Kavya** for a guided Python
exercise, or another student to see a full study plan. Sample sessions expire after 12 hours. To use your own
progress, create an account and pick a goal (e.g. Software Developer), then take the short starting assessment.

## Step 5 — Verify your setup

```bash
node scripts/doctor.mjs
```

It reports which Sarvam integrations are ready, without printing any secret values. The in-app
**Integrations** page (Goal → Sarvam integrations) shows the same readiness for all eleven products.

| Page | Address |
|---|---|
| Web app | http://localhost:3000 |
| Admin | http://localhost:3000/admin |
| Database viewer | http://localhost:8080 |

Browsers allow the microphone only on `localhost` or over https, so voice features need one of those.

<details>
<summary><b>Troubleshooting</b></summary>

- **Port already in use:** set `FRONTEND_PORT`, `BACKEND_PORT` or `ADMINER_PORT` in `.env` (defaults 3000 / 8000 / 8080), then re-run `./scripts/quickstart.sh`.
- **App did not come up:** `docker compose logs frontend backend`.
- **Your key lives in another checkout:** `docker compose --env-file /path/to/project/.env up --build`.
- **Stop everything:** `docker compose down`. Add `-v` to also delete all data, including accounts.

</details>

## Sarvam flows are on by default

Every integration is switched on by default (`.env.example` and Compose both default the flags to `1`); they use
`SARVAM_API_KEY`. Set any flag to `0` in `.env` and run `docker compose up -d backend` to turn that flow off. Three
flows still need their own setup from the table below: the live tutor and weekly review need deployed agents, and
dubbing needs an admin password (the English intro clip can be generated with Bulbul, so no recording is required).
Study notes and PDF imports require your own
account; sample sessions expire after 12 hours. Keep credentials in the ignored `.env` file.

| Flag | Setup |
|---|---|
| `SARVAM_DICTATE_ENABLED` | Record up to 28 seconds in Today → Study notes. |
| `SARVAM_DOCUMENT_AI_ENABLED` | Import a short study PDF in Today → Study notes. |
| `SARVAM_REVIEW_QUESTIONS_ENABLED` | Generate review questions from a note or lesson. |
| `SARVAM_PRISM_ENABLED` | Review an already-submitted short answer in Practice. It does not change the grade. |
| `SARVAM_DUBBING_ENABLED` | Set `ADMIN_PASSWORD`. In Admin → Recordings, choose **Generate English intro and dub it** (Bulbul synthesizes the English clip) or upload your own single-speaker English PCM WAV (mono, 16-bit, 1–20 seconds). Check status, preview the audio and captions, then publish. |
| `SARVAM_LIVE_TUTOR_ENABLED` | Deploy the read-only [Samvaad web agent](https://docs.sarvam.ai/voice-agents/deploy/deploy-with-code) from [`agents/live-tutor-samvaad.md`](../agents/live-tutor-samvaad.md) (3-minute cap, no write tools), then set `SARVAM_VOICE_API_KEY`, `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID`, `SARVAM_VOICE_APP_ID`, and `SARVAM_VOICE_APP_VERSION`. |
| `SARVAM_WEEKLY_REVIEW_ENABLED` | Run `node scripts/create-weekly-review-agent.mjs`, or deploy [`agents/weekly-review-managed-agent.md`](../agents/weekly-review-managed-agent.md) as a [Managed Agent](https://docs.sarvam.ai/managed-agents/quickstart) with no connectors or write tools, then set `SARVAM_WEEKLY_REVIEW_AGENT_ID`. |

`node scripts/check-agents.mjs` checks both agent configurations and names anything missing. Inside the app, the
**Integrations** page (Goal → Sarvam integrations) shows the same readiness for all eleven products.

If Content Studio rejects a job before creating it, upload again from Admin → Recordings. If the job exists but
was never started, choose **Resume existing dub** to use the same job. If the upload is missing, check the job
in Content Studio before retrying.

For the standalone SDK check in the folder with your `.env`:

```bash
uv run --no-project --with sarvamai --env-file .env python scripts/sarvam_hello.py
```

<details>
<summary><b>Settings</b></summary>

| Variable | Default | Meaning |
|---|---|---|
| `SARVAM_API_KEY` | none | Needed for all AI features |
| `SARVAM_CHAT_MODEL` | `sarvam-105b` | Chat model |
| `SARVAM_EMBEDDING_MODEL` | `embeddinggemma-2` | Lesson search model |
| `SARVAM_DAILY_LIMIT` | `500` | Shared daily request limit for chat, voice and optional Sarvam features |
| `LLM_REASONING_EFFORT` | `low` | `none`, `low`, `medium` or `high` |
| `ADMIN_EMAIL` | `admin@manabi.local` | Admin account; keep your existing value on upgrades |
| `ADMIN_PASSWORD` | none | Set at least 8 characters to create the admin account |
| `COOKIE_SECURE` | `0` | Set to `1` when served over https |
| `GOOGLE_CLIENT_ID` | none | Enables Google sign-in with a Google web client |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | none | Enables GitHub sign-in (secret stays on the server) |
| `PUBLIC_ORIGIN` | `http://localhost:3000` | Frontend origin used for the GitHub OAuth redirect URI; production Compose uses `https://${DOMAIN}` |

Each student can send 40 chats, 30 voice questions and 20 listen requests an hour.

</details>

To enable Google sign-in, set `GOOGLE_CLIENT_ID` in `.env` and register the website under the Google web client's
**Authorized JavaScript origins**. For local use, add `http://localhost` and `http://localhost:3000` and open the app
at `http://localhost:3000`. The popup flow needs no client secret or redirect URI. Existing learners can sign in
with their password and connect Google under **Goal** using the same email.

To enable GitHub sign-in, create a GitHub OAuth app, set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env`, and
register `<PUBLIC_ORIGIN>/api/app/auth/github/callback` as an authorized redirect URI. For local use, register
`http://localhost:3000/api/app/auth/github/callback` and open Manabi at `http://localhost:3000`.
Register the production callback separately in the app settings. GitHub needs a primary verified email;
existing learners can sign in as usual and connect GitHub under **Goal** using that same email.

<details>
<summary><b>Reset the data</b></summary>

`docker compose run --rm backend npm run db:reset` restores the original data.
`docker compose down -v` deletes everything, including accounts.

</details>

To put it on a server with HTTPS, follow [Deploy Manabi on AWS](deploy-aws.md).
