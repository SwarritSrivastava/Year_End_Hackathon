# Manabi

**An AI tutor you can talk to in your own language.**

**[Try Manabi live](https://13-234-94-74.sslip.io)**. Open a sample student to look around without an account.

https://github.com/user-attachments/assets/e8d51166-a979-4732-aef2-3b465fb61898

▶ [Watch the demo on Google Drive](https://drive.google.com/file/d/13C5S7DTEfaAu_Tow_FBGMNADDRDKCnKv/view?usp=sharing) if the player above doesn't load.

Pick a goal, such as data scientist or software developer. Manabi tests what you already know, puts the missing
skills in the right order, and plans your study day by day. You can ask questions by voice in 11 languages, including
Hindi, Tamil and Bengali, and hear the answer spoken back.

Built for Sarvam AI's [Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon), **Learn a New Skill** track.
Manabi helps beginners who know what they want to learn but don't know where to start. It combines a
voice tutor that understands their language with an adaptive plan that changes as they demonstrate skills.

## Hackathon submission

| Item | Where to find it |
|---|---|
| Track | **Learn a New Skill** — Sarvam AI Year-End Hackathon |
| Problem | Beginners know what they want to learn (data scientist, software developer, …) but not where to start, in which order, or how to ask for help in their own language. Manabi assesses, plans the path day by day, and tutors by voice in 10 Indian languages + English. |
| Live app | **[Try Manabi live](https://13-234-94-74.sslip.io)** — no account needed: choose a sample student (e.g. Kavya) on the sign-in page |
| Demo video | **[▶ Watch the 78-second demo (Google Drive)](https://drive.google.com/file/d/13C5S7DTEfaAu_Tow_FBGMNADDRDKCnKv/view?usp=sharing)** — opens a sample student, asks Manabi in Hindi and listens to the spoken reply, then shows the study plan |
| Public GitHub repository | [Manabi source](https://github.com/SwarritSrivastava/Year_End_Hackathon) |
| Run it yourself | [Step-by-step setup](#run-it) — Docker + one Sarvam API key, about 5 minutes |
| Sarvam products used | 11 integrations — [product checklist, where to try each one, and the code](https://github.com/SwarritSrivastava/Year_End_Hackathon/blob/main/README.md#how-it-uses-sarvam) |
| Indian languages | 10 (Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi, Odia) + English — [details](#what-it-does) |

Sarvam's [leaderboard](https://www.sarvam.ai/year-end-hackathon#leaderboard) also counts progress updates, real commit
days, approved public build posts and product feedback. Build updates use the registered email, public GitHub URL,
and the products actually used; add the live and demo URLs when available. Share build posts with `@SarvamAI`,
`@SarvamForDevs` and `#SarvamYearEndHackathon`. Submit product feedback through the
[official form](https://tally.so/r/EqK2bo). The leaderboard counts for 10% of the final score; judges review the full
submission for the other 90%. See [Sarvam's scoring criteria](https://www.sarvam.ai/year-end-hackathon#points)
and [leaderboard update form](https://www.sarvam.ai/year-end-hackathon#update).

### Demo video

**[▶ Watch the demo video (78 seconds, Google Drive)](https://drive.google.com/file/d/13C5S7DTEfaAu_Tow_FBGMNADDRDKCnKv/view?usp=sharing)**

The clip opens a sample student without signing up, asks Manabi a question in Hindi and plays the spoken answer, then shows the ordered study plan and skill path. The same file is also versioned in this repo at [`docs/demo.mp4`](docs/demo.mp4) as a backup, and screenshots from it are under [What it does](#what-it-does).

### Reviewer walkthrough

0. **Fastest look (no account):** choose **Kavya** on the sign-in page for a fresh sample session. Pick Hindi or Tamil,
   then try answering the Python question. Read or listen to the explanation, explain it back, and see how Prism
   changes the next practice question. This exercise does not affect mastery. The other sample students open their study plans.
   Then open **Today → Expense tracker** to build and download a Python program in four stages.
1. Create an account, pick **Software Developer**, and complete the starting assessment to get a study plan.
2. Open **Ask Manabi**, pick Hindi or Tamil, and record a question about abstraction. Check the transcript,
   send it, then select **Listen** to hear the reply in that language. You can switch to any of the other listed languages.
   Open a cited lesson under **Based on** to read the source and try its self-checks.
3. Open a recommended lesson and answer a Practice question. Check your feedback and progress. Manabi uses unseen
   questions to check mastery, and asks before applying a suggested schedule change.
4. With the optional features enabled, open **Today → Study notes**. Dictate a note or import a short PDF,
   review and save the text, then choose **Study this text in sections** for a reading checklist and unverified
   questions from each section. In a short-answer Practice item,
   you can request Prism feedback after submitting. A published dubbed lesson has Hindi and Tamil audio and captions.
5. With the agent features enabled, choose **Ask Manabi → Start live tutor** and ask about abstraction. Then open
   **Plan → Week → Draft my weekly review** to see a summary and three suggestions without changing your plan.

## What it does

- **Assess:** a short adaptive test finds what you know and where the gaps are.
- **Plan:** you get an ordered skill path, basics first, with lessons, free resources and daily tasks. Every goal skill has
  an in-app lesson, including probability and statistics, calculus, and linear algebra.
- **Practise:** questions match the parts you haven't got yet, and topic tests update your path. Twelve lessons include
  runnable Python exercises in programming, data structures, data analysis, ML, and numerical methods. The Software
  Developer path adds a four-stage expense tracker you can download as a `.py` file. Passed coding checks are saved as
  practice and never count towards mastery.
- **Review:** Today shows how many spaced reviews are due and takes you to the first unfinished one.
- **Ask Manabi:** ask by voice or text. Answers use the app's own lessons and your plan.
- **Coach me:** a guided Python exercise (in the main navigation) branches on the misconception behind a wrong answer, asks you to explain it back, then checks a transfer question.
- **Hear it in your language:** translate and listen to lessons, worked examples, practice feedback, and the starting
  assessment summary. In supported multiple-choice practice, you can translate the prompt and choices before answering.
- **Prove it:** a skill counts as mastered only after a check on questions you haven't seen. Copy a shareable summary
  with mastery-check dates and evidence where available, plus a separate record of coding practice.

There are 4 goals and 9 skills: programming, data structures, statistics, data science and machine learning, calculus,
linear algebra, databases, optimisation and numerical methods.

The AI can only *suggest* a plan change, such as fewer hours in exam week. The student confirms it, and fixed rules
rebuild the path.

**Tutoring languages:** Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia,
plus English. Ask Manabi accepts typed and recorded questions and can read replies in all 11, and lessons and practice
explanations offer the same translate-and-listen button. The navigation is in English; the languages available in the
optional live voice mode depend on the Samvaad deployment.

### Screenshots

Frames from the [demo video](https://drive.google.com/file/d/13C5S7DTEfaAu_Tow_FBGMNADDRDKCnKv/view?usp=sharing):

![Ask Manabi answering in Hindi, with lesson sources cited under Based on](docs/screenshots/ask-in-hindi.jpg)

*Ask Manabi answers in Hindi (Listen / Speak), grounded in the app's own lessons shown under “Based on”.*

![Study plan with ordered skills and topic tests](docs/screenshots/study-plan.jpg)

*The study plan: ordered skill path first, then scheduled topic tests that update mastery.*

![A browser-run Python exercise after passing its practice checks](docs/screenshots/try-code.jpg)

*Run Python in a lesson, see which checks pass, and save the result as practice.*

![The Spaced reviews due card links directly to the next revision](docs/screenshots/due-today.jpg)
![A copyable progress summary with the completed expense tracker project listed as practice](docs/screenshots/share-card.jpg)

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

**Prerequisites:** [Docker](https://docs.docker.com/get-docker/) with Compose v2, and a Sarvam API key from
[Indus, Sarvam's dashboard](https://indus.sarvam.ai/key-management). Nothing else — Node, Python and Postgres
run inside the containers. The only required setting is the API key; everything else has a working default in
[`.env.example`](.env.example).

### Step 1 — Clone

```bash
git clone https://github.com/SwarritSrivastava/Year_End_Hackathon.git
cd Year_End_Hackathon
```

### Step 2 — Add your Sarvam API key

```bash
cp .env.example .env
# edit .env and set:  SARVAM_API_KEY=<your key from Indus>
```

`.env` is git-ignored — never commit it. (No key handy? The app still starts and the sample students work;
live AI answers, voice and translation need the key.)

### Step 3 — Start everything with one script

```bash
./scripts/quickstart.sh
```

This builds and starts all five services (web app, backend API, Postgres, the Python student-intelligence
service, and the LiteLLM proxy to Sarvam), waits until the app answers, and prints `Manabi is up:
http://localhost:3000`. The first start takes a few minutes.

Manual equivalent, if you prefer: `docker compose up --build -d`, then open http://localhost:3000.

### Step 4 — Open the app (no account needed for a first look)

Open **http://localhost:3000**. On the sign-in page, choose a sample student — **Kavya** for a guided Python
exercise, or another student to see a full study plan. Sample sessions expire after 12 hours. To use your own
progress, create an account and pick a goal (e.g. Software Developer), then take the short starting assessment.

### Step 5 — Verify your setup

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
- **Upgrading from the pre-rename stack:** stop it first with `docker compose -p learning-buddy down`; existing data volumes are reused. For a fresh, isolated install, set `MANABI_VOLUME_PREFIX=manabi` in `.env`.
- **Stop everything:** `docker compose down`. Add `-v` to also delete all data, including accounts.

</details>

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

Next.js + React frontend · Node/Express API · Python (FastAPI) student-intelligence service · LiteLLM proxy
to Sarvam · Postgres — all wired together by `docker-compose.yml` (see [Step 3](#run-it)).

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
which is installed in the backend container. The frontend exercise checks use `uv` to run the Python starters and reference solutions.

```bash
(cd backend && npm ci && npm test)
(cd frontend && npm ci && npm run typecheck && npm run lint && node --test scripts/check-*.mjs)
(cd student_intelligence && uv run --no-project --with-requirements requirements.txt --with pytest pytest)
```

With the app running, this asks Manabi 20 real questions and checks the answers. It uses Sarvam credit:

```bash
docker compose exec backend npm run eval
```
