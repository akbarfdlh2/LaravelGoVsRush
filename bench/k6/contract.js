import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 1,
  iterations: 1,
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8090';
const OUT_FILE = __ENV.CONTRACT_OUT || '/results/contract.json';
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const snapshots = {};

function jsonHeaders() {
  return {
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  };
}

function record(name, res, expectedStatus, normalizeCreated = false) {
  let parsed = null;
  if (res.body && res.body.length > 0) {
    parsed = JSON.parse(res.body);
  }
  if (normalizeCreated && parsed && parsed.data) {
    check(parsed.data, {
      [`${name}: id > 0`]: (d) => typeof d.id === 'number' && d.id > 0,
      [`${name}: created_at ISO UTC`]: (d) => ISO_RE.test(d.created_at),
      [`${name}: updated_at ISO UTC`]: (d) => ISO_RE.test(d.updated_at),
    });
    parsed = {
      ...parsed,
      data: {
        ...parsed.data,
        id: '<ID>',
        created_at: '<TS>',
        updated_at: '<TS>',
      },
    };
  }
  const ct = (res.headers['Content-Type'] || '').split(';')[0].trim().toLowerCase();
  const errorKeys = parsed && parsed.errors ? Object.keys(parsed.errors).sort() : null;
  snapshots[name] = {
    status: res.status,
    content_type: ct,
    error_keys: errorKeys,
    body: parsed,
  };
  check(res, {
    [`${name}: status ${expectedStatus}`]: (r) => r.status === expectedStatus,
  });
  return parsed;
}

export default function () {
  record('show_1', http.get(`${BASE_URL}/api/products/1`), 200);
  record('show_0', http.get(`${BASE_URL}/api/products/0`), 404);
  record('show_abc', http.get(`${BASE_URL}/api/products/abc`), 404);
  record('show_missing', http.get(`${BASE_URL}/api/products/99999999`), 404);

  record('list_page1', http.get(`${BASE_URL}/api/products?limit=5&after_id=0`), 200);
  record('list_category_books', http.get(`${BASE_URL}/api/products?category=books&limit=5&after_id=0`), 200);
  record('list_last_page', http.get(`${BASE_URL}/api/products?after_id=999990&limit=20`), 200);
  record('list_empty_page', http.get(`${BASE_URL}/api/products?after_id=1000000&limit=5`), 200);
  record('list_invalid_params', http.get(`${BASE_URL}/api/products?category=invalid&limit=51&after_id=-1`), 422);
  record('list_limit_zero', http.get(`${BASE_URL}/api/products?limit=0`), 422);

  const createRes = http.post(
    `${BASE_URL}/api/products`,
    JSON.stringify({
      sku: 'CONTRACT-SKU-01',
      name: 'Contract Product',
      category: 'electronics',
      price: '100',
      stock: 0,
    }),
    jsonHeaders()
  );
  const createdRaw = createRes.json();
  const createdId = createdRaw.data.id;
  record('create_valid', createRes, 201, true);

  record(
    'create_dup_sku',
    http.post(
      `${BASE_URL}/api/products`,
      JSON.stringify({
        sku: 'SKU-0000001',
        name: 'Dup',
        category: 'books',
        price: '10.00',
        stock: 1,
      }),
      jsonHeaders()
    ),
    422
  );

  record(
    'create_invalid',
    http.post(
      `${BASE_URL}/api/products`,
      JSON.stringify({
        sku: 'bad sku!',
        name: '',
        category: 'nope',
        price: '-1.234',
        stock: 1000001,
      }),
      jsonHeaders()
    ),
    422
  );

  record(
    'patch_partial',
    http.patch(
      `${BASE_URL}/api/products/${createdId}`,
      JSON.stringify({ price: '55.5', stock: 9 }),
      jsonHeaders()
    ),
    200,
    true
  );

  record(
    'patch_dup_sku',
    http.patch(
      `${BASE_URL}/api/products/${createdId}`,
      JSON.stringify({ sku: 'SKU-0000001' }),
      jsonHeaders()
    ),
    422
  );

  record(
    'patch_empty',
    http.patch(`${BASE_URL}/api/products/${createdId}`, JSON.stringify({}), jsonHeaders()),
    422
  );

  record(
    'patch_missing',
    http.patch(
      `${BASE_URL}/api/products/99999999`,
      JSON.stringify({ name: 'Missing' }),
      jsonHeaders()
    ),
    404
  );

  record('delete_valid', http.del(`${BASE_URL}/api/products/${createdId}`), 204);
  record('show_after_delete', http.get(`${BASE_URL}/api/products/${createdId}`), 404);
  record('delete_twice', http.del(`${BASE_URL}/api/products/${createdId}`), 404);
}

export function handleSummary(data) {
  return {
    stdout: `Contract checks passed=${data.metrics.checks.values.passes} failed=${data.metrics.checks.values.fails}\n`,
    [OUT_FILE]: JSON.stringify(snapshots, null, 2),
  };
}
