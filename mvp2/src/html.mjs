// Minimal dependency-free extraction of metadata/visible text/links from HTML.
// It is deliberately not a browser or a crawler framework.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…', copy: '©', trade: '™' };
export function decodeHtmlEntities(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (m, k) => {
    if (k[0] === '#') { try { return String.fromCodePoint(k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10)); } catch { return m; } }
    return named(k.toLowerCase(), m);
  });
}
function named(k, fallback) { return NAMED[k] ?? fallback; }
const norm = (s) => decodeHtmlEntities(s).replace(/\s+/g, ' ').trim();
function stripTags(s) { return norm(String(s).replace(/<[^>]*>/g, ' ')); }
function metaContent(raw, keys) {
  for (const tag of raw.match(/<meta\b[^>]*>/gi) || []) {
    if (!keys.some((k) => new RegExp(`(?:name|property)\\s*=\\s*["']${k}["']`, 'i').test(tag))) continue;
    const m = tag.match(/\bcontent\s*=\s*["']([\s\S]*?)["']/i); if (m) return norm(m[1]);
  }
  return '';
}
export function htmlToVisibleText(raw) {
  const without = String(raw).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  return norm(without.replace(/<[^>]+>/g, ' '));
}
/** @returns {{title:string,description:string,headings:string[],text:string,links:string[],githubLinks:string[]}} */
export function extractPageInfo(raw, baseUrl) {
  const html = String(raw);
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : '';
  const description = metaContent(html, ['description', 'og:description']);
  const headings = [];
  for (const m of html.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const h = stripTags(m[2]); if (h && !headings.includes(h)) headings.push(h);
    if (headings.length >= 20) break;
  }
  const text = htmlToVisibleText(html);
  const links = []; const githubLinks = [];
  for (const tag of html.match(/<a\b[^>]*>/gi) || []) {
    const m = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i) || tag.match(/\bhref\s*=\s*([^\s>]+)/i);
    if (!m) continue;
    let u; try { u = new URL(decodeHtmlEntities(m[1]), baseUrl); } catch { continue; }
    if (!['http:', 'https:'].includes(u.protocol)) continue;
    const href = u.href.replace(/#.*$/, '');
    if (!links.includes(href)) links.push(href);
    const gh = u.href.match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)(?:[/?#]|$)/);
    if (gh) { const [owner, repoName] = gh[1].split('/'); const reserved = new Set(['orgs','sponsors','topics','features','settings','marketplace','login','signup','explore','about','apps','collections','contact','pricing','security','enterprise','readme','site','team','customer-stories','trending','sponsors']); if (!reserved.has(owner.toLowerCase())) { const repo = `https://github.com/${owner}/${repoName.replace(/\.git$/, '')}`; if (!githubLinks.includes(repo)) githubLinks.push(repo); } }
  }
  return { title, description, headings, text, links: links.slice(0, 80), githubLinks: githubLinks.slice(0, 20) };
}
export function compactForPrompt(value, maxChars = 18000) {
  const s = String(value || '');
  if (s.length <= maxChars) return { text: s, truncated: false };
  return { text: s.slice(0, maxChars) + '\n[TRUNCATED: prompt content clipped by server]', truncated: true };
}
