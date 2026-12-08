# Deployment Guide — Folder Controller API

Production deployment guide for the Folder Controller backend API.

---

## Prerequisites

Before deploying, ensure you have:

- **Node.js 22+ LTS** — [Download](https://nodejs.org)
- **MongoDB Atlas** — M10+ tier for production (free M0 for testing)
- **Redis** — Upstash (free tier) or AWS ElastiCache
- **Domain name** — with DNS access
- **SSL certificate** — Let's Encrypt (free, automated)
- **SMTP provider** — SendGrid / AWS SES / Resend
- **VPS** — Ubuntu 22.04, 2+ vCPU, 4GB+ RAM, 40GB+ SSD

**Recommended providers:**
- **VPS:** Hetzner ($5/month), DigitalOcean ($6/month), Vultr ($6/month)
- **MongoDB:** MongoDB Atlas (M10 — ~$57/month, or M0 free for testing)
- **Redis:** Upstash (free tier: 10K commands/day)
- **Email:** SendGrid (free tier: 100 emails/day)

---

## 1. Environment Setup

### 1.1 Create production env file

```bash
cd apps/api
cp .env.production.example .env.production
nano .env.production