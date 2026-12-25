# Learning Buddy

**An AI tutor you can talk to in your own language.**

Pick a goal, such as data scientist or software developer. Learning Buddy tests what you already know, puts the missing
skills in the right order, and plans your study day by day. You can ask questions by voice in 11 languages, including
Hindi, Tamil and Bengali, and hear the answer spoken back.

Built for Sarvam AI's Year-End Hackathon, "Learn a New Skill" track.

## What it does

- **Assess:** a short adaptive test finds what you know and where the gaps are.
- **Plan:** you get an ordered skill path, basics first, with lessons, free resources and daily tasks.
- **Practise:** questions match the parts you haven't got yet, and topic tests update your path.
- **Ask Buddy:** ask by voice or text. Answers use the app's own lessons and your plan.
- **Prove it:** a skill counts as mastered only after a check on questions you haven't seen.

There are 4 goals and 9 skills: programming, data structures, statistics, data science and machine learning, calculus,
linear algebra, databases, optimisation and numerical methods.

The AI can only *suggest* a plan change, such as fewer hours in exam week. The student confirms it, and fixed rules
rebuild the path.

**Languages:** English, Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi and Odia.

## How it uses Sarvam

One Sarvam API key runs every AI feature.

| Model | Job |
|---|---|
| **Sarvam 105B** | Answers questions, suggests plan changes, understands goals |
| **Saaras v4** | Turns speech into text and detects the language |
| **Mayura v1** | Translates questions and answers |
| **Bulbul v4 Flash** | Reads answers aloud, with a voice for each language |
| **EmbeddingGemma 2** | Finds relevant lessons (an open Google model hosted by Sarvam) |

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

If a Sarvam service is down, the app keeps going: Buddy falls back to English when translation fails, typing still works
when voice fails, and lesson search switches to keywords. Plans, practice and progress don't need the chat model.

## Run it

You need Docker with Compose v2 and a [Sarvam API key](https://dashboard.sarvam.ai).

```bash
git clone https://github.com/SwarritSrivastava/Year_End_Hackathon.git
cd Year_End_Hackathon
cp .env.example .env      # then set SARVAM_API_KEY in .env
docker compose up
```

The first start takes a few minutes. Then open http://localhost:3000, create an account and select **Ask Buddy**.

| Page | Address |
|---|---|
| Web app | http://localhost:3000 |
| Admin | http://localhost:3000/admin |
| Database viewer | http://localhost:8080 |

Browsers allow the microphone only on `localhost` or over https.

<details>
<summary><b>Settings</b></summary>

| Variable | Default | Meaning |
|---|---|---|
| `SARVAM_API_KEY` | none | Needed for all AI features |
| `SARVAM_CHAT_MODEL` | `sarvam-105b` | Chat model |
| `SARVAM_EMBEDDING_MODEL` | `embeddinggemma-2` | Lesson search model |
| `SARVAM_DAILY_LIMIT` | `500` | Chat and voice requests a day for the whole app |
| `LLM_REASONING_EFFORT` | `low` | `none`, `low`, `medium` or `high` |
| `ADMIN_EMAIL` | `admin@learning-buddy.local` | Admin account |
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
| `backend/` | Node and Express API, Ask Buddy, speech and translation |
| `student_intelligence/` | Python service that estimates skill levels and builds the path and schedule |
| `litellm/` | Proxy that sends chat and embedding calls to Sarvam |
| `seed_data/` | Goals, skills, lessons, questions, free resources and sample students |
| `docs/` | [How skill levels are decided](docs/mastery_engine.md) |

## Tests

Run each line from the project root:

```bash
(cd backend && npm ci && npm test)
(cd frontend && npm ci && npm run typecheck && npm run lint && node scripts/check-mastery-parity.mjs)
pip install -r student_intelligence/requirements.txt
(cd student_intelligence && python -m pytest)
```

With the app running, this asks Ask Buddy 20 real questions and checks the answers. It uses Sarvam credit:

```bash
docker compose exec backend npm run eval
```

## Limits

- Statistics, calculus and linear algebra have questions, topics and free resources, but no lessons yet.
- The level each goal needs is our own estimate.
- Translations have not been checked by native speakers.
