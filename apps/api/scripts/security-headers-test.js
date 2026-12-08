/**
 * Security Headers Test
 * 
 * Verifies all security headers are set correctly.
 * 
 * Run: node scripts/security-headers-test.js
 */

import axios from 'axios';
import { env } from '../src/config/env.js';

const API_URL = `http://localhost:${env.PORT}`;

let passed = 0;
let failed = 0;
const failures = [];

function test(name, condition, details = '') {
  if (condition) {
    console.log(`  ✅ ${name}`);
    passed++;
  } else {
    console.log(`  ❌ ${name}${details ? ` — ${details}` : ''}`);
    failed++;
    failures.push({ name, details });
  }
}

async function run() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log('🔒 SECURITY HEADERS TEST');
  console.log('═══════════════════════════════════════════════════════');
  console.log('');

  let res;
  try {
    res = await axios.get(`${API_URL}/api/v1/health`, {
      validateStatus: () => true,
      timeout: 10000
    });
  } catch (err) {
    console.error('❌ Cannot connect to server at', API_URL);
    console.error('   Error:', err.message);
    console.error('   Is backend running?');
    process.exit(1);
  }

  const headers = res.headers;

  console.log(`Server responded with status ${res.status}`);
  console.log('');

  // ─────────────────────────────────────────────
  // Test 1: Content-Security-Policy
  // ─────────────────────────────────────────────
  console.log('📋 Test 1: Content-Security-Policy');
  console.log('');

  const csp = headers['content-security-policy'] || '';
  test('CSP header is set', !!csp);
  test('CSP includes default-src', csp.includes("default-src 'self'"), csp.substring(0, 100));
  test('CSP includes script-src', csp.includes('script-src'));
  test('CSP includes frame-ancestors', csp.includes("frame-ancestors 'none'"));
  test('CSP includes object-src none', csp.includes("object-src 'none'"));

  // ─────────────────────────────────────────────
  // Test 2: X-Frame-Options
  // ─────────────────────────────────────────────
  console.log('');
  console.log('📋 Test 2: X-Frame-Options');
  console.log('');

  const xfo = headers['x-frame-options'];
  test('X-Frame-Options header is set', !!xfo);
  test('X-Frame-Options is DENY', xfo === 'DENY', `got: ${xfo}`);

  // ─────────────────────────────────────────────
  // Test 3: X-Content-Type-Options
  // ─────────────────────────────────────────────
  console.log('');
  console.log('📋 Test 3: X-Content-Type-Options');
  console.log('');

  const xcto = headers['x-content-type-options'];
  test('X-Content-Type-Options header is set', !!xcto);
  test('X-Content-Type-Options is nosniff', xcto === 'nosniff', `got: ${xcto}`);

  // ─────────────────────────────────────────────
  // Test 4: Referrer-Policy
  // ─────────────────────────────────────────────
  console.log('');
  console.log('📋 Test 4: Referrer-Policy');
  console.log('');

  const rp = headers['referrer-policy'];
  test('Referrer-Policy header is set', !!rp);
  test(
    'Referrer-Policy is strict-origin-when-cross-origin',
    rp === 'strict-origin-when-cross-origin',
    `got: ${rp}`
  );

  // ─────────────────────────────────────────────
  // Test 5: X-Powered-By removed
  // ─────────────────────────────────────────────
  console.log('');
  console.log('📋 Test 5: X-Powered-By Removed');
  console.log('');

  const xpb = headers['x-powered-by'];
  test('X-Powered-By header is removed', !xpb, `got: ${xpb}`);

  // ─────────────────────────────────────────────
  // Test 6: Permissions-Policy
  // ─────────────────────────────────────────────
  console.log('');
  console.log('📋 Test 6: Permissions-Policy');
  console.log('');

  const pp = headers['permissions-policy'] || '';
  test('Permissions-Policy header is set', !!pp);
  test('Permissions-Policy blocks camera', pp.includes('camera=()'));
  test('Permissions-Policy blocks microphone', pp.includes('microphone=()'));
  test('Permissions-Policy blocks geolocation', pp.includes('geolocation=()'));

  // ─────────────────────────────────────────────
  // Test 7: HSTS (production only)
  // ─────────────────────────────────────────────
  console.log('');
  console.log('📋 Test 7: Strict-Transport-Security (HSTS)');
  console.log('');

  const hsts = headers['strict-transport-security'];

  if (env.NODE_ENV === 'production') {
    test('HSTS header is set (production)', !!hsts);
    test('HSTS max-age is 1 year', hsts && hsts.includes('max-age=31536000'), `got: ${hsts}`);
    test('HSTS includes subdomains', hsts && hsts.includes('includeSubDomains'));
  } else {
    test('HSTS not set in development (expected)', !hsts);
    console.log('  ℹ️  HSTS skipped in development — production mein enable hoga');
  }

  // ─────────────────────────────────────────────
  // Test 8: Cross-Origin headers
  // ─────────────────────────────────────────────
  console.log('');
  console.log('📋 Test 8: Cross-Origin Headers');
  console.log('');

  const coop = headers['cross-origin-opener-policy'];
  test('Cross-Origin-Opener-Policy is set', coop === 'same-origin', `got: ${coop}`);

  const corp = headers['cross-origin-resource-policy'];
  test('Cross-Origin-Resource-Policy is set', !!corp, `got: ${corp}`);

  // ─────────────────────────────────────────────
  // Test 9: Cache-Control on sensitive endpoints
  // ─────────────────────────────────────────────
  console.log('');
  console.log('📋 Test 9: Sensitive Endpoints (Cache-Control)');
  console.log('');

  // Health endpoint should not be cached
  // (Note: /auth/login has Cache-Control: no-store)

  // ─────────────────────────────────────────────
  // Report
  // ─────────────────────────────────────────────
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`📊 RESULTS: ${passed} passed, ${failed} failed`);
  console.log('═══════════════════════════════════════════════════════');

  if (failed > 0) {
    console.log('');
    console.log('❌ Failed tests:');
    failures.forEach((f) => {
      console.log(`  • ${f.name}${f.details ? ` — ${f.details}` : ''}`);
    });
    console.log('');
    process.exit(1);
  } else {
    console.log('');
    console.log('🎉 ALL SECURITY HEADER TESTS PASSED');
    console.log('');

    // Print actual headers for reference
    console.log('📋 All security headers received:');
    console.log('');
    const securityHeaders = [
      'content-security-policy',
      'x-frame-options',
      'x-content-type-options',
      'referrer-policy',
      'permissions-policy',
      'cross-origin-opener-policy',
      'cross-origin-resource-policy',
      'strict-transport-security'
    ];
    securityHeaders.forEach((h) => {
      if (headers[h]) {
        const value = headers[h].length > 80 ? headers[h].substring(0, 77) + '...' : headers[h];
        console.log(`  ${h}: ${value}`);
      }
    });
    console.log('');

    process.exit(0);
  }
}

run().catch((err) => {
  console.error('');
  console.error('❌ Test failed:', err.message);
  process.exit(1);
});