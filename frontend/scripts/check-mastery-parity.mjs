import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const front = join(here, "..");
const out = mkdtempSync(join(tmpdir(), "mastery-"));
execFileSync(
  process.execPath,
  [join(front, "node_modules/typescript/bin/tsc"), "--outDir", out, "--module", "es2022", "--target", "es2022", "--moduleResolution", "bundler",
    "--skipLibCheck", "--strict", join(front, "lib/mastery/engine.ts")],
  { stdio: "inherit" },
);
writeFileSync(join(out, "package.json"), '{"type":"module"}');
for (const f of ["engine.js", "irt.js", "types.js"]) {
  try {
    const p = join(out, f);
    writeFileSync(p, readFileSync(p, "utf8").replace(/from "\.\/(\w+)"/g, 'from "./$1.js"'));
  } catch {}
}
const E = await import(pathToFileURL(join(out, "engine.js")).href);
const seed = (name) => JSON.parse(readFileSync(join(front, "../seed_data/mastery", name), "utf8"));
const bankJson = { ...seed("items.json"), skills: seed("skills.json").skills };
const fixture = JSON.parse(readFileSync(join(front, "../student_intelligence/tests/fixtures/mastery_parity.json"), "utf8"));
if (fixture.bank_version !== bankJson.version) throw new Error(`fixture bank ${fixture.bank_version} != seed bank ${bankJson.version}; regenerate`);
const bank = new E.Bank(bankJson.skills, bankJson.items);

let failures = 0;
const close = (a, b) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= 1e-6 : JSON.stringify(a) === JSON.stringify(b));
function expectEq(what, a, b) {
  if (!close(a, b)) {
    failures++;
    console.error(`  MISMATCH ${what}: ts=${JSON.stringify(a)} py=${JSON.stringify(b)}`);
  }
}

for (const run of fixture.runs) {
  const st = E.newState(run.name, run.goal, run.priors, bank);
  let applied = 0;
  for (const step of run.steps) {
    while (applied < step.after) E.apply(st, bank, run.events[applied++]);
    let got;
    if (step.kind === "diagnostic") {
      const n = E.diagnosticNext(st, bank);
      got = n.status === "question" ? n.item_id : n.stop_reason;
    } else if (step.kind === "practice") got = E.practiceNext(st, bank, "probability_statistics").item_id;
    else if (step.kind === "can_start") got = E.canStartCheck(st, "probability_statistics").ok;
    else {
      const n = E.checkNext(st, bank);
      got = n.status === "question" ? n.item_id : n.stop_reason;
    }
    expectEq(`${run.name} step after ${step.after} (${step.kind})`, got, step.next);
  }
  while (applied < run.events.length) E.apply(st, bank, run.events[applied++]);
  const x = run.expect;
  const dec = st.skills.probability_statistics.checks.at(-1).decision;
  for (const k of ["outcome", "p_above", "theta", "se"]) expectEq(`${run.name} decision.${k}`, dec[k], x.decision[k]);
  expectEq(`${run.name} decision.evidence`, dec.evidence, x.decision.evidence);
  expectEq(`${run.name} conditions`, dec.conditions.map((c) => c.pass), x.conditions);
  const rep = E.diagnosticReport(st, bank);
  expectEq(`${run.name} calibration`, rep.calibration, x.calibration);
  expectEq(`${run.name} answered`, rep.answered, x.answered);
  expectEq(`${run.name} stop_reason`, rep.stop_reason, x.stop_reason);
  rep.skills.forEach((s, i) => {
    const e = x.skills[i];
    for (const k of ["skill_id", "theta", "se", "p_above", "mastery", "status", "state"]) expectEq(`${run.name} ${s.skill_id}.${k}`, s[k], e[k]);
    s.kcs.forEach((kc, j) => expectEq(`${run.name} ${s.skill_id}.kc[${j}]`, kc.p_learned, e.kcs[j]));
    expectEq(`${run.name} ${s.skill_id}.misconceptions`, s.misconceptions.map((m) => m.id), e.misconceptions);
  });
  console.log(`${run.name}: ${run.steps.length} choices and the final state checked`);
}
if (failures) {
  console.error(`${failures} mismatches`);
  process.exit(1);
}
console.log("TypeScript engine matches the Python engine.");
