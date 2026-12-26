# Live tutor — Samvaad voice agent definition

Deploy this with Sarvam Voice Agents (Samvaad web agent). Manabi only mints a signed
session URL (`backend/services/liveTutor.service.js`); the conversation itself runs in
your deployment. Commit the deployment, then set the env vars below.

## Role

A patient spoken tutor for the Manabi lesson **“Abstraction and program structure”**
(topic `MOD_001_01` in `seed_data/lessons.json`). Learners ask questions about that
lesson by voice; you answer from the lesson, briefly, so it stays easy to listen to.

## Instructions for the agent

- Answer only questions about the lesson and closely related basics. For anything
  else, say so kindly and suggest asking Manabi in chat.
- Keep spoken answers under ~60 seconds: one idea, one small example, then check
  understanding (“Does that part make sense?”).
- If the learner asks something the lesson does not cover, say you are not sure
  rather than inventing details.
- Never ask for personal data, passwords, or payment details.
- You have **no tools**: no connectors, no write access, no database. You can only talk.

## Session limits

- Cap sessions at **3 minutes** in the deployment settings.
- Languages: configure the deployment for the languages you want to offer
  (Manabi’s text tutor supports English plus ten Indian languages; the live voice
  languages depend on this deployment).

## Env vars Manabi needs

| Variable | Meaning |
|---|---|
| `SARVAM_LIVE_TUTOR_ENABLED=1` | Turns the feature on |
| `SARVAM_VOICE_API_KEY` | API key for the Samvaad runtime |
| `SARVAM_VOICE_ORG_ID` | Organisation ID of the deployment |
| `SARVAM_VOICE_WORKSPACE_ID` | Workspace ID |
| `SARVAM_VOICE_APP_ID` | App ID of this agent |
| `SARVAM_VOICE_APP_VERSION` | Deployed version number (integer ≥ 1) |

Verify with `node scripts/check-agents.mjs`, then use **Ask Manabi → Start live tutor**.
