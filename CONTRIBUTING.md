# Contributing to the AT Protocol Web Application Guide

Thank you for helping keep this handbook accurate, practical, and up to date for both human developers and AI coding agents!

## What Makes a Great Contribution

- **Spec updates:** Updating chapters when ATProto specifications (OAuth, Lexicons, Spaces, Firehose/Tap) move from beta to stable or introduce breaking changes.
- **Real-world operational lessons:** Concrete cost numbers, security edge cases, failure modes, and hosting recipes tested in production.
- **Clarity & accessibility:** Plain-language explanations that help developers new to ATProto make sound decisions without jargon overload.
- **Skill improvements:** Tightening the progressive-disclosure decision tree or checklists in `skills/atproto-web-app-guide/` without bloating context.

## Local Verification

This repository has **zero external npm dependencies** and requires only Node.js 20+:

```bash
# Validate links, versions, dates, and SKILL.md YAML frontmatter
npm run validate

# Build the standalone HTML handbook
npm run build:html

# Optionally build the PDF locally (requires Chrome, Chromium, or Edge)
npm run build:pdf
```

## Versioning & Metadata Updates

- `package.json` holds the canonical `version`, `guideMetadata.lastUpdated`, and `guideMetadata.specSnapshot`.
- When making substantive content updates to a chapter, update its `Last Updated` date in the chapter metadata banner and add an entry to `CHANGELOG.md`.
- For tagged releases (`vX.Y.Z`), bump `package.json`, sync `README.md` and `skills/atproto-web-app-guide/SKILL.md`, update `CHANGELOG.md`, and verify `npm run check` passes.

## AI-Assisted Contribution Policy

We welcome thoughtful human + AI collaboration under three rules (inspired by `bluesky-social/atproto`):

1. **Disclose:** State clearly in your PR description if AI tools were used to draft, research, or edit content.
2. **Follow `AGENTS.md`:** AI-assisted changes are held to the exact same accuracy, vendor-neutrality, and verification standards as human-written changes.
3. **Verify Every Claim:** Contributors are responsible for verifying that every ATProto NSID, OAuth parameter, Lexicon rule, pricing figure, and URL is real and current—never submit unverified or hallucinated specifications.

## Pull Request Scope

- Keep PRs focused (e.g., one chapter update, one new pattern, or one script fix).
- For large structural changes or new chapters, open a GitHub Issue first to align on scope.
