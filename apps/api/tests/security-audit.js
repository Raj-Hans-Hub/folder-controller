/**
 * Security Audit Script
 */

import mongoose from 'mongoose';
import axios from 'axios';
import { env } from '../src/config/env.js';
import logger from '../src/config/logger.js';
import dns from 'node:dns';
dns.setServers(['8.8.8.8', '8.8.4.4']);
// ⭐ Register all models at module load
import User from '../src/models/User.js';
import PCDevice from '../src/models/PCDevice.js';
import MonitoredFolder from '../src/models/MonitoredFolder.js';
import FileMetadata from '../src/models/FileMetadata.js';
import FileShare from '../src/models/FileShare.js';
import DeviceRegistrationToken from '../src/models/DeviceRegistrationToken.js';
import UserSession from '../src/models/UserSession.js';
import OTPVerification from '../src/models/OTPVerification.js';

const API_URL = `http://localhost:${env.PORT}/api/v1`;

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

async function makeRequest(method, path, { token, data, headers = {} } = {}) {
  try {
    const res = await axios({
      method,
      url: `${API_URL}${path}`,
      data,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers
      },
      validateStatus: () => true,
      timeout: 15000
    });
    return { status: res.status, data: res.data, headers: res.headers };
  } catch (err) {
    return { status: 0, data: null, error: err.message };
  }
}

async function createTestUser(email, password, phone) {
  const { hashPassword } = await import('../src/security/password.js');

  const existing = await User.findOne({ email });
  if (existing) {
    return { email, password, userId: existing._id.toString() };
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    name: `Test User ${email.split('@')[0]}`,
    email,
    phoneE164: phone,
    passwordHash,
    emailVerified: true,
    phoneVerified: false,
    status: 'active'
  });

  return { email, password, userId: user._id.toString() };
}

async function login(email, password) {
  const res = await makeRequest('POST', '/auth/login', {
    data: { email, password }
  });

  if (res.status !== 200) {
    return { error: res.data?.error?.message || 'Login failed', status: res.status };
  }

  return {
    accessToken: res.data.data.accessToken,
    refreshTokenCookie: res.headers['set-cookie']?.find((c) => c.startsWith('fc_refresh=')),
    user: res.data.data.user
  };
}

async function run() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log('🔒 SECURITY AUDIT');
  console.log('═══════════════════════════════════════════════════════');
  console.log('');

  await mongoose.connect(env.MONGODB_URI);
  logger.info('Connected to MongoDB');

  try {
    // ─────────────────────────────────────────────
    // TEST 1: Cross-Tenant Isolation
    // ─────────────────────────────────────────────
    console.log('📋 Test 1: Cross-Tenant Isolation');
    console.log('');

    const userA = await createTestUser(
      'security-test-a@example.com',
      'SecurePass123!@#A',
      '+919900000001'
    );
    const userB = await createTestUser(
      'security-test-b@example.com',
      'SecurePass123!@#B',
      '+919900000002'
    );

    const loginA = await login(userA.email, userA.password);
    const loginB = await login(userB.email, userB.password);

    if (!loginA.accessToken || !loginB.accessToken) {
      test(
        'Both users can login',
        false,
        `A: ${loginA.error || 'OK'}, B: ${loginB.error || 'OK'}`
      );
      throw new Error('Setup failed — cannot login test users');
    }

    test('Both users can login', true);

    const { hashPassword } = await import('../src/security/password.js');

    const deviceSecret = 'test-device-secret-a-12345';
    const deviceA = await PCDevice.create({
      ownerId: userA.userId,
      deviceName: 'User A PC',
      deviceFingerprint: 'test-fingerprint-a-' + Date.now(),
      deviceSecretHash: await hashPassword(deviceSecret),
      agentVersion: '1.0.0',
      osInfo: { name: 'Windows' },
      status: 'offline'
    });

    const deviceB = await PCDevice.create({
      ownerId: userB.userId,
      deviceName: 'User B PC',
      deviceFingerprint: 'test-fingerprint-b-' + Date.now(),
      deviceSecretHash: await hashPassword('test-device-secret-b'),
      agentVersion: '1.0.0',
      osInfo: { name: 'Windows' },
      status: 'offline'
    });

    const folderA = await MonitoredFolder.create({
      ownerId: userA.userId,
      deviceId: deviceA._id,
      label: 'User A Folder',
      path: 'D:\\UserA',
      normalizedPath: 'd:/usera',
      status: 'active'
    });

    const folderB = await MonitoredFolder.create({
      ownerId: userB.userId,
      deviceId: deviceB._id,
      label: 'User B Folder',
      path: 'D:\\UserB',
      normalizedPath: 'd:/userb',
      status: 'active'
    });

    const fileA = await FileMetadata.create({
      ownerId: userA.userId,
      deviceId: deviceA._id,
      folderId: folderA._id,
      relativePath: 'secret-a.txt',
      name: 'secret-a.txt',
      type: 'file',
      extension: '.txt',
      mimeType: 'text/plain',
      sizeBytes: 100,
      status: 'active'
    });

    const fileB = await FileMetadata.create({
      ownerId: userB.userId,
      deviceId: deviceB._id,
      folderId: folderB._id,
      relativePath: 'secret-b.txt',
      name: 'secret-b.txt',
      type: 'file',
      extension: '.txt',
      mimeType: 'text/plain',
      sizeBytes: 100,
      status: 'active'
    });

    test('Setup: User A has device/folder/file', !!deviceA._id && !!folderA._id && !!fileA._id);
    test('Setup: User B has device/folder/file', !!deviceB._id && !!folderB._id && !!fileB._id);

    console.log('');
    console.log('  Cross-tenant access attempts:');

    const res1 = await makeRequest('GET', `/devices/${deviceB._id}`, {
      token: loginA.accessToken
    });
    test("User A cannot read User B's device", res1.status === 404, `Expected 404, got ${res1.status}`);

    const res2 = await makeRequest('GET', `/folders/${folderB._id}`, {
      token: loginA.accessToken
    });
    test("User A cannot read User B's folder", res2.status === 404, `Expected 404, got ${res2.status}`);

    const res3 = await makeRequest('GET', `/files?folderId=${folderB._id}`, {
      token: loginA.accessToken
    });
    test("User A cannot list files in User B's folder", res3.status === 404, `Expected 404, got ${res3.status}`);

    const res4 = await makeRequest('GET', `/files/${fileB._id}/content`, {
      token: loginA.accessToken
    });
    test("User A cannot read User B's file content", res4.status === 404, `Expected 404, got ${res4.status}`);

    const res5 = await makeRequest('DELETE', `/files/${fileB._id}`, {
      token: loginA.accessToken
    });
    test("User A cannot delete User B's file", res5.status === 404, `Expected 404, got ${res5.status}`);

    const res6 = await makeRequest('POST', `/files/${fileB._id}/rename`, {
      token: loginA.accessToken,
      data: { newName: 'hacked.txt' }
    });
    test("User A cannot rename User B's file", res6.status === 404, `Expected 404, got ${res6.status}`);

    // ─────────────────────────────────────────────
    // TEST 2: Authentication
    // ─────────────────────────────────────────────
    console.log('');
    console.log('📋 Test 2: Authentication');
    console.log('');

    const res7 = await makeRequest('GET', '/users/me');
    test('Request without token is rejected', res7.status === 401, `Expected 401, got ${res7.status}`);

    const res8 = await makeRequest('GET', '/users/me', { token: 'invalid-token-xyz' });
    test('Invalid token is rejected', res8.status === 401, `Expected 401, got ${res8.status}`);

    const res9 = await makeRequest('GET', '/users/me', {
      token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.invalid.signature'
    });
    test('Malformed JWT is rejected', res9.status === 401, `Expected 401, got ${res9.status}`);

    // ─────────────────────────────────────────────
    // TEST 3: Input Validation
    // ─────────────────────────────────────────────
    console.log('');
    console.log('📋 Test 3: Input Validation');
    console.log('');

    const res10 = await makeRequest('POST', '/auth/signup', {
      data: {
        name: 'X',
        email: 'not-an-email',
        phoneE164: '123',
        password: 'weak'
      }
    });
    test('Weak signup data is rejected', res10.status === 400, `Expected 400, got ${res10.status}`);

    const res11 = await makeRequest('POST', `/files/${fileA._id}/rename`, {
      token: loginA.accessToken,
      data: { newName: '../../../etc/passwd' }
    });
    test('Path traversal in rename is rejected', res11.status === 400, `Expected 400, got ${res11.status}`);

    const res12 = await makeRequest('POST', `/files/${fileA._id}/rename`, {
      token: loginA.accessToken,
      data: { newName: 'a'.repeat(500) }
    });
    test('Overly long filename is rejected', res12.status === 400, `Expected 400, got ${res12.status}`);

    const res13 = await makeRequest('POST', '/folders', {
      token: loginA.accessToken,
      data: {
        deviceId: deviceA._id.toString(),
        path: 'C:\\Windows\\System32',
        label: 'Hack'
      }
    });
    test('System folder path is rejected', [400, 409, 422].includes(res13.status),
      `Expected 400/409/422, got ${res13.status}`);

    // ─────────────────────────────────────────────
    // TEST 4: Injection Prevention
    // ─────────────────────────────────────────────
    console.log('');
    console.log('📋 Test 4: Injection Prevention');
    console.log('');

    const res14 = await makeRequest('POST', '/auth/login', {
      data: { email: { $ne: null }, password: { $ne: null } }
    });
    test('NoSQL injection in login is rejected', res14.status === 400, `Expected 400, got ${res14.status}`);

    // ─────────────────────────────────────────────
    // TEST 5: Rate Limiting
    // ─────────────────────────────────────────────
    console.log('');
    console.log('📋 Test 5: Rate Limiting');
    console.log('');

    let signupResponses = [];
    for (let i = 0; i < 7; i++) {
      const res = await makeRequest('POST', '/auth/signup', {
        data: {
          name: 'Rate Test',
          email: `rate-test-${i}-${Date.now()}@example.com`,
          phoneE164: `+9199${String(i).padStart(8, '0')}`,
          password: 'SecurePass123!@#'
        }
      });
      signupResponses.push(res.status);
    }
    const has429 = signupResponses.includes(429);
    test('Signup rate limiting triggers after 5 attempts', has429,
      `Responses: ${signupResponses.join(', ')}`);

    // ─────────────────────────────────────────────
    // TEST 6: Agent Command Security
    // ─────────────────────────────────────────────
    console.log('');
    console.log('📋 Test 6: Agent Command Security');
    console.log('');

    const res15 = await makeRequest('POST', `/files/${fileB._id}/lock`, {
      token: loginA.accessToken
    });
    test("User A cannot send commands to User B's device", res15.status === 404,
      `Expected 404, got ${res15.status}`);

    // ─────────────────────────────────────────────
    // TEST 7: Session Security
    // ─────────────────────────────────────────────
    console.log('');
    console.log('📋 Test 7: Session Security');
    console.log('');

    const loginA2 = await login(userA.email, userA.password);
    test('User can login for session test', !!loginA2.accessToken);

    const res16 = await makeRequest('POST', '/auth/refresh');
    test('Refresh without cookie is rejected', res16.status === 401,
      `Expected 401, got ${res16.status}`);

    const res17 = await makeRequest('GET', '/auth/sessions', {
      token: loginA.accessToken
    });
    test('User can list their sessions', res17.status === 200,
      `Expected 200, got ${res17.status}`);

    // ─────────────────────────────────────────────
    // TEST 8: File Sharing Security
    // ─────────────────────────────────────────────
    console.log('');
    console.log('📋 Test 8: File Sharing Security');
    console.log('');

    const shareB = await FileShare.create({
      ownerId: userB.userId,
      fileId: fileB._id,
      folderId: folderB._id,
      token: 'test-share-token-b-' + Date.now(),
      permissions: { read: true, download: true }
    });

    const res18 = await makeRequest('DELETE', `/shares/${shareB._id}`, {
      token: loginA.accessToken
    });
    test("User A cannot revoke User B's share", res18.status === 404,
      `Expected 404, got ${res18.status}`);

    await FileShare.updateOne(
      { _id: shareB._id },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );
    const res19 = await makeRequest('GET', `/s/${shareB.token}`);
    test('Expired share is rejected', res19.status === 404,
      `Expected 404, got ${res19.status}`);

    // ─────────────────────────────────────────────
    // Cleanup
    // ─────────────────────────────────────────────
    console.log('');
    console.log('🧹 Cleaning up test data...');

    await PCDevice.deleteMany({ ownerId: { $in: [userA.userId, userB.userId] } });
    await MonitoredFolder.deleteMany({ ownerId: { $in: [userA.userId, userB.userId] } });
    await FileMetadata.deleteMany({ ownerId: { $in: [userA.userId, userB.userId] } });
    await FileShare.deleteMany({ ownerId: { $in: [userA.userId, userB.userId] } });
    await User.deleteMany({
      email: {
        $in: [
          userA.email,
          userB.email,
          ...Array.from({ length: 7 }, (_, i) => `rate-test-${i}@example.com`)
        ]
      }
    });

    console.log('✅ Cleanup complete');
  } finally {
    await mongoose.disconnect();
  }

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
    console.log('🎉 ALL SECURITY TESTS PASSED');
    console.log('');
    process.exit(0);
  }
}

run().catch((err) => {
  console.error('');
  console.error('❌ Audit failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});