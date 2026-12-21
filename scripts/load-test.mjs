// Load test against the static export. Serves ./out on its own port, ramps
// concurrency through several stages and writes test-results/load.json.
import autocannon from "autocannon";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const PORT = 4180;
const BASE = `http://localhost:${PORT}`;
const DURATION = Number(process.env.LOAD_DURATION ?? 15);
const STAGES = [10, 50, 100, 250];
const TARGETS = ["/", "/github-data.json", "/favicon.png"];
const BUDGET = { p99Ms: 1000, errorRate: 0 };

const server = spawn(process.execPath, ["node_modules/serve/build/main.js", "out", "-l", String(PORT), "--no-clipboard"], { stdio: "ignore" });

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE)).ok) return;
    } catch {
      // server not accepting connections yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server did not start");
}

function run(url, connections, duration) {
  return new Promise((resolve, reject) => {
    autocannon({ url, connections, duration, pipelining: 1 }, (err, result) => (err ? reject(err) : resolve(result)));
  });
}

const summary = [];
try {
  await waitUp();
  for (const path of TARGETS) {
    for (const connections of STAGES) {
      const r = await run(`${BASE}${path}`, connections, DURATION);
      const row = {
        path,
        connections,
        rps: Math.round(r.requests.average),
        p50: r.latency.p50,
        p97_5: r.latency.p97_5,
        p99: r.latency.p99,
        maxLatency: r.latency.max,
        throughputMBps: +(r.throughput.average / 1e6).toFixed(2),
        total2xx: r["2xx"],
        non2xx: r.non2xx,
        errors: r.errors,
        timeouts: r.timeouts
      };
      summary.push(row);
      console.log(JSON.stringify(row));
    }
  }
} finally {
  server.kill();
}

mkdirSync("test-results", { recursive: true });
const failures = summary.filter((r) => r.non2xx > 0 || r.errors > 0 || r.timeouts > 0 || r.p99 > BUDGET.p99Ms);
writeFileSync("test-results/load.json", JSON.stringify({ budget: BUDGET, durationSeconds: DURATION, stages: STAGES, summary, failures }, null, 2));
console.log(failures.length ? `LOAD TEST: ${failures.length} stage(s) breached budget` : "LOAD TEST: all stages within budget");
process.exit(failures.length ? 1 : 0);
