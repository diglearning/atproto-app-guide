# Chapter 1: Architecture Tiers & Cost Trade-Offs

> **Version:** `0.3.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

The most common mistake when starting an AT Protocol (ATProto) web application is over-building on day one—spinning up a custom Relay, Postgres cluster, and firehose fleet when a static site or a \$5 single-node AppView would serve thousands of users cleanly.

Because ATProto separates **user storage** (the Personal Data Server, or **PDS**) from **application indexing and UI** (the **AppView** and frontend), you can start with almost zero server infrastructure and scale up only when concrete product requirements demand it.

---

## 1.1 The Core ATProto Data Flow

Every ATProto app—from a 50-line static page to a large multi-app suite—follows one foundational principle:

> [!IMPORTANT]
> **Write to the user's PDS; read from an AppView or cache.**
> The user's PDS is the source of truth for their records and blobs. Your AppView is a *derived, rebuildable index* optimized for queries, search, joins, moderation overlays, and fast web rendering.

```mermaid
flowchart LR
  U[User Browser / PWA] -- "1. OAuth Write (createRecord / putRecord)" --> PDS[User PDS]
  PDS -- "2. Signed Repo Events" --> Relay[ATProto Relay / Jetstream / Tap]
  Relay -- "3. Filtered Stream" --> AV[AppView or Shared Index]
  AV -- "4. Fast Queries / Search / SSR" --> U
```

If your server disappears tomorrow, users still own their records on their PDS and can point another client at them. That single property changes how you budget for hosting, backups, and trust.

---

## 1.2 The Four Architecture Tiers

Choose the **lowest tier** that meets your requirements. You can migrate upward cleanly as long as your Lexicon schemas stay stable.

### Tier 1: Static / Client-Only SPA (\$0/month)

A static frontend hosted on GitHub Pages, Cloudflare Pages, Netlify, or any static CDN—with **no backend server at all**.

- **How writes work:** The browser authenticates via ATProto OAuth 2.1 as a **Public Client** (`@atproto/oauth-client-browser`) and writes records directly to the user's PDS.
- **How reads work:**
  - Read single-user records directly from the user's PDS (`com.atproto.repo.listRecords` / `getRecord`).
  - For cross-user reads, fast edge caching, and backlinks without running your own AppView, pair your static app with community shared infrastructure such as **Microcosm** (`microcosm.blue`):
    - **Slingshot:** An eager edge cache for identity resolution and record fetches—eliminating slow per-PDS round-trips.
    - **Constellation:** A network-wide backlinks index letting a static SPA query *"which ATProto records link to this URI or DID?"* with a single HTTP call.
- **Great fit for:** Personal notebooks, bookmark managers, profile/portfolio viewers, lightweight RSS/reading tools, single-user or small-group editors, experimental utilities.
- **Limitations:**
  - No custom server-side full-text search across thousands of users.
  - Limited server-rendered SEO / OpenGraph / JSON-LD crawlers unless pre-rendered at build time.
  - Browser Public OAuth clients have shorter unrefreshed session lifetimes unless paired with a tiny **Client Assertion Backend** (see [Chapter 2](02-identity-oauth-and-sessions.md)).
  - No server-side secret storage (so you cannot hide paid third-party API keys).

### Tier 2: Lexicon-Driven AppView / BaaS (\$5–\$45/month)

Platforms such as **HappyView** (open-source, MIT) and managed **HappyProto** (`happyproto.at`) let you declare your Lexicon schemas, wire up XRPC handlers using sandboxed scripts (Wasm-isolated Lua or QuickJS-ng), and get firehose ingestion, backfill, labeler subscriptions, and OAuth plumbing out of the box.

- **Great fit for:** Pure-XRPC social feeds, structured community directories, rapid MVPs, and small apps where the frontend is a pure SPA consuming standard `/xrpc/*` endpoints.
- **Limitations & Sandboxing Trade-Offs:**
  - Script runtimes enforce strict per-request memory and CPU ceilings (e.g., ~64 MiB RAM and tight millisecond execution budgets in Wasm sandboxes).
  - Poor fit if your app needs **native SQLite FTS5 / custom search ranking**, **server-rendered HTML / JSON-LD SEO pages**, **heavy binary/media processing** (image magic-byte validation, `.zip` exports, PDF generation), **long-lived WebSocket/SSE streams**, or **custom MCP servers**.
  - Moving complex domain logic out of a BaaS later can require rewriting handlers anyway—so evaluate early whether your app will outgrow pure-XRPC handlers.

### Tier 3: Custom AppView + PWA (\$5–\$15/month)

A single lightweight backend (Node.js/TypeScript, Go, or Rust) paired with an embedded **SQLite** database (WAL mode + FTS5) or **Postgres/D1**, serving your frontend PWA, custom `/xrpc/*` endpoints, OAuth confidential client / BFF, and a Jetstream or `Tap` firehose consumer.

- **Great fit for:** Knowledge bases, wikis, educational platforms, search-heavy directories, moderation-sensitive community apps, and apps requiring rich SSR/SEO, file exports, or private-space fallbacks.
- **Why SQLite shines here:** For 95% of open-source ATProto apps (up to tens of thousands of users and millions of indexed records), a single SQLite file on a \$5–\$10 VPS with continuous WAL streaming to object storage (Litestream → Cloudflare R2) handles sub-millisecond reads, built-in FTS5 full-text search, and zero database server administration.
- **Limitations:** You own container updates, OS patches, backups, and monitoring (covered end-to-end in [Chapter 10](10-hosting-devops-backups-and-releases.md)).

### Tier 4: Connected Multi-App Suite (\$10–\$30/month)

If you plan to launch multiple connected tools for the same community (for example, a knowledge base at `wiki.example.org`, a course tool at `courses.example.org`, and a study companion at `tutor.example.org` linked from a portal at `example.org`):

- **Prefer subdomain-per-app (`app1.example.org`, `app2.example.org`) over subpaths (`example.org/app1`).** Subdomains give each app clean PWA scope, independent service workers, isolated Content Security Policy (CSP) headers, clean `did:web` identities, and the ability to split any app onto its own server later without breaking URLs.
- **Share one server and one sign-in early:** You do *not* need separate servers or separate logins for each app. Run a single reverse proxy (or single multi-module AppView process) hosting multiple subdomains, and share a signed `HttpOnly` session cookie across `*.example.org` via a configurable `COOKIE_DOMAIN` (see [Chapter 2](02-identity-oauth-and-sessions.md)).
- **Shared PDS option (later):** Users can log in with any existing ATProto PDS (`bsky.social`, self-hosted, or an institutional PDS). Only run your own PDS once you genuinely need managed onboarding or institutional accounts—running a PDS carries far higher data-custody and backup obligations than running an AppView.

---

## 1.3 Cost & Capability Comparison

| Capability | Tier 1: Static SPA | Tier 2: BaaS (HappyView/Proto) | Tier 3: Custom AppView | Tier 4: Multi-App Suite |
| :--- | :---: | :---: | :---: | :---: |
| **Base Monthly Cost** | \$0 | \$5–\$45+ | \$5–\$15 | \$10–\$30 |
| **Zero-Backend Simplicity** | Best | High | Medium | Medium |
| **Custom Full-Text Search (FTS5)** | Client-only | Limited | Full | Full |
| **SSR HTML + JSON-LD SEO** | Build-time only | No | Full | Full |
| **Cross-App Backlinks** | Via Constellation | Built-in | Built-in / Constellation | Built-in |
| **Long-Lived OAuth Sessions** | Needs TMB/CAB | Built-in | Built-in (BFF) | Shared SSO (`*.domain`) |
| **Private Spaces Fallback** | PDS Spaces only | PDS Spaces only | PDS Spaces + optional host | Shared across suite |
| **Custom Moderation & Bulk Tools** | Client filters only | Labelers | Full admin + labelers | Shared moderation DB |
| **Vendor Lock-In Risk** | None | Low–Medium | None | None |

---

## 1.4 Decision Checklist

Before writing code, answer these five questions:

1. **Do I need cross-user full-text search or SSR SEO?** If *no*, seriously test Tier 1 (Static SPA + Microcosm `Slingshot`/`Constellation`) first.
2. **Are all my server reads expressible as simple filtered record queries?** If *yes*, Tier 2 (HappyView/HappyProto) can cut weeks off initial launch.
3. **Do I need FTS5 search, binary upload validation, exports, AI gateways, or rich moderation tools?** Go directly to Tier 3 (Custom AppView with SQLite/Postgres).
4. **Will I launch multiple companion apps under one brand or institution?** Reserve the root domain for a landing hub and design Tier 4 subdomain-per-app routing from the start.
5. **Can a self-hoster run my app cleanly?** Keep infrastructure portable (standard Docker + env config) so others aren't locked to one cloud provider.
6. **Auditing an existing app?** Re-check whether you are paying for infrastructure you no longer need (for example, replacing a slow custom identity/backlink cache with Microcosm `Slingshot`/`Constellation`, or consolidating multiple low-traffic companion apps onto a single multi-subdomain server).

---

**Next:** [Chapter 2: Identity, OAuth 2.1, Sessions & Cross-Subdomain SSO](02-identity-oauth-and-sessions.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
