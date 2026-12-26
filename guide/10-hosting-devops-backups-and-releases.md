# Chapter 10: Hosting, DevOps, Observability, Backups & Release Engineering

> **Version:** `0.2.2` · **Last Updated:** `2026-12-26` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

Running an open-source ATProto app shouldn't require a full-time SRE team or lock you into an expensive cloud bill. This chapter outlines portable hosting recipes, verified Late 2026 Cloudflare/VPS economics, bulletproof backups, low-noise monitoring, incident response, and disciplined release engineering.

---

## 10.1 Portable Hosting Recipes & Late 2026 Costs

Design your app as a standard, 12-factor containerized service (plus static frontend build) so you—and anyone who self-hosts your project—can switch providers cleanly without rewriting code.

| Hosting Stack | Typical Monthly Cost (Small–Medium App) | Strengths | Watch-Outs |
| :--- | :---: | :--- | :--- |
| **Option A: Cloudflare Free Edge + Small VPS (\$5–\$8)** *(Best all-around default for Tier 3 & 4)* | **\$5–\$8/mo** | Full Node/Go/Rust + SQLite FTS5 + persistent Jetstream WebSocket + Cloudflare unmetered DDoS, WAF (5 rules), Tunnel (`cloudflared`), and 10 GB free R2 backups (\$0 egress) | Requires basic Linux/Docker hygiene (auto-security updates, non-root container) |
| **Option B: Cloudflare Workers Paid + D1 + R2** *(Serverless edge stack)* | **\$5/mo base** (10M reqs, 30M CPU ms, D1 25B reads / 50M writes / 5 GB, R2 10 GB free + \$0.0185/GB, \$0 egress) | Zero OS patching, automatic global scaling, built-in 30-day D1 Time Travel PITR | Persistent firehose ingestion needs Durable Objects (WebSocket hibernation) or an external relay consumer; watch CPU ms & D1 write bursts |
| **Option C: Zero-Cloudflare Portable Docker + Caddy VPS** | **\$5–\$10/mo** | Zero third-party edge dependency; Caddy gives automatic Let's Encrypt TLS in 5 lines; great for institutional or privacy-strict self-hosters | No free edge DDoS absorption—enable OS firewall (`ufw`) + rate limits |
| **Option D: Static Pages Only (Tier 1)** (GitHub Pages / Cloudflare Pages) | **\$0/mo** | Zero servers, zero ops, automatic HTTPS | Client-only architecture (see [Chapter 1](01-architecture-tiers-and-costs.md)) |

### Domain & Subdomain Strategy
- **Use subdomains for apps (`wiki.example.org`, `courses.example.org`)** and keep `example.org` as a lightweight landing hub.
- **Avoid subpaths (`example.org/wiki`)** for separate web apps—subpaths create brittle PWA service-worker scopes, cookie-path collisions, messy `did:web` identities, and painful future migrations.
- **Single-server multi-app hosting:** You can point multiple subdomains at the same \$5–\$10 VPS via Caddy or Cloudflare Tunnel (`cloudflared`) until traffic genuinely warrants splitting them.

---

## 10.2 Backups & Disaster Recovery

Remember ATProto's split data model:
- **Public AppView index data** is *rebuildable* from users' PDSes via backfill (though backups make recovery take 2 minutes instead of hours).
- **Session keys, moderation audit logs, invite codes, local settings, and any server-hosted private data** are **NOT** on public PDSes and **must** have automated off-site backups!

### Bulletproof SQLite Backup Strategy
1. **Enable WAL Mode (`PRAGMA journal_mode = WAL;`)** and register graceful `SIGTERM`/`SIGINT` shutdown handlers that checkpoint WAL (`PRAGMA wal_checkpoint(TRUNCATE)`) before process exit.
2. **Never copy a live SQLite file with `cp`!** Use atomic snapshots via SQLite's `VACUUM INTO '/backups/app-YYYYMMDD.db'` (or `sqlite3 .backup`) for daily off-site snapshots.
3. **Continuous Replication with Litestream → Cloudflare R2 (or S3):**
   - Run **Litestream** as a tiny sidecar container streaming WAL frames continuously to a private Cloudflare R2 bucket (10 GB/mo free, \$0 egress).
   - Gives you near-real-time Point-in-Time Recovery (RPO of seconds) for \$0/month.
4. **Test Restores Quarterly:** A backup you have never restored is a wish, not a backup. Ship a documented `restore` script and verify it against a staging container regularly.

---

## 10.3 Observability & Low-Noise Alerting

You shouldn't find out your site is down when someone posts about it on social media. Build three lightweight observability primitives directly into your AppView:

1. **Structured Health Endpoint (`GET /health`):**
   - Returns HTTP `200` (or `503` if degraded) with JSON containing: `status`, running `version`, uptime, DB connectivity check, firehose connection state + lag seconds, labeler stream status, pending background jobs, and emergency lockdown flag.
   - Monitor `/health` externally every 1–5 minutes with a free/cheap uptime checker (e.g., UptimeRobot, Better Stack, or self-hosted Uptime Kuma) so you get alerted even if the whole VPS freezes.
2. **Prometheus-Compatible Metrics (`GET /metrics`):**
   - Protect behind an internal network or bearer token; expose request latency/error counts, firehose events/sec, backfill queue depth, rate-limit blocks, and DB size.
3. **Structured JSON Logs + Auto-Detecting Webhook Alerts:**
   - Emit structured JSON logs to `stdout` (redacting cookies, tokens, and secrets).
   - Add a single `ALERT_WEBHOOK_URL` env var that auto-detects **Discord**, **Slack**, **ntfy**, or generic JSON webhooks and fires *only* on actionable events (crash loops, firehose disconnected > 5 min, 5xx spike, disk > 85%, panic lockdown toggled, or moderation queue threshold)—avoiding alert fatigue.

---

## 10.4 Incident Response & Break-Glass Controls

When an attack, credential leak, or runaway bug hits at 2 a.m., you want **two pre-wired emergency levers** that take 10 seconds to pull:

1. **Emergency Read-Only Lockdown (`APP_READ_ONLY=true` or Admin 1-Click Toggle):**
   - Immediately rejects all mutating HTTP requests (`POST`, `PUT`, `PATCH`, `DELETE`—except admin unlock) with HTTP `503` + a clear user-facing maintenance banner while keeping public reads online.
2. **Global Session Epoch Revocation:**
   - Incrementing `session_epoch` (via admin panel or CLI) instantly invalidates every active browser session cookie across all subdomains without losing database data.

Run containers as a **non-root user** (`USER node` / unprivileged UID), drop unnecessary Linux capabilities, and keep secrets strictly in runtime environment variables or secret managers—never baked into Docker images or committed to Git.

---

## 10.5 Release Engineering & Safe Upgrades

Once others self-host your open-source ATProto app, casual pushes to `main` are not enough. Adopt a predictable, low-stress release pipeline:

### 4-Gate Pre-Release Verification
Before tagging a release (`vX.Y.Z`), require automated CI to pass four gates:
1. **Static & Schema Checks:** Linter, TypeScript/compiler typecheck, and Lexicon JSON validation (`lexicon:validate`).
2. **Unit & Integration Tests:** Auth, SSRF/XSS sanitization, non-leak private boundaries, rate limiting, and forward-only SQL migrations tested against an empty DB *and* a snapshot of the previous release's DB.
3. **Container / Bundle Build:** Production frontend build + multi-arch Docker image (`linux/amd64`, `linux/arm64`) smoke-tested against `/health`.
4. **Release Hygiene:** Semantic Version bump, human-readable `CHANGELOG.md` entry (explicitly calling out any new env vars or breaking changes), and security advisories for CVE fixes.

### Automated Releases & Operator Upgrade Loop
- Tagging `vX.Y.Z` triggers GitHub Actions to publish versioned container images (`ghcr.io/<org>/<app>:vX.Y.Z`, `:vX.Y`, `:latest`), attach release artifacts, and create a GitHub Release with upgrade notes.
- **Avoid blind auto-upgrades on stateful servers!** Instead, show the running version alongside an optional, on-demand **"Check for Updates"** button in the Admin Operations panel (comparing against GitHub Releases API) so operators upgrade intentionally after an automatic pre-upgrade backup (`backup` → `docker compose pull` → `docker compose up -d`).
- **Forward-Only, Idempotent DB Migrations:** Run schema migrations automatically on startup inside a transaction after verifying a recent backup exists; never require operators to manually run SQL snippets during routine upgrades.

---

## Final Summary Checklist

Before launching your ATProto web application to the public:
- [ ] Architecture tier matches actual scale and budget (not over-engineered).
- [ ] OAuth 2.1 + DID-keyed storage (`did:plc` & `did:web`) + granular Permission Sets.
- [ ] Lexicons validated in CI, backward-compatible, and dual-published where shared schemas fit.
- [ ] Resumable firehose cursors, per-DID ordering, backfill jobs, `#identity`/`#account` handling, and `/xrpc/*` + `did.json`.
- [ ] Strict privacy boundaries (never leaking private data to public collections, search, feeds, or CDN caches).
- [ ] Sustainable AI strategy (zero-cost Agent Skills/local MCP; capped Gateway or OAuth PKCE BYOK for embedded AI).
- [ ] Dual-layer XSS sanitization, magic-byte upload validation, SSRF guards, mutual blocks, Labeler stream, and low-burnout bulk moderation.
- [ ] Offline-safe PWA UX, isolated local Dev PDS tests, WCAG 2.2 AA accessibility, and plain-language onboarding.
- [ ] Automated off-site backups (verified by a real restore!), `/health` monitoring, break-glass lockdown, and 4-gate SemVer releases.

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
