# Chapter 11: Adversarial Pre-Launch Reviews (Stateless Multi-Lens Audits)

> **Version:** `0.5.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

Passing unit tests and linting proves that the code you wrote behaves the way you *expected*. It does **not** prove that an attacker cannot bypass your sanitizer, steal private records via a public backlink join, hijack an admin session with a spoofed handle, or break every self-hoster's database on upgrade.

Before freezing v1 Lexicons or opening a public invite beta, run a **structured, stateless adversarial review**—ideally using a **different AI model family** (and fresh conversation context) from the one that wrote the code.

---

## 11.1 Why Same-Session Self-Review Misses Critical Flaws

When you ask the same long-running AI session (or the same engineer who just shipped a feature) to "check for security bugs," three blind spots consistently hide launch-blocking defects:

1. **Context Confirmation Bias:** The author already "knows" how the system is *supposed* to work (e.g., *"private workspaces are checked in the middleware"*), so they skim right past the secondary route, XRPC endpoint, or SQL join that forgot the check.
2. **File-Size Dilution:** Asking a single prompt to "audit the entire repository" forces shallow skimming. Real bugs live in subtle interactions between two specific lines—like a Zod validator stripping unknown keys on round-trip, a `LEFT JOIN` omitting a `visibility = 'public'` filter, or an IPv6 bracketed hostname bypassing a string check.
3. **Model-Family Blind Spots:** Different model families excel at different failure modes. Pairing one model for implementation with an independent model family (and/or stateless subagents) for adversarial review routinely surfaces concrete, reproducible P0 exploits that the original author missed.

---

## 11.2 The Multi-Lens Stateless ("Goldfish") Audit Architecture

Instead of one sprawling review prompt, split your pre-launch audit into **focused, bounded, read-only passes**. Every reviewer starts with **zero prior conversation history** ("Goldfish" statelessness), inspects only a specific slice of files, makes **zero code edits**, and must back every P0 finding with a **concrete exploit payload or reproduction command**.

| Pass | Attack Surface & Lenses | Files to Scope | Typical P0s Uncovered |
| :--- | :--- | :--- | :--- |
| **Pass 1: Lexicon Freeze & Schema Drift** | ATProto spec compliance, backward compatibility, validator vs. JSON drift, SQL/D1 migration upgrades | `lexicons/**/*.json`, runtime Zod/TypeScript validators, SQLite/Postgres DDL, migration files, schema docs | Fail-open `visibility: default("public")`; Zod stripping unknown fields on round-trip; closed `z.enum` on open `knownValues`; UTF-16 vs. UTF-8 byte mismatch; floats breaking DAG-CBOR; legacy DB boot crashes; edited-in-place migrations |
| **Pass 2: AuthN/AuthZ, Sessions & Privacy** | Route-by-route AuthZ matrix, Service Auth JWT verification, Bearer token scope, CSRF, private/unlisted leaks, caching | Auth/session modules, DID resolver, main HTTP router, Service Worker, backup/ops routes | Missing auth on secondary `PATCH`/`DELETE`/`POST` routes; handle spoofing elevating to admin; missing `jti` replay protection; shared automation token holding admin powers; `unlisted` items leaking into public lists or SW caches |
| **Pass 2b: XSS, SSRF, XRPC/MCP & Browser OAuth** | HTML sanitizers & CSP, outbound HTTP fetchers & blob proxies, secondary read surfaces (XRPC/MCP/backlinks), client OAuth/offline sync | SSR & browser sanitizers, rich-text bridges, feed/URL/DID fetchers, blob proxy, SQL backlink queries, XRPC/MCP routers, browser OAuth + offline IndexedDB sync | Regex SSR XSS bypasses (`<details/open/ontoggle=...>`); IPv6/redirect/DNS-rebinding SSRF; `#` origin smuggling; untrusted `?pds=` blob proxy; private titles leaking via cross-workspace edge `LEFT JOIN`s; offline queue replaying private drafts to public PDS collections |
| **Pass 3: Scale, Perf, Packaging & Accessibility** | Bundle size, SQLite `EXPLAIN QUERY PLAN`, container limits, WCAG 2.2 AA live browser checks, docs/skill hygiene | Vite/bundler config, SQL indexes, `Dockerfile` / `compose.yml` / serverless config, UI components, README/skills | Oversized main JS bundles; redundant SQLite indexes bloating disk; missing `env` parity in Docker/Worker proxies; broken keyboard focus traps or stale skill syntax |

---

## 11.3 Severity Rubric & Proof Standard

Require every adversarial reviewer to classify findings strictly and reject vague advice:

| Severity | Definition | Required Proof |
| :--- | :--- | :--- |
| **P0 — Launch Blocker** | Exploitable security vulnerability, private-data leak, data loss, boot crash, or irreversible breaking Lexicon flaw | Exact file path + line numbers + concrete exploit (`curl` command, HTML payload, SQL trace, or minimal repro script) + smallest safe fix |
| **P1 — Fix Before Invite Beta** | Defense-in-depth gap, privilege edge case, validator/spec drift, or reliability risk under hostile or legacy inputs | Exact file path + line numbers + realistic failure scenario + targeted fix |
| **P2 — Post-Launch Polish** | Tightening improvements, maintainability, or non-urgent interop alignment | Concise table (`Where | Issue → Fix`) |

> [!TIP]
> **Mandate a Verification Step:** Instruct the lead reviewer to **personally verify every P0 reported by sub-reviewers** against the actual source files (and reproduce XSS/SQL/validator bugs with a quick Node one-liner) before presenting the final report. This eliminates hallucinated line numbers and false alarms.

---

## 11.4 Copy-Pasteable Pre-Launch Audit Prompts

Start a **brand-new chat session** (ideally in a different model family than your primary coding model) inside your repository and run these three prompts sequentially.

### Prompt 1 — Pass 1: Lexicon Freeze & Schema Drift Audit

```text
Perform a read-only, adversarial AT Protocol Lexicon Freeze & Schema Sync Audit of this repository.
Do NOT edit any files. Start fresh with zero assumptions.

Inspect:
1. All JSON schemas under lexicons/
2. Runtime validators (Zod/TypeScript) and generated types
3. SQLite/Postgres/D1 DDL and all migration files
4. Lexicon governance documentation

Attack every schema and validator against ATProto v1 freeze rules:
- Privacy & fail-closed defaults: Can any private/space record default or fall back to public?
- Non-destructive validation: Do validators strip unknown fields or break discriminated unions?
- Open knownValues: Are any Lexicon knownValues closed with z.enum()?
- Data model & limits: Are lengths measured in UTF-8 bytes + maxGraphemes? Are floats rejected (DAG-CBOR)? Are all arrays bounded? Are formats (at-uri, cid, did, datetime, uri, language) enforced?
- Storage & upgrades: Do legacy DBs upgrade cleanly on boot? Are applied migrations immutable?

Output findings grouped as P0 (Launch Blockers), P1 (Fix Before Invite Beta), and P2 (Post-Launch), with exact file paths, line numbers, concrete reproduction scenarios, and smallest safe fixes.
```

### Prompt 2 — Pass 2: AuthN/AuthZ, Sessions & Privacy Isolation Audit

```text
Perform a read-only, adversarial Security & Privacy Audit of authentication, sessions, route authorization, and non-public data isolation.
Do NOT edit any files.

Inspect:
1. Session signing, cookie flags, CSRF middleware, and bearer/API token handling
2. DID resolution, handle verification, and Service Auth JWT verification
3. Every HTTP mutating route (POST/PUT/PATCH/DELETE) and admin/moderation route
4. Private/unlisted filtering across API lists, search, feeds, robots.txt, and Service Worker caching

Try to break the app as: (a) an unauthenticated internet user, (b) a newly registered attacker account, (c) a read-only member of a private workspace, and (d) a compromised automation bearer token.
Verify every P0 against the source code and provide exact file paths, line numbers, concrete curl/exploit steps, and smallest safe fixes.
```

### Prompt 3 — Pass 2b: XSS, SSRF, XRPC/MCP & Browser OAuth Deep-Dive

```text
Perform a read-only, adversarial Deep-Dive Audit across four targeted slices (run independent stateless lenses if your harness supports subagents):
1. XSS & CSP: SSR sanitizer, client DOMPurify, rich-text bridges, SVG/Mermaid rendering, JSON-LD, FTS snippets, CSP headers.
2. SSRF & Blob Proxies: Every outbound fetch (URL importers, RSS feeds, did:web, remote federation, blob proxies) — test IPv6 brackets, hex IPv4-mapped IPv6, DNS rebinding, redirects, origin `#` smuggling, and CID integrity.
3. Secondary Read Surfaces: XRPC queries, MCP tools, cross-workspace backlinks/edges/annotations, and unlisted visibility.
4. Browser OAuth & Offline Sync: Loopback detection, OAuth callbacks, sign-out cache clearing, offline IndexedDB replay of private content, and community dual-publishing on private workspaces.

Do NOT edit any files. Personally verify every P0 against source code (and reproduce sanitizer/validator bypasses if possible). Output P0/P1/P2 findings with exact file:line citations, concrete exploit payloads, and minimal safe fixes.
```

---

## 11.5 Turning Audit Findings Into Permanent Regression Protection

An audit only pays off if every discovered vulnerability stays dead forever:

1. **Triage Product Trade-Offs First:** Before coding fixes, resolve design choices that affect users or operators (e.g., whether to drop third-party scripts for a strict nonce CSP, how to split automation vs. admin tokens, or whether to cap embedded arrays vs. split into link records).
2. **Land Fixes in Atomic, Theme-Grouped Commits:**
   - AuthN/AuthZ, sessions & tokens
   - Private/unlisted isolation, caching & client PDS guards
   - Unified `safeFetch()` SSRF & CID-verified blob proxy
   - Real HTML5 parser sanitizer, strict nonce CSP & editor/SVG sanitization
   - Lexicon freeze, fail-closed schemas & immutable DB migrations
3. **Write an Automated Exploit Regression Test for Every P0:**
   - Feed every reproduced XSS payload straight through your Markdown renderer → sanitizer and assert no executable tag/event survives.
   - Unit-test `[::ffff:a9fe:a9fe]`, `100.100.100.200`, `localhost.`, `#` origin smuggling, and tampered CID bytes against `safeFetch` / `verifyCid`.
   - Write HTTP integration tests proving unauthenticated mutations return `401`/`403`, unauthorized private workspaces return uniform `404`, cross-workspace edge links leak zero private titles, cross-origin CSRF fails, and logout invalidates stale cookies immediately.
   - Write a schema test booting your database store against a frozen legacy-DDL fixture so startup upgrade crashes can never ship again.

---

## Final Pre-Launch Summary Checklist

Before launching your ATProto web application to the public:
- [ ] Architecture tier matches actual scale and budget (not over-engineered).
- [ ] OAuth 2.1 + DID-keyed storage (`did:plc` & `did:web`) + bidirectional handle verification + granular Permission Sets + fail-closed `SESSION_SECRET` & per-DID epochs.
- [ ] Lexicons frozen cleanly (`.passthrough()` validators, open `knownValues`, UTF-8 byte limits + `maxGraphemes`, DAG-CBOR ints, bounded arrays, `com.atproto.repo.strongRef`) and dual-published where shared schemas fit.
- [ ] Resumable firehose cursors, per-DID ordering, backfill jobs, `#identity`/`#account` handling, and `/xrpc/*` + `did.json`.
- [ ] Strict privacy boundaries (`assertPublicWriteAllowed()`, uniform `404`, private/unlisted excluded from lists/search/edges/backlinks/robots/SW/CDN, offline sync defaulting private).
- [ ] Sustainable AI strategy (zero-cost Agent Skills/local MCP; capped Gateway or OAuth PKCE BYOK for embedded AI).
- [ ] Real HTML5-parsed XSS sanitization + strict per-request nonce CSP, magic-byte upload checks, unified connect-time `safeFetch()` SSRF + CID-verified blob proxy, mutual blocks, Labeler stream, and low-burnout bulk moderation.
- [ ] Offline-safe PWA UX, isolated local Dev PDS tests, live-browser WCAG 2.2 AA accessibility, and plain-language onboarding.
- [ ] Pre-DDL SQLite upgrades (tested against legacy DB fixtures), immutable numbered D1/SQL migrations enforced by CI, verified off-site backups, `/health` monitoring, break-glass lockdown, and 4-gate SemVer releases.
- [ ] Independent stateless multi-lens adversarial audit completed (Pass 1, Pass 2, Pass 2b) with automated exploit regression tests covering every P0.

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
