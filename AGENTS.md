# AGENTS.md — AI Contributor Instructions

This repository contains the **AT Protocol Web Application Guide** (a 10-chapter open-source handbook in `guide/`), a progressive-disclosure AI Agent Skill in `skills/atproto-web-app-guide/`, and zero-dependency Node.js validation/PDF build scripts in `scripts/`.

## Commands

Run from the repository root (Node.js 20+ required, no `npm install` needed):

- `npm run validate` — Checks metadata consistency (version & date against `package.json`), internal relative Markdown links, `SKILL.md` YAML frontmatter, and chapter structure.
- `npm run build:html` — Compiles the full handbook into `dist/atproto-web-app-guide.html`.
- `npm run build:pdf` — Compiles HTML and renders `dist/atproto-web-app-guide.pdf` using local Chrome/Chromium/Edge.
- `npm run check` — Runs `validate` and `build:html` (same checks run in CI).

## Hard Constraints

1. **Keep the guide vendor-neutral and app-agnostic.** Use generic example domains and NSIDs (`example.org`, `com.example.*`, `org.example.*`). Do not tie guidance to unreleased or proprietary applications.
2. **Never leave stale dates or mismatched versions.** When updating `package.json` version or `guideMetadata.lastUpdated`, update `README.md`, `CHANGELOG.md`, `skills/atproto-web-app-guide/SKILL.md`, and affected chapter headers, then verify with `npm run validate`.
3. **Mark specification maturity honestly.** Distinguish `Stable` ATProto specifications from `Public Beta` (e.g., Atproto Spaces) and `Experimental` patterns. Never present access control as end-to-end encryption (E2EE).
4. **Never include real personal email addresses, secrets, tokens, or real user DIDs/credentials** in examples or templates.
5. **Preserve zero-dependency scripts.** Keep `scripts/validate.mjs` and `scripts/build-book.mjs` working with built-in Node.js modules so contributors and CI don't require external package installs.
6. **Stamp AI attribution trailers on every AI-assisted commit.** Include structured Git trailers at the bottom of the commit message:
   ```text
   AI-Model: <model-name>
   AI-Role: <authoring | revision | research | tooling>
   AI-Agent: <agent-harness>
   ```
7. **Sync rule:** Any PR that changes scripts, directory layout, or conventions must update `AGENTS.md` in the same PR.

## Deeper References

- Contribution guidelines & AI disclosure policy: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Release history & versioning rules: [`CHANGELOG.md`](CHANGELOG.md)
- Bundled AI Agent Skill: [`skills/atproto-web-app-guide/SKILL.md`](skills/atproto-web-app-guide/SKILL.md)
