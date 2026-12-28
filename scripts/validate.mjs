#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
}

function warn(msg) {
  warnings.push(msg);
}

function readUtf8(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

function collectMarkdownFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'dist') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectMarkdownFiles(fullPath, acc);
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      acc.push(fullPath);
    }
  }
  return acc;
}

// 1. Load canonical package.json metadata
const pkg = JSON.parse(readUtf8('package.json'));
const version = pkg.version;
const lastUpdated = pkg.guideMetadata?.lastUpdated;
const specSnapshot = pkg.guideMetadata?.specSnapshot;

if (!/^\d+\.\d+\.\d+/.test(version)) {
  fail(`package.json version "${version}" is not valid SemVer.`);
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(lastUpdated || '')) {
  fail(`package.json guideMetadata.lastUpdated "${lastUpdated}" must be YYYY-MM-DD.`);
}
if (!specSnapshot) {
  fail('package.json guideMetadata.specSnapshot is missing.');
}

// 2. Check version sync in README.md, CHANGELOG.md, and SKILL.md
const readme = readUtf8('README.md');
if (!readme.includes(`\`${version}\``)) {
  fail(`README.md must reference current guide version \`${version}\`.`);
}
if (!readme.includes(`\`${lastUpdated}\``)) {
  fail(`README.md must reference current Last Updated date \`${lastUpdated}\`.`);
}
if (!readme.includes(`releases/download/v${version}/atproto-web-app-guide-v${version}.pdf`)) {
  fail(`README.md must link to the current release PDF (atproto-web-app-guide-v${version}.pdf).`);
}
if (!readme.includes(`releases/download/v${version}/atproto-web-app-guide-v${version}.html`)) {
  fail(`README.md must link to the current release HTML (atproto-web-app-guide-v${version}.html).`);
}

const changelog = readUtf8('CHANGELOG.md');
if (!changelog.includes(`## [${version}]`)) {
  fail(`CHANGELOG.md must contain a heading for "## [${version}]".`);
}

// 3. Validate SKILL.md YAML frontmatter for all bundled skills
for (const skillRel of [
  'skills/atproto-web-app-guide/SKILL.md',
  'skills/atproto-adversarial-review/SKILL.md',
]) {
  const skillPath = path.join(rootDir, skillRel);
  if (!fs.existsSync(skillPath)) {
    fail(`Missing required AI Agent Skill at ${skillRel}`);
  } else {
    const skillContent = fs.readFileSync(skillPath, 'utf8');
    const fmMatch = skillContent.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fmMatch) {
      fail(`${skillRel} is missing YAML frontmatter (--- ... ---).`);
    } else {
      const fm = fmMatch[1];
      for (const field of ['name:', 'description:', 'version:', 'updated:']) {
        if (!fm.includes(field)) {
          fail(`${skillRel} YAML frontmatter is missing "${field}".`);
        }
      }
      if (!fm.includes(version)) {
        fail(`${skillRel} frontmatter version must match package.json (${version}).`);
      }
    }
  }
}

// 4. Validate all 12 chapters (11 core chapters + Appendix A)
const guideDir = path.join(rootDir, 'guide');
if (!fs.existsSync(guideDir)) {
  fail('Missing guide/ directory.');
} else {
  const chapters = fs
    .readdirSync(guideDir)
    .filter((f) => /^\d{2}-.*\.md$/.test(f))
    .sort();

  if (chapters.length !== 12) {
    fail(`Expected 12 numbered chapters in guide/ (11 core chapters + Appendix A), found ${chapters.length}.`);
  }

  for (let i = 0; i < chapters.length; i++) {
    const file = chapters[i];
    const expectedPrefix = String(i + 1).padStart(2, '0') + '-';
    if (!file.startsWith(expectedPrefix)) {
      fail(`Chapter numbering gap: expected prefix "${expectedPrefix}", found "${file}".`);
    }
    const content = fs.readFileSync(path.join(guideDir, file), 'utf8');
    if (!/^#\s+.+/m.test(content)) {
      fail(`guide/${file} is missing a top-level H1 heading.`);
    }
    if (!content.includes('**Version:**') || !content.includes('**Last Updated:**') || !content.includes('**ATProto Snapshot:**')) {
      fail(`guide/${file} is missing required metadata banner (**Version:**, **Last Updated:**, **ATProto Snapshot:**).`);
    }
    if (!readme.includes(`guide/${file}`)) {
      fail(`README.md Table of Contents is missing a link to guide/${file}.`);
    }
  }
}

// 5. Validate internal relative Markdown links and privacy hygiene across all .md files
const mdFiles = collectMarkdownFiles(rootDir);
const linkRegex = /!?\[[^\]]*\]\(([^)]+)\)/g;
const emailRegex = /\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;

for (const absFile of mdFiles) {
  const relFile = path.relative(rootDir, absFile).replaceAll('\\', '/');
  const raw = fs.readFileSync(absFile, 'utf8');
  // Strip fenced code blocks when checking links/emails
  const withoutCode = raw.replace(/```[\s\S]*?```/g, '');

  for (const match of withoutCode.matchAll(linkRegex)) {
    const targetRaw = match[1].trim().split(/\s+/)[0];
    if (
      targetRaw.startsWith('http://') ||
      targetRaw.startsWith('https://') ||
      targetRaw.startsWith('mailto:') ||
      targetRaw.startsWith('#')
    ) {
      continue;
    }
    const [targetPath] = targetRaw.split('#');
    if (!targetPath) continue;
    const resolved = path.resolve(path.dirname(absFile), targetPath);
    if (!fs.existsSync(resolved)) {
      fail(`Broken relative link in ${relFile}: "${targetRaw}" -> ${path.relative(rootDir, resolved)}`);
    }
  }

  for (const match of withoutCode.matchAll(emailRegex)) {
    const domain = match[1].toLowerCase();
    const allowedDomains = ['example.org', 'example.com', 'example.net', 'bsky.social', 'users.noreply.github.com'];
    if (!allowedDomains.includes(domain)) {
      warn(`Potential non-example email in ${relFile}: ${match[0]}`);
    }
  }
}

if (warnings.length > 0) {
  console.log('\nWarnings:');
  for (const w of warnings) console.log(`  - ${w}`);
}

if (errors.length > 0) {
  console.error('\nValidation FAILED:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `Validation PASSED (${mdFiles.length} markdown files checked, version ${version}, updated ${lastUpdated}).`
);
