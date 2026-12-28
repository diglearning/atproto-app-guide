# Chapter 10: Hosting, DevOps, Observability, Backups & Release Engineering

> **Version:** `0.5.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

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
- **Forward-Only, Immutable Migrations & Pre-DDL SQLite Upgrades:**
  - **Never edit applied SQL migration files in place** (e.g., `0001_initial.sql`). Managed databases like Cloudflare D1 record applied filenames and will never re-run a modified `0001`, leaving deployed instances missing newly added tables and columns. Freeze applied migrations, append every schema change as a new numbered file (`0002_*.sql`, `0003_*.sql`), and add a CI check that fails PRs modifying or deleting existing migration files.
  - **Order SQLite auto-migrations safely:** On self-hosted SQLite apps that run `CREATE TABLE IF NOT EXISTS ...; CREATE INDEX IF NOT EXISTS ...` on startup, run idempotent `ALTER TABLE ... ADD COLUMN` statements **before** executing the full DDL (catching `no such table` on fresh DBs). Otherwise, adding a new index on a newly added column will crash every existing self-hoster on boot with `no such column`! Keep an automated regression test that boots your store against a frozen snapshot of an older-DDL SQLite database.

---

## 10.6 Running & Offering a Self-Hosted ATProto PDS: Stacks, Domains, Costs & Liability

Most ATProto web apps do **not** need to run their own PDS—users bring accounts from Bluesky (`bsky.social`) or 1,300+ federated PDS hosts. However, schools, universities, research groups, or community ecosystems sometimes want to run their own PDS (for branded handles, institutional SSO, custom Spaces/account policies, or independence from Bluesky's infrastructure).

### 1. Comparing Self-Hosted PDS Implementations (Late 2026)

| PDS Implementation | Stack & Idle RAM | Database / Blobs | Key Advantages |
| :--- | :--- | :--- | :--- |
| **Bluesky Reference PDS** (`ghcr.io/bluesky-social/pds`) | TypeScript / Node.js (~150–250 MiB) | SQLite / local disk or S3 | Official upstream reference; 1-file Docker Compose + Caddy; earliest protocol/Spaces parity |
| **Tranquil PDS** (`tranquil-pds`) | Single **Rust** binary (very low RAM) | PostgreSQL / local or S3 (+ optional Valkey) | Built-in Web UI, WebAuthn **Passkeys & 2FA**, **SSO/OIDC** login/signup, account delegation with audit logs, `did:web` BYOD, multi-channel alerts |
| **Cocoon** | Single **Go** binary (lightweight) | PostgreSQL | Clean Go architecture, strong `did:web` and `did:plc` compliance |

### 2. Realistic Costs & Operational Requirements
- **Compute & Memory:** A small-to-medium PDS (1–200 users) runs cleanly on a **\$4–\$10/month** 1–2 GB VPS—and can even share a single **2 GB VPS** alongside a lightweight AppView via Docker Compose (`--profile with-pds`).
- **Media Blob Storage:** Local SSD works for small groups; connect **Cloudflare R2** (10 GB free, \$0.0185/GB, \$0 egress) or S3 as media uploads grow.
- **Mandatory Prerequisites:**
  1. **Wildcard DNS & TLS:** You need both `pds.domain` and wildcard `*.handle-domain` (with DNS-01 ACME certificates via Caddy/Cloudflare) to resolve user handles.
  2. **SMTP Email Relay:** Required for account verification, password resets, and security alerts (free/low-cost tiers on Brevo, Resend, Postmark, or institutional SMTP).
  3. **Durable Off-Site Backups:** Unlike an AppView index, a PDS holds users' **irreplaceable signing keys, PLC rotation keys, repositories, and blobs**—loss of PDS storage means permanent loss of user accounts!

### 3. Domain Isolation: Separate User Handles from App Infrastructure

> [!WARNING]
> **Put PDS user handles on a dedicated domain (`alice.example.social`), NOT on your primary app domain (`alice.example.org`).**
> While PDSes technically let you issue handles directly under your root domain (`alice.example.org`), sharing your app domain creates three real hazards:
> 1. **Cookie & SSO Scope Leakage:** If your app suite shares SSO cookies on `.example.org` across `app1.example.org` and `app2.example.org`, user-facing handle subdomains on `*.example.org` sit inside the exact same cookie/site boundary.
> 2. **Namespace Collisions & Phishing:** Users can register handles like `admin.example.org`, `support.example.org`, or names you later need for new apps.
> 3. **Reputation Contagion:** Abuse or spam from one user subdomain can tarnish email deliverability and domain reputation for your main organization domain.
>
> Using a clean companion domain (`alice.example.social`) gives users shorter, friendlier handles than `alice.pds.example.org` while keeping `*.example.org` strictly isolated for trusted app infrastructure.

### 4. Legal & Safety Liability Checklist for PDS Operators

Operating a PDS for anyone beyond yourself makes you an **Online Service Provider (OSP)** holding third-party user data—even if your hardware bill is only \$5/month:

- **DMCA Safe Harbor (U.S.):** Register a designated DMCA agent with the U.S. Copyright Office (~\$6 every 3 years), publish a repeat-infringer policy, and act promptly on valid takedown notices (remembering that federated relays/AppViews require deletion commits/tombstones to propagate removal).
- **CSAM & Mandatory Reporting (18 U.S.C. § 2258A):** Electronic service providers have strict legal duties to report known CSAM to NCMEC. **Never run wide-open anonymous signups on a volunteer or small-team PDS**—require invite codes, manual vetting, or verified institutional SSO so you do not become an unmoderated file host for abusive blobs.
- **GDPR (EU Users):** As a data controller for account metadata, logs, and repos, honor Right to Erasure (Account Deletion propagating deletion events) and document cross-border data transfers.
- **FERPA & COPPA (Schools & Minors):** Legal compliance **follows the data, not the server type**. A community PDS for educators should explicitly prohibit FERPA-protected student education records (grades, official rosters, identifiable evaluations) and K–12 PII under COPPA; only an institutionally governed deployment approved by school IT/legal should handle protected student records.
- **Exit Guarantee:** Always keep `com.atproto.sync.getRepo` and standard account migration working cleanly so any user can move their DID and data to another PDS at any time.

---

**Next:** [Chapter 11: Adversarial Pre-Launch Reviews (Stateless Multi-Lens Audits)](11-adversarial-prelaunch-reviews.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
