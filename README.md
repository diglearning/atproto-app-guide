# AT Protocol Web Application Guide

> **Guide Version:** `0.6.0` · **Last Updated:** `2026-12-28` · **ATProto Ecosystem Snapshot:** `Late 2026` · **Editor:** [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · **License:** [CC0 1.0 Public Domain](LICENSE)

A practical, vendor-neutral engineering handbook—and installable AI Agent Skill—for designing, building, auditing, securing, and operating open-source **AT Protocol (ATProto)** web applications.

Whether you are starting from a blank folder (from a \$0 static SPA to a multi-app suite) or auditing an existing ATProto application for security, interoperability, AI workflows, and operational resilience, this guide provides concrete trade-offs and actionable checklists for both humans and AI coding agents.

## Read or Download the Guide

| Format | Direct Link | Best For |
| :--- | :--- | :--- |
| **PDF (`v0.6.0`)** | [**Download Complete PDF** (`atproto-web-app-guide-v0.6.0.pdf`)](https://github.com/diglearning/atproto-app-guide/releases/download/v0.6.0/atproto-web-app-guide-v0.6.0.pdf) | Printing, offline reading, tablets, and sharing |
| **Single-File HTML (`v0.6.0`)** | [**Download Standalone HTML** (`atproto-web-app-guide-v0.6.0.html`)](https://github.com/diglearning/atproto-app-guide/releases/download/v0.6.0/atproto-web-app-guide-v0.6.0.html) | Offline browser reading with instant `Ctrl+F` search across all 11 chapters + Appendix A |
| **Markdown (GitHub)** | [**Browse All Chapters (`guide/`)**](guide/) · [**Start at Chapter 1**](guide/01-architecture-tiers-and-costs.md) · [Table of Contents](#table-of-contents) | Reading directly on GitHub, deep-linking sections, or feeding into AI agents |
| **GitHub Releases** | [**Latest Release (`v0.6.0`)**](https://github.com/diglearning/atproto-app-guide/releases/latest) | Release notes, SHA-256 digests, and archive downloads |

---

## Two Ways to Use This Guide

### Track A: Building a Brand-New ATProto App
Follow the chapters in order to avoid over-engineering while baking in hard-to-retrofit defaults early:
1. **Pick the simplest tier** ([Chapter 1](guide/01-architecture-tiers-and-costs.md)) — decide whether a \$0 Static SPA + Microcosm suffices before standing up a backend.
2. **Lock down identity & Lexicons first** ([Chapter 2](guide/02-identity-oauth-and-sessions.md), [Chapter 3](guide/03-lexicons-and-interoperability.md)) — DID-keyed storage, OAuth 2.1 with granular Permission Sets, and backward-compatible Lexicons (dual-publishing to shared community schemas where appropriate).
3. **Design ingestion & privacy walls** ([Chapter 4](guide/04-appviews-firehose-and-xrpc.md), [Chapter 5](guide/05-non-public-data-and-spaces.md)) — resumable Jetstream/`Tap` cursors, per-DID queues, `/xrpc/*` + `did.json`, and strict non-leak boundaries if handling private data.
4. **Plan your AI, safety & UX strategy** ([Chapters 6–9](guide/06-ai-part-1-supporting-and-moderating-agents.md)) — zero-cost Agent Skills/local MCP, safe embedded AI gateways/BYOK, dual-layer XSS/SSRF/moderation defaults, offline PWA sync, local Dev PDS testing, and WCAG 2.2 AA accessibility.
5. **Ship sustainably** ([Chapter 10](guide/10-hosting-devops-backups-and-releases.md)) — portable hosting, tested off-site backups, `/health` alerts, break-glass lockdown, and 4-gate SemVer releases.

### Track B: Auditing an Existing ATProto App
Already have a working ATProto app? Use this guide—on your own or paired with an AI coding agent—as a **gap-analysis checklist** before opening up to more users:
1. **Identity & Auth Audit ([Ch. 2](guide/02-identity-oauth-and-sessions.md)):** Check whether any table keys on mutable handles, whether `did:web` resolves alongside `did:plc`, and whether you can migrate off `transition:generic` to granular Permission Sets.
2. **Lexicon & Interop Audit ([Ch. 3](guide/03-lexicons-and-interoperability.md), [Ch. 4](guide/04-appviews-firehose-and-xrpc.md)):** Check CI Lexicon validation, shared community Lexicon opportunities, `/xrpc/*` + `/.well-known/did.json` readiness, per-DID firehose ordering, and `#identity`/`#account` handling.
3. **Privacy, Security & Moderation Audit ([Ch. 5](guide/05-non-public-data-and-spaces.md), [Ch. 8](guide/08-security-anti-abuse-and-moderation.md)):** Audit SSR/client XSS sanitization, SVG/binary upload checks, SSRF IP guards, private-data leak walls, mutual `app.bsky.graph.block` enforcement, Labeler streams, and low-burnout bulk moderation controls.
4. **AI & Operations Audit ([Ch. 6](guide/06-ai-part-1-supporting-and-moderating-agents.md), [Ch. 7](guide/07-ai-part-2-integrating-ai-into-your-app.md), [Ch. 9](guide/09-local-first-ux-and-accessibility.md), [Ch. 10](guide/10-hosting-devops-backups-and-releases.md)):** Review agent friendliness (`SKILL.md`, `/llms.txt`), embedded AI key/cap safety, WCAG 2.2 AA compliance, tested restore scripts, and emergency read-only lockdown.

---

## Scope & Limitations

To keep this handbook practical and focused, several adjacent topics are **intentionally out of scope**:

- **Web-First Applications (Not Native iOS/Android UI Development):** This guide targets browser-based SPAs, installable PWAs, and web AppViews—plus cross-platform local-first storage and direct-PDS sync patterns reusable inside desktop (Tauri) or mobile (Capacitor) wrappers (Chapter 9). It does **not** cover native Swift/Kotlin/React Native UI development, App Store / Play Store policies, OS-level hardware keychains, or native push notification gateways.
- **Free & Open-Source Focus (Not Commercial Monetization or Payments):** Recommendations assume free, open-source, community-run, or educational apps. It does **not** cover payment processing, subscriptions, sales tax/VAT compliance, paywalled access enforcement, enterprise SAML/SCIM, or proprietary licensing models.
- **Clients, AppViews & Small Self-Hosted PDS Overview (Not Full-Network Relays or High-Scale Public PDS Ops):** While the guide covers running a local Dev PDS for testing, consuming Relay/Jetstream/`Tap` and Labeler streams, and evaluating the architecture, domain isolation, costs, and legal liability of running a small school/community PDS (Chapter 10), it is **not** a full SRE runbook for operating a massive open-signup multi-tenant public PDS, a full-network Relay, or a dedicated Ozone Labeler cluster.
- **Personal to Mid-Size Scale:** Default recipes (SQLite WAL + FTS5 + Litestream, single-node VPS, or Cloudflare Workers/D1, plus collection-filtered Jetstream) are tuned for personal, classroom, and community apps up to tens of thousands of users. Hyper-scale social networks indexing the entire network firehose require distributed storage, message queues, and dedicated SRE architecture beyond this handbook.
- **Engineering Starting Point—Not Legal or Compliance Counsel:** Security, privacy, moderation, and governance templates are practical developer baselines, not formal legal advice. Applications subject to **COPPA/FERPA** (minors or student records), **GDPR**, **DMCA safe-harbor registration**, or regional online-safety regulations should consult qualified legal counsel before public launch.
- **Point-in-Time Protocol Snapshot:** AT Protocol evolves rapidly—especially **Atproto Spaces** (`Public Beta`), OAuth Permission Sets, emerging community Lexicons, and third-party cloud/AI pricing. Always verify beta APIs and current provider pricing against upstream documentation.

---

## Quick Architecture Decision Matrix

Start here to choose the simplest tier that satisfies your requirements:

| Tier | Best For | Infrastructure Needed | Typical Monthly Cost (Small–Medium Scale) | Key Trade-Off |
| :--- | :--- | :--- | :--- | :--- |
| **1. Static / Client-Only SPA** | Read/write personal tools, bookmark managers, lightweight viewers, dashboards | Static host (GitHub Pages / Cloudflare Pages) + optional Microcosm (`Slingshot` / `Constellation`) | **\$0** | No custom server-side full-text search, no SSR SEO, shorter browser OAuth sessions unless paired with a tiny Client Assertion Backend |
| **2. Lexicon-Driven BaaS** | Pure-XRPC social feeds, prototypes, apps without heavy server rendering | Managed or self-hosted Lexicon AppView (e.g., HappyView / HappyProto) | **\$5–\$45/mo** | Fast time-to-first-app, but sandboxed runtime limits (memory/CPU, no native FTS5, SSR HTML, or custom media pipelines) |
| **3. Custom AppView + PWA** | Knowledge bases, wikis, search-heavy apps, rich SEO/JSON-LD, custom moderation, binary media | 1 small VPS or container + SQLite/Postgres + Cloudflare Free / R2 (or Cloudflare Workers + D1 + R2) | **\$5–\$15/mo** | You own upgrades, backups, and firehose ops—full control and zero platform lock-in |
| **4. Multi-App Suite** | Connected ecosystem of tools (e.g., `wiki.example.org`, `courses.example.org`) sharing identity | Subdomain-per-app sharing one AppView process/DB (or modular services) + `COOKIE_DOMAIN` SSO | **\$10–\$30/mo** | Cleanest UX (one sign-in across apps) and lowest ops overhead if modules stay cleanly isolated |

---

## Table of Contents

| # | Chapter | Core Topics |
| :---: | :--- | :--- |
| **01** | [Architecture Tiers & Cost Trade-Offs](guide/01-architecture-tiers-and-costs.md) | Static SPAs + Microcosm (`Slingshot`/`Constellation`), BaaS (HappyView/HappyProto), Custom AppViews, Multi-App Suites, cost models |
| **02** | [Identity, OAuth 2.1, Sessions & SSO](guide/02-identity-oauth-and-sessions.md) | Handles vs. `did:plc`/`did:web`, OAuth 2.1 (PKCE, PAR, DPoP), Public vs. Confidential Clients, Permission Sets, `getServiceAuth`, cross-subdomain SSO |
| **03** | [Lexicon Design & Interoperability](guide/03-lexicons-and-interoperability.md) | NSID naming, backward-compatibility rules, DNS `_lexicon` authority publishing, dual-publishing to shared community Lexicons, portable exports |
| **04** | [AppViews, Firehose, Backfill & XRPC](guide/04-appviews-firehose-and-xrpc.md) | Write-to-PDS / Read-from-AppView, Jetstream vs. Bluesky `Tap`, cursors, per-DID ordering, backfill, `#identity`/`#account` events, `/xrpc/*` & `did.json` |
| **05** | [Non-Public Data, Spaces & E2EE](guide/05-non-public-data-and-spaces.md) | Atproto Spaces (`@atproto/lex-space`, `personalspace`, `memberspace`, `managedspace`), Pure PDS-Only vs. AppView private custody, E2EE pros/cons/costs & optional envelopes, non-leak walls |
| **06** | [AI Part 1: Development & External Agents](guide/06-ai-part-1-supporting-and-moderating-agents.md) | AI-assisted ATProto development (SDD, `AGENTS.md`, skills), zero-cost Agent Skills + local stdio MCP vs. hosted MCP, `llms.txt`, Review Inbox, provenance |
| **07** | [AI Part 2: Integrating AI Into Your App](guide/07-ai-part-2-integrating-ai-into-your-app.md) | Thin AI Gateway + optional Witness Proxy, OpenRouter OAuth PKCE BYOK, consumer OAuth caveats, local WebGPU/Ollama, experimental browser routers |
| **08** | [Security, Anti-Abuse & Moderation](guide/08-security-anti-abuse-and-moderation.md) | Dual-layer XSS sanitization, SVG/binary upload safety, SSRF, rate limits & trust tiers, mutual blocks, Labeler streams, IFTAS denylists, bulk & AI-assisted triage |
| **09** | [Local-First UX, CRDTs & Accessibility](guide/09-local-first-ux-and-accessibility.md) | Offline PWAs & Tauri/Capacitor without local servers, Yjs vs. Automerge vs. Loro CRDT sync on PDS, isolated local Dev PDS (`127.0.0.1` + Spaces simulator), WCAG 2.2 AA, jargon-free onboarding |
| **10** | [Hosting, Self-Hosted PDS & Releases](guide/10-hosting-devops-backups-and-releases.md) | Portable hosting & 2026 Cloudflare/VPS pricing, atomic backups & immutable migrations, `/health`, lockdown, 4-gate releases, and running a self-hosted PDS (Reference/Tranquil/Cocoon, domain isolation, DMCA/CSAM/GDPR/FERPA liability) |
| **11** | [Adversarial Pre-Launch Reviews](guide/11-adversarial-prelaunch-reviews.md) | Stateless multi-lens cross-model ("Goldfish") audits across Lexicon freeze, AuthN/AuthZ, XSS/SSRF/OAuth & ops, P0/P1/P2 proof standards, copy-pasteable prompts & exploit regression tests |
| **App. A** | [Choosing Beyond (and Alongside) AT Protocol](guide/12-appendix-choosing-beyond-atproto.md) | Comparing ATProto against Solid Pods, Portable Web Spaces (PWS), ActivityPub/Fedify, Nostr, Delta Chat/Chatmail + WebXDC, Matrix, and Local-First CRDTs (Yjs/Automerge 3) across cost, FERPA/COPPA/GDPR, polyglot architectures, AI ergonomics & 4-trigger decision guide |

---

## Using This Guide with AI Coding Agents

This repository ships two installable, progressive-disclosure **Agent Skills**:
- [`skills/atproto-web-app-guide/SKILL.md`](skills/atproto-web-app-guide/SKILL.md) (with [`references/quick-checklists.md`](skills/atproto-web-app-guide/references/quick-checklists.md)) — greenfield architecture design (Track A) and general existing-app gap analysis (Track B).
- [`skills/atproto-adversarial-review/SKILL.md`](skills/atproto-adversarial-review/SKILL.md) — deep, read-only, stateless multi-lens pre-launch red-team audits covering Lexicon v1 freeze traps, AuthN/AuthZ, private/unlisted leaks, HTML5 XSS/CSP, connect-time SSRF/CID blobs, and migration safety.

Rather than flooding an agent's context window with all 11 chapters and Appendix A at once, each skill provides compact decision trees, non-negotiable ATProto guardrails, and pointers to load only the chapter(s) relevant to the current task.

### Install the Skill

```bash
npx skills add diglearning/atproto-app-guide
```

Or copy `skills/atproto-web-app-guide/` into your repository's `.agents/skills/` directory.

### Starter Prompts for Your AI Agent

- **Planning a brand-new app (Track A):**
  > *"Use the `atproto-web-app-guide` skill to help me design a new ATProto web app for `<your idea>`. Start by interviewing me on scale, privacy, search, and budget to pick the simplest architecture tier, draft our initial Lexicons and OAuth scopes, and output a spec before writing any code."*
- **Auditing an existing ATProto app (Track B):**
  > *"Use the `atproto-web-app-guide` skill in Existing-App Audit mode. Inspect this repository without editing any files yet and produce a prioritized gap analysis (Critical, Recommended, Future) covering OAuth/DIDs, Lexicon compatibility, firehose reliability, privacy boundaries, XSS/SSRF/moderation, AI safety, accessibility, and DevOps/backups."*
- **Reviewing a specific change:**
  > *"Review this Lexicon PR against `atproto-web-app-guide` backward-compatibility rules and check whether we should dual-publish to any shared community Lexicons."*

---

## PDF & Offline Editions

- **Latest Release ([`v0.6.0`](https://github.com/diglearning/atproto-app-guide/releases/latest)):** Every tagged release automatically compiles and attaches:
  - [**`atproto-web-app-guide-v0.6.0.pdf`**](https://github.com/diglearning/atproto-app-guide/releases/download/v0.6.0/atproto-web-app-guide-v0.6.0.pdf) — print-formatted complete handbook with cover metadata, table of contents, how-to-use intro, and page numbers.
  - [**`atproto-web-app-guide-v0.6.0.html`**](https://github.com/diglearning/atproto-app-guide/releases/download/v0.6.0/atproto-web-app-guide-v0.6.0.html) — single-file offline-readable HTML edition.
  - [**Markdown source (`guide/`)**](guide/) — individual chapters for direct browsing or AI agent consumption.
- **Build Locally (Node.js 20+, zero npm install required):**
  ```bash
  # Validate internal links, metadata dates/versions, and SKILL.md frontmatter
  npm run validate

  # Generate standalone print-styled HTML in dist/
  npm run build:html

  # Generate both HTML and PDF in dist/ (auto-detects local Chrome, Chromium, or Edge)
  npm run build:pdf
  ```

---

## Versioning & Freshness Policy

AT Protocol evolves quickly—especially around OAuth Permission Sets, Atproto Spaces, firehose tooling, and cloud pricing. To keep readers and AI agents from relying on stale advice:

1. **Every release is SemVer-tagged** (`package.json`, `CHANGELOG.md`, `README.md`, `SKILL.md`, and chapter headers).
2. **Every chapter declares a `Last Updated` date and `ATProto Ecosystem Snapshot`** so you immediately know when specifications and pricing were last verified.
3. **Experimental or fast-moving specs** (such as Atproto Spaces beta surfaces or experimental browser capability routers) are explicitly labeled with maturity badges (`Stable`, `Public Beta`, `Experimental`).

---

## Contributing & Public Domain Dedication

Contributions, spec updates, errata, and real-world lessons learned are welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md) for guidelines (including our AI-assisted contribution and commit-trailer attribution policy).

Dedicated to the Public Domain under [CC0 1.0 Universal (`CC0-1.0`)](LICENSE). You can copy, modify, redistribute, and build upon this guide and skill freely for any purpose without restriction.

---

> **Editor & AI Disclosure:** Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`). This guide was generated with AI assistance using **Gemini (Google DeepMind)** via the **Google Antigravity** agent harness. See Chapter 6 and [`CONTRIBUTING.md`](CONTRIBUTING.md) for our transparent AI attribution practices.
