# Chapter 2: Identity, OAuth 2.1, Sessions & Cross-Subdomain SSO

> **Version:** `0.5.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

Identity is the foundation of AT Protocol's portability. Getting handles, DIDs, and OAuth 2.1 right from day one prevents painful database migrations and security incidents later.

---

## 2.1 Handles vs. DIDs: The Golden Rule

Every ATProto account has two identifiers:
- **Handle** (e.g., `alice.example.org` or `alice.bsky.social`): Human-friendly, **mutable**. Users change handles whenever they move domains or rebrand.
- **DID** (`did:plc:...` or `did:web:...`): Cryptographically backed, **immutable**.

> [!IMPORTANT]
> **Prompt for handles. Store DIDs. Display freshly resolved handles.**
> Never use a handle as a database primary key, foreign key, ownership check, or ACL entry. Always key tables and permissions on the user's `did`.

### Supporting Both `did:plc` and `did:web`

A common bug in early ATProto apps is hardcoding resolution against `https://plc.directory/{did}`. Always support **both** blessed DID methods uniformly:
- `did:plc:<hash>` → resolve via PLC directory (`https://plc.directory/<did>`).
- `did:web:<domain>` → resolve via `https://<domain>/.well-known/did.json` (with SSRF protections; see [Chapter 8](08-security-anti-abuse-and-moderation.md)).

### Bidirectional Handle Verification

Never trust an unverified handle claim—especially during session registration or admin role binding:
1. Resolve handle → DID via DNS TXT (`_atproto.<handle>`) or HTTPS (`https://<handle>/.well-known/atproto-did`).
2. Resolve that DID's DID Document (verifying `doc.id === requestedDid` so a misbehaving resolver cannot substitute another DID) and verify the handle appears in `alsoKnownAs` (`at://<handle>`).
3. If the two sides disagree, display the raw DID (or an `"invalid handle"` badge) instead of letting someone spoof another user's domain—and **never** grant admin or moderator privileges based on an unverified handle supplied in a JSON request body.

---

## 2.2 OAuth 2.1: Never Ask for App Passwords in Web Apps

Legacy `com.atproto.server.createSession` with App Passwords grants broad account access and trains users to paste secrets into third-party websites. **Modern ATProto web apps must use ATProto OAuth 2.1**, which enforces:
- **PKCE (S256):** Prevents authorization code interception.
- **PAR (Pushed Authorization Requests):** Sends auth parameters server-to-server rather than exposing them in browser URLs.
- **DPoP (Demonstrating Proof-of-Possession):** Cryptographically binds access and refresh tokens to a client keypair so stolen bearer tokens cannot be replayed elsewhere.
- **CIMD (Client ID Metadata Document):** Your `client_id` is an HTTPS URL pointing to a static JSON document (`https://app.example.org/client-metadata.json`). No manual client registration with every PDS is required.

---

## 2.3 Choosing an OAuth Client Topology

| Pattern | Best For | Auth Method | Refresh / Session Lifetime | Trade-Off |
| :--- | :--- | :--- | :--- | :--- |
| **Public Browser Client** (`@atproto/oauth-client-browser`) | Tier 1 Static SPAs | `none` | Shorter unrefreshed browser sessions (commonly up to ~2 weeks with refresh rotation; DPoP keys live in browser IndexedDB) | Zero backend needed; users re-auth more often |
| **Client Assertion Backend / Token Mediating Backend (CAB / TMB)** | Static SPAs wanting longer sessions | `private_key_jwt` (via tiny signing endpoint) | Confidential-grade long sessions (months/year) | Adds a tiny stateless edge worker or serverless function for JWT assertions |
| **Confidential BFF Client** (`@atproto/oauth-client-node`) | Tier 3 & 4 Custom AppViews | `private_key_jwt` (ES256 JWK on server) | Long-lived sessions; server manages token refresh transparently | Tokens never touch browser JS; immune to XSS token theft |

### Example Confidential Client Metadata (`client-metadata.json`)

```json
{
  "client_id": "https://app.example.org/client-metadata.json",
  "client_name": "Example ATProto App",
  "client_uri": "https://app.example.org",
  "redirect_uris": ["https://app.example.org/oauth/callback"],
  "scope": "atproto repo:org.example.app.item repo:org.example.app.collection blob:image/*",
  "grant_types": ["authorization_code", "refresh_token"],
  "response_types": ["code"],
  "token_endpoint_auth_method": "private_key_jwt",
  "token_endpoint_auth_signing_alg": "ES256",
  "jwks_uri": "https://app.example.org/jwks.json",
  "dpop_bound_access_tokens": true,
  "application_type": "web"
}
```

### Granular Permission Sets Over `transition:generic`

> [!TIP]
> **Avoid `transition:generic` in new apps.**
> `transition:generic` asks users for blanket write access across their entire PDS repository. Modern ATProto OAuth supports **granular scopes and Lexicon Permission Sets** (`repo:<nsid>`, `blob:<mime>`, `rpc:<nsid>?aud=<did>`, or bundled `include:<permission-set-nsid>`). Requesting only the collections your app actually touches builds immediate user trust on the PDS consent screen.

---

## 2.4 Service Auth (`com.atproto.server.getServiceAuth`)

When a browser or third-party client needs to prove its identity to an AppView or auxiliary microservice *without* sharing PDS OAuth refresh tokens:
1. The client asks the user's PDS for a short-lived signed JWT (`com.atproto.server.getServiceAuth`) scoped to a specific audience (`aud: did:web:app.example.org`) and Lexicon method (`lxm: org.example.app.getPrivateFeed`).
2. The AppView verifies the JWT signature against the user's resolved DID public key (`#atproto` verification method, confirming `doc.id === iss`), requires exact `aud` and `lxm` matches, enforces `exp` (typically 60 seconds), and **records the single-use `jti` claim in persistent storage** (SQLite/Postgres/Redis, not process RAM alone) so a captured token cannot be replayed across worker instances or restarts.

This enables clean, stateless authentication across separate AppViews, upload proxies, and AI gateways.

---

## 2.5 Browser Sessions, Bearer Token Hygiene & Cross-Subdomain Suite SSO

For Tier 3 and Tier 4 BFF servers:
- **Fail-Closed Session Secrets:** Throw on startup outside `local` dev if `SESSION_SECRET` is missing or shorter than 32 random bytes—never fall back to a hardcoded string or derive the session signing key from another token. Also refuse to boot `ENV=local` when `BASE_URL` is a non-loopback public host.
- Store OAuth access/refresh tokens and DPoP keys **only on the server** (encrypted at rest or in a protected database table).
- Issue the browser a signed, opaque **`HttpOnly; Secure; SameSite=Lax`** session cookie (wrap cookie parsing in `try/catch` so malformed cookies never trigger 500s).
- **Global & Per-User Session Epochs:** Include both a global integer `session_epoch` and a **per-DID `user_epoch`** inside the signed cookie payload. Incrementing the global epoch invalidates all sessions during an incident; incrementing `user_epoch` immediately revokes all cookies for a single user on logout, password/handle reset, or moderator suspension—even before cookie TTL expires.
- **Separate Automation Tokens from Admin Tokens:** Never give an AI/automation bearer token blanket site-admin privileges or allow it to spoof arbitrary DIDs. Split credentials cleanly:
  - Proposal/automation bearer tokens: lowest privilege (e.g., propose-only).
  - Dedicated ops/admin bearer tokens: separate secret, ops-only.
  - Per-workspace scoped API tokens (`read | propose | edit`): stored hashed (SHA-256), never plaintext, revocable individually.
  - Compare every secret/token with constant-time `crypto.timingSafeEqual` (never `===`).
- **CSRF & Origin Hygiene:** Enforce `Origin` / `Sec-Fetch-Site` checks and require `application/json` (rejecting `text/plain` simple-request form posts) on all cookie-authenticated mutating routes (`POST`/`PUT`/`PATCH`/`DELETE`), and require exact same-origin `Origin` on OAuth Client Assertion Backend endpoints. Derive canonical callback origins strictly from configured `BASE_URL`—never from unvalidated `Host` or `X-Forwarded-Host` headers—and gate `X-Forwarded-For` IP extraction behind an explicit `TRUST_PROXY=true` flag.
- **Cross-Subdomain SSO (Tier 4 Suites):** Expose an optional environment variable such as `APP_COOKIE_DOMAIN=.example.org`.
  - Default (unset): cookie is host-only (safest for single-app installs).
  - Set to `.example.org`: signing in on `app1.example.org` automatically authenticates the user on `app2.example.org` and `auth.example.org` with zero extra login prompts.

---

## 2.6 Local Development Loopback Rules (RFC 8252)

ATProto OAuth servers treat `localhost` specially under RFC 8252:
- Use `http://127.0.0.1:<port>/oauth/callback` as the redirect URI (not `http://localhost:<port>`).
- Use `http://localhost?redirect_uri=...&scope=...` as the loopback `client_id` during local testing against public PDSes—or run an isolated local Dev PDS (see [Chapter 9](09-local-first-ux-and-accessibility.md)).
- **Strict Loopback Detection:** Check exact hostname equality (`hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]"`), **never** substring checks like `hostname.includes("localhost")` (which `evil-localhost.example` would match!). Default production browser builds to public OAuth mode and never auto-trigger OAuth redirects from unauthenticated query parameters.

---

## 2.7 Account Onboarding & Access Controls

A public sign-in button shouldn't force your server to accept unlimited unvetted registrations:
- **Sign-In vs. Server Access:** Any ATProto user has an account on their PDS, but your AppView controls *who gets write/indexing/hosting privileges* on your instance.
- **Safe Default for Self-Hosters:** Ship with **open sign-ins / self-registration configurable** (`open`, `invite-only`, or `allowlist-only`), defaulting new production deployments to `invite-only` or admin-approved until the operator configures rate limits and moderation.
- **Clear Account Creation Path (Multi-PDS Onboarding):** For newcomers without an ATProto account, show a plain-language *"New here? Create a free account"* flow offering 1-click OAuth signup cards (`prompt=create`) across trusted PDS providers—such as Bluesky (`bsky.social`), federated community PDSes, or your own organization's PDS—without drowning them in protocol terminology.
- **Optional Institutional PDS Allowlist & SSO Bridges:** Schools, universities, and organizations self-hosting their own PDS (e.g., an institutional PDS paired with OIDC/SAML SSO via Google Workspace or Microsoft Entra) may want all members on an institutional account. Expose an optional `ALLOWED_PDS_HOSTS` config (default: open to any PDS) so institutional operators can optionally restrict sign-in and account creation to their own PDS while keeping community deployments open to the entire Atmosphere.

---

**Next:** [Chapter 3: Lexicon Design, Versioning & Cross-App Interoperability](03-lexicons-and-interoperability.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
