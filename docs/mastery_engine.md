# How the app decides what you know

Skill levels come only from answers. The language model never picks a question, scores a test or marks a skill as
mastered.

## The three stages

1. **Starting test.** Adaptive: at most 18 questions and 15 minutes. Each answer updates the estimate for that skill, and
   the next question is the one that tells the engine most. A skill stops early once the engine is confident it is above
   or below the level the goal needs.
2. **Practice and topic tests.** Practice is for learning and never changes a skill level. Topic tests are short and timed,
   and their answers do.
3. **Mastery check.** 6 to 12 questions the student has not seen, without hints. A skill counts as mastered only when all
   four conditions hold:
   - the level is above the goal's bar with at least 85% probability
   - every part of the skill was answered correctly, including one harder and one transfer question
   - no known misconception is still showing
   - one written explanation meets its rubric

## The model

- Questions use a three-parameter item response model. The difficulty comes from the question's level, not from real
  student data yet.
- Self-ratings are weak evidence, with a weight of 0.2. Tested answers count 1.0 and fade over about 90 days.
- A right answer marked "guessing" counts half. Speed changes the weight of an answer a little, and never turns a wrong
  answer into a right one.
- Practice tracks each part of a skill with Bayesian Knowledge Tracing.

## Question bank

230 questions over 9 skills, in seven formats: multiple choice, two-tier, numeric, multi-select, ordering, fill in the
blank and short answer. Answers stay on the server, which grades every question.

## Simulation

These are simulated students, not real ones. Run it with `python -m sie.mastery_engine.simulate` in
`student_intelligence/`.

| | Adaptive test | Four easy questions per skill |
|---|---|---|
| Right call, above or below the bar | 77.4% | 57.4% |
| Questions per student | 15.9 | 24 |
| Weak skills called known | 6.0% | 57.8% |

The mastery check is strict: 1.8% of the simulated students it passed were below the bar, but it also fails many who are
above it on their first try.

## Where it lives

| Part | Path |
|---|---|
| Engine | `student_intelligence/sie/mastery_engine/` |
| Same engine in the browser | `frontend/lib/mastery/` |
| Check that both agree | `frontend/scripts/check-mastery-parity.mjs` |
| Skill path and schedule | `student_intelligence/sie/path.py`, `schedule.py` |
| Grading | `backend/utils/answerGrading.js` |

After changing the engine, run `python scripts/make_mastery_parity_fixture.py` and then
`node frontend/scripts/check-mastery-parity.mjs`.
