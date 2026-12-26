# AT Protocol Web Application Guide

> **Guide Version:** `0.1.0` · **Last Updated:** `2026-12-26` · **ATProto Ecosystem Snapshot:** `Late 2026` · **License:** MIT

A practical, vendor-neutral engineering handbook—and installable AI Agent Skill—for designing, building, securing, and operating open-source **AT Protocol (ATProto)** web applications.

Whether you are shipping a zero-backend static site on GitHub Pages, prototyping on a Lexicon-driven AppView, or running a full-featured multi-app suite with custom indexing, private spaces, and AI workflows, this guide walks through the concrete architecture decisions, security boundaries, and real-world cost trade-offs.

---

## Who This Guide Is For

- **Web developers new to ATProto** who want a clear mental model of DIDs, PDSes, Lexicons, OAuth 2.1, and AppViews without piecing together dozens of scattered RFCs and blog posts.
- **Open-source maintainers & self-hosters** who want low-cost, low-burnout defaults for hosting, backups, anti-abuse, moderation, and releases.
- **Teams building AI-native or AI-assisted ATProto apps** who need sustainable patterns for both *supporting external AI agents* and *embedding AI features safely* inside their app.
- **AI coding agents** assisting developers with ATProto architecture, Lexicon design, security reviews, and deployment planning (via the bundled [AI Agent Skill](skills/atproto-web-app-guide/SKILL.md)).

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
| **05** | [Non-Public Data & Atproto Spaces](guide/05-non-public-data-and-spaces.md) | Official Atproto Spaces (`personalspace`, `memberspace`, `managedspace`), Access Control vs. E2EE, server-hosted private fallbacks & non-leak walls |
| **06** | [AI Part 1: Supporting & Moderating Agents](guide/06-ai-part-1-supporting-and-moderating-agents.md) | Zero-host-cost Agent Skills + local stdio MCP vs. hosted MCP costs, `llms.txt`, Review Inbox proposals, deterministic risk gates, authorship provenance |
| **07** | [AI Part 2: Integrating AI Into Your App](guide/07-ai-part-2-integrating-ai-into-your-app.md) | Thin AI Gateway + optional Witness Proxy, OpenRouter OAuth PKCE BYOK, consumer OAuth caveats, local WebGPU/Ollama, experimental browser routers |
| **08** | [Security, Anti-Abuse & Moderation](guide/08-security-anti-abuse-and-moderation.md) | Dual-layer XSS sanitization, SVG/binary upload safety, SSRF, rate limits & trust tiers, mutual blocks, Labeler streams, IFTAS denylists, bulk & AI-assisted triage |
| **09** | [Local-First UX, Testing & Accessibility](guide/09-local-first-ux-and-accessibility.md) | Offline IndexedDB sync queues, isolated local Dev PDS (`127.0.0.1` RFC 8252), WCAG 2.2 AA standards, jargon-free onboarding |
| **10** | [Hosting, DevOps, Backups & Releases](guide/10-hosting-devops-backups-and-releases.md) | Portable hosting options & 2026 Cloudflare pricing, atomic SQLite/Litestream backups, `/health` & `/metrics`, alerts, break-glass lockdown, 4-gate releases |

---

## Using This Guide with AI Coding Agents

This repository ships an installable, progressive-disclosure **Agent Skill** at [`skills/atproto-web-app-guide/SKILL.md`](skills/atproto-web-app-guide/SKILL.md).

Rather than dumping all 10 chapters into an agent's context window at once, the skill provides a compact decision tree, non-negotiable ATProto guardrails, and exact pointers to load only the chapter(s) relevant to the task at hand.

### Install the Skill

Once this repository is public (or using a git URL with access), install it into compatible agent harnesses with:

```bash
npx skills add diglearning/atproto-app-guide
```

Or copy `skills/atproto-web-app-guide/` into your project's `.agents/skills/` directory (and keep `guide/` accessible or link to it in your project's `AGENTS.md`).

---

## PDF & Offline Editions

- **GitHub Releases:** Every tagged release (`vX.Y.Z`) automatically compiles and attaches:
  - `atproto-web-app-guide-vX.Y.Z.pdf` — print-formatted complete handbook with cover metadata, table of contents, and page numbers.
  - `atproto-web-app-guide-vX.Y.Z.html` — single-file offline-readable HTML edition.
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

## Contributing & License

Contributions, spec updates, errata, and real-world lessons learned are welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md) for guidelines (including our AI-assisted contribution disclosure policy).

Licensed under the [MIT License](LICENSE).
