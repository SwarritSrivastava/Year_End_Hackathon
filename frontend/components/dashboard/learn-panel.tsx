"use client";

import { useEffect, useState } from "react";
import { loadLearn, type LearnTask, type LearnTopic } from "@/lib/content/learn";
import { pickTopic } from "@/lib/content/lesson-topics";
import { useDashboard } from "./context";
import { ReviewQuestions } from "./review-questions";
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

export function LearnPanel({
  skillId,
  topicId,
  taskTitle,
  done = false,
}: {
  skillId: string;
  topicId?: string | null;
  taskTitle: string;
  done?: boolean;
}) {
  const [topic, setTopic] = useState<LearnTopic | null>(null);
  const [tasks, setTasks] = useState<LearnTask[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    loadLearn().then((d) => {
      if (!alive) return;
      const lesson = pickTopic(d.topics[skillId], topicId, taskTitle);
      setTopic(lesson);
      setTasks(topicId || lesson ? (d.tasks[skillId] ?? []) : []);
    }, () => {});
    return () => {
      alive = false;
    };
  }, [skillId, topicId, taskTitle]);

  if (!topic && tasks.length === 0) return null;
  if (done && !topic) return null;
  const label = topic ? (done ? "Review lesson" : `Learn: ${topic.title}`) : `Written task: ${tasks[0].title}`;

  const panel = (
    <div className="mt-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={done && topic && !open ? "inline-flex h-9 items-center rounded-field bg-accent px-3.5 text-[0.9375rem] font-bold text-white hover:bg-accent-strong" : "inline-flex h-9 items-center rounded-field border border-rule bg-surface px-3.5 text-[0.9375rem] font-bold text-ink hover:border-ink"}
      >
        {open ? "Close" : label}
      </button>
      {open && (
        <div className="mt-3 space-y-5 rounded-field border border-rule bg-surface p-4">
          {topic && <LessonContent key={topic.topic_id} topic={topic} />}
          {tasks.map((t) => (
            <TaskBody key={t.id} task={t} />
          ))}
        </div>
      )}
    </div>
  );
  if (!done) return panel;
  return (
    <div className="mt-3 rounded-field border border-line bg-chalk px-3 py-2.5">
      <p className="text-[0.9375rem]">
        <b>Self-check:</b> {topic?.questions.length} questions
      </p>
      {panel}
    </div>
  );
}

export function LessonContent({ topic, standalone = false }: { topic: LearnTopic; standalone?: boolean }) {
  const { studentId } = useDashboard();
  const { marks, set } = useMarks(`learn:${studentId}:${topic.topic_id}`);
  const got = topic.questions.filter((q) => marks[q.id] === "got").length;
  const marked = topic.questions.filter((q) => marks[q.id]).length;
  const Title = standalone ? "h1" : "h3";
  const PracticeTitle = standalone ? "h2" : "h4";

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[0.875rem] text-graphite">
          About {topic.minutes} min
        </p>
        <Title className={standalone ? "text-[2rem] leading-tight font-extrabold" : "text-lg font-extrabold"}>{topic.title}</Title>
        <p className="mt-2 font-bold">{topic.objective}</p>
        <p className="mt-2">{topic.explanation}</p>
      </div>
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
          <button type="button" onClick={() => setShown(true)} className="min-h-11 rounded-field bg-ink px-4 font-bold text-white hover:opacity-90">
            Show answer
          </button>
        )}
        {answer.trim() && (
          <button
            type="button"
            onClick={() => openChat(`Check my answer.\nQuestion: ${q.q}\nMy answer: ${answer.trim()}\nTell me what I got right and what I missed, without just giving the answer.`)}
            className="min-h-11 rounded-field border border-ink px-4 font-bold text-ink hover:bg-chalk"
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
              className={`min-h-11 rounded-field px-4 font-bold ${mark === "got" ? "bg-good text-white" : "border-2 border-good text-good"}`}
            >
              I got it
            </button>
            <button
              type="button"
              aria-pressed={mark === "not"}
              onClick={() => onMark("not")}
              className={`min-h-11 rounded-field px-4 font-bold ${mark === "not" ? "bg-ink text-white" : "border-2 border-ink text-ink"}`}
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
        className="min-h-11 rounded-field bg-ink px-4 font-bold text-white hover:opacity-90 disabled:opacity-40"
      >
        Get feedback from Manabi
      </button>
    </div>
  );
}
