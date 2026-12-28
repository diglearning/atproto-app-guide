# ATProto Web App Quick Checklists & Existing-App Audit Rubric

> **Version:** `0.6.0` · **Last Updated:** `2026-12-28` · **ATProto Snapshot:** `Late 2026`

Compact verification checklists and a severity-scored Existing-App Audit Rubric usable even when this skill is installed standalone without the full `guide/` chapters.

---

## Existing-App Audit Rubric (Read-Only Gap Analysis Template)

When auditing an existing ATProto repository, classify each gap into one of three tiers before making any edits:

| Severity | Meaning | Typical Examples |
| :--- | :--- | :--- |
| **Critical** | Must fix before public launch or scaling | Raw LLM API keys in frontend JS; private records written to public collections; missing XSS/SSR sanitization or inline user SVGs; SSRF without private-IP/redirect blocking; keying permissions on mutable handles; zero off-site backups of irreplaceable local DB tables |
| **Recommended** | High-leverage ATProto & operational hardening | Migrating `transition:generic` to granular Permission Sets; adding `did:web` support; per-DID firehose ordering & `#identity`/`#account` handling; mutual `app.bsky.graph.block` enforcement; `subscribeLabels` stream; bulk dry-run moderation + 1-click panic locks; `/.well-known/did.json`; WCAG 2.2 AA fixes |
| **Future** | Valuable upgrades once core is solid | Dual-publishing to shared community Lexicons (`site.standard.*`, `community.lexicon.*`); Microcosm `Slingshot`/`Constellation` edge caching; cross-subdomain `COOKIE_DOMAIN` SSO; portable Agent Skill (`SKILL.md`) + `/llms.txt`; Witness Proxy signed AI receipts |

---

## A. Identity & OAuth 2.1 Checklist
- [ ] All DB tables, ownership checks, and ACLs key on immutable `did` (never mutable `handle`).
- [ ] Resolver supports **both** `did:plc` and `did:web` (with SSRF IP checks on `did:web`).
- [ ] Bidirectional handle verification (`handle -> DID` AND `DID.alsoKnownAs -> handle`) performed before displaying handles.
- [ ] OAuth 2.1 uses PKCE (S256) + PAR + DPoP + CIMD (`client-metadata.json`); zero App Password prompts in web UI.
- [ ] Scopes use granular Permission Sets (`repo:<nsid>`, `blob:<mime>`, `include:<set>`) instead of `transition:generic`.
- [ ] Local dev uses `http://127.0.0.1:<port>/oauth/callback` (RFC 8252 loopback).
- [ ] BFF sessions use fail-closed `SESSION_SECRET` (>= 32 chars outside `local`), signed `HttpOnly; Secure; SameSite=Lax` cookies, CSRF Origin/Content-Type checks on mutations, global + per-DID `session_epoch` revocation, constant-time `timingSafeEqual`, and strict separation between automation tokens and admin tokens.
- [ ] Cross-subdomain suites configure optional `COOKIE_DOMAIN=.example.org` (unset/host-only by default).

## B. Lexicon & Interop Checklist
- [ ] Canonical JSON schemas live under `lexicons/<nsid-path>.json` and validate in CI.
- [ ] Generated types are never hand-edited.
- [ ] Zero breaking changes inside an existing NSID; Zod validators use `.passthrough()` (never stripping unknown fields), never close `knownValues` with `z.enum()`, enforce DAG-CBOR integers (`z.number().int()`), bound arrays with `maxLength`, pair `maxGraphemes` with 3–4× `maxLength`, and require explicit `visibility` (never `.default("public")`).
- [ ] `maxLength` validated against **UTF-8 byte length** (`TextEncoder`), never UTF-16 `.length`, rejecting oversized writes cleanly instead of silently truncating.
- [ ] Mutable human slugs separated from stable opaque `TID` record keys (with durable AppView redirects across renames); cross-repo references resolve via explicit owner-authored bindings rather than global slug recency.
- [ ] `createdAt` (ISO-8601 UTC) included; `strongRef` (`{ uri, cid }`) used for verifiable citations; blobs used for binary media with mandatory `alt` text.
- [ ] Shared community Lexicons evaluated for dual-publishing or sidecar interop (`site.standard.*`, `community.lexicon.bookmarks.*`, `community.lexicon.calendar.*`, `at.margin.*`, `buzz.bookhive.*`).
- [ ] Non-ATProto portable exports provided (Markdown/JSON `.zip`, RSS/Atom, JSON-LD).

## C. AppView, Firehose & XRPC Checklist
- [ ] Filtered Jetstream or Bluesky `Tap` used (not raw full-network `subscribeRepos` unless building relay-scale infra).
- [ ] **Contiguous** committed `time_us` cursor persisted periodically and on `SIGTERM` (never jumping past an in-flight event), resuming with a small overlap window (~5s) into a single shared idempotent projection (`COALESCE(excluded.cid, existing.cid)`).
- [ ] Writes follow **confirmed PDS-first publication** with `swapRecord` preconditions so stale edits cannot overwrite newer PDS records.
- [ ] Events serialized **per DID** (`PerDidEventQueue`) so rapid create→update→delete cannot race.
- [ ] Durable `background_jobs` table backs relay/PDS historical backfill (`listReposByCollection` + `listRecords`).
- [ ] Hot SQLite queries verified with `EXPLAIN QUERY PLAN` (covering indexes, no full scans); graph/search endpoints enforce explicit node/hop/UTF-8 byte budgets with honest `no_match`/`budget_exceeded` states.
- [ ] Bulk migrations default to dry-run manifests, strip UTF-8 BOM/leading newlines before frontmatter parsing, use scoped partial edge rebuilds, and reconcile destination records with atomic checkpoints.
- [ ] Ingestor handles modern `kind: "identity"` and `kind: "account"` (`deleted`, `deactivated`, `suspended`, `takendown`) events (no deprecated `#tombstone`/`#migrate`).
- [ ] Standard `/xrpc/<nsid>` routes and `GET /.well-known/did.json` served for `atproto-proxy` compatibility.
- [ ] Instance indexing mode configurable (`network` | `registered-only` | `allowlist`) plus user unindex & `noindex` opt-outs.

## D. Non-Public Data & Spaces Checklist
- [ ] UI and docs accurately describe Atproto Spaces (`personalspace`, `memberspace`, `managedspace`) as **access control**, never E2EE.
- [ ] Native Space sync adapter stays disabled by default until certified against a real multi-account non-simulator Space implementation; PDS Spaces capability probed dynamically with explicit resolved Space identity and **zero** fallback to generic `putRecord` / public collections.
- [ ] Private sync states (`synced` / `pending` / `permission_revoked` / `unavailable`) surfaced explicitly with local recovery if access is revoked; client IndexedDB queues enforce `ownerScope` and `WriteIntent` validation.
- [ ] Admin custody policy configurable (`pds-spaces-only` | `server-hosted` | `disabled`), defaulting to `pds-spaces-only` for volunteer self-hosters.
- [ ] Private & unlisted data excluded from public XRPC/API lists, `robots.txt`, RSS/sitemaps, cross-workspace backlink/edge SQL joins, and FTS queries; unauthorized private lookups return uniform `404`; every public PDS write passes through `assertPublicWriteAllowed()`.
- [ ] All private API/HTML responses emit `Cache-Control: private, no-store`, Service Workers and CDN caches bypass requests carrying `Cookie`/`Authorization` or `Cache-Control: private`, and private media verifies membership before streaming.

## E. AI Development, External Agents & Embedded AI Checklist
- [ ] **AI-Assisted Development & Ethics:** Repo ships concise `AGENTS.md` (+ `CLAUDE.md`), repo-local `lexicon-change` / `verify-pr` skills, CI Lexicon checks, structured AI commit trailers (`AI-Model`, `AI-Role`, `AI-Agent`), visible doc/PR AI disclosures, and clear open-source/public-domain licensing.
- [ ] **External Agents:** Portable `SKILL.md` (with shared versioned safety contracts) + optional local `stdio` MCP (defaulting to `propose`/`read` as an immutable capability ceiling, batching edits via idempotent `POST /proposals`, exact-origin token scoping with `redirect: "manual"`) + `/llms.txt` shipped before considering any hosted remote MCP server.
- [ ] **Agent Safety:** Untrusted content isolated strictly on a data channel (never instructions); deterministic risk gates (schema/size/quota/no bulk destructive writes) + Review Inbox approval with human-only review receipts (`403` for AI tokens) + transparent `authors`/`editedBy`/`reviewedBy`/`aiDisclosure` provenance.
- [ ] **Embedded AI:** Zero raw LLM API keys in frontend JS or `VITE_*` env vars.
- [ ] **Gateway / BYOK:** Thin AI Gateway enforces ATProto auth, per-DID daily caps, model allowlists, anonymized `safety_identifier`, and optional Ed25519 Stateless Witness Proxy receipts; BYOK uses short-lived credit-capped OpenRouter OAuth PKCE or local WebGPU/Ollama.

## F. Security, Moderation & Ops Checklist
- [ ] **Unified Server-Derived Auth:** One shared authorization policy across REST, XRPC, and MCP derives actor identity and roles strictly from verified sessions/tokens (never client-supplied `did`/role headers) with zero hardcoded dev tokens outside local dev.
- [ ] **Safe Bounded Parsing & Portable Exports:** Embedded YAML/structured blocks parsed with `maxAliasCount: 0`, depth/byte/item caps, prototype-key rejection, and verbatim quoted decimals; exports use strict allowlist serialization, leakage audits, SHA-256 checksums, and path-traversal/active-content/major-version checks on import.
- [ ] Dual-layer XSS sanitization (client DOMPurify + SSR allowlist + `</script>` escaping in JSON-LD) + strict CSP/HSTS headers.
- [ ] Inline user `.svg` uploads blocked; binary magic bytes verified server-side.
- [ ] SSRF protection blocks private/loopback/metadata IPs on all outbound fetches AND redirect hops, with strict timeouts & size caps.
- [ ] Sliding-window IP + DID rate limits, new-account probation trust tiers, and invite-only/controlled default onboarding for fresh deploys.
- [ ] Mutual `app.bsky.graph.block` enforced; live `com.atproto.label.subscribeLabels` stream + shared denylists (`#modlist` / IFTAS); delegated mods, dry-run bulk actions, 1-click panic locks, audit log, and Terms/Guidelines/Privacy/Appeals pages.
- [ ] **AI Moderation Triage (if enabled):** Untrusted user content isolated from system instructions (prompt-injection resistant), structured JSON triage output only, daily spend caps, and **never auto-banning humans without review**.
- [ ] Offline IndexedDB sync queue (`swapRecord` conflict UX), isolated `127.0.0.1` local Dev PDS test loop + offline multi-actor E2E/contract verification, WCAG 2.2 AA compliance verified in a **real browser** (Shadow-DOM & SSR skip-links, collapsed `<details:not([open])>` excluded from modal focus traps, `disconnectedCallback` focus restoration for lazy modals, `combobox`/`aria-activedescendant`, roving `tabindex` tablists, visible `:focus-within`/`a:focus-visible` rings), and jargon-free onboarding.
- [ ] Atomic SQLite backups (`VACUUM INTO` + Litestream → R2) tested with real restores, `/health` + `/metrics`, auto-detecting `ALERT_WEBHOOK_URL`, Break-Glass Read-Only Lockdown, non-root container + `SIGTERM` WAL checkpoint, and 4-gate SemVer releases.

## G. Protocol Fit & Polyglot Boundary Check (Appendix A)
- [ ] **E2EE Boundary:** If mandatory zero-knowledge E2EE is required, verify the app uses Matrix, Delta Chat/Chatmail, PWS (EDV), or E2EE CRDTs rather than treating ATProto Spaces as E2EE.
- [ ] **Real-Time / Offline Fit:** Sub-second multiplayer editing pairs ATProto with Yjs or Automerge 3 (or WebXDC for zero-internet cohorts) rather than hammering PDS commits per keystroke.
- [ ] **Regulated Erasure & AI Privacy:** Regulated PII (FERPA/COPPA/GDPR) stays perimeter-isolated (never on public firehose/relays) and any cloud LLM gateway enforces ZDR + no-training agreements or falls back to WebGPU/institutional Ollama/vLLM.
