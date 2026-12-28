---
name: atproto-adversarial-review
description: Run a structured, read-only, stateless multi-lens adversarial pre-launch audit on any AT Protocol web application covering Lexicon v1 freeze rules, AuthN/AuthZ, private/Space isolation, XSS/CSP, SSRF/blob proxies, XRPC/MCP, browser OAuth, and DB migration safety.
version: "0.5.0"
updated: "2026-12-27"
spec_snapshot: "Late 2026"
---

# AT Protocol Adversarial Pre-Launch Review Skill

Use this skill when a user asks for a **deep pre-launch security audit**, **Lexicon freeze review**, or **adversarial red-team review** of an AT Protocol (ATProto) web application.

## Non-Negotiable Audit Rules

1. **Read-Only First (Zero Code Edits):** Do NOT modify any source files during the audit pass. Output a verified report first so the maintainer can resolve design trade-offs before remediation begins.
2. **Stateless Multi-Lens Isolation:** Split the codebase into bounded slices (Lexicons/DB, AuthN/AuthZ/Privacy, XSS/SSRF/OAuth, Ops/Perf). If your harness supports subagents, spawn fresh, zero-context reviewers per slice so confirmation bias cannot bleed across lenses.
3. **Verify Every P0 Before Reporting:** Never report a speculative or unverified P0. Confirm exact `file:line` citations directly in source code, and whenever practical, reproduce sanitizer, validator, or SQL upgrade bugs with a concrete payload or minimal read-only script.
4. **No Generic Filler:** Every finding must name exact files, explain the concrete exploit or failure path, and give the smallest safe fix.

---

## Audit Pass 1 — Lexicon Freeze, Validators & Storage Migrations

Inspect `lexicons/**/*.json`, runtime validators (Zod/TypeScript), SQL DDL, migration files, and schema docs:

- [ ] **Fail-Closed Visibility:** Public container validators MUST NOT `.default("public")` on `visibility`; DB columns default to private; private-space schemas force private visibility; public firehose ingestors reject records claiming private visibility.
- [ ] **Non-Destructive Round-Trips:** Every Zod object schema uses `.passthrough()` (never silently stripping unknown fields); union schemas discriminate on `$type` with an open fallback for future union variants.
- [ ] **Open `knownValues`:** No Lexicon `knownValues` field is validated with a closed `z.enum(...)`. App boundary maps unknown display values to defaults and unknown security/access values **fail-closed**.
- [ ] **UTF-8 Bytes, Graphemes & DAG-CBOR:** String limits count UTF-8 bytes (`TextEncoder`), display strings declare `maxGraphemes` + 3–4× `maxLength`, numbers enforce integers (`z.number().int()` — no floats), arrays declare `maxLength` caps, and formats (`at-uri`, `cid`, `did`, `datetime`, `uri`, `language`) are validated.
- [ ] **Identity & Interop Claims:** Canonical `com.atproto.repo.strongRef` reused; `rkey` policy prevents cross-workspace slug collisions; third-party contributor/reviewer DIDs rendered as unverified claims unless endorsed; `customDomain` requires DNS TXT proof (`UNIQUE` verified column) before routing.
- [ ] **Migrations & Legacy Boot:** Existing numbered D1/SQL migrations are immutable (never edited in place; CI enforces); SQLite startup runs idempotent `ALTER TABLE` upgrades **before** executing `CREATE INDEX` DDL so legacy databases never crash on boot.

---

## Audit Pass 2 — AuthN/AuthZ, Sessions, Tokens & Privacy Walls

Inspect auth/session/DID modules, HTTP routers, admin/moderation endpoints, and Service Workers:

- [ ] **Cryptographic Identity & Sessions:** Service Auth JWTs verify `doc.id === iss`, exact `aud` & `lxm`, `exp`, and persistent single-use `jti` replay protection; handle→DID→`alsoKnownAs` verified bidirectionally before binding roles or handles; `SESSION_SECRET` throws on startup outside `local` if `< 32` chars; `ENV=local` refuses non-loopback `BASE_URL`.
- [ ] **Token Separation & Revocation:** Automation/agent bearer tokens cannot access admin endpoints or spoof DIDs; all secrets compared with `crypto.timingSafeEqual`; per-DID session epoch bumped immediately on logout and account suspension; CSRF Origin/Sec-Fetch-Site/Content-Type enforced on cookie mutations.
- [ ] **Complete Route AuthZ Matrix:** Audit every `POST`, `PUT`, `PATCH`, and `DELETE` route (including settings, branding, taxonomy, imports, deletions, revisions, clones, edges, annotations, invites, members) to confirm server-derived caller identity and role checks.
- [ ] **Private & Unlisted Isolation:** Unauthorized private lookups return uniform `404` (never `403`); both `private` and `unlisted` workspaces excluded from anonymous listings, `robots.txt`, sitemaps, feeds, and `llms.txt`; authenticated responses send `Cache-Control: private, no-store`; Service Worker caches only `Cache-Control: public` API responses and never caches `text/html` under `/assets/*`.

---

## Audit Pass 2b — XSS/CSP, SSRF/Blobs, XRPC/MCP & Browser OAuth

Inspect HTML sanitizers, rich-text bridges, SVG renderers, every outbound HTTP caller, blob proxies, SQL backlink queries, XRPC/MCP servers, and browser OAuth/offline sync:

- [ ] **Real HTML5 Parser Sanitization & Nonce CSP:** Zero regex HTML sanitizers (test `<img src=x alt="<" onerror=alert(1)>`, `<details/open/ontoggle=alert(1)>`, `<<x>img src=x onerror=alert(1)>`, `<a href="/\evil.example">`). SSR uses a real HTML5 parser (`sanitize-html`/DOMPurify); Mermaid/SVG outputs pass DOMPurify; rich-text bridges sanitize HTML with per-call random block placeholders and dynamic code fences; FTS snippets escape HTML before `<mark>`; CSP uses per-request script nonces without `'unsafe-inline'`.
- [ ] **Unified Connect-Time `safeFetch()`:** Every outbound HTTP call (`did:web`, URL importers, RSS/Atom feeds, remote federation, webhooks) blocks IPv4/IPv6 private/loopback/link-local/CGNAT/NAT64/hex IPv4-mapped (`::ffff:a9fe:a9fe`), validates DNS at connect time (`undici` `connect.lookup`), uses `redirect: "manual"` with per-hop re-validation, caps streamed bytes, rejects `#`/`?` smuggling in origin strings, and avoids echoing raw response bodies in JSON parse errors.
- [ ] **CID-Verified Blob Proxy:** `/blobs/:did/:cid` rejects untrusted `?pds=` query overrides, resolves PDS solely from `:did`'s verified DID document, verifies SHA-256 multihash against `:cid`, and keys disk cache by `hash(did)/cid`.
- [ ] **Cross-Workspace Edge & Offline Sync Leakage:** SQL queries for outgoing/incoming links, backlinks, and annotations join the owning workspace table and drop private targets for unauthorized viewers. Offline sync queues default to private unless `isPrivate === false` explicitly; private workspaces suppress all public dual-publishing (`site.standard.*`, `community.lexicon.*`) and route public repo writes through `assertPublicWriteAllowed()`.
- [ ] **Browser OAuth Hygiene:** Loopback checks use strict hostname equality (`127.0.0.1`, `localhost`, `[::1]`, never `.includes("localhost")`); sign-out calls server logout and clears SW caches; OAuth query params stripped in `finally`.

---

## Output Format

Deliver one consolidated report structured as:
1. **Method & Scope:** Exact files inspected, lenses run, and which P0s were directly reproduced.
2. **P0 — Launch Blockers:** Numbered (`P0-1`, `P0-2`, …) with `Where` (`file:line`), `Root Cause`, `Exploit / Repro`, and `Smallest Safe Fix`.
3. **P1 — Fix Before Invite Beta:** Same concise structure.
4. **P2 — Post-Launch Polish:** Compact table (`# | Where | Issue → Fix`).
5. **Recommended Remediation Order & Regression Tests:** Group fixes into atomic commits and specify the automated test proving each P0 is closed.
