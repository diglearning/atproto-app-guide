# Chapter 9: Local-First UX, Offline Sync, Dev PDS Testing & Accessibility

> **Version:** `0.2.2` · **Last Updated:** `2026-12-26` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

Great ATProto architecture is invisible to end users. Everyday visitors do not care about DIDs, Lexicons, CAR files, or Jetstream cursors—they care that the app loads instantly, works on flaky Wi-Fi, doesn't lose their writing, works with a keyboard and screen reader, and makes signing in painless.

---

## 9.1 Plain-Language Onboarding (Hide Protocol Jargon)

One of the fastest ways to lose non-technical users is putting protocol internals on the home page or login screen.

| Avoid Saying to Everyday Users | Say Instead |
| :--- | :--- |
| *"Authenticate via ATProto OAuth 2.1 with your DID/PDS"* | *"Sign in with your Bluesky or AT Protocol handle (e.g., `alice.bsky.social`)"* |
| *"Records are stored as CBOR in your PDS repository"* | *"You own your content—your data stays in your personal account and works across compatible apps"* |
| *"Select your Lexicon NSID collection"* | *"Choose an item type (Note, Bookmark, Event, Recipe)"* |
| *"Subscribe to the AppView Jetstream relay"* | *"Live updates"* |

### Practical Onboarding UX Patterns
- **Handle Typeahead:** As the user types a handle on the login form, query public actor typeahead (`app.bsky.actor.searchActorsTypeahead`) to show avatar + handle autocomplete and prevent typos.
- **Friendly "New Here?" Path:** Offer a clear secondary path for users who don't have an account yet (linking to a PDS signup flow or your instance's invite redemption screen).
- **Keep Technical Docs One Click Away:** Put ATProto, Lexicon, and developer details on a dedicated `/about` or `/developers` page rather than cluttering the landing page.

---

## 9.2 Local-First UX & Offline Sync Queues (PWA)

Network latency to a remote PDS (or riding a train with spotty connectivity) should never discard a user's work.

### Architecture for an Offline-Resilient ATProto PWA
1. **Service Worker App Shell (`sw.js`):**
   - Cache static assets (`Cache-First` with versioned cache keys) and recently viewed read pages (`Stale-While-Revalidate`).
   - **Never** cache authenticated private API responses or OAuth callbacks in shared service worker caches (`Network-Only` for `/oauth/*`, `/api/auth/*`, and `Cache-Control: private` routes).
2. **IndexedDB Optimistic Sync Queue:**
   - When the user creates, edits, or deletes a record while offline (or if a PDS write fails with a transient 5xx/network error), persist the mutation locally in **IndexedDB** (`{ id, action, collection, rkey, payload, baseCid, queuedAt, status }`).
   - Render the change optimistically in the UI with a subtle *"Saved locally · Syncing when online"* badge.
   - Listen for `window.addEventListener('online', ...)` (plus exponential backoff retries) to flush queued writes to the PDS in FIFO order.
3. **Conflict Handling with `swapRecord` (`cid`):**
   - Pass the record's previous `cid` (`swapRecord`) when updating from an offline queue. If the record changed on another device while offline, catch the `InvalidSwap` error and show a clean side-by-side merge/keep-both prompt rather than silently overwriting the remote version.
4. **Progressive Quick Capture (PWA Share Target & Bookmarklet):**
   - Register `share_target` in `manifest.webmanifest` so mobile users can share URLs directly from their browser or social apps into your PWA's quick-importer.

---

## 9.3 Isolated Local Dev PDS Testing

Never run automated integration tests or prototype experiments against real public ATProto accounts or production PDSes!

### Recommended Local Dev Loop
1. **Run a Local Dev PDS** (either the official `@atproto/pds` in Docker or a lightweight local mock PDS implementing `com.atproto.repo.*`, `com.atproto.server.*`, OAuth loopback, and a local WebSocket event stream on `http://127.0.0.1:2583`).
2. **Bind Everything to `127.0.0.1`:** Follow RFC 8252 loopback rules consistently across your Dev PDS (`127.0.0.1:2583`), AppView (`127.0.0.1:3001`), and frontend (`127.0.0.1:5173`).
3. **Seed Realistic Test Fixtures:** Include a one-command seed script that creates 2–3 local test accounts (owner, contributor, blocked user), sample records across every Lexicon type, and edge cases (long Unicode text, missing optional fields, deleted records).
4. **Automated Smoke & E2E Tests:** Test full round-trips—OAuth sign-in → PDS write → firehose ingestion → AppView search → mutual-block enforcement—entirely offline in CI without touching external networks.

---

## 9.4 Accessibility Standards (WCAG 2.2 AA)

Accessible web apps are faster, clearer, and legally compliant for schools, universities, and public institutions. Build WCAG 2.2 AA habits into your component library from the start:

- **Color Contrast & Curated Themes:** Guarantee ≥ **4.5:1** contrast for body text and ≥ **3:1** for large text and UI controls across both Light and Dark modes (plus optional high-contrast / dyslexic-friendly font settings).
- **Full Keyboard Navigation:** Every modal, dropdown, command palette, sidebar toggle, and editor toolbar must be operable via `Tab`, `Shift+Tab`, `Enter`, `Space`, and `Escape`—with visible `:focus-visible` rings and proper focus trapping/restoration.
- **Semantic Landmarks & Headings:** Use `<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`, a "Skip to main content" link, and one logical `<h1>`–`<h4>` outline per page.
- **Mandatory Image Alt Text:** Require meaningful `alt` text (or an explicit *"Decorative image"* checkbox) in upload forms and Lexicon image embeds; optionally offer local or gateway AI alt-text drafts that the author reviews.
- **Live Regions for Async States:** Announce offline sync status, save confirmations, search result counts, and validation errors via `aria-live="polite"` (or `"assertive"` for urgent errors).
- **Timezone-Safe Dates:** Store timestamps in ISO-8601 UTC on the PDS, format date-only fields (`YYYY-MM-DD`) without timezone shifting (so `"2026-12-24"` doesn't render as Dec 23 or Dec 25 in different time zones), and format full timestamps in the viewer's locale.

---

**Next:** [Chapter 10: Hosting, DevOps, Observability, Backups & Release Engineering](10-hosting-devops-backups-and-releases.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
