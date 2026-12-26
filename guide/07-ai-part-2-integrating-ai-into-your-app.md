# Chapter 7: AI Integration Part 2 — Embedding AI Inside Your ATProto App

> **Version:** `0.2.2` · **Last Updated:** `2026-12-26` · **ATProto Snapshot:** `Late 2026` · **Maturity:** `Mixed (Production + Experimental noted)`

Chapter 6 covered letting users' *external* AI agents interact with your app. This chapter tackles a harder question: **What if you want built-in AI features directly inside your web app**—such as summarizing articles, suggesting alt text, tutoring students, drafting structured fields, or running an in-app assistant?

The moment your web app calls an LLM directly, you face three immediate problems: **inference bills**, **API key security**, and **abuse isolation**.

---

## 7.1 Never Put Shared API Keys in Browser Code

It bears repeating because it happens constantly in prototype SPAs:
- **Never** bundle an OpenAI, Anthropic, Google, or OpenRouter API key into frontend JavaScript or static build env vars (`VITE_*` / `NEXT_PUBLIC_*`). Automated scrapers extract exposed keys within minutes and drain your account.
- Even asking users to paste a raw, uncapped personal API key into browser `localStorage` is risky: any XSS bug or over-privileged browser extension on that origin can exfiltrate the key.

---

## 7.2 The Four Production & Experimental AI Integration Tiers

Choose the pattern that matches your audience, budget, and compliance needs:

| Tier / Pattern | Maturity | Who Pays Inference? | Key Security | Setup Friction | Best For |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **Tier 1: Thin App / Institutional AI Gateway** (Cloudflare Worker / LiteLLM + ATProto Auth) | **Production** | App host or sponsoring institution | **Highest** (keys never leave server) | **Zero** for end users | Schools, classrooms, community hubs, managed SaaS, predictable caps |
| **Tier 2: OpenRouter OAuth PKCE (BYOK)** | **Production** | End user (prepaid, credit-capped) | High if short-lived + server-proxied; Medium if browser-stored | Low–Medium (1 OAuth click + OpenRouter credits) | Power users, independent researchers, \$0-inference-cost open-source apps |
| **Tier 3: Local In-Browser WebGPU / Local Ollama** | **Production (small models)** | **\$0** (runs on user's hardware) | **Highest** (data never leaves device) | Low (WebGPU) / Medium (Ollama) | Offline privacy-first tasks: alt-text drafts, tagging, short summaries, embeddings |
| **Tier 4: Browser Capability Routers** (e.g., Port Authority `MessagePort`) | **Experimental** | User or router host | Mixed (protects raw key string, not spend abuse or XSS on router origin) | High (third-party storage partitioning friction) | Strictly optional adapter for untrusted sandboxed interactive widgets—**not** a primary production dependency |

---

## 7.3 Deep Dive: Tier 1 — Thin AI Gateway (+ Optional Stateless Witness Proxy)

For schools, organizations, and hosted open-source apps where you want **zero setup friction** and **ironclad cost control**, run a thin AI Gateway (e.g., a single Cloudflare Worker or lightweight route on your AppView):

1. **Authenticate with ATProto:** Browser sends its session cookie or short-lived `com.atproto.server.getServiceAuth` JWT.
2. **Authorize & Cap:** Gateway verifies membership (e.g., active user, enrolled cohort, or `memberspace` role) and enforces hard **per-DID daily/monthly token & dollar budgets** plus a strict **model allowlist** (routing routine tasks to inexpensive fast models).
3. **Abuse Isolation:** Pass a salted, anonymized per-user hash in the upstream provider's `user` / `safety_identifier` field (supported by OpenRouter, OpenAI, etc.) so one user triggering a safety block does not ban the entire organization's API account.
4. **System-Prompt Integrity:** Enforce task-specific system instructions server-side so users cannot hijack an educational or app-specific endpoint as a general free chatbot.

### Optional Pattern: Stateless Witness Proxy (Process Verification)

In educational portfolios, research workflows, or verifiable journalism, a user may want cryptographic proof of *how* an AI conversation unfolded (for example, demonstrating genuine iterative dialogue rather than copy-pasting fabricated logs):

```mermaid
flowchart LR
  B[User Browser] -- "1. Prompt + prevTurnHash + Auth" --> W[Stateless Witness Proxy]
  W -- "2. Transient Forward (No Key Storage)" --> LLM[Upstream LLM Provider]
  LLM -- "3. Model Completion" --> W
  W -- "4. DRISL-CBOR SHA-256 Hash Chain + Ed25519 Signature" --> B
  B -- "5. Store Signed Transcript Blob" --> PDS[User PDS]
```

- The Witness Proxy forwards the request (using either the school's gateway key or the user's transient OAuth token held only in RAM, never logged), hashes `{ prompt, completion, prevTurnHash }` deterministically, signs a compact receipt with an **Ed25519** key published in the proxy's `did:web` document, and discards the payload.
- The user stores the resulting signed transcript on their own PDS and shares it only when they choose to submit or publish process evidence.

---

## 7.4 Deep Dive: Tier 2 — OAuth-Based BYOK & Provider Realities (Late 2026)

If you are a solo open-source maintainer who cannot subsidize inference costs for thousands of users, **OAuth-based Bring Your Own Key (BYOK)** is vastly friendlier than raw copy-pasted API keys—but provider support varies sharply:

| Provider / Flow | Late 2026 Reality | Practical Verdict |
| :--- | :--- | :--- |
| **OpenRouter OAuth PKCE** | Production-ready today. Works even from static web apps to issue a user-controlled, credit-capped, expiring API key across hundreds of models (Claude, GPT, Gemini, open weights). | **Best open BYOK option.** Request short expirations and low spend caps; avoid storing long-lived keys in unprotected `localStorage` (prefer session-only memory or server-encrypted cookies). |
| **Sign in with ChatGPT** | Launched in late 2026 for participating third-party developer/partner apps, allowing users to spend ChatGPT subscription limits. | **Not generally open for arbitrary self-serve web apps** and consumer subscription ToS may restrict third-party proxy forwarding (incompatible with Witness Proxies). |
| **Google Gemini OAuth** | Targets Google Cloud / AI Studio developer projects rather than a consumer "spend my personal subscription in any web app" flow. | Viable for **institutional Google Workspace / GCP deployments**, too complex for casual individual BYOK onboarding. |

---

## 7.5 Deep Dive: Tier 3 — Local In-Browser & Self-Hosted Models (\$0)

For small, bounded tasks (generating image alt-text suggestions, classifying tags, extracting keywords, client-side text-to-speech, or basic proofreading), you can avoid cloud inference altogether:
- **WebGPU / WebAssembly in-browser models** (e.g., Transformers.js / WebLLM): Zero server cost and complete privacy, though initial model downloads (hundreds of MB to 2+ GB) and mobile RAM limits make them best as an opt-in power feature.
- **Local Ollama / OpenAI-compatible localhost endpoint:** Power users running local models can point your app (via local companion or CORS-enabled localhost config) at `http://127.0.0.1:11434`.

---

## 7.6 Why Experimental Browser Key Routers Should Stay Optional

Experimental architectures such as **Port Authority** (`port-authority.dev`) use cross-origin iframes and `MessagePort` channels to lend AI capabilities to untrusted web apps without exposing the raw API key string. While clever for sandboxing untrusted micro-widgets, **do not make them your primary production auth path**:
1. **High-value router origin:** Any XSS flaw on the router origin—or any malicious browser extension with broad host permissions—can still hijack stored credentials.
2. **Spend abuse:** Even without reading the raw key, a buggy or hostile widget can burn through spend caps unless tightly attenuated.
3. **Browser partitioning friction:** Modern third-party storage partitioning and popup blockers (especially in Safari and managed school Chromebooks) break silent iframe handshakes, forcing constant popup prompts.

**Practical recommendation:** Build on **Tier 1 (Thin AI Gateway)** for managed/institutional use and **Tier 2 (OpenRouter OAuth PKCE)** + **Tier 3 (Local Models)** for zero-cost open-source deployments. Keep experimental capability routers strictly as optional adapters for untrusted embedded widgets.

---

**Next:** [Chapter 8: Security, Anti-Abuse, Low-Burnout Moderation & Governance](08-security-anti-abuse-and-moderation.md)

---

*Edited by [Doug Holton](https://bsky.app/profile/edtechdev.bsky.social) (`@edtechdev.bsky.social`) · Public Domain ([CC0 1.0](../LICENSE)) · Generated with AI assistance using Gemini (Google DeepMind) via Google Antigravity.*
