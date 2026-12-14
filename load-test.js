import http from 'k6/http';
import { check, sleep } from 'k6';

// Safe local read-only load test against GET /api/v1/health (50 -> 200 -> 500 VUs)
export const options = {
  stages: [
    { duration: '15s', target: 50 },   // warm up to 50 concurrent users
    { duration: '20s', target: 200 },  // ramp to 200 concurrent users
    { duration: '20s', target: 500 },  // peak at 500 concurrent users
    { duration: '10s', target: 0 },    // cool down
  ],
  thresholds: {
    http_req_failed: ['rate<0.02'],    // < 2% errors
    http_req_duration: ['p(95)<1500'], // 95% of requests under 1.5s
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:4000/api/v1';

export default function () {
  const res = http.get(`${BASE_URL}/health`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'database is UP or response ok': (r) => r.body && r.body.includes('"success":true'),
  });
  sleep(1);
}
