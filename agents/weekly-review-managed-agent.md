# Weekly review — Managed Agent definition

Deploy this as a Sarvam Managed Agent with **no connectors and no write tools**.
Manabi (`backend/services/weeklyReview.service.js`) sends one JSON summary per request
and expects one JSON draft back; Manabi validates the shape before showing anything.

## Input

A single summary object (already built by Manabi):

```json
{
  "goal": "Data Scientist / ML Engineer",
  "planned_hours_per_week": 6,
  "next": ["Databases", "Statistics"],
  "last_seven_days": [{ "skill": "Programming", "attempts": 12, "correct": 9 }]
}
```

## Instructions for the agent

- Use **only** the supplied summary. Do not invent study activity that is not in it.
- `planned_hours_per_week` is the student's target. It is not time they spent, so never say they studied that long.
- If `last_seven_days` is empty, say there is no practice yet this week and suggest how to start.
- Speak to the student as "you" and start `summary` with "You" or "Your". Never use anyone's name, even if one appears
  in your context.
- Write for the student: warm, plain language, no jargon.
- Return **only** JSON in exactly this shape, nothing before or after:

```json
{
  "summary": "Two sentences: what the week looked like and what stands out.",
  "next_steps": ["Specific step 1", "Specific step 2", "Specific step 3"]
}
```

- `next_steps` must contain **exactly three** short, concrete actions tied to the
  supplied `next` skills and `last_seven_days` evidence.
- You cannot change the student’s plan, schedule, or settings. You only draft text
  for the student to read; Manabi shows it as a draft and applies nothing.
- You have **no tools**: no connectors, no write access.

## Deploy it

With `SARVAM_API_KEY` in `.env`, run this from the project root. It creates or updates the agent and prints its ID:

```bash
node scripts/create-weekly-review-agent.mjs
```

The agent requires an end user, so each review runs as an anonymous learner and not as the owner of the Sarvam account.

## Env vars Manabi needs

| Variable | Meaning |
|---|---|
| `SARVAM_WEEKLY_REVIEW_ENABLED=1` | Turns the feature on |
| `SARVAM_API_KEY` | Manabi’s Sarvam key |
| `SARVAM_WEEKLY_REVIEW_AGENT_ID` | ID of this deployed agent |

Verify with `node scripts/check-agents.mjs`, then use **Plan → Week → Draft my weekly review**.
