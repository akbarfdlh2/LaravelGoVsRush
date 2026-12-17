import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';

const [pid, summaryPath, clockTicks, command, ...args] = process.argv.slice(2);
const ticksPerSecond = Number(clockTicks);

function readProcess() {
  const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
  const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
  const status = readFileSync(`/proc/${pid}/status`, 'utf8');
  const rss = /^VmRSS:\s+(\d+)\s+kB/m.exec(status);
  return {
    time: performance.now(),
    cpuSeconds: (Number(fields[11]) + Number(fields[12])) / ticksPerSecond,
    rssMiB: rss ? Number(rss[1]) / 1024 : null,
  };
}

const start = readProcess();
let previous = start;
const cpuSamples = [];
const rssSamples = [];
let samplingError;
const timer = setInterval(() => {
  try {
    const sample = readProcess();
    cpuSamples.push(100 * (sample.cpuSeconds - previous.cpuSeconds) / ((sample.time - previous.time) / 1000));
    if (sample.rssMiB !== null) rssSamples.push(sample.rssMiB);
    previous = sample;
  } catch (error) {
    samplingError = error;
    clearInterval(timer);
  }
}, 1000);

const child = spawn(command, args, { stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => child.kill(signal));
}

let exitCode;
try {
  [exitCode] = await once(child, 'exit');
} finally {
  clearInterval(timer);
}

if (exitCode !== 0) {
  process.exitCode = exitCode ?? 1;
} else if (samplingError) {
  console.error(`Process metrics unavailable: ${samplingError.message}`);
} else {
  const end = readProcess();
  const cpuSeconds = end.cpuSeconds - start.cpuSeconds;
  const elapsedSeconds = (end.time - start.time) / 1000;
  if (end.rssMiB !== null) rssSamples.push(end.rssMiB);

  const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));
  summary.resources = {
    cpu_avg_pct: elapsedSeconds > 0 ? 100 * cpuSeconds / elapsedSeconds : null,
    cpu_peak_pct: cpuSamples.length ? Math.max(...cpuSamples) : null,
    cpu_seconds_per_1000_success: summary.success_reqs > 0 ? 1000 * cpuSeconds / summary.success_reqs : null,
    rss_avg_mib: rssSamples.length ? rssSamples.reduce((sum, value) => sum + value, 0) / rssSamples.length : null,
    rss_peak_mib: rssSamples.length ? Math.max(...rssSamples) : null,
  };
  writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
}
