# Database Schema - Folder Controller (MongoDB Atlas)

## 1. Design Principles

- Every collection has ownerId (except OTPs, sessions which link to user).
- Every query filters by ownerId - enforced by middleware.
- File content NEVER stored in MongoDB - only metadata.
- Sensitive data (passwords, OTPs, tokens) stored as hashes only.
- Compound indexes on { ownerId, ... } for multi-tenant speed.
- TTL indexes for auto-cleanup (OTPs, sessions).

## 2. Collections Overview (19 total)

1  users                 - Registered users
2  usersessions          - Active refresh token sessions
3  otpverifications      - Email/WhatsApp OTP records
4  pcdevices             - Registered PCs per user
5  agentconnections      - Agent socket session history
6  monitoredfolders      - Folders being monitored
7  filemetadata          - File/folder metadata
8  fileversions          - Version snapshots
9  backuprecords         - Backup pointers
10 filelocks             - Lock records
11 fileshares            - Share links / permissions
12 activitylogs          - Audit trail
13 syncjobs              - Offline sync queue
14 aiconversations       - AI chat sessions
15 aiactions             - AI-issued tool calls
16 securityalerts        - Security events
17 secretdetections      - Sensitive file findings
18 notifications         - User notifications
19 encryptionkeymetadata - Envelope key references

## 3. Detailed Schemas

### 3.1 User

{
  _id: ObjectId,
  name: String (required, trim),
  email: String (required, unique, lowercase),
  phoneE164: String (required, unique),
  passwordHash: String (required, Argon2id),
  emailVerified: Boolean (default false),
  phoneVerified: Boolean (default false),
  mfaEnabled: Boolean (default true),
  trustedDevices: [
    { deviceId, label, addedAt, lastSeenAt }
  ],
  status: 'active' | 'suspended' | 'deleted',
  lastLoginAt: Date,
  createdAt: Date,
  updatedAt: Date
}
Indexes: email (unique), phoneE164 (unique), status

### 3.2 UserSession

{
  _id: ObjectId,
  userId: ObjectId (ref User, index),
  refreshTokenHash: String,
  deviceInfo: { ip, userAgent, os, browser },
  expiresAt: Date,
  revokedAt: Date,
  createdAt: Date
}
Indexes: { userId }, { refreshTokenHash }, TTL on expiresAt

### 3.3 OTPVerification

{
  _id: ObjectId,
  identifier: String (email or phone),
  channel: 'email' | 'whatsapp' | 'sms',
  purpose: 'signup' | 'login' | 'password_reset',
  otpHash: String (SHA-256 of otp + salt),
  salt: String,
  attempts: Number (default 0),
  maxAttempts: Number (default 5),
  expiresAt: Date,
  consumedAt: Date,
  createdAt: Date
}
Indexes: { identifier, purpose }, TTL on expiresAt

### 3.4 PCDevice

{
  _id: ObjectId,
  ownerId: ObjectId (ref User, index),
  deviceName: String,
  deviceFingerprint: String (SHA-256 of machine ID),
  agentVersion: String,
  osInfo: { name, version, arch },
  agentPublicKey: String (PEM),
  deviceSecretHash: String (Argon2id),
  status: 'online' | 'offline' | 'disabled',
  lastSeenAt: Date,
  lastSyncAt: Date,
  createdAt: Date,
  updatedAt: Date
}
Indexes: { ownerId }, { ownerId, deviceFingerprint } (unique)

### 3.5 AgentConnection

{
  _id: ObjectId,
  deviceId: ObjectId (ref PCDevice, index),
  ownerId: ObjectId,
  socketId: String,
  ip: String,
  agentVersion: String,
  connectedAt: Date,
  disconnectedAt: Date,
  disconnectReason: String
}
Indexes: { deviceId }, { ownerId, connectedAt }

### 3.6 MonitoredFolder

{
  _id: ObjectId,
  ownerId: ObjectId (ref User, index),
  deviceId: ObjectId (ref PCDevice, index),
  label: String,
  path: String (e.g., "D:/Projects"),
  normalizedPath: String (canonical lowercase),
  recursive: Boolean (default true),
  status: 'active' | 'paused' | 'removed',
  exclusions: {
    paths: [String],
    extensions: [String]
  },
  monitoringRules: {
    maxFileSizeMB: Number (default 100),
    followSymlinks: Boolean (default false),
    scanOnReconnect: Boolean (default true)
  },
  stats: {
    fileCount: Number,
    totalSizeBytes: Number,
    lastScanAt: Date
  },
  createdAt: Date,
  updatedAt: Date
}
Indexes: { ownerId, deviceId }, { normalizedPath },
Unique: { ownerId, deviceId, normalizedPath }

### 3.7 FileMetadata

{
  _id: ObjectId,
  ownerId: ObjectId (ref User, index),
  deviceId: ObjectId,
  folderId: ObjectId (ref MonitoredFolder, index),
  relativePath: String,
  absolutePathHash: String (SHA-256),
  name: String,
  type: 'file' | 'folder',
  extension: String,
  mimeType: String,
  sizeBytes: Number,
  contentHash: String (SHA-256 of content),
  createdAtFs: Date,
  modifiedAtFs: Date,
  isLocked: Boolean (default false),
  isHidden: Boolean (default false),
  status: 'active' | 'deleted' | 'quarantined',
  deletedAt: Date,
  createdAt: Date,
  updatedAt: Date
}
Indexes:
  { ownerId, folderId, relativePath } unique
  { ownerId, contentHash }
  { ownerId, modifiedAtFs }
  { ownerId, status, deletedAt }

### 3.8 FileVersion

{
  _id: ObjectId,
  ownerId: ObjectId,
  fileId: ObjectId (ref FileMetadata, index),
  versionNumber: Number,
  contentHash: String,
  storageKey: String,
  encryptionKeyId: String,
  sizeBytes: Number,
  capturedAt: Date,
  reason: 'auto-change' | 'pre-delete' | 'manual' | 'pre-lock',
  retentionUntil: Date
}
Indexes: { ownerId, fileId, versionNumber } unique, TTL optional

### 3.9 BackupRecord

{
  _id: ObjectId,
  ownerId: ObjectId,
  fileId: ObjectId,
  versionId: ObjectId,
  storageKey: String,
  encryptionKeyId: String,
  status: 'stored' | 'uploading' | 'failed',
  sizeBytes: Number,
  createdAt: Date
}

### 3.10 FileLock

{
  _id: ObjectId,
  ownerId: ObjectId,
  fileId: ObjectId,
  lockedBy: ObjectId,
  originalAcl: Object,
  lockedAt: Date,
  unlockedAt: Date
}

### 3.11 FileShare

{
  _id: ObjectId,
  ownerId: ObjectId,
  fileId: ObjectId,
  sharedWithUserId: ObjectId,
  publicToken: String,
  permissions: { read, edit, download },
  passwordHash: String,
  expiresAt: Date,
  revokedAt: Date,
  createdAt: Date
}
Indexes: { ownerId }, { publicToken } unique, TTL on expiresAt

### 3.12 ActivityLog

{
  _id: ObjectId,
  ownerId: ObjectId (index),
  deviceId: ObjectId,
  actor: { type: 'user'|'agent'|'ai'|'system', id: ObjectId },
  action: String,
  resourceType: String,
  resourceId: ObjectId,
  before: Object,
  after: Object,
  ip: String,
  userAgent: String,
  result: 'success' | 'failure',
  errorCode: String,
  timestamp: Date
}
Indexes: { ownerId, timestamp }, { ownerId, action }
Append-only: no update/delete

### 3.13 SyncJob

{
  _id: ObjectId,
  ownerId: ObjectId,
  deviceId: ObjectId,
  type: String,
  payload: Object,
  idempotencyKey: String (unique),
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled',
  attempts: Number (default 0),
  lastError: String,
  scheduledAt: Date,
  startedAt: Date,
  completedAt: Date,
  result: Object,
  createdAt: Date,
  updatedAt: Date
}
Indexes: { ownerId, status }, { deviceId, status }, { idempotencyKey } unique

### 3.14 AIConversation

{
  _id: ObjectId,
  ownerId: ObjectId,
  title: String,
  messages: [
    { role: 'user'|'assistant'|'tool', content, toolCalls, toolResults, timestamp }
  ],
  createdAt: Date,
  updatedAt: Date
}
Index: { ownerId, updatedAt }

### 3.15 AIAction

{
  _id: ObjectId,
  ownerId: ObjectId,
  conversationId: ObjectId,
  toolName: String,
  toolArgs: Object,
  status: 'pending_confirmation' | 'approved' | 'rejected' | 'executed' | 'failed',
  confirmedAt: Date,
  executedAt: Date,
  result: Object,
  createdAt: Date
}

### 3.16 SecurityAlert

{
  _id: ObjectId,
  ownerId: ObjectId,
  type: String,
  severity: 'low' | 'medium' | 'high' | 'critical',
  message: String,
  metadata: Object,
  acknowledged: Boolean,
  createdAt: Date
}
Indexes: { ownerId, createdAt }, { ownerId, acknowledged }

### 3.17 SecretDetection

{
  _id: ObjectId,
  ownerId: ObjectId,
  fileId: ObjectId,
  category: String,
  severity: 'low' | 'medium' | 'high' | 'critical',
  detector: 'regex' | 'gemini' | 'entropy',
  matchLocation: { line: Number, column: Number },
  redactedPreview: String,
  status: 'new' | 'acknowledged' | 'protected' | 'ignored',
  detectedAt: Date
}
Indexes: { ownerId, detectedAt }, { ownerId, status }

### 3.18 Notification

{
  _id: ObjectId,
  ownerId: ObjectId,
  type: String,
  title: String,
  body: String,
  link: String,
  read: Boolean,
  createdAt: Date
}
Index: { ownerId, read, createdAt }

### 3.19 EncryptionKeyMetadata

{
  _id: ObjectId,
  ownerId: ObjectId,
  keyId: String,
  algorithm: 'aes-256-gcm',
  wrappedDek: Buffer,
  kmsKeyRef: String,
  status: 'active' | 'rotating' | 'retired',
  createdAt: Date,
  rotatedAt: Date
}
Indexes: { ownerId, status }, { keyId } unique

## 4. Mongoose Model Conventions

- Always { timestamps: true }
- Always { versionKey: false } unless needed
- Every model file exports a single model
- All refs use mongoose.Schema.Types.ObjectId
- Never unique:true for multi-tenant - use compound unique
- Use .lean() for read queries where possible

## 5. Migration Strategy

- Use mongoose syncIndexes() in dev only
- In production, use migrate-mongo tool (Phase 11)