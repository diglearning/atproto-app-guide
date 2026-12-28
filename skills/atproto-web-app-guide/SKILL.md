---
name: atproto-web-app-guide
description: Best-practices architecture, security, Lexicon, AI integration, moderation, and DevOps guide for designing a new AT Protocol (ATProto) web application OR auditing and upgrading an existing ATProto codebase—from static client-only SPAs to full custom AppViews and multi-app suites.
version: "0.6.0"
updated: "2026-12-28"
spec_snapshot: "Late 2026"
---

# AT Protocol Web Application Guide (Agent Skill)

Use this skill in **either of two modes** depending on the user's starting point:
- **Mode 1 — Building a New ATProto App (Greenfield):** Help choose the simplest architecture tier, draft backward-compatible Lexicons and OAuth scopes, and write a clear spec before coding.
- **Mode 2 — Auditing an Existing ATProto App (Gap Analysis):** Inspect the existing repository **without editing code first**, score gaps by severity (**Critical** / **Recommended** / **Future**), and propose a phased remediation plan.

Apply **progressive disclosure**: start with the mode workflow and guardrails below, consult [`references/quick-checklists.md`](references/quick-checklists.md) for detailed review items, and open only the specific handbook chapter(s) relevant to the current subtask.

> **Scope & Limitations:** This skill covers **free/open-source ATProto web apps (SPAs, PWAs, custom AppViews)** at personal-to-mid scale. It does **not** cover native iOS/Android apps, payments/monetization/commercial SaaS billing, operating a multi-tenant public PDS or full-network Relay, or formal legal/regulatory compliance (GDPR, FERPA/COPPA, DMCA). Flag those gaps explicitly to the user if their project requires them.

---

## 1. Mode 1 — Greenfield Architecture Decision Tree

Pick the **lowest-complexity tier** that fits the user's requirements:

1. **Need no server-side full-text search, no SSR SEO, and no server-side secrets?**
   - → **Tier 1: Static / Client-Only SPA (\$0/mo)** on GitHub/Cloudflare Pages.
   - Use `@atproto/oauth-client-browser` (Public Client) + direct PDS writes + **Microcosm** (`Slingshot` edge cache, `Constellation` cross-network backlinks). Add a tiny Client Assertion Backend (CAB/TMB) only if long browser sessions are needed.
2. **Need multi-user filtered XRPC queries, no custom SSR/FTS5/media pipelines, and fastest MVP?**
   - → **Tier 2: Lexicon-Driven BaaS** (HappyView / HappyProto). Watch Wasm runtime memory (~64 MiB) & CPU budgets.
3. **Need custom FTS5/Postgres search, SSR HTML/JSON-LD SEO, binary media validation, custom moderation, AI gateway, or private space fallback?**
   - → **Tier 3: Custom AppView + PWA (\$5–\$15/mo)** (SQLite WAL + FTS5 + Litestream → R2, or Postgres/D1, with Jetstream or Bluesky `Tap` ingestion).
4. **Building multiple connected apps under one domain/organization?**
   - → **Tier 4: Multi-App Suite** — use **subdomain-per-app** (`app1.example.org`, `app2.example.org`, never subpaths), share one server early, and share signed `HttpOnly` sessions via optional `COOKIE_DOMAIN=.example.org`.
5. **First check the 4 "Beyond/Alongside ATProto" Triggers ([Appendix A](../../guide/12-appendix-choosing-beyond-atproto.md)):**
   - **Mandatory cryptographic E2EE?** → Pair or switch to **Matrix**, **Delta Chat/Chatmail**, **Portable Web Spaces (PWS)**, or E2EE CRDTs (**Jazz/Evolu**); never treat ATProto Spaces as E2EE.
   - **Sub-second multiplayer or long offline sessions?** → Pair ATProto with **Yjs** or **Automerge 3** (or **WebXDC** for zero-internet cohorts).
   - **Hard institutional server sovereignty & guaranteed GDPR/FERPA deletion?** → Evaluate closed-federation **ActivityPub (Fedify)**, **Matrix**, or strictly perimeter-isolated institutional ATProto PDSes with zero public broadcasting.
   - **Zero-PII / low-connectivity onboarding or untrusted interactive mini-apps?** → Evaluate **Delta Chat / Chatmail + WebXDC**.

Before writing implementation code on a new app, produce a short spec covering: Architecture Tier, Lexicons & Shared-Schema Interop, OAuth Scopes, Privacy Model, AI Strategy (if any), and Deployment/Backup Plan.

---

## 2. Mode 2 — Auditing an Existing ATProto App (Two-Phase Workflow)

When asked to review, audit, or improve an **existing** ATProto application:

### Phase 1: Read-Only Inspection (No Code Edits)
Inspect the codebase across these 8 concrete surfaces (skipping server surfaces if it is a Tier 1 Static SPA):
1. **OAuth & Identity:** `client-metadata.json`, auth routes, DB schema (keys on `did` vs `handle`?), `did:web` + `did:plc` resolution, `transition:generic` vs granular Permission Sets, session cookie flags, CSRF & `session_epoch`.
2. **Lexicons & Interop:** `lexicons/` JSON files, CI validation, breaking-change risk, shared community Lexicons (`site.standard.*`, `community.lexicon.*`, `at.margin.*`), `/.well-known/did.json`, and `/xrpc/*` coverage.
3. **Firehose & Sync:** Jetstream/`Tap` client, persistent `time_us` cursor, per-DID serialization, historical backfill jobs, `#identity` & `#account` event handling (flag deprecated `#tombstone`/`#migrate`!).
4. **Non-Public Data & Spaces:** Any private/draft/group feature — verify zero fallback to public collections, SQL-level FTS/search ACL filters, `Cache-Control: private, no-store`, and accurate "access control, not E2EE" messaging.
5. **Security & Moderation:** Client + SSR XSS sanitization, SVG upload blocking + magic-byte checks, SSRF IP blocklists (including redirects), IP+DID rate limits, mutual `app.bsky.graph.block`, `subscribeLabels` stream, bulk mod tools, and legal/governance pages.
6. **AI Safety & Workflows:** Check for leaked browser API keys, missing per-DID caps/abuse isolation on embedded AI, prompt-injection exposure in AI moderation triage, and opportunities to expose `SKILL.md` / `/llms.txt` / Review Inbox instead of costly central MCP hosting.
7. **UX, Local Dev & Accessibility:** Offline sync queue & `swapRecord` conflict handling, isolated `127.0.0.1` Dev PDS test suite, WCAG 2.2 AA contrast/keyboard/alt-text, and jargon-free onboarding.
8. **DevOps, Backups & Releases:** Atomic SQLite (`VACUUM INTO`/Litestream) or Postgres backup & restore scripts, `/health` & `/metrics`, webhook alerts, Break-Glass Read-Only Lockdown, non-root container + `SIGTERM` WAL checkpoint, and SemVer CI/release gates.

### Phase 2: Report First, Implement in Vertical Slices
Output a structured **Gap Analysis Report** grouping findings into:
- **Critical (Fix Before Public Launch):** Security vulnerabilities, private-data leaks, exposed API keys, broken auth/DID keying, or unbacked-up irreplaceable data.
- **Recommended (High-Leverage Hardening):** Granular OAuth Permission Sets, per-DID firehose queues, `#identity`/`#account` handling, Labeler streams, bulk moderation, `did.json`, atomic backups, WCAG 2.2 AA fixes.
- **Future / Optional Enhancements:** Shared community Lexicon dual-publishing, Microcosm caching, cross-subdomain SSO, AI agent skills, or Witness Proxy receipts.

Ask the user which findings to tackle first, then implement in small, verifiable vertical slices.

---

## 3. Non-Negotiable ATProto Guardrails

Enforce these 10 invariants unless the user explicitly overrides them with eyes open:

1. **Write to PDS; Read from AppView:** User records live on the user's PDS as source of truth; the AppView DB is a derived, rebuildable index (except local admin/session/private-fallback tables, which require off-site backups).
2. **Prompt for handles, store DIDs, resolve both `did:plc` and `did:web`:** Never key databases or permissions on mutable handles; verify handle↔DID bidirectionally.
3. **OAuth 2.1 only (never App Passwords in web apps):** Use PKCE + PAR + DPoP + CIMD (`client-metadata.json`) and **granular Permission Sets** instead of `transition:generic`. Use `127.0.0.1` (RFC 8252) for local dev.
4. **Lexicons are immutable public contracts (with UTF-8 byte bounds & stable keys):** Never add required fields, rename/remove fields, or narrow types inside an existing NSID. Validate `maxLength` in **UTF-8 bytes** (`TextEncoder`), never silently truncate, preserve stable `rkey`/TIDs across slug renames with durable AppView redirects, require explicit owner-authored bindings for cross-repo shorthand links, and evaluate dual-publishing to shared community Lexicons.
5. **Confirmed PDS-first writes & reliable bounded indexing:** Write to PDS first with `swapRecord` preconditions before projecting into AppView via one shared projection function. Persist **contiguous** `time_us` cursors with overlap, serialize writes **per DID** (`PerDidEventQueue`), support historical backfill, handle `#identity` + `#account` events (never deprecated `#tombstone`/`#migrate`), bound SQLite queries with covering indexes (`EXPLAIN QUERY PLAN`), and default bulk importers to manifest-driven `--target dry-run`.
6. **Pure PDS-Only Spaces, Spaces ≠ E2EE & Certified Gating:** Strongly prefer a **pure public/unlisted AppView** while keeping all private workspaces directly in Atproto Spaces (`personalspace`, `memberspace`, `managedspace` via `@atproto/lex-space`). Verify PDS Spaces capability server-side (never trust client booleans). Spaces provide *access control*, **not end-to-end encryption**—start with clear non-E2EE disclosure and reserve an optional `encrypted` Lexicon envelope rather than rolling risky custom browser E2EE prematurely. Keep native Space sync disabled by default until certified against a real non-simulator host, never silently fall back private writes to public collections, key IndexedDB drafts/CRDT states/queues by `ownerScope`, validate explicit `WriteIntent`, and exclude `Cookie`/`Authorization`/`Cache-Control: private` from Service Worker and CDN caches.
7. **Zero-host-cost AI agent support, MCP capability ceilings & ethical AI development:** Prefer portable Agent Skills (`SKILL.md`), local `stdio` MCP defaulting to `propose`/`read` mode (enforced as an immutable capability ceiling that tool args cannot escalate), and `/llms.txt` over costly central hosted MCP servers. Lock agent tokens to exact origin (`redirect: "manual"`), treat retrieved content strictly as untrusted data, route single & batch agent writes through idempotent `POST /proposals` + Review Inbox, keep human verification receipts human-only, maintain `AGENTS.md` + repo-local skills, and stamp structured AI commit trailers (`AI-Model`, `AI-Role`, `AI-Agent`).
8. **Never ship LLM API keys in browser code:** Embed AI via a **Thin App/Institutional AI Gateway** (+ optional Stateless Witness Proxy for signed process receipts), **OpenRouter OAuth PKCE BYOK** (short-lived credit-capped keys), or **local WebGPU/Ollama**. Treat experimental browser capability routers (e.g., Port Authority) as optional widget adapters only.
9. **Defense-in-depth security & low-burnout moderation:** Dual-layer XSS sanitization (client DOMPurify + SSR allowlist), block inline user SVGs + verify binary magic bytes, SSRF IP blocklists (including redirects), sliding-window rate limits + new-account trust tiers, respect `app.bsky.graph.block` mutual blocks, stream `com.atproto.label.subscribeLabels`, and ship atomic bulk moderation + 1-click panic locks. Defend AI moderation triage against prompt injection and **never auto-ban humans without review**.
10. **Local-first CRDTs, live-verified WCAG 2.2 AA & portable/PDS ops:** Use a swappable `LocalStorageAdapter` (IndexedDB/Dexie today, native SQLite in future Tauri/Capacitor apps—zero local servers needed) + lazy-loaded Yjs (~29 KB) compacted snapshots alongside canonical Markdown/JSON with external-edit reconciliation & CID-unchanged offline preservation. Test against an isolated `127.0.0.1` Dev PDS (with isolated Spaces simulator) + multi-actor offline acceptance tests, code-split lightweight readers, verify WCAG 2.2 AA in a real browser, keep atomic SQLite (`VACUUM INTO`/Litestream → R2) backups, `/health` monitoring, Break-Glass Lockdown, and 4-gate releases. If self-hosting a PDS (Reference PDS / Tranquil / Cocoon), isolate user handles on a companion domain (`user.example.social`), keep signups invite-only/SSO-verified for CSAM/DMCA/GDPR/FERPA safety, and back up PLC rotation keys + blobs.

---

## 4. Chapter Lookup Map (Load Only What You Need)

If working inside the full `atproto-app-guide` repository, read the exact chapter under `../../guide/` (otherwise consult [`references/quick-checklists.md`](references/quick-checklists.md) or `https://github.com/diglearning/atproto-app-guide`):

| Task Domain | Chapter File |
| :--- | :--- |
| Choosing static vs. BaaS vs. custom AppView vs. multi-app suite & estimating cost | `guide/01-architecture-tiers-and-costs.md` |
| DIDs, handles, OAuth 2.1 (Public/CAB/BFF), Permission Sets, `getServiceAuth`, SSO | `guide/02-identity-oauth-and-sessions.md` |
| Drafting/evolving Lexicons, DNS `_lexicon` authority, dual-publishing shared schemas | `guide/03-lexicons-and-interoperability.md` |
| Jetstream vs. `Tap`, cursors, per-DID queues, backfill, `#identity`/`#account`, `/xrpc/*` & `did.json` | `guide/04-appviews-firehose-and-xrpc.md` |
| Atproto Spaces (`personalspace`/`memberspace`/`managedspace`), Pure PDS-Only vs. AppView custody, E2EE trade-offs & non-leak walls | `guide/05-non-public-data-and-spaces.md` |
| AI-assisted ATProto dev (`AGENTS.md`/skills), external agents (Skills, local MCP, `llms.txt`, Review Inbox, provenance) | `guide/06-ai-part-1-supporting-and-moderating-agents.md` |
| Embedding AI inside an app (AI Gateway, Witness Proxy, OpenRouter OAuth PKCE, local models) | `guide/07-ai-part-2-integrating-ai-into-your-app.md` |
| XSS, SVG/media uploads, SSRF, rate limits, mutual blocks, Labelers, IFTAS, bulk & AI triage moderation | `guide/08-security-anti-abuse-and-moderation.md` |
| Offline PWAs & Tauri/Capacitor without local servers, Yjs/Automerge/Loro CRDT sync on PDS, local Dev PDS testing, WCAG 2.2 AA, onboarding | `guide/09-local-first-ux-and-accessibility.md` |
| Cloudflare/VPS/Docker hosting, backups, migrations, `/health`, lockdown, releases, and self-hosting a PDS (Tranquil/Cocoon/Reference, domains, liability) | `guide/10-hosting-devops-backups-and-releases.md` |
| Stateless multi-lens cross-model adversarial pre-launch audits, copy-pasteable prompts & exploit regression tests | `guide/11-adversarial-prelaunch-reviews.md` |
| Comparing ATProto vs. Solid, PWS, ActivityPub/Fedify, Nostr, Delta Chat/WebXDC, Matrix, Yjs/Automerge; FERPA/COPPA/GDPR; polyglot & AI trade-offs | `guide/12-appendix-choosing-beyond-atproto.md` |
