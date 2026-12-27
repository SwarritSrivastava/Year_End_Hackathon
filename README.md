# Manabi

**An AI tutor you can talk to in your own language.**

**[Try Manabi live](https://13-234-94-74.sslip.io)**. Open a sample student to look around without an account.

Pick a goal, such as data scientist or software developer. Manabi tests what you already know, puts the missing
skills in the right order, and plans your study day by day. You can ask questions by voice in 11 languages, including
Hindi, Tamil and Bengali, and hear the answer spoken back.

Built for Sarvam AI's [Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon), **Learn a New Skill** track.
Manabi helps beginners who know what they want to learn but don't know where to start. It combines a
voice tutor that understands their language with an adaptive plan that changes as they demonstrate skills.

## Hackathon submission

| Item | Where to find it |
|---|---|
| Public GitHub repository | [Manabi source](https://github.com/SwarritSrivastava/Year_End_Hackathon) |
| Working app | [Live site](https://13-234-94-74.sslip.io) or [local setup](#run-it) |
| Demo video | [Watch the demo](#demo-video) |
| Sarvam products | [Product checklist, app entry points and code](#how-it-uses-sarvam) |
| Indian languages | [Ten supported languages](#what-it-does) |
| Reproducible setup | [Docker, credentials and optional integrations](#run-it) |

Sarvam's [leaderboard](https://www.sarvam.ai/year-end-hackathon#leaderboard) also counts progress updates, real commit
days, approved public build posts and product feedback. Build updates use the registered email, public GitHub URL,
and the products actually used; add the live and demo URLs when available. Share build posts with `@SarvamAI`,
`@SarvamForDevs` and `#SarvamYearEndHackathon`. Submit product feedback through the
[official form](https://tally.so/r/EqK2bo). The leaderboard counts for 10% of the final score; judges review the full
submission for the other 90%. See [Sarvam's scoring criteria](https://www.sarvam.ai/year-end-hackathon#points)
and [leaderboard update form](https://www.sarvam.ai/year-end-hackathon#update).

### Demo video

https://github.com/user-attachments/assets/751e4fa9-97d6-46e6-855e-47ad10e3149d

### Reviewer walkthrough

0. **Fastest look (no account):** choose **Kavya** on the sign-in page for a fresh sample session. Pick Hindi or Tamil,
   then try answering the Python question. Read or listen to the explanation, explain it back, and see how Prism
   changes the next practice question. This exercise does not affect mastery. The other sample students open their study plans.
1. Create an account, pick **Software Developer**, and complete the starting assessment to get a study plan.
2. Open **Ask Manabi**, pick Hindi or Tamil, and record a question about abstraction. Check the transcript,
   send it, then select **Listen** to hear the reply in that language. You can switch to any of the other listed languages.
   Open a cited lesson under **Based on** to read the source and try its self-checks.
3. Open a recommended lesson and answer a Practice question. Check your feedback and progress. Manabi uses unseen
   questions to check mastery, and asks before applying a suggested schedule change.
4. With the optional features enabled, open **Today → Study notes**. Dictate a note or import a short PDF,
   review and save the text, then translate it or generate self-study questions. In a short-answer Practice item,
   you can request Prism feedback after submitting. A published dubbed lesson has Hindi and Tamil audio and captions.
5. With the agent features enabled, choose **Ask Manabi → Start live tutor** and ask about abstraction. Then open
   **Plan → Week → Draft my weekly review** to see a summary and three suggestions without changing your plan.

## What it does

- **Assess:** a short adaptive test finds what you know and where the gaps are.
- **Plan:** you get an ordered skill path, basics first, with lessons, free resources and daily tasks. Every goal skill has
  an in-app lesson, including probability and statistics, calculus, and linear algebra.
- **Practise:** questions match the parts you haven't got yet, and topic tests update your path.
- **Ask Manabi:** ask by voice or text. Answers use the app's own lessons and your plan.
- **Prove it:** a skill counts as mastered only after a check on questions you haven't seen.

There are 4 goals and 9 skills: programming, data structures, statistics, data science and machine learning, calculus,
linear algebra, databases, optimisation and numerical methods.

The AI can only *suggest* a plan change, such as fewer hours in exam week. The student confirms it, and fixed rules
rebuild the path.

**Tutoring languages:** Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia,
plus English. Ask Manabi accepts typed and recorded questions and can read replies in all 11. The navigation is in
English; the languages available in the optional live voice mode depend on the Samvaad deployment.

## How it uses Sarvam

| Sarvam product | Where to try it | Integration |
|---|---|---|
| [**Sarvam 105B**](https://docs.sarvam.ai/api/token-factory) | Ask Manabi a question or ask it to suggest a plan change | [`buddyAgent.service.js`](backend/services/buddyAgent.service.js) |
| [**Token Factory**](https://docs.sarvam.ai/api/token-factory/models) | Open a lesson or saved note and generate three self-study questions with Gemma 4; lesson search also uses EmbeddingGemma 2 | [`reviewQuestions.service.js`](backend/services/reviewQuestions.service.js), [`lessonSearch.service.js`](backend/services/lessonSearch.service.js) |
| [**Sarvam Prism**](https://docs.sarvam.ai/api/token-factory/decisions-api) | Submit a short answer in Practice, then choose **Feedback on my explanation** | [`prismFeedback.service.js`](backend/services/prismFeedback.service.js) |
| [**Saaras**](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview) | Record a question in Ask Manabi and review the transcript | [`sarvam.util.js`](backend/utils/sarvam.util.js) |
| [**Bulbul**](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/overview) | Select **Listen** on an Ask Manabi answer or a saved note | [`voice.service.js`](backend/services/voice.service.js) |
| [**Dictate**](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/overview) | On Today, select **Record a study note**, edit the draft, then save | [`studyNotes.service.js`](backend/services/studyNotes.service.js) |
| [**Mayura / Sarvam Translate**](https://docs.sarvam.ai/api/api-guides-tutorials/text-processing/overview) | Change the conversation language or choose **Translate note** on a saved note | [`translation.service.js`](backend/services/translation.service.js) |
| [**Document AI**](https://docs.sarvam.ai/doc-ai/parse/overview) | On Today, import a PDF up to 1 MB and 8 pages, then review the extracted text before saving | [`documentImport.service.js`](backend/services/documentImport.service.js) |
| [**Voice Agents**](https://docs.sarvam.ai/voice-agents/quickstart) | In Ask Manabi, choose **Start live tutor** after provisioning the voice agent | [`liveTutor.service.js`](backend/services/liveTutor.service.js) |
| [**Content Studio**](https://docs.sarvam.ai/creative/api/dubbing/overview) | In Admin → Recordings, generate the lesson’s English intro with Bulbul (or upload your own clip), dub and review it. After publishing, open the **Abstraction and program structure** lesson for Hindi and Tamil audio and captions | [`lessonDubbing.service.js`](backend/services/lessonDubbing.service.js) |
| [**Managed Agents**](https://docs.sarvam.ai/managed-agents/quickstart) | Plan → Week → **Draft my weekly review** turns your current plan and seven days of practice results into a read-only draft. | [`weeklyReview.service.js`](backend/services/weeklyReview.service.js) |

**Live verification:** All eleven integrations in the table have been exercised against Sarvam's APIs. The recorded tutor
was checked with a speech and translation round trip in all ten Indian languages, and Content Studio produced playable
Hindi and Tamil audio and captions. The Samvaad live tutor recognized a spoken question about abstraction and streamed
an audio reply. The deployed Managed Agent returned a valid summary and three next steps from sample study data.

See the [hackathon resources](https://www.sarvam.ai/year-end-hackathon#resources) for Sarvam's quickstart and SDK links.

What happens when a student asks a question by voice:

```mermaid
flowchart LR
    A[Voice question] --> B[Saaras: speech to text]
    B --> C[Student checks the text]
    C --> D[Mayura: to English]
    D --> E[Lesson search and student plan]
    E --> F[Sarvam 105B: answer]
    F --> G[Reply checks]
    G --> H[Mayura: to the student's language]
    H --> I[Bulbul: spoken answer]
```

If a Sarvam service is down, the app keeps going: Manabi falls back to English when translation fails, typing still works
when voice fails, and lesson search switches to keywords. Plans, practice and progress don't need the chat model.

## Run it

You need Docker with Compose v2 and a [Sarvam API key](https://dashboard.sarvam.ai).

```bash
git clone https://github.com/SwarritSrivastava/Year_End_Hackathon.git
cd Year_End_Hackathon
./scripts/quickstart.sh   # creates .env if needed, builds, waits for the app, prints next steps
```

Manual equivalent: `cp .env.example .env` (then set `SARVAM_API_KEY` in `.env`), then `docker compose up`.
Check your setup any time with `node scripts/doctor.mjs` — it reports which Sarvam integrations are ready without
printing any secret values.

The first start takes a few minutes. Then open http://localhost:3000, create an account and select **Ask Manabi**.
If your key lives in another checkout, pass its `.env` with `docker compose --env-file /path/to/project/.env up --build`.

If you have a running stack from before the rename, stop it with `docker compose -p learning-buddy down` before starting
Manabi. The existing data volumes are reused. For a fresh, isolated installation, set `MANABI_VOLUME_PREFIX=manabi`.

| Page | Address |
|---|---|
| Web app | http://localhost:3000 |
| Admin | http://localhost:3000/admin |
| Database viewer | http://localhost:8080 |

Browsers allow the microphone only on `localhost` or over https.

### Sarvam flows are on by default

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
| `SARVAM_LIVE_TUTOR_ENABLED` | Deploy the read-only [Samvaad web agent](https://docs.sarvam.ai/voice-agents/deploy/deploy-with-code) from [`agents/live-tutor-samvaad.md`](agents/live-tutor-samvaad.md) (3-minute cap, no write tools), then set `SARVAM_VOICE_API_KEY`, `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID`, `SARVAM_VOICE_APP_ID`, and `SARVAM_VOICE_APP_VERSION`. |
| `SARVAM_WEEKLY_REVIEW_ENABLED` | Deploy [`agents/weekly-review-managed-agent.md`](agents/weekly-review-managed-agent.md) as a [Managed Agent](https://docs.sarvam.ai/managed-agents/quickstart) with no connectors or write tools, then set `SARVAM_WEEKLY_REVIEW_AGENT_ID`. |

`node scripts/check-agents.mjs` checks both agent configurations and names anything missing. Inside the app, the
**Integrations** page shows the same readiness for all eleven products.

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

Each student can send 40 chats, 30 voice questions and 20 listen requests an hour.

</details>

To enable Google sign-in, set `GOOGLE_CLIENT_ID` in `.env` and register the website under the Google web client's
**Authorized JavaScript origins**. For local use, add `http://localhost` and `http://localhost:3000` and open the app
at `http://localhost:3000`. The popup flow needs no client secret or redirect URI. Existing learners can sign in
with their password and connect Google under **Goal** using the same email.

<details>
<summary><b>Reset the data</b></summary>

`docker compose run --rm backend npm run db:reset` restores the original data.
`docker compose down -v` deletes everything, including accounts.

</details>

## How it is built

| Folder | What it holds |
|---|---|
| `frontend/` | Next.js web app |
| `backend/` | Node and Express API, tutoring, speech and translation |
| `student_intelligence/` | Python service that estimates skill levels and builds the path and schedule |
| `litellm/` | Proxy that sends chat and embedding calls to Sarvam |
| `seed_data/` | Goals, skills, lessons, questions, free resources and sample students |
| `docs/` | [How skill levels are decided](docs/mastery_engine.md), [AWS deployment](docs/deploy-aws.md) |

## Tests

Run each line from the project root. The backend PDF tests need `pdfinfo` from Poppler (`poppler-utils`),
which is installed in the backend container.

```bash
(cd backend && npm ci && npm test)
(cd frontend && npm ci && npm run typecheck && npm run lint && node scripts/check-mastery-parity.mjs && node --test scripts/check-live-tutor-audio.mjs scripts/check-lesson-topics.mjs)
(cd student_intelligence && uv run --no-project --with-requirements requirements.txt --with pytest pytest)
```

With the app running, this asks Manabi 20 real questions and checks the answers. It uses Sarvam credit:

```bash
docker compose exec backend npm run eval
```

## Limits

- The level each goal needs is our own estimate.
- Translations have not been checked by native speakers.
