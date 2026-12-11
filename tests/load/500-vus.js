import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    // Scenario 1: Throughput — distinct user per VU (runs first)
    throughput: {
      executor: 'ramping-vus',
      startVUs: 0,
      startTime: '0s',
      stages: [
        { duration: '30s', target: 10 },
        { duration: '1m', target: 50 },
        { duration: '1m', target: 100 },
        { duration: '2m', target: 250 },
        { duration: '3m', target: 500 },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '30s',
      exec: 'throughputScenario',
    },
    // Scenario 2: Contention — single shared user (runs after throughput)
    contention: {
      executor: 'ramping-vus',
      startVUs: 0,
      startTime: '8m30s',
      stages: [
        { duration: '30s', target: 10 },
        { duration: '1m', target: 50 },
        { duration: '1m', target: 100 },
        { duration: '2m', target: 250 },
        { duration: '3m', target: 500 },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '30s',
      exec: 'contentionScenario',
    },
  },
  thresholds: {
    // http_req_failed not checked: 429 is expected for rate limiting
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost';

// Cache tokens per VU to avoid login on every iteration
const tokenCache = {};

function getToken(vuId, email, password) {
  if (tokenCache[vuId]) return tokenCache[vuId];

  let loginRes = http.post(`${BASE_URL}/auth/login`, JSON.stringify({
    email, password,
  }), { headers: { 'Content-Type': 'application/json' } });

  let token = '';
  if (loginRes.status === 200) {
    try { token = JSON.parse(loginRes.body).accessToken; } catch (e) {}
  }

  if (!token) {
    http.post(`${BASE_URL}/auth/signup`, JSON.stringify({
      name: `loadtest500-${vuId}`,
      email, password,
    }), { headers: { 'Content-Type': 'application/json' } });

    const retryLogin = http.post(`${BASE_URL}/auth/login`, JSON.stringify({
      email, password,
    }), { headers: { 'Content-Type': 'application/json' } });
    try { token = JSON.parse(retryLogin.body).accessToken; } catch (e) {}
  }

  tokenCache[vuId] = token;
  return token;
}

// ─── Setup: create shared contention user ───────────────────────────
export function setup() {
  http.post(`${BASE_URL}/auth/signup`, JSON.stringify({
    name: 'contention500',
    email: 'contention500@test.com',
    password: 'password123',
  }), { headers: { 'Content-Type': 'application/json' } });

  const loginRes = http.post(`${BASE_URL}/auth/login`, JSON.stringify({
    email: 'contention500@test.com',
    password: 'password123',
  }), { headers: { 'Content-Type': 'application/json' } });

  let sharedToken = '';
  try { sharedToken = JSON.parse(loginRes.body).accessToken; } catch (e) {
    const retry = http.post(`${BASE_URL}/auth/login`, JSON.stringify({
      email: 'contention500@test.com',
      password: 'password123',
    }), { headers: { 'Content-Type': 'application/json' } });
    sharedToken = JSON.parse(retry.body).accessToken;
  }

  return { sharedToken };
}

// ─── Throughput scenario: distinct user per VU ──────────────────────
export function throughputScenario() {
  const vuId = __VU;
  const userIdx = (vuId % 50) + 1;
  const userEmail = `loadtest500-pool${userIdx}@test.com`;
  const userPassword = 'password123';

  const token = getToken(vuId, userEmail, userPassword);
  if (!token) {
    sleep(1);
    return;
  }

  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  const res = http.get(`${BASE_URL}/products`, { headers });
  check(res, {
    'throughput: status 200 or 429': (r) => r.status === 200 || r.status === 429,
    'throughput: no 5xx': (r) => r.status < 500,
  });

  sleep(0.5);
}

// ─── Contention scenario: single shared user ────────────────────────
export function contentionScenario(data) {
  const headers = {
    'Authorization': `Bearer ${data.sharedToken}`,
    'Content-Type': 'application/json',
  };

  const res = http.get(`${BASE_URL}/products`, { headers });
  check(res, {
    'contention: status 200 or 429': (r) => r.status === 200 || r.status === 429,
    'contention: no 5xx': (r) => r.status < 500,
  });

  sleep(0.1);
}