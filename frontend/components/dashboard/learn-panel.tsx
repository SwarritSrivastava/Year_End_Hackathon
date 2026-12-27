"use client";

import { useEffect, useState } from "react";
import { loadLearn, type LearnTask, type LearnTopic } from "@/lib/content/learn";
import { codeExerciseFor } from "@/lib/content/code-exercises";
import { pickTopic } from "@/lib/content/lesson-topics";
import { MAX_TRANSLATION_CHARS } from "@/lib/content/practice-translation";
import { pageTitle, pillDark, pillOutline } from "@/components/studio/styles";
import { useDashboard } from "./context";
import { ExplainInMyLanguage } from "./explain-in-language";
import { ReviewQuestions } from "./review-questions";
import { TryCode } from "./try-code";
import { DubbedLesson } from "./dubbed-lesson";

type Mark = "got" | "not";

function useMarks(key: string) {
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  useEffect(() => {
    try {
      setMarks(JSON.parse(localStorage.getItem(key) || "{}"));
    } catch {
      setMarks({});
    }
  }, [key]);
  const set = (id: string, m: Mark) =>
    setMarks((s) => {
      const n = { ...s, [id]: m };
      try {
        localStorage.setItem(key, JSON.stringify(n));
      } catch {}
      return n;
    });
  return { marks, set };
}

export function useLearn(skillId: string, topicId: string | null | undefined, taskTitle: string) {
  const [learn, setLearn] = useState<{ topic: LearnTopic | null; tasks: LearnTask[] }>({ topic: null, tasks: [] });
  useEffect(() => {
    let alive = true;
    loadLearn().then((d) => {
      if (!alive) return;
      const topic = pickTopic(d.topics[skillId], topicId, taskTitle);
      setLearn({ topic, tasks: topicId || topic ? (d.tasks[skillId] ?? []) : [] });
    }, () => {});
    return () => {
      alive = false;
    };
  }, [skillId, topicId, taskTitle]);
  return learn;
}

export function LearnBody({ topic, tasks }: { topic: LearnTopic | null; tasks: LearnTask[] }) {
  return (
    <>
      {topic && <LessonContent key={topic.topic_id} topic={topic} />}
      {tasks.map((t) => (
        <TaskBody key={t.id} task={t} />
      ))}
    </>
  );
}

export function LessonContent({ topic, standalone = false }: { topic: LearnTopic; standalone?: boolean }) {
  const { studentId } = useDashboard();
  const { marks, set } = useMarks(`learn:${studentId}:${topic.topic_id}`);
  const got = topic.questions.filter((q) => marks[q.id] === "got").length;
  const marked = topic.questions.filter((q) => marks[q.id]).length;
  const Title = standalone ? "h1" : "h3";
  const PracticeTitle = standalone ? "h2" : "h4";
  const example = topic.example
    ? [topic.example.problem, ...topic.example.steps, topic.example.result].filter(Boolean).join("\n\n")
    : "";

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[0.875rem] text-graphite">
          About {topic.minutes} min
        </p>
        <Title className={standalone ? pageTitle : "text-headline"}>{topic.title}</Title>
        <p className="mt-2 font-bold">{topic.objective}</p>
        <p className="mt-2">{topic.explanation}</p>
      </div>
      <ExplainInMyLanguage studentId={studentId} text={`${topic.objective}\n\n${topic.explanation}`} />
      {codeExerciseFor(topic.topic_id) && <TryCode exercise={codeExerciseFor(topic.topic_id)!} />}
      <DubbedLesson topic={topic.topic_id} />
      {topic.example && (
        <div className="rounded-field bg-pen-wash p-3">
          <p className="font-bold">Worked example</p>
          <p className="mt-1">{topic.example.problem}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {topic.example.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          {topic.example.result && <p className="mt-2 font-bold">{topic.example.result}</p>}
          {example && example.length <= MAX_TRANSLATION_CHARS && (
            <div className="mt-3">
              <ExplainInMyLanguage studentId={studentId} text={example} />
            </div>
          )}
        </div>
      )}
      {topic.mistake && (
        <p>
          <span className="font-bold">Common mistake: </span>
          {topic.mistake}
        </p>
      )}
      {topic.links.length > 0 && (
        <p className="text-[0.9375rem]">
          Read more:{" "}
          {topic.links.map((l, i) => (
            <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
              {l.title}
              {i < topic.links.length - 1 ? ", " : ""}
            </a>
          ))}
        </p>
      )}
      <div>
        <div className="flex items-baseline justify-between gap-3 border-b border-rule pb-2">
          <PracticeTitle className="font-extrabold">Self-check · {topic.questions.length} questions</PracticeTitle>
          <p className="text-[0.9375rem] text-graphite">{marked ? `${got} of ${marked} marked “I got it”` : "Not graded"}</p>
        </div>
        <ol className="divide-y divide-rule">
          {topic.questions.map((q, i) => (
            <QuestionRow key={q.id} n={i + 1} q={q} mark={marks[q.id]} onMark={(m) => set(q.id, m)} />
          ))}
        </ol>
        <ReviewQuestions kind="lesson" id={topic.topic_id} />
      </div>
    </div>
  );
}

function QuestionRow({ n, q, mark, onMark }: { n: number; q: LearnTopic["questions"][number]; mark?: Mark; onMark: (m: Mark) => void }) {
  const { openChat } = useDashboard();
  const [answer, setAnswer] = useState("");
  const [shown, setShown] = useState(false);
  return (
    <li className="py-3">
      <p className="font-bold">
        {n}. {q.q}
      </p>
      <textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        rows={2}
        aria-label={`Your answer to question ${n}`}
        placeholder="Write your answer first (optional)"
        className="mt-2 w-full rounded-field border border-rule bg-surface p-2"
      />
      <div className="mt-2 flex flex-wrap gap-2">
        {!shown && (
          <button type="button" onClick={() => setShown(true)} className={pillDark}>
            Show answer
          </button>
        )}
        {answer.trim() && (
          <button
            type="button"
            onClick={() => openChat(`Check my answer.\nQuestion: ${q.q}\nMy answer: ${answer.trim()}\nTell me what I got right and what I missed, without just giving the answer.`)}
            className={pillOutline}
          >
            Ask Manabi to check
          </button>
        )}
      </div>
      {shown && (
        <div className="mt-2 rounded-field bg-pen-wash p-3">
          <p>
            <span className="font-bold">Answer: </span>
            {q.answer}
          </p>
          {q.points.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-[0.9375rem]">
              {q.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="How did you do?">
            <button
              type="button"
              aria-pressed={mark === "got"}
              onClick={() => onMark("got")}
              className={mark === "got" ? pillDark : pillOutline}
            >
              I got it
            </button>
            <button
              type="button"
              aria-pressed={mark === "not"}
              onClick={() => onMark("not")}
              className={mark === "not" ? pillDark : pillOutline}
            >
              Not yet
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function TaskBody({ task }: { task: LearnTask }) {
  const { openChat } = useDashboard();
  const [text, setText] = useState("");
  return (
    <div className="space-y-2">
      <h3 className="text-lg font-extrabold">{task.title}</h3>
      <p>{task.prompt}</p>
      <p className="font-bold">A good answer:</p>
      <ul className="list-disc pl-5">
        {task.criteria.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      {task.link && (
        <a href={task.link.url} target="_blank" rel="noopener noreferrer" className="font-bold underline decoration-rule underline-offset-4 hover:decoration-ink">
          {task.link.title}
        </a>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        aria-label="Your answer"
        className="w-full rounded-field border border-rule bg-surface p-2"
      />
      <button
        type="button"
        disabled={!text.trim()}
        onClick={() =>
          openChat(
            `Give me feedback on this written task.\nTask: ${task.prompt}\nA good answer: ${task.criteria.join(" ")}\nMy answer: ${text.trim()}\nSay which points I met, which I missed, and one thing to improve.`,
          )
        }
        className={pillDark}
      >
        Get feedback from Manabi
      </button>
    </div>
  );
}
