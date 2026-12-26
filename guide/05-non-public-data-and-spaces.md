# Chapter 5: Non-Public Data, Atproto Spaces & Server-Hosted Private Boundaries

> **Version:** `0.2.2` · **Last Updated:** `2026-12-26` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Public Beta (Atproto Spaces)`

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

## 5.2 Handling Mixed PDS Support (Progressive Capability Detection)

Not every user's PDS supports Atproto Spaces yet (many users are on older self-hosted PDS versions or third-party PDS implementations). Design for graceful capability detection:

1. **Probe PDS capabilities on sign-in:** Inspect the user's PDS description (`com.atproto.server.describeServer`) or test space endpoint availability and cache `supportsSpaces: boolean` for the session.
2. **Never silently fall back to a public collection!** If a user clicks *"Create Private Note"* and their PDS does not support Spaces, **block the write or route it to an explicit private backend**—never write private content into a public PDS collection with a `visibility: "private"` flag (anyone reading the public firehose will still see it!).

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

1. **Zero Public Broadcast:** Private records must NEVER be emitted to public PDS collections, public `/xrpc/*` list endpoints, RSS/Atom feeds, sitemaps, or public webhooks.
2. **Zero Search Leakage:** Full-text search (`FTS5` / Postgres `tsvector`) must filter by `visibility = 'public' OR space_id IN (<authenticated_user_spaces>)` **inside the SQL query**, never post-filtered after returning snippets or result counts.
3. **Zero Link/Mention Leakage:** Public backlink panels, activity feeds, and tag counts must exclude references originating from private spaces—otherwise an attacker can infer the existence or title of private items.
4. **Zero SSR / Cache Leakage:** Set `Cache-Control: private, no-store` on every private API and HTML response so CDNs (like Cloudflare) never cache a private page and serve it to another visitor.
5. **Private Media Proxy:** Images/files attached to private spaces must not live at guessable unauthenticated public URLs; verify session + space membership before streaming bytes.
6. **Clean Role & Clone Semantics:**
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
