# Agent-Cloud Communication Protocol - Folder Controller

## 1. Overview

Agent runs on user's Windows PC. Cloud runs on VPS. Because user PCs are 
behind NAT/firewall, Agent initiates outbound WebSocket connection to Cloud.

Transport: WSS (Socket.IO) to wss://api.foldercontroller.app/agent

## 2. Handshake (Agent -> Cloud)

Step 1: Agent sends connect request:
{
  "deviceId": "uuid",
  "deviceSecret": "plaintext-once-then-discarded",
  "agentVersion": "1.0.0",
  "agentNonce": "random-32-bytes-hex",
  "timestamp": 1737000000000
}

Step 2: Cloud verifies:
- deviceId exists in PCDevice
- Argon2id(deviceSecret) matches PCDevice.deviceSecretHash
- timestamp within last 60 seconds
- agent not disabled

Step 3: Cloud responds with session info:
{
  "sessionToken": "short-lived JWT (1 hour)",
  "serverNonce": "random-32-bytes-hex",
  "sessionKey": "HMAC-SHA256(deviceSecret, agentNonce || serverNonce) - 
                 actually derived, both sides compute"
}

Session key is DERIVED on both sides, not transmitted. Cloud sends only 
serverNonce; Agent computes same key.

## 3. Message Format (both directions)

{
  "id": "uuid-v4",
  "type": "command.request" | "command.result" | "event" | "heartbeat" | 
          "sync.resume" | "sync.events",
  "issuedAt": 1737000000000,
  "nonce": "random-32-bytes-hex",
  "payload": { ... },
  "signature": "HMAC-SHA256(sessionKey, canonicalJSON(payload))"
}

Signature covers: canonicalJSON(payload) - sorted keys, no whitespace.

## 4. Command Flow

Cloud -> Agent: command.request
{
  "id": "uuid",
  "type": "command.request",
  "payload": {
    "commandType": "file.rename",
    "args": {
      "folderId": "...",
      "relativePath": "docs/report.txt",
      "newName": "annual-report.txt"
    },
    "expiresAt": 1737000030000
  }
}

Agent verifies:
1. Signature valid
2. nonce not seen before (nonceStore in-memory + SQLite)
3. issuedAt within 30s window
4. expiresAt not passed
5. commandType in registry allowlist
6. args match expected schema
7. resolved path is within monitored folder (pathGuard)
8. No symlinks in path

Then executes. Returns:

Agent -> Cloud: command.result
{
  "id": "uuid",
  "type": "command.result",
  "payload": {
    "commandId": "uuid-of-request",
    "status": "success" | "error",
    "data": { ... },
    "error": { "code": "...", "message": "..." }
  }
}

## 5. Event Flow (Agent -> Cloud)

Event types:
- file.created
- file.modified
- file.deleted
- file.renamed
- file.moved
- folder.scan.started
- folder.scan.completed
- folder.scan.progress
- agent.heartbeat (every 30s)
- sync.job.completed
- sync.job.failed
- security.alert (permission error, symlink detected, etc.)

Event payload example:
{
  "id": "uuid",
  "type": "event",
  "payload": {
    "eventType": "file.modified",
    "folderId": "...",
    "relativePath": "docs/report.txt",
    "sizeBytes": 1024,
    "contentHash": "sha256-hex",
    "modifiedAtFs": "2026-11-23T10:00:00Z"
  }
}

Events are batched when reconnecting (up to 100 per message).

## 6. Offline Behavior

When Agent disconnects:
- Events queue in local SQLite database (offlineQueue.js)
- Every event has unique id (idempotency key)
- Queue persists across agent restarts

On reconnect:
1. Agent sends sync.resume:
   {
     "lastAckedEventId": "uuid",
     "queuedEventCount": 42
   }
2. Cloud responds with:
   - missed commands since lastAckedEventId
   - lastAckedCommandId (what cloud has received from agent)
3. Agent:
   - Re-sends queued events (batch of 100)
   - Processes missed commands in order
4. Cloud:
   - De-duplicates events by idempotency key
   - Updates FileMetadata
   - Updates SyncJob status
   - Sends ack

## 7. Heartbeat

Every 30 seconds, Agent sends:
{
  "type": "heartbeat",
  "payload": {
    "status": "healthy",
    "monitoringFolders": 5,
    "queuedEvents": 0,
    "cpuPercent": 3,
    "memMB": 84
  }
}

Cloud responds with ack. If Cloud misses 3 heartbeats (90s), marks device 
offline in DB.

## 8. Command Registry (allowlist)

All commands Agent will EVER execute:

folder.create        (destructive: false)
folder.delete        (destructive: true)
file.read            (destructive: false)
file.write           (destructive: false)
file.rename          (destructive: false)
file.copy            (destructive: false)
file.move            (destructive: false)
file.delete          (destructive: true)
file.lock            (destructive: false)
file.unlock          (destructive: false)
file.hide            (destructive: false)
file.unhide          (destructive: false)
folder.scan          (destructive: false)
file.backup          (destructive: false)
file.restore         (destructive: true)
file.stream.chunk    (destructive: false)

NOT allowed: exec, shell, spawn, system, run, eval, or anything else.

## 9. Destructive Command Extra Validation

For destructive commands (delete, restore, etc.), Cloud must include:
{
  "confirmationToken": "uuid-from-user-cli-click",
  "confirmedBy": "userId"
}

Cloud verifies:
- confirmationToken exists in AIAction or recent user confirmation
- confirmedBy === ownerId of file
- Token not expired (5 min)

Agent additionally logs every destructive command to local audit log.

## 10. Reconnection Strategy

Exponential backoff:
- 1st attempt: immediate
- 2nd attempt: after 2s
- 3rd attempt: after 4s
- 4th attempt: after 8s
- Max delay: 60s
- Add jitter: +/- 20%

On network loss, agent keeps retrying forever (never gives up).
On auth failure, agent logs error and stops (needs manual intervention).

## 11. Local Config (Agent)

Stored at: C:\ProgramData\FolderController\config.json

{
  "deviceId": "uuid",
  "cloudUrl": "wss://api.foldercontroller.app/agent",
  "deviceSecretRef": "cred-manager-key",   // Windows Credential Manager
  "logLevel": "info",
  "backupRoot": "E:/FolderController-Backups",
  "monitoringFolders": [ ... ]
}

Device secret NEVER stored in plaintext file - only in Windows Credential 
Manager via keytar/node-keytar.

## 12. Security Checklist for Agent

- [ ] Device secret in Windows Credential Manager, not config.json
- [ ] All commands HMAC-verified
- [ ] All nonces tracked, rejected if reused
- [ ] All commands have expiresAt, rejected if past
- [ ] Path guard rejects .. and symlinks
- [ ] No exec/spawn/eval anywhere in codebase
- [ ] Destructive commands logged to local audit file
- [ ] Agent runs as Windows Service, auto-restart on crash
- [ ] Agent logs structured (Winston), rotated daily
- [ ] Agent never writes device secret to log