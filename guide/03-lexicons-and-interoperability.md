# Chapter 3: Lexicon Design, Versioning & Cross-App Interoperability

> **Version:** `0.4.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

In ATProto, **Lexicons** are public, machine-readable JSON schemas (identified by reverse-domain NSIDs like `org.example.wiki.page`) that define your record types, XRPC queries, and procedures. Unlike an internal SQL table you can alter at midnight, records written to users' PDSes live forever across thousands of independent servers.

Treat every published Lexicon as a **public API contract**.

---

## 3.1 NSID Naming & Repository Layout

- **Reverse-Domain Authority:** Use a domain you actually control (e.g., `org.example.notes.entry`). Never squat under `app.bsky.*` or `com.atproto.*`.
- **Group by Domain / Capability:** Keep related schemas under one namespace prefix (e.g., `org.example.app.document`, `org.example.app.collection`, `org.example.app.getDocument`).
- **Store Lexicons in Git:** Place canonical Lexicon JSON files in a top-level `lexicons/` directory matching their NSID path:
  ```text
  lexicons/
  └── org/
      └── example/
          └── app/
              ├── document.json
              ├── collection.json
              └── getDocument.json
  ```
- **Validate in CI:** Run automated schema validation (`@atproto/lexicon` or `goat lex lint`) on every pull request so malformed schemas never merge.

---

## 3.2 Backward Compatibility Rules (Non-Negotiable)

Once real users store records matching a Lexicon on their PDS, breaking changes corrupt historical data and fracture third-party clients.

| Change Type | Safe in Same NSID? | Rule |
| :--- | :---: | :--- |
| Add a new **optional** field | Yes | Old records remain valid; readers supply sensible defaults |
| Relax a constraint (e.g., raise `maxLength`) | Yes | Existing records remain valid |
| Add a new value to an **open** `knownValues` enum | Yes | Readers must tolerate unknown string values |
| Add a new **required** field | **No** | Breaks validation of all existing records |
| Rename or remove an existing field | **No** | Breaks existing readers/writers; deprecate instead |
| Narrow a field's type (e.g., `string` → `integer`) | **No** | Create a new field name or publish a new NSID (`...V2`) |
| Change a record's `key` type (`tid` → `any`) | **No** | Breaks URI assumptions across indexes |

> [!WARNING]
> **Never edit generated TypeScript/Go Lexicon types by hand.** Always edit the source JSON under `lexicons/` and regenerate types via your build script.

### Pre-Freeze Runtime Validator Traps (Catch Before v1!)

Hand-written runtime validators (such as Zod schemas) routinely diverge from ATProto's Lexicon rules in ways that silently corrupt user repos or break forward compatibility once records live on the network:

1. **Never strip unknown fields:** Zod `z.object(...)` strips unrecognized keys by default! If an edit flow does `read → parse → putRecord`, it will **permanently erase** optional fields added by newer clients or sibling apps. Add `.passthrough()` to every record and nested object schema, and make union types discriminated on `$type` (`z.discriminatedUnion("$type", ...)`) with an open `{ $type: string }` fallback so future union variants survive round-trips.
2. **Never close `knownValues` with `z.enum(...)`:** Lexicon `knownValues` are **open** enums. Validating them with closed `z.enum(...)` causes deployed AppViews to drop entire records whenever a newer client adds a value. Validate `knownValues` as bounded UTF-8 strings and normalize at the app boundary: display fields fall back to a default, while security/visibility fields (`visibility`, `accessMode`) **fail closed** to the most restrictive setting.
3. **Never default visibility fail-open to `"public"`:** Require `visibility` explicitly on public container schemas, default database columns to the most restrictive private value, and ensure private-space schemas always inject their private visibility during parsing.
4. **Enforce DAG-CBOR integer-only numbers:** The ATProto data model forbids floating-point numbers. Use `z.number().int()` everywhere in runtime validators and document that decimal values (ratings, coordinates, effect sizes) must be stored as strings.
5. **Pair `maxGraphemes` with 3–4× `maxLength` before freezing:** Adding `maxGraphemes` or array `maxLength` caps *after* v1 is a tightening (breaking) change. Set sensible `maxGraphemes` on human display strings (titles, descriptions, alt text) and explicit `maxLength` caps on every array before publishing v1.
6. **Check ATProto `format`s and reuse canonical defs:** Validate `at-uri`, `cid`, `did`, `datetime`, `language` (BCP-47), and `uri` (rejecting `javascript:`/`data:` and embedded credentials). Reuse canonical `com.atproto.repo.strongRef` rather than redefining `{ uri, cid }`, avoid naming taxonomy fields `facets` (which collides mentally with `app.bsky.richtext.facet` byte ranges), and mark third-party contributor/reviewer DIDs as **unverified claims** in your UI unless they match the repository owner or an endorsed workspace member.
7. **Require DNS proof before routing `customDomain`:** A `customDomain` string inside a user's PDS record is only an unverified claim. Store verified domains in a separate `UNIQUE`-indexed column populated only after verifying a DNS TXT record (e.g., `_yourapp.<domain> = <ownerDid>`).

---

## 3.3 Record Design Best Practices

1. **Choose the right Record Key (`rkey`) & preserve identity across renames:**
   - `tid` (Timestamp Identifier): Best default for posts, notes, annotations, bookmarks, and editable pages—naturally time-ordered, collision-free, and **stable when titles or slugs change**.
   - `literal:self`: Best for per-account singleton settings or profiles.
   - `any` (validated slug): Useful for named collections or fixtures, but **never mint a brand-new `at://` URI just because a user renamed a slug or changed a type**. Keep the existing `rkey` immutable and store durable slug-to-URI redirect mappings in your AppView so old bookmarks, backlinks, and external citations never break.
2. **Validate `maxLength` in UTF-8 bytes—not JavaScript UTF-16 `.length`:**
   - ATProto Lexicon `maxLength` constraints are enforced in **UTF-8 bytes**, while JavaScript `string.length` counts UTF-16 code units. A 40,000-character CJK or emoji-rich document has `.length === 40_000` yet exceeds a `120_000`-byte Lexicon limit!
   - Always measure string limits with `new TextEncoder().encode(str).byteLength` identically across client forms, AppView validators, and bulk importers. **Never silently truncate** oversized payloads—fail cleanly with exact byte diagnostics or use an explicit blob-backed overflow design.
3. **Use `strongRef` (`{ uri, cid }`) for verifiable citations:** When referencing another record where immutability matters (annotations, reviews, moderation reports), store both its `at://` URI and content hash (`cid`).
4. **Always include `createdAt` (ISO-8601 UTC datetime):** Even if your `rkey` is a `tid`, an explicit `createdAt` field makes sorting, imports, and human inspection reliable.
5. **Use ATProto Blobs for binary media:** Never base64-encode images or audio inside JSON records. Upload via `com.atproto.repo.uploadBlob`, store the resulting `blob` reference (with `accept` MIME allowlist and `maxSize`), and require accessible `alt` text on image fields.
6. **Avoid unbounded arrays inside a single record:** A record holding 10,000 comments or tags will hit PDS record size limits and cause write conflicts. Model one-to-many links as separate records pointing to the parent `uri` (like `app.bsky.feed.like` points to a post).
7. **Require explicit owner-authored bindings for cross-repository shorthand links:** If your app lets users write shorthand references to another user's collection or workspace (e.g., `[[alias/item]]`), **never** resolve the alias by scanning global slugs by recency—that allows anyone on the network to hijack a popular alias. Store an explicit owner-authored binding/mount record mapping `alias → targetWorkspaceUri` (with optional pinned `cid` for drift detection) and check target visibility/blocks before resolving.

---

## 3.4 Publishing Lexicon Authority via DNS

Make your Lexicons discoverable across the ATProto network:
1. Publish your Lexicon JSON schemas as `com.atproto.lexicon.schema` records in an official DID repository controlled by your project.
2. Add a DNS TXT record at `_lexicon.<namespace>.<domain>` (for example, `_lexicon.app.example.org`) containing `did=did:plc:...`.
3. Tools like `goat lex publish` automate publishing and verification. Once DNS authority is wired, any developer, validator, or explorer can resolve your schemas directly from the network.

---

## 3.5 Cross-App Interoperability: Shared Community Lexicons

One of ATProto's biggest superpowers is that **a user's data can appear seamlessly in multiple apps**. Before inventing a brand-new record type from scratch, check whether an active community Lexicon already exists:

| Domain | Shared / Ecosystem Lexicons (Late 2026) | Interoperability Pattern |
| :--- | :--- | :--- |
| **Longform Publishing & Docs** | `site.standard.document`, `site.standard.publication` | Dual-publish public articles/pages so readers across Standard-compatible apps discover them |
| **Bookmarks & Reading Lists** | `community.lexicon.bookmarks.bookmark` | Write standard bookmark records + optional app-specific sidecar annotation record for rich fields |
| **Events & Calendars** | `community.lexicon.calendar.event`, `.rsvp`, `community.lexicon.location.*` | Emit/ingest standard events so community calendars and RSVP apps interoperate automatically |
| **Web Annotations & Highlights** | `at.margin.*` (W3C Web Annotation selectors) | Reuse W3C `TextQuoteSelector` semantics for interoperable highlights and marginalia |
| **Books & Reading Logs** | `buzz.bookhive.*` | Import/map reading shelves without forcing users to re-enter libraries |
| **Social Graph & Blocks** | `app.bsky.graph.follow`, `app.bsky.graph.block` | Respect existing follows and mutual blocks (see [Chapter 8](08-security-anti-abuse-and-moderation.md)) |

### The Dual-Publish + Sidecar Pattern

You do **not** have to give up rich app-specific features to be interoperable:
- **Sidecar Enrichment:** Write the minimal shared record (e.g., `community.lexicon.bookmarks.bookmark`) using the same `rkey` (or linking via `subject` URI) alongside your app's richer custom record (`org.example.app.annotation`). Other apps read the bookmark; your app renders the full metadata.
- **Opt-In Dual-Publishing:** Let users toggle *"Also publish public documents to `site.standard.document`"* so their public writing automatically federates to publishing aggregators without forcing drafts or specialized records into generic schemas.
- **Ingest Without Lock-In:** Support importing or displaying records from sibling community collections read-only (with attribution) before asking users to migrate data.
- **Auditing an existing app for interop?** Even if your app already uses custom Lexicons, you do *not* need a breaking schema rewrite to interoperate: keep your primary records untouched, add opt-in dual-publishing to a shared schema (such as `site.standard.document` or `community.lexicon.bookmarks.bookmark`), and start recognizing incoming links/records from sibling apps.

---

## 3.6 Portable Non-ATProto Exports

True user freedom means users can also leave the ecosystem cleanly. Pair ATProto PDS storage with standard file exports:
- **Markdown + YAML Frontmatter (`.zip`)** for notes, wikis, and documents (preserving wikilinks and images).
- **RSS / Atom feeds** for public streams and collections.
- **JSON-LD / Schema.org** on public HTML pages for search engines and archival crawlers.

---

**Next:** [Chapter 4: AppViews, Firehose Ingestion, Backfill & Standard XRPC](04-appviews-firehose-and-xrpc.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
