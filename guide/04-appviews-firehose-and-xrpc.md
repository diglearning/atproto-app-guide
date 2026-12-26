# Chapter 4: AppViews, Firehose Ingestion, Backfill & Standard XRPC

> **Version:** `0.2.2` · **Last Updated:** `2026-12-26` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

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

### 1. Persistent Resumable Cursors (`time_us`)
- Persist the latest processed `time_us` (microsecond Unix timestamp) to your database periodically (e.g., every 2 seconds or every N events) and cleanly on `SIGTERM`.
- On reconnect, pass `?cursor=<last_time_us - 5_000_000>` (a 5-second overlap window) to avoid dropping events at restart boundaries.
- Make every upsert/delete handler **strictly idempotent** (`INSERT ... ON CONFLICT DO UPDATE` / `DELETE WHERE uri = ?`) so replayed events are harmless.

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

## 4.3 Read-Your-Own-Writes Consistency

Even with Jetstream's low latency (~100–500 ms), if a user saves an edit and your UI immediately reloads from the AppView, the firehose event might not have landed yet.

Solve this cleanly with **optimistic local indexing**:
- When your BFF/AppView proxies or observes a user's PDS write (returning `{ uri, cid }`), immediately upsert that record into your local AppView DB (and return it to the client).
- When the identical event arrives via Jetstream 200 ms later, your idempotent upsert sees the same `cid` and updates cleanly without duplicate entries.

---

## 4.4 Exposing Standard `/xrpc/*` Endpoints & `/.well-known/did.json`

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

## 4.5 Multi-Instance & Federation Hygiene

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
