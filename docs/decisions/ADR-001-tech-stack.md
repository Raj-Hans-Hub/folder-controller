# ADR-001: Technology Stack Decisions

## Status
Accepted

## Date
2026-11-23

## Context

We are building Folder Controller - an AI-powered remote PC folder management 
platform. We need to choose technologies for frontend, backend, agent, database, 
AI, and infrastructure.

## Decisions

### Frontend: React 18 + Vite 5

Why React:
- Largest ecosystem of libraries
- Excellent for dashboards and file explorers
- Strong TypeScript support
- Massive hiring pool

Why Vite over Create React App:
- 10x faster build
- Better HMR
- Smaller bundles
- Modern

Why Tailwind CSS:
- Fast prototyping
- Consistent design
- No CSS file sprawl

Alternatives considered:
- Vue: great, but React ecosystem is bigger for admin dashboards
- Angular: too heavy for this scale
- Svelte: excellent, but smaller ecosystem

### Backend: Node.js 22 LTS + Express 4

Why Node:
- Same language as agent and frontend (JS/TS)
- Non-blocking I/O perfect for WebSocket + file streams
- Huge ecosystem

Why Express:
- Mature, battle-tested
- Huge middleware ecosystem
- Simple mental model
- Easy for any JS dev to onboard

Why NOT NestJS:
- Too much ceremony for a small team
- Express is enough for our scale

Why NOT Fastify:
- Express is more widely known
- Team velocity matters more than 5% perf gain

### Database: MongoDB Atlas (Mongoose 8)

Why MongoDB:
- Flexible schema for varying file metadata
- Native JSON documents
- Atlas free tier for dev
- TTL indexes for OTPs, sessions
- Compound indexes work well

Why NOT PostgreSQL:
- File metadata varies per file type
- JSONB works but more boilerplate
- Atlas is easier to manage for solo dev

Trade-off acknowledged:
- MongoDB lacks strong transactions across collections
- We design around this by keeping related data in same doc where sensible
- For critical flows (signup, etc.), we use transactions

### AI: Google Gemini (via @google/generative-ai)

Why Gemini:
- Strong document understanding
- Competitive pricing
- Tool use (function calling) support
- Good for finding information in files

Why NOT OpenAI:
- Gemini's free tier is generous for dev
- Document analysis quality comparable
- Cost slightly lower at scale

Why NOT local LLM:
- Hardware cost too high
- Quality not yet competitive for document understanding

### Agent: Node.js 22 + Chokidar 4 + node-windows

Why Node for agent:
- Same language as backend
- Cross-platform if we later add macOS/Linux
- Chokidar is best file watcher
- node-windows handles service installation

Why NOT C#/.NET:
- Would be faster and more native on Windows
- But doubles language burden
- Node is "good enough" for file operations

Why NOT Python:
- Packaging Python agent on Windows is painful
- Node + node-windows is proven for this

### WebSocket: Socket.IO 4

Why Socket.IO over raw ws:
- Automatic reconnect
- Rooms (one per user, one per device)
- Fallback to long-polling
- Namespaces (/client, /agent)

Why NOT plain ws:
- Would need to reinvent reconnection, heartbeats, namespaces

### Job Queue: BullMQ 5 + Redis

Why BullMQ:
- Best Node.js job queue
- Built-in retries, backoff, prioritization
- Dashboard (Bull Board)
- Redis is fast

Why NOT Agenda:
- BullMQ is more actively maintained, better features

### Object Storage: Cloudflare R2 (recommended)

Why R2:
- S3-compatible API (easy migration)
- No egress fees (critical for downloads)
- Free tier: 10GB storage, 1M ops
- Good global performance

Alternatives:
- AWS S3: more mature, but egress costs kill profitability
- MinIO on VPS: full control, but ops burden
- Backblaze B2: cheap, but less polished than R2

### Email: Nodemailer (Gmail SMTP for dev, SendGrid for prod)

Why Nodemailer:
- Works with any SMTP
- Simple
- Well-maintained

Why SendGrid for prod:
- 100 emails/day free
- Good deliverability
- Easy API

### WhatsApp: Twilio (dev), Meta Cloud API (prod)

Why Twilio first:
- Signup in 5 minutes
- Sandbox for testing
- Clear docs

Why Meta Cloud API for prod:
- Cheaper at scale
- Direct from Meta
- More control over templates

Trade-off: Meta requires business verification (1-3 days).

### Password Hashing: Argon2id

Why Argon2id over bcrypt:
- Modern (OWASP recommended)
- Memory-hard (resistant to GPU attacks)
- Winner of Password Hashing Competition

Params: memory=64MB, iterations=3, parallelism=4.

### JWT: jsonwebtoken (RS256)

Why RS256 over HS256:
- Asymmetric - can verify without sharing secret
- Better for multi-service (later web + mobile clients)
- Slightly slower, but worth it

### Encryption: AES-256-GCM (Node crypto)

Why GCM:
- Authenticated encryption (integrity + confidentiality)
- Standard, well-reviewed
- Node has built-in support

### Deployment: Vercel (web) + DigitalOcean/Hetzner (api) + MongoDB Atlas + Cloudflare R2

Why Vercel for web:
- Zero-config deploy for Vite
- Free SSL
- Global CDN
- Preview deploys

Why Hetzner for API:
- Cheap ($5/month for 2vCPU/4GB)
- Reliable
- Full root access
- Good for Node + Redis + PM2

Why NOT AWS/GCP/Azure for API:
- 5-10x more expensive for same specs
- Complex pricing
- Overkill for this scale

Alternatives considered: Railway, Render, Fly.io - good, but VPS gives more 
control for WebSocket + long-running agent connections.

## Consequences

### Positive
- Single language (JS/TS) across all 3 apps
- Fast iteration speed
- Large hiring pool
- Manageable costs at low scale

### Negative
- Node's single-threaded nature limits CPU-heavy ops (mitigated by workers)
- Chokidar on Windows sometimes misses events (mitigated by reconciliation 
  scans)
- MongoDB lacks strong multi-doc transactions (mitigated by design)

### Risks
- Gemini API pricing could change
- Twilio costs scale quickly
- Chokidar limitations may require native fallback (Phase 4)

### Mitigations
- Abstract AI provider (interface + Gemini impl) for future swap
- WhatsApp provider abstraction (Twilio or Meta, switchable)
- File watcher abstracted - can swap Chokidar for native .NET later

## References

- https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- https://developers.cloudflare.com/r2/
- https://ai.google.dev/gemini-api/docs
- https://socket.io/docs/v4/
- https://docs.bullmq.io/