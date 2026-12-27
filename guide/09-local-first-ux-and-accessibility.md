# Chapter 9: Local-First UX, Offline Sync, Dev PDS Testing & Accessibility

> **Version:** `0.3.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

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
### 4. Automated Verification Pyramid (Unit, Contract, Performance & Live Browser)
Combine fast deterministic tests with real-browser checks so protocol, security, and accessibility regressions cannot slip in:
- **Offline Multi-Actor E2E Acceptance Suite:** Test full round-trips—OAuth/session auth → conditional `swapRecord` PDS write → firehose ingestion → AppView search → cross-repo binding resolution → mutual-block & private-isolation enforcement—entirely offline in CI with zero external network or paid AI calls.
- **Role/Mode Contract Matrix:** Test your real HTTP handler and MCP transports across every role (`anonymous`, `reader`, `propose-agent`, `member`, `owner`, `moderator`) verifying hidden tools, `403`/`409` status codes, and zero unintended PDS mutations.
- **Query Plan & Bundle Budgets:** Assert `EXPLAIN QUERY PLAN` uses indexes on core queries, keep heavy optional UI bundles (rich code editors, diagram renderers, client-side WASM/TTS, admin panels) lazily code-split via dynamic `import()` so initial reader pages stay lightweight and zero-account friendly, and run a repeatable local benchmark + `VACUUM INTO` backup/restore integrity drill.
- **Live Browser Accessibility & Keyboard Audit:** Automated unit tests alone cannot catch Shadow-DOM focus drops or collapsed-`<details>` focus-trap escapes. Periodically run a real keyboard-only (`Tab`, `Shift+Tab`, `Enter`, `Arrow` keys, `Escape`) and Accessibility Tree audit in Chrome/Firefox/Safari (or via Chrome DevTools MCP) alongside manual screen-reader checks (NVDA, VoiceOver, Orca).

---

## 9.4 Accessibility Standards (WCAG 2.2 AA) & Real-Browser Pitfalls

Accessible web apps are faster, clearer, and legally compliant for schools, universities, and public institutions. Build WCAG 2.2 AA habits into your component library from the start—and watch closely for **Shadow-DOM and Web Component pitfalls** that often pass static audits yet break for real keyboard and screen-reader users:

- **Color Contrast & Curated Themes:** Guarantee ≥ **4.5:1** contrast for body text and ≥ **3:1** for large text and UI controls across both Light and Dark modes (plus optional high-contrast / dyslexic-friendly font settings), and verify every theme programmatically in unit tests.
- **Skip Links Across Shadow DOM & No-JS SSR:**
  - Provide a visually-hidden-until-focused `"Skip to main content"` link on **both** the SPA and no-JS SSR HTML pages targeting `<main id="main-content" tabindex="-1">`.
  - **Shadow-DOM pitfall:** Native `<a href="#main-content">` hash navigation frequently fails to move focus across ShadowRoot boundaries! Attach both `click` and `keydown` (`Enter`/`Space`) handlers that call `e.preventDefault()`, resolve `#main-content` inside the ShadowRoot, and call `main.focus()` + `main.scrollIntoView()`.
- **Airtight Modal Focus Management (`role="dialog" aria-modal="true"`):**
  - Move focus inside the dialog on open, trap both forward `Tab` and reverse `Shift+Tab` strictly inside the modal, dismiss on `Escape`, give every icon-only close button an explicit `aria-label` (wrapping `"✕"` in `<span aria-hidden="true">`), and ensure `aria-labelledby` points to an `id` inside the same ShadowRoot.
  - **Collapsed `<details>` trap pitfall:** Descendants inside a closed `<details:not([open])>` still appear in `querySelectorAll('input, button')` with non-`none` computed `display`! Filter out descendants of closed `<details>` (except the direct `<summary>`) and zero-bounding-box elements when computing the first/last focusable element—otherwise forward `Tab` escapes behind the modal backdrop.
  - **Lazy-unmounted modal & transient-trigger focus-restore pitfall:** If a modal is conditionally unmounted on close (rather than toggled via `open=false`), call `restoreFocus()` from `disconnectedCallback()`. If the triggering control (such as a dropdown `menuitem`) unmounted before the modal closed, fall back to the persistent menu trigger button (or `<main>`) so focus never drops to `document.body`.
- **WAI-ARIA Combobox & Tablist Patterns:**
  - **Command palettes / typeahead search:** When focus stays in the search `<input>` while `ArrowDown`/`ArrowUp` highlights results, put `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded="true"`, `aria-controls="<listbox-id>"`, and dynamic `aria-activedescendant="<active-option-id>"` on the `<input>` so screen readers announce each result change.
  - **Tabs (`role="tablist"` / `role="tab"`):** Support `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard switching, apply **roving `tabindex`** (`0` on the active tab, `-1` on inactive tabs so Tab exits the tablist cleanly), and wrap tab content in `role="tabpanel"`.
- **Never Suppress Focus Rings Without a Replacement:** Avoid bare `outline: none` on inputs or links; always pair borderless inputs with a `:focus-within` / `:focus-visible` ring and include `a:focus-visible` on prose and inline links.
- **Mandatory Image Alt Text & Decorative Emoji Hygiene:** Require meaningful `alt` text (or an explicit *"Decorative image"* option) in upload forms and Lexicon image embeds; wrap decorative button emojis in `<span aria-hidden="true">` so screen readers announce clean action names.
- **Live Regions & Timezone-Safe Dates:** Announce offline sync status, save confirmations, search result counts, and validation errors via `aria-live="polite"` (or `"assertive"` for urgent errors). Store timestamps in ISO-8601 UTC on the PDS, format date-only fields (`YYYY-MM-DD`) without timezone shifting, and format full timestamps in the viewer's locale.

---

**Next:** [Chapter 10: Hosting, DevOps, Observability, Backups & Release Engineering](10-hosting-devops-backups-and-releases.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
