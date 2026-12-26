# Chapter 6: AI Integration Part 1 — Supporting & Moderating External AI Agents

> **Version:** `0.1.0` · **Last Updated:** `2026-12-26` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Stable`

Users increasingly bring their own AI assistants (coding agents, desktop assistants, browser copilots, and chat apps with skill support) to read, organize, summarize, and draft content inside their ATProto apps.

The central design challenge is: **How do you make your ATProto app effortless for thousands of users' AI agents to work with—without paying a massive hosting bill or letting runaway bots trash your community?**

---

## 6.1 The Cost Trap of a Central Hosted MCP Server

If 10,000 users want their AI assistants to interact with your app, your first instinct might be to run a single multi-tenant remote MCP (Model Context Protocol) server at `mcp.example.org`. Before doing that, weigh the hidden operational costs:

| Integration Pattern | Who Pays Compute? | Auth & Trust Model | Works With Chat Apps & CLI Agents? | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **1. Portable Agent Skills (`SKILL.md`)** | **The user's agent (\$0 to you)** | Agent calls standard PDS XRPC / your public `/xrpc/*` endpoints directly using the user's own session or scoped token | Yes (supported across major coding agents & modern chat platforms) | **Best primary default** for open-source ATProto apps |
| **2. Local Stdio MCP Server (`npx`)** | **The user's machine (\$0 to you)** | Runs locally over `stdio`, reads local env/keychain credentials, talks directly to user's PDS + your AppView API | Yes (desktop & CLI MCP clients) | Power users wanting typed tools, schema validation, and local batch workflows |
| **3. Remote Hosted MCP Server (Streamable HTTP)** | **You (high concurrency + OAuth token custody)** | Requires OAuth 2.1 proxy, per-user rate limiting, SSE/HTTP connection pools, abuse filtering | Yes (cloud-only chat clients that cannot run local binaries) | Optional paid/hosted convenience tier—**not** required to support agents well |
| **4. Machine-Readable Discovery (`llms.txt` + XRPC)** | **Static edge cache (~\$0)** | Public read-only docs & schemas | Universal | Every ATProto web app should ship this |

> [!TIP]
> **ATProto's killer advantage for AI agents:** Because user data lives on the user's own PDS behind standardized XRPC APIs, **a user's AI agent does not need your server to act as a middleman just to read or write records.** Ship a portable `SKILL.md` + optional local `stdio` MCP package first; your server cost stays near zero even at 10,000+ active agent users.

---

## 6.2 Making Your App Agent-Friendly by Design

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

## 6.3 Moderating Agent Writes: The "Stream → Review Inbox → Garden" Pattern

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

### Deterministic Risk Gates (Before Anything Reaches a Human or PDS)
Never rely solely on prompt instructions ("please don't spam") to restrain agents. Enforce server- and client-side hard gates:
- **Schema & Size Limits:** Strict field length caps, MIME allowlists, and link-count ceilings.
- **No Unreviewed Destructive Actions:** Require explicit human confirmation before bulk deletes, permission changes, or workspace-wide rewrites.
- **Per-DID Agent Quotas:** Cap proposed/written records per hour separately for automated tokens/skills vs. interactive browser sessions.
- **Duplicate & Hallucination Checks:** Automatically flag proposals that duplicate an existing title/URL or cite non-existent internal links before the user approves them.

---

## 6.4 Transparent Authorship, Editing & AI Provenance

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
