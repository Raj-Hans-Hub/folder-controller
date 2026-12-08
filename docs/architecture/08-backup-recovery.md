# Backup and Recovery - Folder Controller

## 1. Overview

Every monitored file change creates a versioned backup. Deleted files can be 
recovered. Recovery works even if:
- PC is offline
- Website is offline
- Network disconnects
- User accidentally deletes a file

## 2. Backup Strategy

### Local backup (on the PC)

Location: Configurable (default: C:\ProgramData\FolderController\backups)

Structure:
C:\ProgramData\FolderController\backups\
  {userId}\
    {fileId}\
      v1.enc
      v2.enc
      v3.enc
    metadata.db (SQLite)

### Cloud backup (optional, for DR)

- Encrypted blobs uploaded to object storage (S3/R2)
- Version metadata in FileVersion collection
- User can enable/disable cloud backup per folder

### Ransomware protection

- Object storage configured with object lock (immutable versions)
- Local backup best practice: separate drive from monitored folder
- Warning to user if backup is on same drive

## 3. Versioning Rules

When is a new version created?
- File content changes (contentHash differs from last)
- Before a destructive operation (delete, restore, lock)
- Manually triggered by user

Version retention policy (default):
- Last 24 hours: every version
- Last 7 days: hourly
- Last 30 days: daily
- Older: weekly
- User-configurable per folder

## 4. Backup Flow (on file change)

1. Agent detects change via Chokidar
2. Wait 2 seconds (debounce - avoid 10 versions during active typing)
3. Compute SHA-256 of new content
4. Compare to last known version
5. If same -> skip
6. If different:
   a. Encrypt previous version with user DEK (AES-256-GCM)
   b. Write to local version store: backups/{userId}/{fileId}/v{N}.enc
   c. Record FileVersion in local SQLite
   d. If cloud backup enabled:
      - Upload encrypted blob to object storage
      - Record in FileVersion (cloud)
   e. Create ActivityLog entry
   f. Update FileMetadata (contentHash, modifiedAtFs)

## 5. Deletion Detection

When a file is deleted (Chokidar unlink event):

Case A - Deleted via Folder Controller UI:
- User clicked Delete in web UI
- SyncJob created, agent executed command
- File already has FileVersion history
- FileMetadata status -> 'deleted'
- Retention: per user policy (default 30 days)

Case B - Deleted outside Folder Controller (Windows Explorer, terminal, etc.):
- Agent sees unlink but no matching SyncJob
- This is unexpected
- Action:
  1. Move file to quarantine: 
     C:\ProgramData\FolderController\quarantine\{userId}\{fileId}\file
  2. Create SecurityAlert: "Unexpected file deletion detected"
  3. Notify user: "File 'report.txt' was deleted outside the app. 
     Restore or confirm intentional?"
  4. User chooses:
     - Restore -> move from quarantine back to original location
     - Confirm intentional -> delete from quarantine, mark FileMetadata 
       status='deleted'
     - Ignore -> quarantine stays for 30 days, auto-purged after

This prevents auto-restore loops (if a program intentionally deletes 
files, we don't fight it).

## 6. Folder Deletion Detection

Same as file deletion, but:
- Whole folder moved to quarantine as a unit
- All nested files tracked
- User sees single "Folder D:/Projects deleted" alert
- Can restore entire folder with one click

## 7. Rename Detection

Windows fires unlink + add events for rename. Detect by matching:
- Same contentHash
- Same size
- Within 2-second window
- No matching SyncJob

If detected as rename (not delete+create):
- Update FileMetadata.relativePath
- Create ActivityLog entry (rename)
- Do NOT create backup version (content unchanged)

## 8. Recovery Flow

User wants to restore file 'report.txt':

1. UI shows versions list from GET /files/:id/versions
2. User selects version (or just "restore to latest")
3. Frontend: POST /files/:id/restore { versionId? }
4. Backend:
   a. Verify ownership
   b. Look up FileVersion
   c. Create SyncJob type 'file.restore'
   d. Send command to Agent: file.restore
5. Agent:
   a. Fetch encrypted blob from local store (or cloud if not local)
   b. Decrypt with user DEK
   c. Verify contentHash matches
   d. Before overwriting current version, backup current (auto-version)
   e. Write file to original location
   f. Return success
6. Backend:
   a. Update FileMetadata
   b. Create ActivityLog entry
   c. Update SyncJob status

## 9. Offline Recovery

Scenario: User deletes file while agent is offline.

1. Agent reconnects
2. Chokidar fires unlink event (queued in offlineQueue)
3. Agent sends event to cloud
4. Cloud sees no matching SyncJob
5. Cloud marks file as 'quarantined' (not deleted)
6. User notified on next login

Alternatively:
- If user has recovery policy set to "auto-restore unexpected deletes"
- Agent restores from local version immediately
- User notified

Default: quarantine (safer).

## 10. Conflict Resolution

Scenario: File modified locally while a remote command is pending.

Example:
- User edits file on PC directly (notepad)
- User simultaneously clicks "Edit" in web UI

Resolution:
1. Agent detects local change, sends event with contentHash
2. Cloud compares to pending SyncJob
3. If contentHash differs:
   - Mark SyncJob status: 'conflict'
   - Notify user: "File 'report.txt' was modified outside the app. 
     Choose version to keep:"
   - Show both versions side by side
   - User picks winner
   - Losing version saved as FileVersion
   - Winning version becomes current

## 11. Backup Storage Requirements

Local:
- Minimum 2x size of monitored folders
- Prefer separate drive
- SSD recommended for speed

Cloud (optional):
- Object storage with object lock
- Encrypted at rest (AES-256-GCM)
- Version retention matches local policy

## 12. Backup Integrity

Every version:
- Has contentHash (SHA-256)
- Is verified on read (recompute hash, compare)
- Corruption detected -> try older version
- If no good version -> alert user

## 13. Restoration Verification

After restore:
1. Agent computes hash of restored file
2. Compares to FileVersion.contentHash
3. If mismatch -> rollback, alert user
4. If match -> success

## 14. Quarantine Cleanup

- Quarantined files kept for 30 days (configurable)
- Auto-purge after retention with user notification
- User can extend retention
- Never auto-purge without notification

## 15. User Recovery Policies

Per-user setting:
- "auto_restore_unexpected_deletes": false (default)
- "quarantine_retention_days": 30 (default)
- "backup_retention": { hourly: 24, daily: 30, weekly: 52 }
- "cloud_backup_enabled": false (default)

## 16. Recovery Limitations (Honest)

- If backup is on same disk as original -> ransomware can encrypt both
- Solution: separate disk or immutable cloud storage
- If user disables backup -> no recovery possible
- If file was encrypted before backup -> backup contains encrypted version
- We do NOT decrypt files - user files are user's responsibility