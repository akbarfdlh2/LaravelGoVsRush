#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const resultsDir = process.argv[2];
if (!resultsDir) {
  console.error('usage: summarize.mjs <results-dir>');
  process.exit(1);
}

const seedMdPath = path.join(import.meta.dirname, '..', 'results', 'seed.md');
const metaPath = path.join(resultsDir, 'meta.json');
const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : {};

const files = fs
  .readdirSync(resultsDir)
  .filter((f) => /_vu\d+_rep\d+_(go|rust)\.json$/.test(f));

const groups = new Map();
for (const file of files) {
  const row = JSON.parse(fs.readFileSync(path.join(resultsDir, file), 'utf8'));
  const key = `${row.scenario}|${row.vu}|${row.app}`;
  if (!groups.has(key)) {
    groups.set(key, []);
  }
  groups.get(key).push(row);
}

function stats(values) {
  const clean = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (clean.length === 0) {
    return { med: null, min: null, max: null };
  }
  const mid = Math.floor(clean.length / 2);
  const med = clean.length % 2 === 1 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
  return { med, min: clean[0], max: clean[clean.length - 1] };
}

function fmt(stat, digits = 2) {
  if (stat.med === null) {
    return '-';
  }
  if (stat.min === stat.max) {
    return stat.med.toFixed(digits);
  }
  return `${stat.med.toFixed(digits)} (${stat.min.toFixed(digits)}-${stat.max.toFixed(digits)})`;
}

function overlaps(a, b) {
  if (a.min === null || b.min === null) {
    return false;
  }
  return Math.max(a.min, b.min) <= Math.min(a.max, b.max);
}

function pctDiff(goMed, rustMed) {
  if (goMed === null || rustMed === null || goMed === 0) {
    return '-';
  }
  const pct = ((rustMed - goMed) / goMed) * 100;
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

const scenarios = (meta.scenarios || 'detail list list_category create update delete mixed').split(/\s+/).filter(Boolean);
const vusList = (meta.vus_list || '1 10 50').split(/\s+/).filter(Boolean).map(Number);

const aggregated = new Map();
const resourceMetrics = ['cpu_avg_pct', 'cpu_peak_pct', 'cpu_seconds_per_1000_success', 'rss_avg_mib', 'rss_peak_mib'];
for (const [key, rows] of groups.entries()) {
  aggregated.set(key, {
    reps: rows.length,
    rps: stats(rows.map((r) => r.success_rps)),
    p50: stats(rows.map((r) => r.p50_ms)),
    p95: stats(rows.map((r) => r.p95_ms)),
    p99: stats(rows.map((r) => r.p99_ms)),
    errPct: stats(rows.map((r) => r.error_rate * 100)),
    resources: resourceMetrics.map((metric) => stats(rows.map((r) => r.resources?.[metric]))),
  });
}

const lines = [];
lines.push('# Laporan Benchmark CRUD Products: Laravel Go vs Laravel Rust (SQL Server)');
lines.push('');
const observed = [...aggregated.values()].reduce((total, group) => total + group.reps, 0);
const expected = scenarios.length * vusList.length * 2 * (meta.reps ?? 1);
lines.push(`Run tersimpan: ${observed}/${expected}.`);
lines.push('');
lines.push('## Spesifikasi Lingkungan');
lines.push('');
lines.push(`- Waktu: ${meta.timestamp || '-'}`);
lines.push(`- OS / Kernel: ${meta.os || '-'}`);
lines.push(`- CPU: ${meta.cpu || '-'} (SQL Server: core ${meta.cpu_pinning?.sql_server || '0-3'}, App: core ${meta.cpu_pinning?.app || '4-5'}, k6: core ${meta.cpu_pinning?.k6 || '6-7'})`);
lines.push(`- RAM: ${meta.ram || '-'}`);
lines.push(`- Go: ${meta.go_version || '-'} · driver \`go-mssqldb\` ${meta.go_mssqldb || '-'}`);
lines.push(`- Rust: ${meta.rust_version || '-'} · driver \`tiberius\` ${meta.tiberius || '-'}`);
lines.push(`- SQL Server: ${meta.sql_server || '-'}`);
lines.push(`- Enkripsi TDS: ${meta.encrypt_option || '-'}`);
lines.push(`- Pool DB: ${meta.mssql_pool_max || 20} koneksi · Warm-up: ${meta.warmup_secs || '-'}s · Ukur: ${meta.measure_secs || '-'}s · Repetisi: ${meta.reps || '-'}`);
if (meta.running_containers) {
  lines.push(`- Container aktif di host: ${meta.running_containers}`);
}
lines.push('');

if (fs.existsSync(seedMdPath)) {
  lines.push('## Waktu Seed (1.000.000 baris via GENERATE_SERIES)');
  lines.push('');
  lines.push(fs.readFileSync(seedMdPath, 'utf8').trim());
  lines.push('');
}

lines.push('## Hasil Per Skenario (Median dan Rentang Min-Max)');
lines.push('');

for (const scenario of scenarios) {
  lines.push(`### Skenario: \`${scenario}\``);
  lines.push('');
  lines.push('| VU | App | Sukses req/s | p50 (ms) | p95 (ms) | p99 (ms) | Error (%) | Catatan Rust vs Go |');
  lines.push('|---:|---|---:|---:|---:|---:|---:|---|');

  for (const vu of vusList) {
    const goAgg = aggregated.get(`${scenario}|${vu}|go`);
    const rustAgg = aggregated.get(`${scenario}|${vu}|rust`);

    if (goAgg) {
      lines.push(
        `| ${vu} | Go | ${fmt(goAgg.rps, 1)} | ${fmt(goAgg.p50)} | ${fmt(goAgg.p95)} | ${fmt(goAgg.p99)} | ${fmt(goAgg.errPct, 3)} | baseline |`
      );
    }
    if (rustAgg) {
      let note = '-';
      if (goAgg) {
        const rpsDelta = pctDiff(goAgg.rps.med, rustAgg.rps.med);
        const p95Delta = pctDiff(goAgg.p95.med, rustAgg.p95.med);
        const rpsOverlap = overlaps(goAgg.rps, rustAgg.rps);
        const p95Overlap = overlaps(goAgg.p95, rustAgg.p95);
        note = `RPS ${rpsDelta}${rpsOverlap ? ' (tumpang tindih)' : ''}, p95 ${p95Delta}${p95Overlap ? ' (tumpang tindih)' : ''}`;
      }
      lines.push(
        `| ${vu} | Rust | ${fmt(rustAgg.rps, 1)} | ${fmt(rustAgg.p50)} | ${fmt(rustAgg.p95)} | ${fmt(rustAgg.p99)} | ${fmt(rustAgg.errPct, 3)} | ${note} |`
      );
    }
  }
  lines.push('');
}

lines.push('## Ringkasan Skala Beban (p95 dan Throughput)');
lines.push('');

lines.push('## CPU dan RAM Aplikasi');
lines.push('');
lines.push('Median dan rentang min–maks antarrun. CPU 100% setara satu inti logis. RAM memakai RSS. Tanda `-` berarti metrik belum direkam.');
lines.push('');
lines.push('| Skenario | VU | App | CPU rata-rata (%) | CPU puncak (%) | Detik CPU / 1.000 request berhasil | RSS rata-rata (MiB) | RSS puncak (MiB) |');
lines.push('|---|---:|---|---:|---:|---:|---:|---:|');
for (const scenario of scenarios) {
  for (const vu of vusList) {
    for (const app of ['go', 'rust']) {
      const result = aggregated.get(`${scenario}|${vu}|${app}`);
      if (result) {
        lines.push(`| ${scenario} | ${vu} | ${app === 'go' ? 'Go' : 'Rust'} | ${result.resources.map((stat) => fmt(stat)).join(' | ')} |`);
      }
    }
  }
}
lines.push('');
lines.push('| Skenario | App | ' + vusList.map((v) => `${v} VU req/s`).join(' | ') + ' | ' + vusList.map((v) => `${v} VU p95 (ms)`).join(' | ') + ' |');
lines.push('|---|---|' + vusList.map(() => '---:').join('|') + '|' + vusList.map(() => '---:').join('|') + '|');

for (const scenario of scenarios) {
  for (const app of ['go', 'rust']) {
    const label = app === 'go' ? 'Go' : 'Rust';
    const rpsCols = vusList.map((vu) => {
      const a = aggregated.get(`${scenario}|${vu}|${app}`);
      return a && a.rps.med !== null ? a.rps.med.toFixed(1) : '-';
    });
    const p95Cols = vusList.map((vu) => {
      const a = aggregated.get(`${scenario}|${vu}|${app}`);
      return a && a.p95.med !== null ? a.p95.med.toFixed(2) : '-';
    });
    lines.push(`| ${scenario} | ${label} | ${rpsCols.join(' | ')} | ${p95Cols.join(' | ')} |`);
  }
}
lines.push('');

const reportPath = path.join(resultsDir, 'report.md');
fs.writeFileSync(reportPath, lines.join('\n') + '\n');
console.log(`Wrote ${reportPath}`);
