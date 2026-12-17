import http from 'k6/http';
import exec from 'k6/execution';
import { Counter, Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8090';
const SCENARIO = __ENV.SCENARIO || 'detail';
const PHASE = __ENV.PHASE || 'measure';
const VUS = Number(__ENV.VUS || '1');
const DURATION = __ENV.DURATION || '30s';
const RUN_ID = Number(__ENV.RUN_ID || '1');
const APP_NAME = __ENV.APP_NAME || 'unknown';
const SUMMARY_OUT = __ENV.SUMMARY_OUT || '';

const CATEGORIES = [
  'books',
  'electronics',
  'fashion',
  'food',
  'garden',
  'health',
  'home',
  'sports',
  'toys',
  'automotive',
];

const JSON_PARAMS = {
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
};

const GET_PARAMS = {
  headers: {
    Accept: 'application/json',
  },
};

const successReqs = new Counter('success_reqs');
const errorReqs = new Counter('error_reqs');
const benchErrorRate = new Rate('bench_error_rate');
const successDuration = new Trend('success_duration', true);

export const options = {
  scenarios: {
    bench: {
      executor: 'constant-vus',
      vus: VUS,
      duration: DURATION,
      gracefulStop: '5s',
    },
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

let rng = null;
let deleteCursor = 0;
const warmupCreatedIds = [];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nextInt(min, max) {
  if (!rng) {
    const phaseSalt = PHASE === 'warmup' ? 0x9e3779b9 : 0x517cc1b7;
    rng = mulberry32((RUN_ID * 1000003) ^ (__VU * 2654435761) ^ phaseSalt);
  }
  return min + Math.floor(rng() * (max - min + 1));
}

function record(res, expectedStatus) {
  const ok = res.status === expectedStatus;
  benchErrorRate.add(!ok);
  if (ok) {
    successReqs.add(1);
    successDuration.add(res.timings.duration);
  } else {
    errorReqs.add(1);
  }
  return ok;
}

function doDetail(minId, maxId) {
  const id = nextInt(minId, maxId);
  const res = http.get(`${BASE_URL}/api/products/${id}`, {
    ...GET_PARAMS,
    tags: { name: 'GET /api/products/{id}' },
  });
  record(res, 200);
}

function doList(maxAfterId) {
  const afterId = nextInt(0, maxAfterId);
  const res = http.get(`${BASE_URL}/api/products?after_id=${afterId}&limit=50`, {
    ...GET_PARAMS,
    tags: { name: 'GET /api/products' },
  });
  record(res, 200);
}

function doListCategory(maxAfterId) {
  const category = CATEGORIES[(__VU + __ITER) % CATEGORIES.length];
  const afterId = nextInt(0, maxAfterId);
  const res = http.get(
    `${BASE_URL}/api/products?category=${category}&after_id=${afterId}&limit=50`,
    {
      ...GET_PARAMS,
      tags: { name: 'GET /api/products?category' },
    }
  );
  record(res, 200);
}

function doCreate(prefix) {
  const sku = `${prefix}-${RUN_ID}-${__VU}-${__ITER}`;
  const category = CATEGORIES[(__VU + __ITER) % CATEGORIES.length];
  const price = (nextInt(100, 99999) / 100).toFixed(2);
  const stock = nextInt(0, 1000);
  const payload = JSON.stringify({
    sku,
    name: `Bench Product ${sku}`,
    category,
    price,
    stock,
  });
  const res = http.post(`${BASE_URL}/api/products`, payload, {
    ...JSON_PARAMS,
    tags: { name: 'POST /api/products' },
  });
  const ok = record(res, 201);
  if (ok && PHASE === 'warmup') {
    const parsed = res.json();
    if (parsed && parsed.data && parsed.data.id) {
      warmupCreatedIds.push(parsed.data.id);
    }
  }
}

function doUpdate(minId, maxId) {
  const id = nextInt(minId, maxId);
  const price = (nextInt(100, 99999) / 100).toFixed(2);
  const stock = nextInt(0, 1000);
  const payload = JSON.stringify({ price, stock });
  const res = http.patch(`${BASE_URL}/api/products/${id}`, payload, {
    ...JSON_PARAMS,
    tags: { name: 'PATCH /api/products/{id}' },
  });
  record(res, 200);
}

function doDeleteWarmup(prefix) {
  let targetId = warmupCreatedIds.pop();
  if (!targetId) {
    const sku = `${prefix}-${RUN_ID}-${__VU}-${__ITER}`;
    const payload = JSON.stringify({
      sku,
      name: `Warmup Delete ${sku}`,
      category: 'books',
      price: '10.00',
      stock: 1,
    });
    const created = http.post(`${BASE_URL}/api/products`, payload, {
      ...JSON_PARAMS,
      tags: { name: 'POST /api/products (warmup-del)' },
    });
    if (created.status !== 201) {
      benchErrorRate.add(true);
      errorReqs.add(1);
      return;
    }
    targetId = created.json().data.id;
  }
  const res = http.del(`${BASE_URL}/api/products/${targetId}`, null, {
    ...GET_PARAMS,
    tags: { name: 'DELETE /api/products/{id}' },
  });
  record(res, 204);
}

function doDeletePartition(rangeStart, rangeSize) {
  const stride = Math.floor(rangeSize / VUS);
  if (deleteCursor >= stride) {
    exec.test.abort(`delete partition exhausted for VU ${__VU}`);
    return;
  }
  const id = rangeStart + (__VU - 1) * stride + deleteCursor;
  deleteCursor += 1;
  const res = http.del(`${BASE_URL}/api/products/${id}`, null, {
    ...GET_PARAMS,
    tags: { name: 'DELETE /api/products/{id}' },
  });
  record(res, 204);
}

export default function () {
  if (SCENARIO === 'detail') {
    if (PHASE === 'warmup') {
      doDetail(999001, 1000000);
    } else {
      doDetail(1, 999000);
    }
    return;
  }

  if (SCENARIO === 'list') {
    doList(999900);
    return;
  }

  if (SCENARIO === 'list_category') {
    doListCategory(999900);
    return;
  }

  if (SCENARIO === 'create') {
    doCreate(PHASE === 'warmup' ? 'WARM' : 'BENCH');
    return;
  }

  if (SCENARIO === 'update') {
    if (PHASE === 'warmup') {
      doUpdate(999001, 1000000);
    } else {
      doUpdate(1, 999000);
    }
    return;
  }

  if (SCENARIO === 'delete') {
    if (PHASE === 'warmup') {
      doDeleteWarmup('WARMD');
    } else {
      doDeletePartition(1, 999000);
    }
    return;
  }

  if (SCENARIO === 'mixed') {
    const roll = nextInt(0, 99);
    if (roll < 50) {
      if (PHASE === 'warmup') {
        doDetail(999001, 1000000);
      } else {
        doDetail(1, 800000);
      }
    } else if (roll < 65) {
      doList(800000);
    } else if (roll < 80) {
      doListCategory(800000);
    } else if (roll < 88) {
      doCreate(PHASE === 'warmup' ? 'WARMM' : 'BENCHM');
    } else if (roll < 96) {
      if (PHASE === 'warmup') {
        doUpdate(999001, 1000000);
      } else {
        doUpdate(1, 800000);
      }
    } else {
      if (PHASE === 'warmup') {
        doDeleteWarmup('WARMMD');
      } else {
        doDeletePartition(800001, 199000);
      }
    }
    return;
  }

  exec.test.abort(`unknown scenario: ${SCENARIO}`);
}

export function handleSummary(data) {
  const durationMs = data.state && data.state.testRunDurationMs ? data.state.testRunDurationMs : 0;
  const durationSec = durationMs > 0 ? durationMs / 1000 : 1;
  const okCount = data.metrics.success_reqs ? data.metrics.success_reqs.values.count : 0;
  const errCount = data.metrics.error_reqs ? data.metrics.error_reqs.values.count : 0;
  const errRate = data.metrics.bench_error_rate ? data.metrics.bench_error_rate.values.rate : 0;
  const dur = data.metrics.success_duration ? data.metrics.success_duration.values : {};

  const summary = {
    scenario: SCENARIO,
    phase: PHASE,
    vu: VUS,
    rep: RUN_ID,
    app: APP_NAME,
    duration_ms: durationMs,
    success_reqs: okCount,
    error_reqs: errCount,
    success_rps: okCount / durationSec,
    error_rate: errRate,
    avg_ms: dur.avg ?? null,
    p50_ms: dur.med ?? null,
    p95_ms: dur['p(95)'] ?? null,
    p99_ms: dur['p(99)'] ?? null,
    min_ms: dur.min ?? null,
    max_ms: dur.max ?? null,
  };

  const out = {
    stdout: `${APP_NAME} ${SCENARIO} vu=${VUS} rep=${RUN_ID} (${PHASE}): ok=${okCount} err=${errCount} rps=${summary.success_rps.toFixed(1)} p50=${(summary.p50_ms ?? 0).toFixed(2)}ms p95=${(summary.p95_ms ?? 0).toFixed(2)}ms p99=${(summary.p99_ms ?? 0).toFixed(2)}ms\n`,
  };
  if (SUMMARY_OUT) {
    out[SUMMARY_OUT] = JSON.stringify(summary, null, 2);
  }
  return out;
}
