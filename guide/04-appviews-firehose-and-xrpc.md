# Chapter 4: AppViews, Firehose Ingestion, Backfill & Standard XRPC

> **Version:** `0.3.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

If you choose Tier 3 or Tier 4 (a custom AppView), your server's core job is turning decentralized PDS mutations into a fast, consistent, queryable index—and exposing standard XRPC endpoints so other clients and tools can query it too.

---

## 4.1 Choosing Your Sync Transport: Jetstream vs. Bluesky `Tap` vs. Full Firehose

| Transport | Wire Format | Signature / MST Verification | Historical Backfill | Bandwidth & CPU | Best For |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **Jetstream** (`jetstream*.us-*.bsky.network`) | Lightweight JSON over WebSocket (collection-filtered) | Trusted upstream relay (no local MST verify) | Separate (`listReposByCollection` + `listRecords`) | Very low | Most small/medium custom AppViews; fast to implement |
| **Bluesky `Tap`** | Verified sync daemon / JSON events | **Full cryptographic MST & repo verification** | **Built-in automatic backfill** | Low–Medium | Apps needing trustless verification & turnkey historical backfill |
| **Raw Relay Firehose** (`subscribeRepos`) | DAG-CBOR + CAR blocks | Full local verification | Manual | High (full network volume) | Large-scale infrastructure, Relays, and multi-collection indexers |

> [!TIP]
> **Start with Jetstream or `Tap`, not raw `subscribeRepos`.**
> Filtering by `wantedCollections=org.example.app.*` on Jetstream cuts network traffic by >99.9% compared to the raw Bluesky firehose. If you want cryptographic verification and built-in backfill without writing a backfill worker yourself, run `Tap` alongside your AppView.

---

## 4.2 Four Mandatory Ingestion Reliability Patterns

A toy WebSocket listener works on your laptop and silently corrupts data in production. Implement these four patterns from the start:

### 1. Persistent Contiguous Cursors (`time_us`)
- Persist the latest **contiguously committed** `time_us` (microsecond Unix timestamp) to your database periodically (e.g., every 2 seconds or every N events) and cleanly on `SIGTERM`. When processing events concurrently across different DIDs, never advance the saved cursor past an older in-flight event that has not yet committed—otherwise a crash silently skips that event on restart.
- On reconnect, pass `?cursor=<last_time_us - 5_000_000>` (a 5-second overlap window) to avoid dropping events at restart boundaries.
- Make every upsert/delete handler **strictly idempotent** (`INSERT ... ON CONFLICT DO UPDATE` / `DELETE WHERE uri = ?`) and share **one pure record-to-row projection function** across live upserts, firehose ingestion, and bulk importers (using `COALESCE(excluded.cid, existing.cid)` so metadata re-projections never erase a confirmed PDS CID).

### 2. Per-DID Event Ordering (`PerDidEventQueue`)
- Never fire concurrent `async` database writes for the same `did`! If a user creates and immediately updates or deletes a record within milliseconds, parallel handlers can apply the `create` *after* the `delete`, leaving zombie rows.
- Partition work with a lightweight in-memory promise chain keyed by `did` (`Map<string, Promise<void>>`): different users process concurrently, while events for the same user execute strictly in order.

### 3. Relay & PDS Historical Backfill
A live WebSocket stream only shows events occurring *after* your server started (or within Jetstream's short replay window). To populate existing users or recover from long downtime:
1. Query the relay's `com.atproto.sync.listReposByCollection?collection=org.example.app.item` to discover every DID with records in your collection.
2. Enqueue each DID into a durable **`background_jobs`** table (with `status`, `attempts`, `next_run_at`, and `last_error`) so crashes never lose progress.
3. For each DID, resolve their PDS endpoint and paginate `com.atproto.repo.listRecords` into the same idempotent upsert handler used by your live ingestor.
4. Rate-limit backfill requests politely per PDS host to avoid triggering 429 bans.

### 4. Handling `#identity` and `#account` Lifecycle Events
Legacy `#tombstone` and `#migrate` firehose events are **deprecated**. Your ingestor must handle the modern event kinds:
- **`kind: "identity"`:** User changed their handle or migrated PDS (`did`, `handle`, `seq`). Invalidate cached handle/DID-doc entries and update your `actors` table after bidirectional verification.
- **`kind: "account"`:** Account status changed (`active: false` with `status: "deactivated" | "suspended" | "takendown" | "deleted"`).
  - If `deleted`: purge the user's indexed records from public views.
  - If `deactivated`, `suspended`, or `takendown`: immediately hide their indexed content from public queries while retaining tombstones/state in case `active: true` returns later.

---

## 4.3 Confirmed PDS-First Publication & Read-Your-Own-Writes Consistency

Even with Jetstream's low latency (~100–500 ms), if a user saves an edit and your UI immediately reloads from the AppView, the firehose event might not have landed yet. At the same time, writing to the AppView *before* the PDS confirms the mutation risks phantom records that never existed on the network.

Use a **confirmed PDS-first publication protocol**:
1. **Write to the PDS first with `swapRecord` preconditions:** Pass `swapRecord: null` on create (fails if the key already exists) and `swapRecord: expectedCid` on update/delete so concurrent edits across devices or tabs fail cleanly with `InvalidSwap` instead of silently clobbering.
2. **Project into the AppView only after PDS confirmation:** Once the PDS returns `{ uri, cid }`, immediately run your shared idempotent projection into the AppView DB and return `{ uri, cid }` to the client for instant read-your-own-writes UX.
3. **Converge idempotently on firehose arrival:** When the identical commit arrives via Jetstream 200 ms later, the firehose acts as the authoritative convergence layer—confirming the CID and propagating deletes cleanly across all derived tables (nodes, edges, routes, secondary indexes).

---

## 4.4 Bounded SQLite Queries & Reversible Bulk Migrations

Two common production failure modes appear as soon as an AppView grows beyond a few hundred records:

### 1. Keep Graph & Search Queries Strictly Bounded
Never call `listAllRecords()` or scan every edge in a workspace inside a query endpoint—even if the API response only returns 10–15 items:
- **Validate query bounds before SQLite:** Parse `depth`, `limit`, `maxNodes`, `maxBytes`, and seed counts as finite integers within hard bounds and return `400` on invalid inputs.
- **Cover neighbor lookups with indexes & assert `EXPLAIN QUERY PLAN` in CI:** Add composite indexes for `(workspace_uri, target_slug)`, `(source_uri, relation)`, and `(target_uri, relation)`, and verify in automated tests that `EXPLAIN QUERY PLAN` reports `USING INDEX` (zero full-table `SCAN`).
- **Bound traversal & response bytes:** Use indexed frontier BFS with per-node fan-out caps, global visit budgets, and strict UTF-8 serialized byte budgets. Return explicit `no_match` or `budget_exceeded` states instead of silently falling back to unrelated recent items or stripping caveats to fit a budget.

### 2. Manifest-Driven, Reversible Corpus Migrations
When importing an existing static site, wiki, or archive into ATProto records:
- **Default to `--target dry-run`:** Require explicit `--did`, `--pds`, and environment-sourced credentials (never CLI `--password` flags) for live writes. Emit a versioned migration manifest containing a canonical `planDigest`, mutually exclusive input accounting (`inputs = mapped + redirects + deferred + failed`), collision checks (case/Unicode NFC/generated routes), and a redacted public route map.
- **Scope partial updates safely:** On partial or `--limit` runs, replace derived edges/links **only** for the imported `source_uri` rows—never clear workspace-wide edges—and never infer deletion from an absent file or partial run.
- **Use destination-reconciled atomic checkpoints:** Scope sync state files to `(did, service, workspaceUri, dataset)`, write checkpoints via temp-file-then-rename, reconcile actual remote records before retrying after a crash or lost acknowledgment, and halt safely on remote CID conflicts or corrupt state files.
- **Watch real-world corpus quirks:** Real Markdown archives often contain UTF-8 BOMs (`\uFEFF`) or leading blank lines before `---` YAML frontmatter; test your parser on full corpora in dry-run mode before touching a live PDS.

---

## 4.5 Exposing Standard `/xrpc/*` Endpoints & `/.well-known/did.json`

Don't trap your AppView behind undocumented custom `/api/*` REST routes alone. Exposing standard XRPC endpoints makes your app a first-class ATProto citizen:

1. **Publish query/procedure Lexicons** under your namespace (e.g., `org.example.app.getItem`, `org.example.app.listItems`, `org.example.app.searchItems`).
2. **Mount `/xrpc/<nsid>` routes** returning JSON matching those Lexicons and standard ATProto error envelopes (`{ "error": "InvalidRequest", "message": "..." }`).
3. **Serve `GET /.well-known/did.json`** so your AppView has a resolvable `did:web:app.example.org` identity and supports standard `atproto-proxy` routing from any user's PDS:

```json
{
  "@context": ["https://www.w3.org/ns/did/v1"],
  "id": "did:web:app.example.org",
  "service": [
    {
      "id": "#example_appview",
      "type": "ExampleAppView",
      "serviceEndpoint": "https://app.example.org"
    }
  ]
}
```

With `did.json` in place, any ATProto client can send `atproto-proxy: did:web:app.example.org#example_appview` to the user's PDS and call your AppView's XRPC queries with verified Service Auth automatically.

---

## 4.6 Multi-Instance & Federation Hygiene

Because your app is open source, other communities will deploy their own instances using the **same Lexicons**. Design for a healthy multi-instance ecosystem:
- **Indexing Mode Config:** Give operators a simple config switch:
  - `network` (index all public records for your Lexicons across the ATProto network),
  - `registered-only` (index only DIDs who signed into or opted into this instance), or
  - `allowlist` (index only specific institutional/community DIDs).
- **Respect User Visibility Opt-Outs:** Allow users to unindex/hide their content from a specific instance and toggle search-engine crawl directives (`<meta name="robots" content="noindex, nofollow">`) per space or per item.
- **No Lock-In on Server Moves:** Because records live on the user's PDS, moving from Instance A to Instance B is simply signing into Instance B (which backfills their DID) and optionally unindexing from Instance A.

---

**Next:** [Chapter 5: Non-Public Data, Atproto Spaces & Server-Hosted Private Boundaries](05-non-public-data-and-spaces.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
