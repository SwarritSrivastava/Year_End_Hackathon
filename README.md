# Manabi

**An AI tutor you can talk to in your own language. You prove each skill before you move on.**

**[Try it live](https://13-234-94-74.sslip.io)** (no account needed) · [Watch the 78-second demo](https://drive.google.com/file/d/13C5S7DTEfaAu_Tow_FBGMNADDRDKCnKv/view?usp=sharing) · [Run it yourself](#run-it)

https://github.com/user-attachments/assets/e8d51166-a979-4732-aef2-3b465fb61898

## The problem

"Learn data science" is an easy New Year resolution to make and a hard one to keep. Beginners don't know where to start
or what comes next. Most good material is in English, and finishing a video doesn't show whether you learned anything.

Manabi turns the goal into a daily plan, answers questions by voice in 10 Indian languages and English, and counts a
skill only when the learner passes questions they haven't seen. Built for the **Learn a New Skill** track of Sarvam AI's
[Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon).

## Try it in three minutes

1. Open the [live site](https://13-234-94-74.sslip.io) and choose **Reviewing Manabi? Open sample student**.
2. Pick **Kavya**. Choose Hindi or Tamil, answer the Python question, listen to the explanation and explain it back.
   Then open **Today → Expense tracker** to build and download a Python program in four stages.
3. Go back and pick **Meera** to see a full study plan. Open **Ask Manabi** and try:
   - "What is a SQL join?", then select **Listen**
   - "अमूर्तन क्या है? एक आसान उदाहरण दो।" with the language set to Hindi
   - "I have exams until Friday, move my tasks". Manabi suggests a lighter plan and waits for you to confirm.
4. Create an account to take the starting assessment, save notes and build your own plan.

## What makes it different

- **Voice in your language.** Ask and listen in Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi,
  Punjabi, Odia or English. Lessons and practice explanations can be translated and read aloud too. Menus are in English.
- **Proof instead of streaks.** Reading a lesson or doing practice never marks a skill as mastered. A check on unseen
  questions does. [How skill levels are decided](docs/mastery_engine.md)
- **The AI suggests, the learner decides.** Manabi can propose a lighter exam week or a new goal. Nothing changes until
  the learner confirms, and fixed rules rebuild the plan.
- **Answers with sources.** The tutor uses the app's own lessons and shows them under **Based on**.

| Ask Manabi in Hindi | The study plan |
|---|---|
| ![Ask Manabi answering in Hindi with its lesson sources](docs/screenshots/ask-in-hindi.jpg) | ![A study plan with ordered skills and topic tests](docs/screenshots/study-plan.jpg) |

## What it does

- **Assess:** a short adaptive test finds what you know and where the gaps are.
- **Plan:** an ordered skill path, basics first, with lessons, free resources and daily tasks that fit your hours.
- **Practise:** questions target your weak parts. Twelve lessons have Python exercises that run in the browser, and
  the Software Developer path adds a downloadable expense tracker. Coding checks are saved as practice.
- **Coach:** a guided exercise finds the misconception behind a wrong answer, then checks it with a new question.
- **Remember:** dictate notes or import a short PDF, then translate them or turn them into review questions.
  Study saved material by section, or open **Today** to jump to your first due spaced review.
- **Translate and listen:** hear worked examples and assessment summaries, or translate the prompt and choices
  before answering supported multiple-choice practice questions.
- **Share progress:** copy your mastery-check dates and evidence where available, with coding practice listed separately.

There are 4 career goals, 9 skills and 63 lessons.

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

The live site's **Goal → Sarvam integrations** page shows which of these are switched on there. Voice Agents, Content Studio
and Managed Agents need [extra setup](docs/setup.md#sarvam-flows-are-on-by-default) when you run Manabi yourself.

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

You need [Docker](https://docs.docker.com/get-docker/) with Compose v2 and a
[Sarvam API key](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/SwarritSrivastava/Year_End_Hackathon.git
cd Year_End_Hackathon
cp .env.example .env        # then set SARVAM_API_KEY in .env
./scripts/quickstart.sh
```

Open http://localhost:3000. The first start takes a few minutes while Docker builds the app.

- [Full setup, settings and troubleshooting](docs/setup.md)
- [Deploy on AWS with HTTPS and automatic updates](docs/deploy-aws.md)

## How it is built

| Folder | What it holds |
|---|---|
| `frontend/` | Next.js and React web app |
| `backend/` | Node and Express API: tutoring, speech, translation and accounts |
| `student_intelligence/` | Python service that estimates skill levels and builds the path and schedule |
| `litellm/` | Proxy that sends chat and embedding calls to Sarvam |
| `seed_data/` | Goals, skills, lessons, questions, free resources and sample students |
| `agents/` | Definitions for the live tutor and weekly review agents |
| `docs/` | Setup, deployment and how skill levels are decided |

Postgres stores the data, and `docker-compose.yml` runs everything together.

## Tests

[GitHub runs these](.github/workflows/test.yml) on every push, and the live site updates only when they pass.
To run them yourself, run each line from the project root. The backend PDF tests need `pdfinfo` from
Poppler (`poppler-utils`), which is installed in the backend container. The frontend exercise checks use
`uv` to run the Python starters and reference solutions.

```bash
(cd backend && npm ci && npm test)
(cd frontend && npm ci && npm run typecheck && npm run lint && node --test scripts/check-*.mjs)
(cd student_intelligence && uv run --no-project --with-requirements requirements.txt --with pytest pytest)
```

With the app running, this asks Manabi 20 real questions and checks the answers. It uses Sarvam credit:

```bash
docker compose exec backend npm run eval
```
