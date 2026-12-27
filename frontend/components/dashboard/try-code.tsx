"use client";

import { useEffect, useRef, useState } from "react";
import { CHECK_PREAMBLE, CHECK_SUMMARY, type CodeExercise } from "@/lib/content/code-exercises";
import { pillDark, pillOutline } from "@/components/studio/styles";

const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.mjs";
const RUN_TIMEOUT_MS = 60000;

function runnerHtml(code: string) {
  const payload = JSON.stringify(code).replace(/</g, "\\u003c");
  return `<!doctype html><meta charset="utf-8"><body><script type="module">
const code = ${payload};
const report = (status, output) => parent.postMessage({ source: "manabi-try-code", status, output }, "*");
try {
  const { loadPyodide } = await import(${JSON.stringify(PYODIDE_URL)});
  const pyodide = await loadPyodide();
  let out = "";
  pyodide.setStdout({ batched: (s) => { out += s + "\\n"; } });
  pyodide.setStderr({ batched: (s) => { out += s + "\\n"; } });
  try {
    await pyodide.runPythonAsync(code);
    report("done", out.trim() || "(no output)");
  } catch (e) {
    report("error", (out + "\\n" + String(e && e.message ? e.message : e)).trim());
  }
} catch (e) {
  report("load-error", "The Python runner could not be loaded. Check your connection and try again.");
}
</script></body>`;
}

export function TryCode({ exercise }: { exercise: CodeExercise }) {
  const [code, setCode] = useState(exercise.starter);
  const [runningCode, setRunningCode] = useState<string | null>(null);
  const [output, setOutput] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const runRef = useRef(0);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      const data = event.data as { source?: string; status?: string; output?: string } | null;
      if (!data || data.source !== "manabi-try-code") return;
      setBusy(false);
      setRunningCode(null);
      setOutput(data.output || (data.status === "done" ? "(no output)" : "Something went wrong while running your code."));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  function run() {
    const mine = ++runRef.current;
    setBusy(true);
    setOutput("Loading Python — the first run downloads it, so it can take a little while…");
    setRunningCode(`${code}\n${CHECK_PREAMBLE}\n${exercise.tests}\n${CHECK_SUMMARY}`);
    window.setTimeout(() => {
      if (runRef.current !== mine) return;
      setBusy(false);
      setRunningCode(null);
      setOutput("That took too long, so the run was stopped. A long or endless loop is the usual reason — check your loop or recursion, then try again.");
    }, RUN_TIMEOUT_MS);
  }

  return (
    <section aria-labelledby={`try-${exercise.id}`} className="rounded-field border border-line bg-surface p-4">
      <h3 id={`try-${exercise.id}`} className="font-extrabold">Try it in Python: {exercise.title}</h3>
      <p className="mt-1">{exercise.prompt}</p>
      <label className="sr-only" htmlFor={`code-${exercise.id}`}>Your Python code</label>
      <textarea
        id={`code-${exercise.id}`}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        rows={10}
        spellCheck={false}
        className="mt-3 w-full rounded-field border border-rule bg-panel p-3 font-mono text-sm"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={run} className={pillDark}>
          {busy ? "Running…" : "Run my code"}
        </button>
        <button type="button" disabled={busy} onClick={() => setCode(exercise.starter)} className={pillOutline}>
          Reset starter
        </button>
        <span className="text-[0.875rem] text-graphite">Runs in a sandbox in your browser. Not graded — mastery is still checked separately.</span>
      </div>
      {output !== null && (
        <pre aria-live="polite" className="mt-3 overflow-x-auto rounded-field bg-ink p-3 text-sm text-white">{output}</pre>
      )}
      {runningCode !== null && (
        <iframe
          ref={frameRef}
          key={runRef.current}
          title="Python sandbox"
          sandbox="allow-scripts"
          srcDoc={runnerHtml(runningCode)}
          className="hidden"
        />
      )}
    </section>
  );
}
