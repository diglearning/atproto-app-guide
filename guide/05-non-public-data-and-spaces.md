# Chapter 5: Non-Public Data, Atproto Spaces, PDS-Only Privacy & E2EE Trade-Offs

> **Version:** `0.5.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Public Beta (Atproto Spaces)`

By default, every standard ATProto repository record is **completely public**—broadcast over relays and archivable by anyone on the internet. Many real-world apps (drafts, private bookmarks, classroom/course spaces, family calendars, personal task lists) genuinely need non-public data.

Getting privacy boundaries wrong is one of the highest-impact failures an ATProto app can make.

---

## 5.1 Official Atproto Spaces (`Public Beta`)

ATProto's native solution for non-public records is **Atproto Spaces** (`com.atproto.space.*`, `com.atproto.personalspace.*`, `com.atproto.memberspace.*`, `com.atproto.managedspace.*`), which entered broad public beta in late 2026 across Bluesky's PDS fleet and 1,300+ federated PDS hosts.

A Space is a lightweight, permissioned miniature network anchored by a **Space Authority** (`did`) and addressed via the URI scheme `at:space/<authority>/<space-type>/<skey>`. Every participating member stores their own Space records on **their own PDS** (excluded from the public firehose), while the Space Authority governs who may read or write inside the perimeter:

| Space Policy | Who Governs Access | Typical Use Cases |
| :--- | :--- | :--- |
| **`personalspace`** | Only the account owner (`did`) and apps granted explicit `space:<type>` OAuth scopes | Unfinished drafts, private bookmarks, personal notes, solo private workspaces, reading history |
| **`memberspace`** | Explicitly invited list of member DIDs managed by the Space Authority via `SpaceManager` (`putMembers` / `removeMembers`) | Private study groups, family hubs, invite-only course cohorts, small team wikis |
| **`managedspace`** | External application or directory service answering `com.atproto.managedspace.checkAccess` | Course/LMS roster auto-enrollment (adding/removing students automatically as enrollment changes), organization directories, subscriber tiers |

### Key SDK & Lexicon Building Blocks (`@atproto/lex-space`)
- **Lexicon `"type": "space"` Declarations:** Declare each space type as a formal Lexicon v1 `"type": "space"` schema specifying its recommended key format (`literal:self` for one-per-account personal spaces, `tid` or `any` for multi-instance group spaces) and expected record collections.
- **Direct Client-to-PDS Sync (`SpaceClient` + `listWriters`):** For personal spaces and small-to-medium shared groups (e.g., up to ~50 members), the user's browser or local-first client can use `SpaceClient` directly—enumerating authorized contributors via `com.atproto.space.listWriters`, fetching member records directly from each writer's PDS using short-lived **Space Credentials**, and caching/indexing them locally in IndexedDB/SQLite. **Your AppView server never needs to see or store a single byte of private content!**
- **Optional Sync Services (`SpaceReader`):** Only large groups (hundreds or thousands of writers) need a dedicated `SpaceReader` sync service to mirror and index Space records on a server.
- **OAuth Mandatory:** Legacy App Passwords are rejected on Space endpoints; use ATProto OAuth 2.1 with granular `space:<space-type>?authority=...` scopes.

---

## 5.2 AppView-Hosted Private Data vs. Pure PDS-Only Architecture

With ATProto Spaces available across Bluesky's PDS fleet and major federated PDSes, app authors face a clean architectural fork: **should your AppView ever store private user data at all, or should your AppView stay strictly public/unlisted?**

| Dimension | Pure Public/Unlisted AppView + Browser-to-PDS Spaces *(Recommended)* | AppView-Hosted Private Fallback (`server-hosted`) |
| :--- | :--- | :--- |
| **Data Custody & Legal Risk** | **Minimal.** AppView never holds sole-copy private user data, dramatically reducing breach, GDPR deletion, and backup liability. | **High.** The AppView database becomes the sole source of truth for private content; operator bears full backup, uptime, and compliance risk. |
| **Cross-App Interoperability** | **Native.** Any other app in your suite (e.g., a companion course tool or mobile client) reads the exact same PDS Space via OAuth without touching your AppView's private database. | **Locked-in.** Other apps cannot read private records without custom proprietary REST APIs into your AppView. |
| **Offline Desktop & Mobile Apps** | **Unified.** Web PWAs, Tauri desktop apps, and Capacitor mobile apps speak one single sync protocol (local DB ↔ PDS / PDS Spaces) with zero local servers. | **Fragmented.** Every client must maintain two separate private sync protocols (custom AppView API vs. ATProto Spaces). |
| **Legacy Non-Spaces PDS Users** | Private shared spaces are disabled with a clear explanation (linking to Spaces-capable PDSes or local on-device scratch notes). | Works for accounts on legacy PDSes without Spaces—at the cost of permanent server custody and future migration complexity. |

> [!TIP]
> **Strongly prefer a Pure Public/Unlisted AppView unless you have a hard legacy-PDS requirement.**
> If a school or community wants institutional custody of private data, it is cleaner and more future-proof for them to **self-host an ATProto PDS alongside the AppView** (see [Chapter 10](10-hosting-devops-backups-and-releases.md)) than to turn the AppView into a proprietary private-data silo.
>
> **Never trust client-supplied PDS capability flags!** If your server enforces a `pds-spaces-only` policy, verify PDS Space support **server-side** by resolving the caller's DID document → `#atproto_pds` endpoint → `/.well-known/oauth-authorization-server` and `com.atproto.server.describeServer` (with SSRF-safe fetch and short TTL cache)—never trust a `body.pdsSupportsSpaces: true` boolean sent by the browser.

---

## 5.3 End-to-End Encryption (E2EE) on ATProto: Pros, Cons, Costs & Future-Proofing

> [!CAUTION]
> **Atproto Spaces provide server-enforced *access control*, NOT end-to-end encryption (E2EE).**
> Like Google Docs, Notion, private GitHub repos, or a university LMS, the hosting PDS operator can technically read stored plaintext records (and must do so if handling legal/safety requests). **Never** market Atproto Spaces as "zero-knowledge" or "E2EE."

Protocol designers intentionally chose server-enforced access control ("boring auth") for Spaces rather than mandatory E2EE (as Bluesky protocol lead Daniel Holmgren detailed in *Permissioned Data Diary 1: To Encrypt or Not to Encrypt*). While dedicated E2EE projects exist in the ecosystem—such as **Germ** (live MLS-based E2EE direct messaging using ATProto identities) and the community **`atmessaging-proto`** MLS draft spec—there is not yet a mature, drop-in E2EE document/Space framework across ATProto web apps.

### Honest Trade-Offs of Rolling Custom Browser E2EE Today

| Factor | Reality Check for Web Apps |
| :--- | :--- |
| **Pros** | Protects private plaintext even against a compromised or untrusted PDS host; essential for direct messages, sensitive personal journals, or strict zero-knowledge tools. |
| **Permanent Data-Loss Risk** | If a user clears browser site data and loses their recovery key or passphrase, **their private workspace is gone forever**—no admin or PDS can reset it. In everyday or educational apps, accidental lockouts are often a bigger real-world hazard than PDS compromise. |
| **Shared Group & Attachment Complexity** | Adding/removing members in a shared space requires per-device key packages, multi-device key sync, key rotation on member removal, and encrypting every attached image/PDF blob alongside text and CRDT updates. |
| **Fragile Browser Threat Model** | Web apps lack a promptless hardware enclave comparable to native mobile keychains. Storing long-lived keys in IndexedDB leaves them exposed to any XSS vulnerability or malicious browser extension on the same origin. |
| **Broken Ecosystem Interop** | Encrypted payloads cannot be read by other ATProto Spaces apps, CLI tools, or local AI/MCP workflows unless every tool implements the exact same custom crypto envelope. |

### Practical Recommendation: Reserve an Optional Encryption Envelope
For most collaborative, educational, and productivity ATProto web apps:
1. **Start with standard ATProto Spaces access control** paired with an unmistakable UI notice (*"Access-controlled via your PDS Space—not end-to-end encrypted"*).
2. **Future-proof your Lexicons at near-zero cost:** Reserve an additive, optional structured `encrypted` envelope field (`{ v, alg, kid, iv, ct }`) on your private Space record schemas today (omitted / `"none"` by default, with plaintext fields required to be empty strings when present). When standards like MLS or local-first group-key frameworks (e.g., Keyhive) mature—or if you later add opt-in passphrase-encrypted solo journals—you can enable optional E2EE per space with **zero breaking Lexicon migrations**.

---

## 5.4 Gating Native Space Sync on Real Interoperability Proof

Not every PDS supports Atproto Spaces yet, and **a collection name prefix (e.g., `.space.`), an advertised OAuth scope, or a local dev simulator's mock behavior is NOT proof of server-side non-public isolation on a third-party PDS.**

Follow four strict gating rules:

1. **Keep native Space sync disabled by default until certified against a real non-simulator host:** Ship with a distinct, disabled-by-default Space sync adapter (`DEFAULT_SPACE_SYNC_ENABLED = false`) and a reproducible certification script. Before enabling native Space sync on a production host, verify a multi-account matrix (Member A, Member B, two Spaces, and a Non-Member) against a real non-simulator Space PDS confirming zero unique markers leak into public `getRecord`, firehose streams, AppView search, or caches.
2. **Require resolved Space identity on every operation:** A Space adapter interface should require `{ spaceUri, spaceType, authority, actorDid, grantedScope, certifiedInterop }` explicitly on every read/list/put/delete call—never inferring a private destination from a visibility boolean on a public record helper.
3. **Never silently fall back to a public collection!** If native Space sync is disabled, unsupported, or a grant is revoked, keep the record safely on-device (`device-only`) and transition sync state transparently (`device-only | pending | confirmed | conflict | paused | revoked | failed`) while keeping local recovery intact. Never fall back to generic `com.atproto.repo.putRecord`!
4. **Enforce owner-scoped browser storage & explicit Write Intents:** Key every IndexedDB draft, CRDT state row, marginalia note, and offline sync queue row by `ownerScope` (`did:...` or `device:local`), quarantine legacy unscoped rows on schema upgrade, defer background auto-sync until *after* session restore verifies the active actor, and validate an explicit `WriteIntent` (`destination`, `activeOwnerScope`, `isPrivateContent`) before any write so opening a private draft can never initiate publication or cross-account replay.

---

## 5.5 Hard Non-Leak Boundaries (Security Invariants)

Whether your AppView stays pure public/unlisted (recommended) or maintains read-side isolation for legacy private rows, enforce these five non-leak walls in code and automated tests:

1. **Zero Public Broadcast & Single Guard Function:** Privacy depends on **where a record is written**, not on its NSID name (`*.space.*` records written via `com.atproto.repo.putRecord` broadcast publicly!). Route every public PDS write and bulk push through a single `assertPublicWriteAllowed(collection, workspaceVisibility)` guard that throws for any private collection or private workspace, reject public firehose events claiming private visibility, and default offline sync queues to `isPrivate: true` unless the caller explicitly passes `isPrivate: false`.
2. **Zero Search, Listing, or Discovery Leakage:** Full-text search (`FTS5` / Postgres `tsvector`) must filter by `visibility = 'public'` **inside the SQL query**, never post-filtered after returning snippets or counts. Exclude both `private` **and** `unlisted` workspaces from anonymous listing endpoints (`/api/workspaces`, `/xrpc/...list*`), `robots.txt`, sitemaps, `llms.txt`, and feeds—and return a **uniform `404`** (not `403`) for unauthorized private lookups so attackers cannot enumerate private slugs.
3. **Zero Cross-Workspace Link/Edge/Annotation Leakage:** Every SQL join that resolves outgoing/incoming links, backlinks, or annotations (`LEFT JOIN nodes ...`) MUST also join the owning workspace table and enforce `workspace.visibility = 'public' OR workspace.uri = :viewerWorkspaceUri`. Otherwise, an attacker can create a public edge pointing at a guessed private AT-URI and harvest private titles from a public backlinks endpoint.
4. **Zero SSR / Service Worker / CDN Cache Leakage:** Set `Cache-Control: private, no-store` globally on every authenticated or non-public API and HTML response. In browser Service Workers (`sw.js`), cache API responses **only** when the server explicitly returns `Cache-Control: public`, never cache `text/html` fallback responses under `/assets/*`, and broadcast `CLEAR_CACHES` on sign-out.
5. **Clean Clone & Dual-Publish Suppression:** Force all community dual-publish flags (`site.standard.*`, `community.lexicon.bookmarks.*`) to `false` on private workspaces. When cloning a workspace (e.g., copying a course template for a new semester), copy *structure and curated content* while explicitly stripping prior member lists, annotations, and private discussion threads by default.

---

**Next:** [Chapter 6: AI Integration Part 1 — Supporting & Moderating External AI Agents](06-ai-part-1-supporting-and-moderating-agents.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
