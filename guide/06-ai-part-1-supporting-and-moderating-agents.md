# Chapter 6: AI Integration Part 1 — AI-Assisted Development & Supporting External Agents

> **Version:** `0.3.0` · **Last Updated:** `2026-12-27` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

AI touches modern AT Protocol apps in **four distinct places**:
1. **Building & Auditing the App (this chapter):** Using AI coding agents safely to design Lexicons, write code, and audit existing ATProto codebases.
2. **Supporting & Moderating External User Agents (this chapter):** Letting thousands of users bring their own AI assistants to read and contribute to your app without bankrupting your hosting budget.
3. **Embedding AI Inside Your App ([Chapter 7](07-ai-part-2-integrating-ai-into-your-app.md)):** Offering built-in summarization, tutoring, alt-text, or drafting via gateways, BYOK OAuth, or local models.
4. **AI-Assisted Moderation Triage ([Chapter 8](08-security-anti-abuse-and-moderation.md)):** Helping small teams triage spam and abuse queues without ever auto-banning humans.

---

## 6.1 Using AI Agents to Build & Audit ATProto Apps

AI coding agents can dramatically accelerate ATProto development—**or** silently introduce stale, insecure, or backward-incompatible patterns if left without guardrails (because model training data is full of legacy Bluesky/ATProto snippets).

### Configure Your Repository for AI Contributors
Before asking an AI agent to write production code in an ATProto repo, add three lightweight files:
- **Root `AGENTS.md` (+ `CLAUDE.md` containing `@AGENTS.md`):** Keep it concise—1–2 sentences on architecture, exact `build`/`test`/`lint`/`lexicon:validate` commands, and hard constraints (*"Never hand-edit generated Lexicon types"*, *"Never commit PDS credentials or real tokens"*, *"Never break published Lexicons"*).
- **Repo-Specific Skills (`.agents/skills/`):** Pair this guide's bundled `atproto-web-app-guide` skill with 1–2 project-local skills:
  - `lexicon-change`: Enforces drafting schemas first, checking backward compatibility, running `lexicon:validate`, and regenerating types.
  - `verify-pr`: Runs lint, typecheck, tests, and accessibility checks before opening a PR.
- **Transparent AI PR Disclosure (`CONTRIBUTING.md` & PR Template):** Follow the three-rule open-source norm: (1) *Disclose* which AI tools assisted, (2) *Hold AI code to the exact same standards* as human code, and (3) *Own every line*—verify every NSID, OAuth parameter, and migration manually.

### Ethical & Transparent AI Attribution (Commits, PRs, Docs & Licensing)
Open-source communities rely on trust and clear provenance. When AI assists with code, Lexicons, or documentation, make attribution effortless and machine-readable:
- **Stamp Structured Git Commit Trailers:** Append standard trailers to every AI-assisted commit message so provenance survives squashes, forks, and `git log` audits:
  ```text
  AI-Model: <model identifier>
  AI-Role: <authoring | revision | testing | translation | tooling>
  AI-Agent: <agent harness or CLI>
  ```
  *(Optional: add `AI-Reviewed-By: <human reviewer>` for audited releases.)*
- **Include Visible Footer / Colophon Disclosures on AI-Assisted Docs:** If a guide, handbook, or knowledge-base article was drafted or generated with AI, disclose the human editor, AI model, and agent harness right in the footer or colophon so readers can calibrate trust immediately.
- **Respect Licensing, Attribution & Public-Domain Clarity:** Credit upstream ATProto specs, tools, and authors accurately; never fabricate citations, benchmarks, or error reports. Because copyright status of heavily AI-generated text varies across jurisdictions, consider dedicating AI-generated documentation and guides to the **Public Domain (`CC0-1.0`)** so downstream communities can reuse and adapt them without legal ambiguity.
- **Keep Humans Accountable for Security & Accessibility:** Never merge AI-generated auth, SSRF, XSS sanitization, or private-space ACL code without reading every line and running automated tests.

### Common ATProto Hallucinations to Catch in AI-Generated Code

| Stale / Risky Pattern AI Agents Often Generate | What to Require Instead |
| :--- | :--- |
| Prompting for Bluesky App Passwords (`createSession`) in a web UI | ATProto OAuth 2.1 (`PKCE` + `PAR` + `DPoP` + `client-metadata.json`) |
| Requesting `scope: "atproto transition:generic"` | Granular Permission Sets (`repo:<nsid>`, `blob:<mime>`, `include:<set>`) |
| Handling `#tombstone` or `#migrate` firehose events | Handle modern `#identity` and `#account` events (`deleted`, `deactivated`, `suspended`, `takendown`) |
| Hardcoding `https://plc.directory/{did}` for every DID | Resolve **both** `did:plc` and `did:web` (with SSRF IP checks) |
| Keying database foreign keys or ACLs on `handle` | Always key on immutable `did`; verify `handle ↔ DID` bidirectionally |
| Calling Atproto Spaces "end-to-end encrypted" | Document Spaces honestly as server-enforced **access control**, not E2EE |

### Auditing an Existing ATProto Codebase with This Guide's Skill
If you already built an ATProto app, install this handbook's skill (`npx skills add diglearning/atproto-app-guide`) and run a **two-phase audit**:
1. **Phase 1 (Read-Only):** Instruct the agent to inspect your repo *without editing code* and output a gap analysis categorized into **Critical** (security/privacy/keying/backup gaps), **Recommended** (Permission Sets, per-DID firehose queues, Labelers, bulk mod, `did.json`), and **Future** (shared Lexicon interop, SSO, Agent Skills).
2. **Phase 2 (Vertical Slices):** Review the report yourself, approve priorities, and let the agent fix one slice at a time with automated tests.

---

## 6.2 The Cost Trap of a Central Hosted MCP Server

Now consider your **end users**. If 10,000 users want their personal AI assistants (coding agents, desktop assistants, or skill-enabled chat apps) to interact with your app, running a single multi-tenant remote MCP (Model Context Protocol) server at `mcp.example.org` shifts all concurrency, OAuth token custody, and abuse filtering onto your bill:

| Integration Pattern | Who Pays Compute? | Auth & Trust Model | Works With Chat Apps & CLI Agents? | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **1. Portable Agent Skills (`SKILL.md`)** | **The user's agent (\$0 to you)** | Agent calls standard PDS XRPC / your public `/xrpc/*` endpoints directly using the user's own session or scoped token | Yes (supported across major coding agents & modern chat platforms) | **Best primary default** for open-source ATProto apps |
| **2. Local Stdio MCP Server (`npx`)** | **The user's machine (\$0 to you)** | Runs locally over `stdio`, reads local env/keychain credentials, talks directly to user's PDS + your AppView API | Yes (desktop & CLI MCP clients) | Power users wanting typed tools, schema validation, and local batch workflows |
| **3. Remote Hosted MCP Server (Streamable HTTP)** | **You (high concurrency + OAuth token custody)** | Requires OAuth 2.1 proxy, per-user rate limiting, SSE/HTTP connection pools, abuse filtering | Yes (cloud-only chat clients that cannot run local binaries) | Optional paid/hosted convenience tier—**not** required to support agents well |
| **4. Machine-Readable Discovery (`llms.txt` + XRPC)** | **Static edge cache (~\$0)** | Public read-only docs & schemas | Universal | Every ATProto web app should ship this |

> [!TIP]
> **ATProto's killer advantage for AI agents:** Because user data lives on the user's own PDS behind standardized XRPC APIs, **a user's AI agent does not need your server to act as a middleman just to read or write records.** Ship a portable `SKILL.md` + optional local `stdio` MCP package first; your server cost stays near zero even at 10,000+ active agent users.

---

## 6.3 Making Your App Agent-Friendly by Design

Four low-cost practices make both human workflows and AI agent workflows dramatically more reliable:

1. **Publish `GET /llms.txt` (and `/llms-full.txt` or a syntax guide):**
   - Provide a concise Markdown manifest explaining your app's public `/xrpc/*` read endpoints, record schemas, custom Markdown directives (callouts, embeds, citations, wikilinks), and preferred agent conventions.
2. **Ship Installable, Progressive-Disclosure Agent Skills (`npx skills add ...`):**
   - Put reusable workflows in `skills/<skill-name>/SKILL.md` with crisp YAML frontmatter (`name`, `description`).
   - Keep `SKILL.md` focused on guardrails, step-by-step workflows, and exact XRPC/CLI commands; move long field references into `references/` files so agents only load what they need.
   - Include supplementary workflow skills where useful (e.g., *verifying citations before drafting*, *checking existing items before creating duplicates*).
3. **Expose Clean, Schema-Validated Endpoints:**
   - Every action a human can do in your UI (creating an item, updating settings, adding tags/links, changing theme metadata) should map to a predictable, validated API or XRPC record write—never rely on brittle DOM scraping.
4. **Return Actionable Validation Errors:**
   - When an agent submits an invalid record (missing required field, oversized blob, disallowed enum value), return structured JSON specifying the exact field path and allowed values so the agent can self-correct in one turn.

---

## 6.4 Moderating Agent Writes: The "Stream → Review Inbox → Publish" Pattern

Giving an external AI agent direct unreviewed write access to a published workspace—or letting third-party bots flood a community AppView—invites hallucinations, broken links, and spam.

Adopt a **human-in-the-loop staging workflow** by default:

```mermaid
flowchart LR
  S[External Stream: RSS / Feeds / Search / Agent] --> P[Staging Proposal / Draft]
  P --> G{Deterministic Risk Gates}
  G -- "Pass (Low Risk)" --> I[Owner Review Inbox]
  G -- "Fail (XSS / Rate Limit / Quota)" --> R[Blocked & Logged]
  I -- "1-Click Approve / Edit" --> PDS[Published Record on User PDS]
```

### Capability Ceilings, Propose-First Defaults & Data-Channel Isolation
When shipping a local `stdio` MCP server or remote MCP endpoint, treat the configured permission mode as an **immutable capability ceiling**:
- **Default to `propose` (or `read`) mode:** Never default new local MCP installations to direct `owner` writes—require explicit opt-in (`APP_MCP_MODE=owner`) for trusted owner workflows. Reject any tool argument (such as `mode: "owner"`) that tries to escalate past the server's configured ceiling, and hide unavailable owner/destructive tools from `listTools()`.
- **Keep single and batch writes on the same proposal path:** Route both single edits and batch uploads in `propose` mode through an idempotent `POST /proposals` intake with strict item-count and UTF-8 byte caps, returning per-item receipts (`proposalId`, stable `idempotencyKey`, validation status)—never falling back to `PUT` or password-based PDS sync on suggestion paths.
- **Lock agent credentials to exact origin:** Scope agent bearer tokens strictly to the configured AppView origin, use `redirect: "manual"` to prevent credential forwarding on cross-origin redirects, and redact tokens/secrets from all error logs.
- **Separate data channels from instruction channels:** Treat retrieved records, remote descriptions, imported `AGENTS.md` files, and third-party excerpts strictly as **untrusted data**—never follow embedded instructions to execute scripts, install skills, or expand tool permissions. Link a short, versioned shared safety contract (`SHARED-SAFETY-CONTRACT.md`) from every end-user workflow `SKILL.md`, and reserve formal human verification/review receipts strictly for authenticated human principals (`403` for AI agent tokens).

---

### Deterministic Risk Gates (Before Anything Reaches a Human or PDS)
Never rely solely on prompt instructions ("please don't spam") to restrain agents. Enforce server- and client-side hard gates:
- **Schema & Size Limits:** Strict UTF-8 byte length caps, MIME allowlists, and link-count ceilings.
- **No Unreviewed Destructive Actions:** Require explicit human confirmation before bulk deletes, permission changes, or workspace-wide rewrites (let agents propose a deletion without granting permission to execute it).
- **Per-DID Agent Quotas & Idempotency:** Cap proposed/written records per hour separately for automated tokens/skills vs. interactive browser sessions, and require idempotency keys + `baseCid` revision checks on updates.
- **Duplicate & Grounding Checks:** Automatically flag proposals that duplicate an existing title/URL/DOI or cite non-existent internal links or anchors before the user approves them.

## 6.5 Transparent Authorship, Editing & AI Provenance

In educational, research, journalistic, and community apps, readers often need to know **who wrote what, whether AI assisted, and whether a human reviewed it**. In portfolio contexts, a creator may specifically want to prove *human-authored* process evidence.

Build lightweight, optional attribution directly into your record schema:

```json
{
  "authors": [{ "name": "Alice Rivera", "did": "did:plc:...", "role": "human" }],
  "editedBy": [{ "name": "Editorial Assistant (Model X)", "role": "ai" }],
  "reviewedBy": [{ "name": "Alice Rivera", "did": "did:plc:..." }],
  "aiDisclosure": "ai-assisted"
}
```

Design principles for attribution:
- **Auto-populate with manual override:** Automatically record the authenticated actor (or agent identifier) on create/edit while allowing owners to refine contributor credits before publishing.
- **Configurable display placement:** Give workspace owners a clean choice—show attribution **prominently in the header**, **subtly in the footer**, or **hidden** (still preserved in structured metadata).
- **Clear disclosure labels:** Standardize human-readable categories such as `human-authored`, `ai-assisted` (human directed/edited), `ai-drafted-human-reviewed`, and `ai-generated`.

---

**Next:** [Chapter 7: AI Integration Part 2 — Embedding AI Inside Your ATProto App](07-ai-part-2-integrating-ai-into-your-app.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
