# Chapter 5: Non-Public Data, Atproto Spaces & Server-Hosted Private Boundaries

> **Version:** `0.4.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Public Beta (Atproto Spaces)`

By default, every standard ATProto repository record is **completely public**—broadcast over relays and archivable by anyone on the internet. Many real-world apps (drafts, private bookmarks, classroom/course spaces, family calendars, personal task lists) genuinely need non-public data.

Getting privacy boundaries wrong is one of the highest-impact failures an ATProto app can make.

---

## 5.1 Official Atproto Spaces (`Public Beta`)

ATProto's native solution for non-public records is **Atproto Spaces** (`com.atproto.space.*` / `com.atproto.simplespace.*`), which entered public beta in 2026 across Bluesky's PDS stack and early ecosystem apps.

Spaces introduce three distinct visibility primitives stored directly on the user's PDS (not broadcast on the public relay firehose):

| Space Type | Who Can Access | Typical Use Cases |
| :--- | :--- | :--- |
| **`personalspace`** | Only the account owner (`did`) and authorized apps holding the space scope | Unfinished drafts, private bookmarks, personal notes, app preferences, reading history |
| **`memberspace`** | Explicitly invited list of member DIDs (managed by the owner/admins) | Private study groups, family hubs, course cohorts, small team wikis |
| **`managedspace`** | Access dynamically gated by an application or external group service | Paid subscriber tiers, institutionally synced rosters, role-based communities |

### Critical Distinction: Access Control vs. End-to-End Encryption (E2EE)

> [!CAUTION]
> **Atproto Spaces provide server-enforced *access control*, NOT end-to-end encryption (E2EE).**
> The user's PDS (and any authorized AppView granted access to index the space) can read record contents in plaintext to support search, syncing, and legal/safety moderation.
> - **Never** market Atproto Spaces as "zero-knowledge" or "E2EE".
> - If your app handles sensitive medical, legal, financial, or confidential whistleblowing data requiring cryptographic confidentiality from the PDS/server operator, you must implement client-side E2EE (e.g., MLS / WebCrypto encrypted payloads) on top of storage—accepting the loss of server-side search and easy key recovery.

---

## 5.2 Gating Native Space Sync on Real Interoperability Proof

Not every user's PDS supports Atproto Spaces yet (many users are on older self-hosted PDS versions or third-party PDS implementations), and client SDKs continue to evolve. **A collection name prefix (e.g., `.space.`), an advertised OAuth scope, or a local dev simulator's mock behavior is NOT proof of server-side non-public isolation on a third-party PDS.**

Follow four strict gating rules:

1. **Keep native Space sync disabled by default until certified against a real non-simulator host:** Ship with a distinct, disabled-by-default Space sync adapter. Keep private drafts and personal notes strictly on-device (`device-only`) until you have run a reproducible multi-account integration matrix (Member A, Member B, two Spaces, and a Non-Member) against an isolated, compatible non-simulator Space service and verified zero unique markers leak into public `getRecord`, firehose streams, search, or caches.
2. **Require resolved Space identity on every operation:** A Space adapter interface should require `{ spaceUri, spaceType, authority, actorDid, grantedScope }` explicitly on every read/list/put/delete call—never inferring a private destination from a visibility boolean on a public record helper.
3. **Never silently fall back to a public collection!** If native Space sync is disabled, unsupported, or a grant is revoked, keep the record safely on-device (or route to an explicitly configured server-hosted private backend) and transition sync state transparently (`device-only | pending | confirmed | conflict | paused | revoked | failed`) while keeping local recovery intact. Never fall back to generic `com.atproto.repo.putRecord`!
4. **Enforce owner-scoped browser storage & explicit Write Intents:** Key every IndexedDB draft, marginalia note, and offline sync queue row by `ownerScope` (`did:...` or `device:local`), quarantine legacy unscoped rows on schema upgrade, defer background auto-sync until *after* session restore verifies the active actor, and validate an explicit `WriteIntent` (`destination`, `activeOwnerScope`, `isPrivateContent`) before any write so opening a private draft can never initiate publication or cross-account replay.

---

## 5.3 Server-Hosted Private Fallback & Admin Custody Policies

If your app must support private workspaces (such as private courses or private drafts) *today* for users whose PDS does not yet support Spaces, you can offer an optional **server-hosted private storage** mode—but make it an explicit **instance administrator policy**, because hosting private user data shifts legal, backup, and cost responsibility onto the server operator.

Expose a clear configuration enum (for example, `APP_PRIVATE_HOSTING_POLICY`):

| Policy Value | Behavior for Users Whose PDS Lacks Spaces | Operator Liability & Cost |
| :--- | :--- | :--- |
| **`pds-spaces-only`** *(recommended default for volunteer hosts)* | Private workspaces require a Spaces-capable PDS; UI explains how to switch or use public mode | Minimal—server never custodies unrecoverable private user data |
| **`server-hosted`** *(ideal for schools / paid hosts)* | Server stores private workspaces in its own encrypted/backed-up database with strict membership ACLs + full export/migration when their PDS adds Spaces | Higher—server is the sole source of truth until migrated; requires strict backup & deletion SLAs |
| **`disabled`** | Private mode hidden entirely; instance hosts public spaces only | Lowest |

---

## 5.4 Hard Non-Leak Boundaries (Security Invariants)

If your AppView handles *any* private records (whether via Atproto Spaces or server-hosted private fallback), enforce these six non-leak walls in code and automated tests:

1. **Zero Public Broadcast & Single Guard Function:** Privacy depends on **where a record is written**, not on its NSID name (`*.space.*` records written via `com.atproto.repo.putRecord` broadcast publicly!). Route every public PDS write through a single `assertPublicWriteAllowed(collection, workspaceVisibility)` guard that throws for any private collection or private workspace, reject public firehose events claiming private visibility, and default offline sync queues to `isPrivate: true` unless the caller explicitly passes `isPrivate: false`.
2. **Zero Search, Listing, or Discovery Leakage:** Full-text search (`FTS5` / Postgres `tsvector`) must filter by `visibility = 'public' OR space_id IN (<authenticated_user_spaces>)` **inside the SQL query**, never post-filtered after returning snippets or counts. Exclude both `private` **and** `unlisted` workspaces from anonymous listing endpoints (`/api/workspaces`, `/xrpc/...list*`), `robots.txt`, sitemaps, `llms.txt`, and feeds—and return a **uniform `404`** (not `403`) for unauthorized private lookups so attackers cannot enumerate private slugs.
3. **Zero Cross-Workspace Link/Edge/Annotation Leakage:** Every SQL join that resolves outgoing/incoming links, backlinks, or annotations (`LEFT JOIN nodes ...`) MUST also join the owning workspace table and enforce `workspace.visibility = 'public' OR workspace.uri = :viewerWorkspaceUri`. Otherwise, an attacker can create a public edge pointing at a guessed private AT-URI and harvest private page titles and descriptions from a public backlinks endpoint!
4. **Zero SSR / Service Worker / CDN Cache Leakage:** Set `Cache-Control: private, no-store` globally on every authenticated or private API and HTML response. In browser Service Workers (`sw.js`), never put authenticated listing endpoints in a public cache allowlist, cache API responses **only** when the server explicitly returns `Cache-Control: public`, never cache `text/html` fallback responses under `/assets/*`, and broadcast `CLEAR_CACHES` on sign-out.
5. **Private Media Proxy & Dual-Publish Suppression:** Images/files attached to private spaces must not live at guessable unauthenticated public URLs; verify session + space membership before streaming bytes. Force all community dual-publish flags (`site.standard.*`, `community.lexicon.bookmarks.*`) to `false` on private workspaces—even if a workspace was toggled from public to private later.
6. **Structured Client-Side Encryption Envelopes & Clean Clone Semantics:**
   - If offering optional client-side encryption on Space drafts, use a versioned structured envelope (`{ v, alg, kid, iv, ct }`) rather than an opaque ciphertext string, and require companion plaintext fields to be empty strings when encrypted so metadata doesn't leak alongside ciphertext.
   - Separate fine-grained roles clearly (`owner`, `editor`, `annotator`, `viewer`) and enforce them server-side on every route.
   - When supporting **workspace cloning** (e.g., copying a course template for a new semester), copy *structure and curated content* while explicitly stripping prior member lists, student annotations, and private discussion threads by default.

---

## 5.5 Migration Path When PDS Spaces Become Universal

If you implement a server-hosted fallback today:
- Keep the internal record payload shape **identical** to your public Lexicon schema (wrapping only storage metadata like `storage_backend: 'pds_space' | 'server_private'`).
- Provide a one-click **"Migrate to PDS Space"** action + full `.zip` export so users are never trapped on your server once their PDS supports `personalspace` or `memberspace`.

---

**Next:** [Chapter 6: AI Integration Part 1 — Supporting & Moderating External AI Agents](06-ai-part-1-supporting-and-moderating-agents.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
