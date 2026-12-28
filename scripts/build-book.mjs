#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const args = new Set(process.argv.slice(2));
const htmlOnly = args.has('--html-only');
const versioned = args.has('--versioned');

const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version;
const lastUpdated = pkg.guideMetadata?.lastUpdated || new Date().toISOString().slice(0, 10);
const specSnapshot = pkg.guideMetadata?.specSnapshot || 'Late 2026';
const editorName = pkg.guideMetadata?.editor?.name || 'Doug Holton';
const editorHandle = pkg.guideMetadata?.editor?.blueskyHandle || '@edtechdev.bsky.social';
const editorUrl = pkg.guideMetadata?.editor?.blueskyUrl || 'https://bsky.app/profile/edtechdev.bsky.social';
const aiModel = pkg.guideMetadata?.aiDisclosure?.model || 'Gemini (Google DeepMind)';
const aiHarness = pkg.guideMetadata?.aiDisclosure?.harness || 'Google Antigravity';
const aiSummary =
  pkg.guideMetadata?.aiDisclosure?.summary ||
  `This guide was generated with AI assistance using ${aiModel} via ${aiHarness}, edited by ${editorName} (${editorHandle}).`;
const repoUrl = (pkg.repository?.url || 'https://github.com/diglearning/atproto-app-guide').replace(/\.git$/, '');

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/`[^`]*`/g, (m) => m.slice(1, -1))
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function renderInline(text) {
  // Preserve inline code spans first
  const codeSpans = [];
  let out = text.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSpans.length;
    codeSpans.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  out = escapeHtml(out);

  // Unescape markdown-escaped dollar signs (\$ -> $) used to avoid GitHub LaTeX math parsing
  out = out.replace(/\\\$/g, '$');

  // Links [label](url)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    let cleanHref = href.trim();
    // Rewrite internal chapter links to in-book anchors
    const chapterMatch = cleanHref.match(/(?:^|\.?\.\/|guide\/)(\d{2}-[^#)]+)\.md(?:#([^)]+))?$/);
    if (chapterMatch) {
      cleanHref = `#chapter-${chapterMatch[1].slice(0, 2)}`;
    }
    return `<a href="${cleanHref}">${label}</a>`;
  });

  // Bold, italic, strikethrough
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
  out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');

  // Restore inline code spans
  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSpans[Number(idx)]);
  return out;
}

function parseTableCells(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function markdownToHtml(md, chapterPrefix = '') {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  const headings = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code blocks
    const fenceMatch = line.match(/^```(\S*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      const cls = lang === 'mermaid' ? 'code-block mermaid-block' : 'code-block';
      const label = lang ? `<div class="code-lang">${escapeHtml(lang)}</div>` : '';
      html.push(`<div class="${cls}">${label}<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre></div>`);
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      html.push('<hr />');
      i++;
      continue;
    }

    // Headings
    const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const rawTitle = hMatch[2].trim();
      const id = chapterPrefix ? `${chapterPrefix}-${slugify(rawTitle)}` : slugify(rawTitle);
      headings.push({ level, title: rawTitle, id });
      html.push(`<h${level} id="${id}">${renderInline(rawTitle)}</h${level}>`);
      i++;
      continue;
    }

    // Blockquotes & GitHub-style alerts
    if (line.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      const alertMatch = quoteLines[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
      if (alertMatch) {
        const kind = alertMatch[1].toUpperCase();
        const firstRest = alertMatch[2] ? [alertMatch[2]] : [];
        const bodyLines = [...firstRest, ...quoteLines.slice(1)].filter(Boolean);
        html.push(
          `<aside class="callout callout-${kind.toLowerCase()}"><div class="callout-title">${kind}</div><p>${bodyLines
            .map(renderInline)
            .join('<br />')}</p></aside>`
        );
      } else {
        html.push(`<blockquote><p>${quoteLines.map(renderInline).join('<br />')}</p></blockquote>`);
      }
      continue;
    }

    // Tables
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]+\s*$/.test(lines[i + 1])
    ) {
      const headers = parseTableCells(line);
      i += 2; // skip header & divider
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(parseTableCells(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody>`;
      html.push(`<div class="table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        let itemText = lines[i].replace(/^\s*[-*]\s+/, '');
        i++;
        while (i < lines.length && /^\s{2,}[^\s-*]/.test(lines[i])) {
          itemText += ' ' + lines[i].trim().replace(/^>\s*/, '');
          i++;
        }
        items.push(`<li>${renderInline(itemText)}</li>`);
      }
      html.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        let itemText = lines[i].replace(/^\s*\d+\.\s+/, '');
        i++;
        while (i < lines.length && /^\s{2,}[^\s\d]/.test(lines[i])) {
          itemText += ' ' + lines[i].trim();
          i++;
        }
        items.push(`<li>${renderInline(itemText)}</li>`);
      }
      html.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i]) &&
      !/^#{1,4}\s/.test(lines[i]) &&
      !lines[i].startsWith('>') &&
      !/^---+$/.test(lines[i].trim()) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    html.push(`<p>${renderInline(paraLines.join(' '))}</p>`);
  }

  return { html: html.join('\n'), headings };
}

function findBrowserExecutable() {
  const candidates =
    process.platform === 'win32'
      ? [
          process.env.CHROME_PATH,
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? [
            process.env.CHROME_PATH,
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
          ]
        : [
            process.env.CHROME_PATH,
            '/usr/bin/google-chrome',
            '/usr/bin/google-chrome-stable',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/usr/bin/microsoft-edge',
          ];

  for (const candidate of candidates.filter(Boolean)) {
    if (fs.existsSync(candidate)) return candidate;
  }

  // Fallback PATH probe
  for (const bin of ['google-chrome', 'chromium', 'chromium-browser', 'msedge', 'chrome']) {
    const res = spawnSync(process.platform === 'win32' ? 'where' : 'which', [bin], { encoding: 'utf8' });
    if (res.status === 0 && res.stdout.trim()) {
      return res.stdout.trim().split(/\r?\n/)[0];
    }
  }
  return null;
}

// Extract the "Two Ways to Use This Guide", Quick Matrix, and AI Skill intro from README.md
const readmeRaw = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8');
function extractSection(md, headingText) {
  const escaped = headingText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^## ${escaped}\\r?\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm');
  const m = md.match(re);
  return m ? `## ${headingText}\n${m[1].trim()}` : '';
}

const introSectionsMd = [
  '# How to Use This Guide',
  extractSection(readmeRaw, 'Two Ways to Use This Guide'),
  extractSection(readmeRaw, 'Scope & Limitations'),
  extractSection(readmeRaw, 'Quick Architecture Decision Matrix'),
  extractSection(readmeRaw, 'Using This Guide with AI Coding Agents'),
]
  .filter(Boolean)
  .join('\n\n');

const introParsed = markdownToHtml(introSectionsMd, 'intro');

// Read all chapters
const guideDir = path.join(rootDir, 'guide');
const chapterFiles = fs
  .readdirSync(guideDir)
  .filter((f) => /^\d{2}-.*\.md$/.test(f))
  .sort();

const chapters = chapterFiles.map((file) => {
  const num = file.slice(0, 2);
  const raw = fs
    .readFileSync(path.join(guideDir, file), 'utf8')
    // Strip per-chapter standalone GitHub footer since the combined book has a running page footer + cover/closing colophon
    .replace(/\r?\n---\r?\n\r?\n\*Edited by \[Doug Holton\][\s\S]*?\*\s*$/, '\n');
  const parsed = markdownToHtml(raw, `ch${num}`);
  const titleHeading = parsed.headings.find((h) => h.level === 1);
  return {
    num,
    file,
    anchor: `chapter-${num}`,
    title: titleHeading ? titleHeading.title : file,
    sections: parsed.headings.filter((h) => h.level === 2),
    html: parsed.html,
  };
});

const tocItems = chapters
  .map((ch) => {
    const sub = ch.sections
      .slice(0, 6)
      .map((s) => `<li><a href="#${s.id}">${renderInline(s.title)}</a></li>`)
      .join('');
    const appendixMatch = ch.title.match(/^Appendix\s+([A-Z]):\s*(.*)$/i);
    const tocLabel = appendixMatch
      ? `<strong>Appendix ${appendixMatch[1].toUpperCase()}</strong> — ${renderInline(appendixMatch[2])}`
      : `<strong>Chapter ${ch.num}</strong> — ${renderInline(ch.title.replace(/^Chapter\s+\d+:\s*/i, ''))}`;
    return `<li class="toc-chapter"><a href="#${ch.anchor}">${tocLabel}</a>${sub ? `<ul class="toc-sub">${sub}</ul>` : ''}</li>`;
  })
  .join('\n');

const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AT Protocol Web Application Guide (v${escapeHtml(version)})</title>
  <style>
    :root {
      --ink: #17202a;
      --muted: #51606f;
      --border: #d8e1e8;
      --surface: #f6f8fa;
      --accent: #0f52ba;
      --accent-soft: #eef4fc;
      --warn-bg: #fff8e6;
      --warn-border: #d9822b;
      --danger-bg: #fef2f2;
      --danger-border: #c53030;
      --tip-bg: #eefaf2;
      --tip-border: #2f855a;
    }
    @page {
      size: letter;
      margin: 0.8in 0.75in 0.85in 0.75in;
      @top-right {
        content: "AT Protocol Web Application Guide · v${escapeHtml(version)}";
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 8.5pt;
        color: #6b7280;
      }
      @bottom-left {
        content: "Updated ${escapeHtml(lastUpdated)} · CC0 1.0 Public Domain · AI-generated (${escapeHtml(aiModel)} / ${escapeHtml(aiHarness)})";
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 7.5pt;
        color: #6b7280;
      }
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 8.5pt;
        color: #6b7280;
      }
    }
    @page :first {
      @top-right { content: normal; }
      @bottom-left { content: normal; }
      @bottom-right { content: normal; }
    }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: var(--ink);
      line-height: 1.58;
      font-size: 10.5pt;
      max-width: 860px;
      margin: 0 auto;
      padding: 24px;
      background: #ffffff;
    }
    @media print {
      body { max-width: none; padding: 0; font-size: 9.8pt; }
      a { color: var(--accent); text-decoration: none; }
    }
    .cover {
      min-height: 9in;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 1px solid var(--border);
      border-top: 8px solid var(--accent);
      border-radius: 8px;
      padding: 48px 44px;
      page-break-after: always;
      background: linear-gradient(180deg, #fafcff 0%, #ffffff 45%);
    }
    .cover-kicker {
      text-transform: uppercase;
      letter-spacing: 0.12em;
      font-size: 9pt;
      font-weight: 700;
      color: var(--accent);
      margin-bottom: 14px;
    }
    .cover h1 {
      font-size: 28pt;
      line-height: 1.15;
      margin: 0 0 18px 0;
      border: none;
      padding: 0;
      color: #0d1b2a;
    }
    .cover-subtitle {
      font-size: 12.5pt;
      color: var(--muted);
      max-width: 600px;
      margin: 0 0 28px 0;
    }
    .cover-meta {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 24px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 18px 20px;
      font-size: 9.5pt;
    }
    .cover-meta dt { color: var(--muted); font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.06em; }
    .cover-meta dd { margin: 2px 0 0 0; font-weight: 600; }
    .cover-footer { font-size: 8.8pt; color: var(--muted); border-top: 1px solid var(--border); padding-top: 14px; line-height: 1.5; }
    .doc-footer {
      margin-top: 28px;
      padding: 14px 16px;
      border-top: 2px solid var(--accent);
      background: var(--surface);
      border-radius: 4px;
      font-size: 8.6pt;
      color: var(--muted);
      break-inside: avoid;
    }
    .doc-footer p { margin: 4px 0; }
    .toc-page { page-break-after: always; }
    .toc-page h2 { margin-top: 0; margin-bottom: 10px; border-bottom: 2px solid var(--accent); padding-bottom: 6px; }
    .toc-list { list-style: none; padding-left: 0; margin: 0; }
    .toc-chapter { margin: 6px 0; break-inside: avoid; }
    .toc-chapter > a { font-size: 9.8pt; color: var(--ink); text-decoration: none; }
    .toc-sub { list-style: none; padding-left: 16px; margin: 2px 0 0 0; columns: 2; column-gap: 20px; }
    .toc-sub li { font-size: 8.2pt; line-height: 1.32; color: var(--muted); margin: 1.5px 0; break-inside: avoid; }
    .toc-sub a { color: var(--muted); text-decoration: none; }
    .toc-sub code { font-size: 7.6pt; }
    .chapter { page-break-before: always; }
    h1 {
      font-size: 20pt;
      line-height: 1.2;
      color: #0d1b2a;
      border-bottom: 2px solid var(--accent);
      padding-bottom: 8px;
      margin: 0 0 14px 0;
      page-break-after: avoid;
    }
    h2 {
      font-size: 13.5pt;
      color: #13315c;
      margin: 22px 0 8px 0;
      border-bottom: 1px solid var(--border);
      padding-bottom: 4px;
      page-break-after: avoid;
    }
    h3 { font-size: 11pt; color: #1b4332; margin: 16px 0 6px 0; page-break-after: avoid; }
    h4 { font-size: 10pt; color: var(--muted); margin: 12px 0 4px 0; page-break-after: avoid; }
    p { margin: 8px 0; }
    ul, ol { margin: 8px 0 10px 0; padding-left: 22px; }
    li { margin: 3px 0; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 8.8pt;
      background: var(--surface);
      padding: 1px 4px;
      border-radius: 3px;
      border: 1px solid #e5e9ef;
    }
    .code-block {
      margin: 10px 0 14px 0;
      border: 1px solid var(--border);
      border-radius: 6px;
      background: #f8fafc;
      overflow: hidden;
      break-inside: avoid;
    }
    .code-lang {
      font-size: 7.8pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      background: #edf2f7;
      padding: 3px 10px;
      border-bottom: 1px solid var(--border);
      font-weight: 600;
    }
    .code-block pre {
      margin: 0;
      padding: 10px 12px;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.42;
    }
    .code-block pre code {
      background: transparent;
      border: none;
      padding: 0;
      font-size: 8.2pt;
    }
    blockquote {
      margin: 10px 0;
      padding: 8px 14px;
      border-left: 4px solid var(--accent);
      background: var(--accent-soft);
      border-radius: 0 4px 4px 0;
      font-size: 9.5pt;
      break-inside: avoid;
    }
    blockquote p { margin: 0; }
    .callout {
      margin: 12px 0;
      padding: 10px 14px;
      border-left: 4px solid var(--accent);
      background: var(--accent-soft);
      border-radius: 0 5px 5px 0;
      break-inside: avoid;
    }
    .callout-title {
      font-weight: 700;
      font-size: 8.5pt;
      letter-spacing: 0.06em;
      margin-bottom: 4px;
      color: var(--accent);
    }
    .callout-warning { background: var(--warn-bg); border-left-color: var(--warn-border); }
    .callout-warning .callout-title { color: #9c5700; }
    .callout-caution { background: var(--danger-bg); border-left-color: var(--danger-border); }
    .callout-caution .callout-title { color: var(--danger-border); }
    .callout-tip { background: var(--tip-bg); border-left-color: var(--tip-border); }
    .callout-tip .callout-title { color: var(--tip-border); }
    .table-wrap { margin: 12px 0; overflow-x: auto; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.8pt;
      line-height: 1.4;
    }
    th, td {
      border: 1px solid var(--border);
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th { background: #eef2f7; font-weight: 700; color: #0d1b2a; }
    tr { break-inside: avoid; }
    hr { border: none; border-top: 1px solid var(--border); margin: 18px 0; }
  </style>
</head>
<body>
  <section class="cover">
    <div>
      <div class="cover-kicker">Open-Source Engineering Handbook</div>
      <h1>AT Protocol Web Application Guide</h1>
      <p class="cover-subtitle">
        Best practices, architecture trade-offs, security boundaries, AI integration patterns, and
        low-burnout operations for building open-source applications on the AT Protocol—from static
        sites to full-featured AppViews and multi-app suites.
      </p>
      <dl class="cover-meta">
        <div><dt>Edition / Version</dt><dd>v${escapeHtml(version)}</dd></div>
        <div><dt>Last Updated</dt><dd>${escapeHtml(lastUpdated)}</dd></div>
        <div><dt>Editor</dt><dd><a href="${escapeHtml(editorUrl)}">${escapeHtml(editorName)}</a> (${escapeHtml(editorHandle)})</dd></div>
        <div><dt>ATProto Ecosystem Snapshot</dt><dd>${escapeHtml(specSnapshot)}</dd></div>
        <div><dt>License</dt><dd>CC0 1.0 Universal (Public Domain)</dd></div>
        <div><dt>AI Generation</dt><dd>${escapeHtml(aiModel)} · ${escapeHtml(aiHarness)}</dd></div>
      </dl>
    </div>
    <div class="cover-footer">
      <strong>Source &amp; AI Agent Skill:</strong> <a href="${escapeHtml(repoUrl)}">${escapeHtml(repoUrl)}</a> (includes progressive-disclosure skill at <code>skills/atproto-web-app-guide/SKILL.md</code>).<br />
      <strong>AI Disclosure:</strong> ${escapeHtml(aiSummary)}
    </div>
  </section>

  <section class="toc-page">
    <h2>Table of Contents</h2>
    <ul class="toc-list">
      <li class="toc-chapter"><a href="#how-to-use"><strong>Start Here</strong> — How to Use This Guide, Scope &amp; Limitations, Decision Matrix &amp; AI Prompts</a></li>
      ${tocItems}
    </ul>
  </section>

  <article class="chapter" id="how-to-use">
${introParsed.html}
  </article>

  ${chapters
    .map((ch) => `<article class="chapter" id="${ch.anchor}">\n${ch.html}\n</article>`)
    .join('\n\n')}

  <footer class="doc-footer">
    <p><strong>Editor:</strong> <a href="${escapeHtml(editorUrl)}">${escapeHtml(editorName)}</a> (${escapeHtml(editorHandle)}) · <strong>License:</strong> CC0 1.0 Universal (Public Domain)</p>
    <p><strong>AI Generation Disclosure:</strong> ${escapeHtml(aiSummary)}</p>
  </footer>
</body>
</html>
`;

fs.mkdirSync(distDir, { recursive: true });
const baseName = versioned ? `atproto-web-app-guide-v${version}` : 'atproto-web-app-guide';
const htmlOutPath = path.join(distDir, `${baseName}.html`);
fs.writeFileSync(htmlOutPath, fullHtml, 'utf8');
console.log(`Built HTML: ${path.relative(rootDir, htmlOutPath)} (${(Buffer.byteLength(fullHtml) / 1024).toFixed(1)} KB)`);

if (htmlOnly) {
  process.exit(0);
}

const browser = findBrowserExecutable();
if (!browser) {
  console.error('Could not locate Chrome, Chromium, or Edge to generate PDF. Set CHROME_PATH or run with --html-only.');
  process.exit(1);
}

const pdfOutPath = path.join(distDir, `${baseName}.pdf`);
const fileUrl = pathToFileURL(htmlOutPath).href;
const pdfArgs = [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--no-pdf-header-footer',
  '--print-to-pdf-no-header',
  `--print-to-pdf=${pdfOutPath}`,
  fileUrl,
];

console.log(`Rendering PDF with: ${browser}`);
const res = spawnSync(browser, pdfArgs, { encoding: 'utf8', timeout: 60000 });
if (res.status !== 0 || !fs.existsSync(pdfOutPath) || fs.statSync(pdfOutPath).size < 1000) {
  console.error('PDF generation failed:', res.stderr || res.stdout || 'Unknown error');
  process.exit(1);
}

console.log(`Built PDF:  ${path.relative(rootDir, pdfOutPath)} (${(fs.statSync(pdfOutPath).size / 1024).toFixed(1)} KB)`);
