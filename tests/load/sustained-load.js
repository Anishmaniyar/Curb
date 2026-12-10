import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '10s', target: 10 },
    { duration: '40s', target: 10 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    // http_req_failed not checked: 429 is expected for rate limiting
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost';

// Shared user token (set via env or login in setup)
export function setup() {
  // Create a test user and get token
  const signupRes = http.post(`${BASE_URL}/auth/signup`, JSON.stringify({
    name: 'loadtest',
    email: 'loadtest@test.com',
    password: 'password123',
  }), { headers: { 'Content-Type': 'application/json' } });

  const loginRes = http.post(`${BASE_URL}/auth/login`, JSON.stringify({
    email: 'loadtest@test.com',
    password: 'password123',
  }), { headers: { 'Content-Type': 'application/json' } });

  let token = '';
  try {
    token = JSON.parse(loginRes.body).accessToken;
  } catch (e) {
    // User might already exist, try login only
    const retryLogin = http.post(`${BASE_URL}/auth/login`, JSON.stringify({
      email: 'loadtest@test.com',
      password: 'password123',
    }), { headers: { 'Content-Type': 'application/json' } });
    token = JSON.parse(retryLogin.body).accessToken;
  }

  return { token };
}

export default function (data) {
  const headers = {
    'Authorization': `Bearer ${data.token}`,
    'Content-Type': 'application/json',
  };

  const res = http.get(`${BASE_URL}/products`, { headers });
  check(res, {
    'status is 200 or 429': (r) => r.status === 200 || r.status === 429,
    'no 5xx errors': (r) => r.status < 500,
  });

  sleep(0.5);
}