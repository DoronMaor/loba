import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE = __ENV.LOBA_BASE_URL || 'http://127.0.0.1:8080/api/v1';

export default function () {
  const health = http.get(`${BASE}/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const status = http.get(`${BASE}/transit/status`);
  check(status, { 'transit status 200': (r) => r.status === 200 });

  sleep(1);
}
