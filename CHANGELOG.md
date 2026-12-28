# Changelog

All notable changes to the **AT Protocol Web Application Guide** and its bundled AI Agent Skill are documented in this file.

This project uses [Semantic Versioning](https://semver.org/) for handbook editions:
- **MAJOR** (`X.0.0`): Structural reorganization or major AT Protocol specification shifts (e.g., breaking OAuth or Spaces changes).
- **MINOR** (`0.X.0`): New chapters, new architecture patterns, updated cost/ecosystem benchmarks, or expanded skill checklists.
- **PATCH** (`0.0.X`): Typo fixes, link updates, errata, and clarifications.

## [0.6.0] - 2026-12-28

### Added
- **Appendix A: Choosing Beyond (and Alongside) AT Protocol (`guide/12-appendix-choosing-beyond-atproto.md`):** Comprehensive comparative evaluation of ATProto (late-2026 baseline including Sync v1.1, Tap, Jetstream v2 `dict-zstd`, and Dec 1, 2026 Spaces Public Beta + its 4 structural boundaries) against seven open-source decentralized web stacks: **Solid Pods**, **Portable Web Spaces (PWS v0.5)**, **ActivityPub & Fedify**, **Nostr (+ NIP-17/29/54 + Blossom + Buzz)**, **Delta Chat / Chatmail + WebXDC**, **Matrix**, and **Local-First CRDTs (Yjs, Automerge 3, Jazz, Evolu) & Pure P2P (Holepunch/Pear, IPFS/OrbitDB)**.
- **Regulatory, Polyglot & AI Platform Trade-Offs (Appendix A):** Added an 8-stack architectural matrix, infrastructure scaling economics, a regulated-domain compliance matrix (FERPA, COPPA 2025 amendments, CIPA, GDPR Art. 17 + 3 erasure patterns, EU AI Act Annex III), three multi-backend/polyglot patterns (External Bridges, Dual-Native Adapters, Polyglot Suites), AI coding ergonomics & three-tier privacy-preserving AI deployment guidance, six blueprint architectures, a "Stick, Switch, or Combine" decision table, and a practical 4-trigger rule of thumb.
- **Book Compiler & Skill Sync:** Updated `scripts/build-book.mjs` to format Appendix TOC headings cleanly, bumped `scripts/validate.mjs` to validate 12 chapters (11 core chapters + Appendix A), and synced `skills/atproto-web-app-guide/SKILL.md`, `skills/atproto-adversarial-review/SKILL.md`, and `references/quick-checklists.md` with the 4-trigger "beyond/alongside ATProto" decision check.

## [0.5.0] - 2026-12-27

### Added
- **ATProto Spaces Public Beta, Pure PDS-Only Custody & E2EE Trade-Offs (Ch. 5):** Detailed `@atproto/lex-space` primitives (`SpaceClient`, `SpaceManager`, `SpaceReader`, `listWriters`, `"type": "space"` Lexicons, and `managedspace` delegated authorization), an AppView-hosted private storage vs. pure public/unlisted AppView comparison (including server-side DID→PDS capability checks), and an honest E2EE trade-off matrix (Germ, `atmessaging-proto`, key-loss/group-churn/browser-XSS realities, and reserving optional `encrypted` Lexicon envelopes).
- **Offline Web, Desktop & Mobile Local-First Sync + CRDTs on PDS (Ch. 9):** Clarified why offline PWAs, Tauri desktop apps, and Capacitor mobile apps need neither a local AppView nor a local PDS server (swappable `LocalStorageAdapter` + direct client-to-PDS sync + bulk PDS push), compared **Yjs** (~29 KB lazy-loaded) vs. **Automerge** vs. **Loro**, and documented compacted snapshots alongside canonical Markdown/JSON with external-edit reconciliation and CID-unchanged offline preservation.
- **Multi-PDS Onboarding & Institutional PDS Allowlists (Ch. 2):** Documented `prompt=create` multi-PDS signup cards alongside optional `ALLOWED_PDS_HOSTS` + OIDC/SSO bridges for schools and organizations.
- **Running & Offering a Self-Hosted ATProto PDS (Ch. 10):** Added a comprehensive section comparing Bluesky Reference PDS, **Tranquil PDS** (Rust, Passkeys, SSO/OIDC, delegation), and **Cocoon** (Go), realistic $4–$10/mo VPS + R2 + SMTP budgets, why separating user handle domains (`user.example.social`) from app domains (`app.example.org`) prevents cookie/reputation hazards, and an operator legal/safety checklist covering **DMCA Safe Harbor**, **CSAM/NCMEC** (why small PDSes must stay invite-only/verified), **GDPR**, and **FERPA/COPPA**.
- **Updated Bundled Agent Skill (`SKILL.md`):** Synced guardrails and chapter lookups for Pure PDS-Only Spaces, E2EE optional envelopes, CRDTs on PDS, and self-hosted PDS operator boundaries.

## [0.4.0] - 2026-12-27

### Added
- **Chapter 11: Adversarial Pre-Launch Reviews (`guide/11-adversarial-prelaunch-reviews.md`):** Complete playbook for running stateless, multi-lens, cross-model ("Goldfish") pre-launch audits across Lexicon freeze, AuthN/AuthZ/Privacy, XSS/SSRF/XRPC/MCP/OAuth, and Ops—complete with P0/P1/P2 proof standards, copy-pasteable prompts, and exploit regression test patterns.
- **Portable Adversarial Review Skill (`skills/atproto-adversarial-review/SKILL.md`):** Standalone installable Agent Skill for running read-only, proof-backed pre-launch red-team audits on any ATProto web application.
- **Pre-Freeze Lexicon & Validator Traps (Ch. 3):** Non-destructive `.passthrough()` Zod objects, discriminated `$type` unions with open fallback, never closing `knownValues` with `z.enum()`, fail-closed `visibility`, DAG-CBOR integer-only numbers, `maxGraphemes` + 3–4× `maxLength`, array caps, `com.atproto.repo.strongRef`, unverified contributor DID claims, and DNS TXT proof for `customDomain`.
- **Auth, Session & Token Hardening (Ch. 2):** Fail-closed `SESSION_SECRET` (>= 32 chars), persistent single-use Service Auth `jti` replay protection, bidirectional handle verification with `doc.id === did`, per-DID session epochs, splitting automation bearer tokens from admin tokens & hashed per-workspace scoped tokens, constant-time `timingSafeEqual`, CSRF Origin/Content-Type checks, and strict loopback host checks.
- **Private/Unlisted Non-Leak Hardening (Ch. 5):** Privacy depends on storage transport not NSID name (`assertPublicWriteAllowed()`), uniform `404` on unauthorized private lookups, SQL workspace-visibility joins on cross-workspace backlinks/edges/annotations, excluding `unlisted` from anonymous listings & `robots.txt`, structured client-side encryption envelopes `{ v, alg, kid, iv, ct }`, and public-only Service Worker caching.
- **HTML5 Parser Sanitization, Nonce CSP & Connect-Time SSRF Defense (Ch. 8):** Replacing regex SSR sanitizers with real HTML5 tokenizers (`sanitize-html`/DOMPurify), per-request nonce CSP without `'unsafe-inline'`, DOMPurify on Mermaid SVGs and rich-text bridges, unified `safeFetch()` (`net.BlockList`, IPv6 bracket & hex IPv4-mapped unwrapping, connect-time `undici` DNS lookup, `redirect: "manual"`, strict origin parser), and CIDv0/v1 sha2-256 verification on `/blobs/:did/:cid`.
- **Pre-DDL SQLite Upgrades & Immutable Migrations (Ch. 10):** Ordering idempotent `ALTER TABLE` statements before `CREATE INDEX` DDL (with legacy-DB boot tests) and enforcing immutable numbered SQL/D1 migrations via CI.

## [0.3.0] - 2026-12-27

### Added
- **Lexicons & Cross-Repo Identity (Ch. 3):** Explicit UTF-8 byte vs. UTF-16 `.length` `maxLength` validation rules (zero silent truncation), stable opaque `TID` record identity + durable AppView slug redirects across renames, and explicit owner-authored cross-repo bindings over hijackable global slug heuristics.
- **Confirmed PDS-First Publication, Bounded Retrieval & Reversible Migrations (Ch. 4):** Optimistic `swapRecord` preconditions + PDS-first publication ordering, single shared record-to-SQLite projection preserving confirmed CIDs, contiguous cursor tracking, indexed `EXPLAIN QUERY PLAN` bounded SQLite traversal + UTF-8 byte-capped responses, and manifest-driven dry-run migrations with BOM/leading-newline frontmatter hygiene and atomic checkpoints.
- **Storage Isolation & Certified Space Gating (Ch. 5):** Owner-scoped IndexedDB (`ownerScope`), explicit `WriteIntent` guards, public-only Service Worker/edge cache exclusions, and gating optional native Atproto Space sync behind real non-simulator multi-account isolation certification.
- **MCP Capability Ceilings & Data-Channel Isolation (Ch. 6):** Defaulting local MCP servers to `propose`/`read` mode with immutable capability ceilings, batch proposal receipts via `POST /proposals`, exact-origin credential scoping with `redirect: "manual"`, shared versioned skill safety contracts, and human-only review receipts.
- **Unified Auth, Bounded Structured Parsing & Portable Export Security (Ch. 8):** Server-derived authorization policies across REST/XRPC/MCP, DoS-safe bounded YAML/JSON block parsing (`maxAliasCount: 0`, prototype-key rejection), and allowlist export serialization with SHA-256 checksums and leakage audits.
- **Real-Browser WCAG 2.2 AA & Testing Pyramid (Ch. 9):** Concrete Shadow-DOM accessibility pitfalls (programmatic skip-link focus, excluding collapsed `<details>` descendants in modal focus traps, restoring focus on lazy-unmounted modal disconnect, WAI-ARIA `combobox` + `aria-activedescendant`, roving `tabindex` + `role="tabpanel"`, `:focus-within`/`a:focus-visible` rings, SSR skip links), lightweight reader code-splitting, and combining contract/query-plan tests with live browser accessibility audits.
- **Updated Bundled Agent Skill & Checklists (`SKILL.md`, `references/quick-checklists.md`):** Synced all new security, storage-isolation, MCP capability-ceiling, and live-browser WCAG 2.2 AA verification items for both greenfield and existing-app audit tracks.

## [0.2.2] - 2026-12-26

### Changed
- Dedicated the handbook, skill, and tooling to the **Public Domain** under **CC0 1.0 Universal (`CC0-1.0`)**.
- Added **Doug Holton** (`@edtechdev.bsky.social`) as editor across `package.json`, `README.md`, chapters, and the compiled HTML/PDF cover & colophon.
- Added explicit **AI generation disclosure footers** noting the AI model (`Gemini (Google DeepMind)`) and agent harness (`Google Antigravity`) across `README.md`, every chapter, and the compiled PDF/HTML editions.
- Added **AI commit attribution trailers** (`AI-Model`, `AI-Role`, `AI-Agent`) to repository guidelines (`AGENTS.md`, `CONTRIBUTING.md`, PR template) and expanded Chapter 6 and the bundled AI skill with ethical & transparent AI attribution best practices.

## [0.2.1] - 2026-12-26

### Added
- **Scope & Limitations** section added to `README.md`, the compiled HTML/PDF handbook intro, and `skills/atproto-web-app-guide/SKILL.md` clarifying what this guide does and does not cover (web apps vs. native mobile, free/open-source vs. commercial/payments, client/AppView vs. public PDS/Relay ops, scale ceiling, legal/regulatory caveats, and point-in-time spec freshness).

## [0.2.0] - 2026-12-26

### Added
- **Two Ways to Use This Guide** in `README.md`, the compiled HTML/PDF handbook, and `SKILL.md`:
  - **Track A (Building a New App):** Greenfield architecture, OAuth, Lexicon, and launch sequence.
  - **Track B (Auditing an Existing ATProto App):** Two-phase, read-only gap analysis workflow (Critical / Recommended / Future severity tiers) with copy-pasteable AI agent prompts and a standalone codebase audit rubric.
- **AI-Assisted ATProto Development guidance** woven into Chapter 6 (`AGENTS.md`/`CLAUDE.md`, repo-local `lexicon-change` and `verify-pr` skills, preventing deprecated ATProto hallucinations like `transition:generic` and `#tombstone`, and PR disclosure policy) alongside a 4-way AI capability map spanning development, moderation, external agents, and embedded AI.
- **AI-Assisted Moderation Triage guardrails** expanded in Chapter 8 (defending classifiers against prompt injection inside untrusted posts, structured JSON triage output, per-day cost caps, and mandatory human approval before bans/takedowns).
- **How to Use This Guide** intro page embedded directly into the compiled HTML and PDF editions.

## [0.1.0] - 2026-12-26

### Added
- Initial 10-chapter handbook covering the complete AT Protocol web application lifecycle (ATProto Ecosystem Snapshot: Late 2026):
  1. Architecture Tiers & Cost Trade-Offs (Static SPA + Microcosm, BaaS/HappyProto, Custom AppView, Multi-App Suites)
  2. Identity, OAuth 2.1, Sessions & Cross-Subdomain SSO
  3. Lexicon Design, Versioning & Cross-App Interoperability
  4. AppViews, Firehose Ingestion, Backfill & Standard XRPC Endpoints
  5. Non-Public Data, Atproto Spaces & Server-Hosted Private Boundaries
  6. AI Integration Part 1: Supporting & Moderating External AI Agents
  7. AI Integration Part 2: Embedding AI Inside Your ATProto App (Gateways, BYOK, Local Models)
  8. Security, Anti-Abuse, Low-Burnout Moderation & Governance
  9. Local-First UX, Offline Sync, Dev PDS Testing & Accessibility
  10. Hosting, DevOps, Observability, Backups & Release Engineering
- Progressive-disclosure AI Agent Skill at `skills/atproto-web-app-guide/SKILL.md` with compact quick-reference checklists.
- Zero-dependency validation script (`scripts/validate.mjs`) and HTML/PDF book compiler (`scripts/build-book.mjs`).
- GitHub Actions CI (`ci.yml`) and automated PDF/HTML release workflow (`release.yml`).
