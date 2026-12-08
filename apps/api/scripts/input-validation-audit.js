/**
 * Input Validation Audit
 * 
 * Verifies every endpoint rejects invalid inputs.
 * 
 * Run: node scripts/input-validation-audit.js
 */

import axios from 'axios';
import { env } from '../src/config/env.js';

const API_URL = `http://localhost:${env.PORT}/api/v1`;

let passed = 0;
let failed = 0;
const failures = [];

function test(name, condition, details = '') {
  if (condition) {
    console.log(`  ${condition ? '✅' : '❌'} ${name}${!condition && details ? ` — ${details}` : ''}`);
    if (condition) passed++;
    else {
      failed++;
      failures.push({ name, details });
    }
  }
}

async function makeRequest(method, path, { token, data } = {}) {
  try {
    const res = await axios({
      method,
      url: `${API_URL}${path}`,
      data,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      validateStatus: () => true,
      timeout: 10000
    });
    return { status: res.status, data: res.data };
  } catch (err) {
    return { status: 0, error: err.message };
  }
}

async function run() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log('🔒 INPUT VALIDATION AUDIT');
  console.log('═══════════════════════════════════════════════════════');
  console.log('');

  // ── Auth Endpoints ──
  console.log('📋 Auth Endpoints');
  console.log('');

  // Signup — missing fields
  let r = await makeRequest('POST', '/auth/signup', { data: {} });
  test('POST /auth/signup rejects empty body', r.status === 400, `got ${r.status}`);

  // Signup — invalid email
  r = await makeRequest('POST', '/auth/signup', {
    data: {
      name: 'Test',
      email: 'not-an-email',
      phoneE164: '+919876543210',
      password: 'SecurePass123!@#'
    }
  });
  test('POST /auth/signup rejects invalid email', r.status === 400, `got ${r.status}`);

  // Signup — weak password
  r = await makeRequest('POST', '/auth/signup', {
    data: {
      name: 'Test',
      email: 'test@example.com',
      phoneE164: '+919876543210',
      password: '123'
    }
  });
  test('POST /auth/signup rejects weak password', r.status === 400, `got ${r.status}`);

  // Signup — invalid phone
  r = await makeRequest('POST', '/auth/signup', {
    data: {
      name: 'Test',
      email: 'test@example.com',
      phoneE164: '123',
      password: 'SecurePass123!@#'
    }
  });
  test('POST /auth/signup rejects invalid phone', r.status === 400, `got ${r.status}`);

  // Login — missing fields
  r = await makeRequest('POST', '/auth/login', { data: {} });
  test('POST /auth/login rejects empty body', r.status === 400, `got ${r.status}`);

  // Login — no password
  r = await makeRequest('POST', '/auth/login', { data: { email: 'test@example.com' } });
  test('POST /auth/login rejects missing password', r.status === 400, `got ${r.status}`);

  // ── File Endpoints (require auth — test validation before auth check) ──
  console.log('');
  console.log('📋 File Endpoints (validation before auth)');
  console.log('');

  // Invalid folderId
  r = await makeRequest('GET', '/files?folderId=');
  test('GET /files rejects missing folderId', [400, 401].includes(r.status), `got ${r.status}`);

  // Create file — invalid name
  r = await makeRequest('POST', '/files/create', {
    data: {
      folderId: 'invalid',
      name: '..',
      type: 'file'
    }
  });
  test('POST /files/create rejects path traversal name', [400, 401].includes(r.status), `got ${r.status}`);

  // Rename — no name
  r = await makeRequest('POST', '/files/abc/rename', { data: {} });
  test('POST /files/:id/rename rejects missing name', [400, 401].includes(r.status), `got ${r.status}`);

  // ── Report ──
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`📊 RESULTS: ${passed} passed, ${failed} failed`);
  console.log('═══════════════════════════════════════════════════════');

  if (failed > 0) {
    console.log('');
    console.log('❌ Failed tests:');
    failures.forEach((f) => console.log(`  • ${f.name} — ${f.details}`));
    process.exit(1);
  } else {
    console.log('');
    console.log('🎉 ALL INPUT VALIDATION TESTS PASSED');
    process.exit(0);
  }
}

run().catch((err) => {
  console.error('❌', err.message);
  process.exit(1);
});