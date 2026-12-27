"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { codeExercisesApi, type CodeProgress } from "@/lib/api/code-exercises";
import { CHECK_PREAMBLE, CHECK_SUMMARY, type CodeExercise } from "@/lib/content/code-exercises";
import { pillDark, pillOutline } from "@/components/studio/styles";
import { useDashboard } from "./context";

const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
const RUN_TIMEOUT_MS = 60000;

const workerScript = `
self.onmessage = async ({ data: code }) => {
  const report = (status, output, passed) => self.postMessage({ status, output, passed });
  let output = "";
  const append = (line) => {
    if (output.length >= 16000) return;
    output += (line + "\\n").slice(0, 16000 - output.length);
  };
  try {
    importScripts(${JSON.stringify(`${PYODIDE_URL}pyodide.js`)});
    const pyodide = await loadPyodide({ indexURL: ${JSON.stringify(PYODIDE_URL)} });
    pyodide.setStdout({ batched: append });
    pyodide.setStderr({ batched: append });
    report("ready", "Running Python…");
    try {
      const passed = await pyodide.runPythonAsync(code);
      report("done", output.trim() || "(no output)", passed === true);
    } catch (error) {
      report("error", (output + "\\n" + String(error?.message ?? error)).trim());
    }
  } catch (e) {
    report("load-error", "The Python runner could not be loaded. Check your connection and try again.");
  }
};
`;

function runnerHtml(code: string) {
  const safeScriptValue = (value: string) => JSON.stringify(value).replace(/</g, "\\u003c");
  return `<!doctype html><meta charset="utf-8"><body><script type="module">
const url = URL.createObjectURL(new Blob([${safeScriptValue(workerScript)}], { type: "text/javascript" }));
const report = (result) => parent.postMessage({ ...result, source: "manabi-try-code" }, "*");
const failed = () => report({ status: "load-error", output: "The Python sandbox could not start. Try running your code again." });
try {
  // A classic worker can start from a blob owned by this sandbox's opaque origin.
  const worker = new Worker(url);
  const stop = () => { worker.terminate(); URL.revokeObjectURL(url); };
  addEventListener("pagehide", stop, { once: true });
  worker.onmessage = ({data}) => {
    report(data);
    if (data.status !== "ready") stop();
  };
  worker.onerror = () => { stop(); failed(); };
  worker.postMessage(${safeScriptValue(code)});
} catch {
  URL.revokeObjectURL(url);
  failed();
}
</script></body>`;
}

export function TryCode({ exercise, onSaved, draft, download }: {
  exercise: CodeExercise;
  onSaved?: (progress: CodeProgress) => void;
  draft?: { code: string; onChange: (code: string) => void };
  download?: { filename: string; appendix: string };
}) {
  const id = useId();
  const { studentId } = useDashboard();
  const [localCode, setLocalCode] = useState(exercise.starter);
  const code = draft?.code ?? localCode;
  const setCode = draft?.onChange ?? setLocalCode;
  const [runningCode, setRunningCode] = useState<string | null>(null);
  const [output, setOutput] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [retryPass, setRetryPass] = useState(false);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const save = useCallback(async (passed: boolean) => {
    setSaving(true);
    setSaveNote("");
    setRetryPass(false);
    try {
      const progress = await codeExercisesApi.record(studentId, exercise.id, passed);
      if (passed && progress.passed_at) {
        setSaveNote("Saved as coding practice.");
        onSaved?.({ ...progress, passed_at: progress.passed_at });
      }
    } catch (error) {
      if (passed) {
        setSaveNote(error instanceof Error ? error.message : "Your code passed, but progress wasn’t saved.");
        setRetryPass(true);
      }
    } finally {
      setSaving(false);
    }
  }, [studentId, exercise.id, onSaved]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (timeoutRef.current === null || !frameRef.current || event.source !== frameRef.current.contentWindow) return;
      const data = event.data as { source?: string; status?: string; output?: string; passed?: boolean } | null;
      if (!data || data.source !== "manabi-try-code") return;
      if (data.status === "ready") {
        setOutput("Running Python…");
        return;
      }
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      setBusy(false);
      setRunningCode(null);
      setOutput(typeof data.output === "string" ? data.output : "Something went wrong while running your code.");
      if (data.status === "done" && typeof data.passed === "boolean") void save(data.passed);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [save]);

  useEffect(() => () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
  }, []);

  function run() {
    setBusy(true);
    setSaveNote("");
    setRetryPass(false);
    setOutput("Loading Python — the first run downloads it, so it can take a little while…");
    setRunningCode(`${code}\n${CHECK_PREAMBLE}\n${exercise.tests}\n${CHECK_SUMMARY}\nnot _failures`);
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null;
      setBusy(false);
      setRunningCode(null);
      setOutput("That took too long, so the run was stopped. A long or endless loop is the usual reason — check your loop or recursion, then try again.");
    }, RUN_TIMEOUT_MS);
  }

  function stopRun() {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    setBusy(false);
    setRunningCode(null);
    setOutput("Run stopped.");
  }

  function downloadCode() {
    if (!download) return;
    const url = URL.createObjectURL(new Blob([code.trimEnd(), download.appendix], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = download.filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-field border border-line bg-surface p-4">
      <h3 id={`${id}-title`} className="font-extrabold">Try it in Python: {exercise.title}</h3>
      <p className="mt-1">{exercise.prompt}</p>
      <label className="sr-only" htmlFor={`${id}-code`}>Your Python code</label>
      <textarea
        id={`${id}-code`}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        rows={10}
        spellCheck={false}
        className="mt-3 w-full rounded-field border border-rule bg-panel p-3 font-mono text-sm"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || saving} onClick={run} className={pillDark}>
          {busy ? "Running…" : saving ? "Saving progress…" : "Run my code"}
        </button>
        {busy && <button type="button" onClick={stopRun} className={pillOutline}>Stop run</button>}
        {!draft && (
          <button type="button" disabled={busy} onClick={() => setCode(exercise.starter)} className={pillOutline}>
            Reset starter
          </button>
        )}
        {download && <button type="button" onClick={downloadCode} className={pillOutline}>Download .py</button>}
        <span className="text-[0.875rem] text-graphite">Runs in a sandbox in your browser. Not graded — mastery is still checked separately.</span>
      </div>
      {output !== null && (
        <pre aria-live="polite" className="mt-3 overflow-x-auto rounded-field bg-ink p-3 text-sm text-white">{output}</pre>
      )}
      {saveNote && <p role="status" className="mt-2 text-body-sm text-graphite">{saveNote}</p>}
      {retryPass && <button type="button" onClick={() => void save(true)} className={pillOutline + " mt-2"}>Retry saving</button>}
      {runningCode !== null && (
        <iframe
          ref={frameRef}
          title="Python sandbox"
          sandbox="allow-scripts"
          srcDoc={runnerHtml(runningCode)}
          className="hidden"
        />
      )}
    </section>
  );
}
