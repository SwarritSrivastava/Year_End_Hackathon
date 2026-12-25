# Manabi

**An AI tutor you can talk to in your own language.**

Pick a goal, such as data scientist or software developer. Manabi tests what you already know, puts the missing
skills in the right order, and plans your study day by day. You can ask questions by voice in 11 languages, including
Hindi, Tamil and Bengali, and hear the answer spoken back.

Built for Sarvam AI's Year-End Hackathon, "Learn a New Skill" track.

## What it does

- **Assess:** a short adaptive test finds what you know and where the gaps are.
- **Plan:** you get an ordered skill path, basics first, with lessons, free resources and daily tasks.
- **Practise:** questions match the parts you haven't got yet, and topic tests update your path.
- **Ask Manabi:** ask by voice or text. Answers use the app's own lessons and your plan.
- **Prove it:** a skill counts as mastered only after a check on questions you haven't seen.

There are 4 goals and 9 skills: programming, data structures, statistics, data science and machine learning, calculus,
linear algebra, databases, optimisation and numerical methods.

The AI can only *suggest* a plan change, such as fewer hours in exam week. The student confirms it, and fixed rules
rebuild the path.

**Languages:** English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia.

## How it uses Sarvam

| Hackathon product | Where to try it | Integration |
|---|---|---|
| **Sarvam 105B** | Ask Manabi a question or ask it to suggest a plan change | [`buddyAgent.service.js`](backend/services/buddyAgent.service.js) |
| **Token Factory** | Open a lesson or saved note and generate three self-study questions with Gemma 4; lesson search also uses EmbeddingGemma 2 | [`reviewQuestions.service.js`](backend/services/reviewQuestions.service.js), [`lessonSearch.service.js`](backend/services/lessonSearch.service.js) |
| **Sarvam Prism** | Submit a short answer in Practice, then choose **Feedback on my explanation** | [`prismFeedback.service.js`](backend/services/prismFeedback.service.js) |
| **Saaras** | Record a question in Ask Manabi and review the transcript | [`sarvam.util.js`](backend/utils/sarvam.util.js) |
| **Bulbul** | Select **Listen** on an Ask Manabi answer or a saved note | [`voice.service.js`](backend/services/voice.service.js) |
| **Dictate** | On Today, select **Record a study note**, edit the draft, then save | [`studyNotes.service.js`](backend/services/studyNotes.service.js) |
| **Mayura / Sarvam Translate** | Change the conversation language or choose **Translate note** on a saved note | [`translation.service.js`](backend/services/translation.service.js) |
| **Document AI** | On Today, import a PDF up to 1 MB and 8 pages, then review the extracted text before saving | [`documentImport.service.js`](backend/services/documentImport.service.js) |
| **Voice Agents** | In Ask Manabi, choose **Start live tutor** after provisioning the voice agent | [`liveTutor.service.js`](backend/services/liveTutor.service.js) |
| **Content Studio** | In Admin → Recordings, dub and review a clip. After publishing, open the **Abstraction and program structure** lesson for Hindi and Tamil audio and captions | [`lessonDubbing.service.js`](backend/services/lessonDubbing.service.js) |
| **Cowork** | Plan → Week → **Draft my weekly review** uses the documented Managed Agents API. Confirm with Sarvam that this API qualifies as Cowork before submitting it under that name. | [`weeklyReview.service.js`](backend/services/weeklyReview.service.js) |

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
cp .env.example .env      # then set SARVAM_API_KEY in .env
docker compose up
```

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

### Enable the additional Sarvam flows

Set each desired flag to `1` in `.env` and run `docker compose up -d backend` to apply the settings. The existing chat, lesson search, voice and translation
paths use `SARVAM_API_KEY`. The new switches are off by default. Study notes and PDF imports require your own account;
sample accounts are shared.

| Flag | Setup |
|---|---|
| `SARVAM_DICTATE_ENABLED` | Record up to 28 seconds in Today → Study notes. |
| `SARVAM_DOCUMENT_AI_ENABLED` | Import a short study PDF in Today → Study notes. |
| `SARVAM_REVIEW_QUESTIONS_ENABLED` | Generate review questions from a note or lesson. |
| `SARVAM_PRISM_ENABLED` | Review an already-submitted short answer in Practice. It does not change the grade. |
| `SARVAM_DUBBING_ENABLED` | Set `ADMIN_PASSWORD`. In Admin → Recordings, upload an original, single-speaker English PCM WAV (mono, 16-bit, 1–20 seconds). Check status, preview the audio and captions, then publish. |
| `SARVAM_LIVE_TUTOR_ENABLED` | Create and commit a read-only [Samvaad web agent](https://docs.sarvam.ai/voice-agents/deploy/deploy-with-code) using the Abstraction and program structure lesson. Set `SARVAM_VOICE_API_KEY`, `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID`, `SARVAM_VOICE_APP_ID`, and `SARVAM_VOICE_APP_VERSION`. Cap sessions at three minutes in the deployment, and leave write tools disconnected. |
| `SARVAM_WEEKLY_REVIEW_ENABLED` | Set `SARVAM_WEEKLY_REVIEW_AGENT_ID` to a deployed [Managed Agent](https://docs.sarvam.ai/managed-agents/quickstart) with no connectors or write tools. Instruct it to use only the supplied summary and return JSON with a `summary` string and exactly three strings in `next_steps`. |

For the standalone SDK check in the folder with your `.env`:

```bash
uv venv .venv
uv pip install --python .venv/bin/python sarvamai
uv run --no-project --env-file .env .venv/bin/python scripts/sarvam_hello.py
```

<details>
<summary><b>Settings</b></summary>

| Variable | Default | Meaning |
|---|---|---|
| `SARVAM_API_KEY` | none | Needed for all AI features |
| `SARVAM_CHAT_MODEL` | `sarvam-105b` | Chat model |
| `SARVAM_EMBEDDING_MODEL` | `embeddinggemma-2` | Lesson search model |
| `SARVAM_DAILY_LIMIT` | `500` | Chat and voice requests a day for the whole app |
| `LLM_REASONING_EFFORT` | `low` | `none`, `low`, `medium` or `high` |
| `ADMIN_EMAIL` | `admin@manabi.local` | Admin account; keep your existing value on upgrades |
| `ADMIN_PASSWORD` | none | Set at least 8 characters to create the admin account |
| `COOKIE_SECURE` | `0` | Set to `1` when served over https |

Each student can send 40 chats, 30 voice questions and 20 listen requests an hour.

</details>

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
| `docs/` | [How skill levels are decided](docs/mastery_engine.md) |

## Tests

Run each line from the project root:

```bash
(cd backend && npm ci && npm test)
(cd frontend && npm ci && npm run typecheck && npm run lint && node scripts/check-mastery-parity.mjs)
(cd student_intelligence && uv run --no-project --with-requirements requirements.txt --with pytest pytest)
```

With the app running, this asks Manabi 20 real questions and checks the answers. It uses Sarvam credit:

```bash
docker compose exec backend npm run eval
```

## Limits

- Statistics, calculus and linear algebra have questions, topics and free resources, but no lessons yet.
- The level each goal needs is our own estimate.
- Translations have not been checked by native speakers.
