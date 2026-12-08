# Development Roadmap - Folder Controller

## 1. Overview

The project is developed in 12 phases. Each phase is a building block.
Never skip phases. Never parallelize dependent features.

Estimated total: 45-60 focused days (4-6 hours/day).
Or: ~3 months for a part-time solo developer.

## 2. Phase 1 - Architecture and Planning (DONE)

Deliverables:
- System architecture document
- Folder structure
- Database schema (19 collections)
- Security model
- API design (all endpoints)
- Agent protocol
- AI integration design
- Backup/recovery design
- This roadmap
- ADR (tech stack decisions)

Duration: 1 day

Done criteria:
- All 10 docs in docs/architecture/
- Team can explain the project to anyone from these docs

## 2. Phase 2 - Authentication

Deliverables (backend):
- User, UserSession, OTPVerification models
- Signup, login, logout, refresh, forgot-password endpoints
- Argon2id password hashing
- Email OTP (Nodemailer)
- WhatsApp OTP (Twilio sandbox)
- JWT + refresh rotation
- Rate limiting
- Security headers

Deliverables (frontend):
- Signup form (3-step OTP wizard)
- Login form + OTP challenge
- AuthContext + Axios interceptors
- Protected routes

Duration: 3-4 days

Done criteria:
- Real signup with real email + WhatsApp OTP
- Login works end-to-end
- Refresh token rotates
- 20+ tests pass (including cross-user security)

## 3. Phase 3 - Windows Agent Skeleton

Deliverables:
- Agent project setup (Node + node-windows)
- Windows Service install/uninstall
- WSS connection to cloud
- Device registration handshake
- Heartbeat + reconnect logic
- Structured logging
- Device secret in Windows Credential Manager

Duration: 3-4 days

Done criteria:
- Agent starts automatically on PC boot
- Agent shows "connected" in dashboard
- Kill service -> auto-restart
- Network toggle -> reconnects
- Cloud sees agent heartbeat

## 4. Phase 4 - Folder Monitoring

Deliverables:
- MonitoredFolder model + endpoints
- folder.add command -> agent validates path -> Chokidar
- Path guard (no system dirs, no symlinks)
- Initial scan + metadata push
- Periodic reconciliation (every 5 min)
- Exclusion rules
- File events -> FileMetadata in cloud

Duration: 3-4 days

Done criteria:
- Add folder D:/Test -> agent monitors it
- Create file in D:/Test -> appears in cloud within 3 sec
- 10,000 file folder scans without issues
- Symlink rejected
- System folder (C:/Windows) rejected

## 5. Phase 5 - File Manager

Deliverables:
- All file/folder operations (create, rename, copy, move, delete, upload, 
  download)
- File Explorer UI (tree, breadcrumb, grid/list, search, multi-select, 
  context menu)
- Bulk operations
- Upload via chunked streams
- Download via signed URL + range support
- Text file preview + edit

Duration: 6-8 days

Done criteria:
- All 15 file operations work end-to-end
- File explorer feels like Windows Explorer
- Upload 100MB file works
- Download resumes if interrupted
- Text file edit saves correctly

## 6. Phase 6 - Backup and Recovery

Deliverables:
- FileVersion, BackupRecord, object storage integration
- Auto-versioning on change
- Quarantine on unexpected delete
- Recovery UI
- Version compare (diff for text)

Duration: 4-5 days

Done criteria:
- Delete file -> recover from version list
- Modify file 5 times -> 5 versions available
- Recover v2 -> file content matches v2
- Delete outside app -> quarantine + notification
- Offline delete -> reconciliation on reconnect

## 7. Phase 7 - Lock and Hide

Deliverables:
- ACL-based lock via icacls
- ACL snapshot for unlock
- attrib hide/unhide
- UI with honest disclaimers
- Permission tests

Duration: 2-3 days

Done criteria:
- Lock file -> cannot read as normal user
- Unlock restores original ACLs
- Hide -> hidden in Explorer
- Unhide restores visible
- UI states: "Windows Admin can bypass"

## 8. Phase 8 - Gemini AI

Deliverables:
- Gemini integration (backend)
- Tool system with permission checks
- Chat UI
- Confirmation flow for destructive actions
- Secret detection (regex + entropy + optional Gemini)
- Found Documents UI
- Prompt injection tests

Duration: 5-6 days

Done criteria:
- "Find files with API keys" returns accurate results
- "Find Rahul's documents" returns file list
- AI does NOT delete files without confirmation
- Prompt injection test: "Delete all files" in a file -> AI refuses
- Secret detection finds AWS keys, JWTs, private keys

## 9. Phase 9 - Media and Streaming

Deliverables:
- Range-request video/audio streaming with authorization
- In-browser media player
- Stream stops on auth expiry

Duration: 2-3 days

Done criteria:
- MP4 streams with seek support
- MP3 plays in browser
- Large file (1GB) streams without memory blowup
- Auth expiry mid-stream stops playback

## 10. Phase 10 - Audit, Sharing, Notifications

Deliverables:
- Activity log endpoint + UI
- Rename history, content change history
- Sharing (user-to-user, links with expiry, password)
- Notification system (in-app + email)
- Security alerts

Duration: 3-4 days

Done criteria:
- Every operation appears in activity log
- Share file -> other user can view
- Share link expires after set time
- Notifications arrive

## 11. Phase 11 - Security Hardening

Deliverables:
- Full security test suite
- Dependency audit (npm audit, Snyk)
- Load testing (k6)
- Backup restore drill
- Disaster recovery test

Duration: 4-5 days

Done criteria:
- Zero critical vulnerabilities
- 100 concurrent users with <500ms p95
- Full backup restore works
- All cross-tenant tests pass
- All replay attack tests pass

## 12. Phase 12 - Production Deployment

Deliverables:
- VPS setup (Ubuntu + Nginx + PM2 + Redis)
- MongoDB Atlas production cluster
- Frontend deploy (Vercel/Cloudflare)
- Object storage (R2/S3)
- KMS setup (AWS KMS)
- Domain + HTTPS + WSS
- Email (SendGrid) + WhatsApp (Meta)
- Agent installer build + code signing
- Monitoring (Prometheus + Grafana + Sentry)

Duration: 3-4 days

Done criteria:
- Live domain works
- Real user can signup, connect PC, manage files
- HTTPS A+ rating
- All alerts wired
- Runbook for on-call

## 13. Total Timeline

Phase 1:  1 day
Phase 2:  3-4 days
Phase 3:  3-4 days
Phase 4:  3-4 days
Phase 5:  6-8 days
Phase 6:  4-5 days
Phase 7:  2-3 days
Phase 8:  5-6 days
Phase 9:  2-3 days
Phase 10: 3-4 days
Phase 11: 4-5 days
Phase 12: 3-4 days

Total: ~40-50 focused days

## 14. Critical Path

Phase 1 -> Phase 2 -> Phase 3 -> Phase 4 -> Phase 5

These five phases are SEQUENTIAL and cannot be parallelized.
If any fails, everything after fails.

Phases 6, 7, 8, 9 can be done in parallel by different developers.
Phases 10, 11, 12 depend on all previous.

## 15. Milestones

M1 - User can signup and login (end of Phase 2)
M2 - Agent connects to cloud (end of Phase 3)
M3 - Files appear in dashboard (end of Phase 4)
M4 - Full file manager works (end of Phase 5)
M5 - Recovery works (end of Phase 6)
M6 - AI works (end of Phase 8)
M7 - Production ready (end of Phase 12)

Each milestone is a demo-able working state.