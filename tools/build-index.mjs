// build-index.mjs — regenerates filed.json (hub search + "Recently filed")
// and feed.xml (RSS) from the one site repo (sections live in books/, notes/,
// wander/, paws/, projects/).
//
//   node tools/build-index.mjs        (from the repo root)
//
// Reads the *pushed* state (origin/main, else HEAD), never the working tree,
// so held/uncommitted work can't leak into the feed. Run `git fetch` first if
// the clone might be behind. "Filed" dates come from git history: the first
// pushed commit that linked or added each thing. Projects carry fixed dates
// below because their history predates this repo layout.
// No dependencies — plain Node.

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BLOG = path.resolve(HERE, '..');
const SITE = 'https://blog.varunagarwal.com/';

// one repo; each "repo" below is a folder prefix inside it
const REPOS = {
  wander:   { prefix: 'wander/',   base: SITE + 'wander/' },
  books:    { prefix: 'books/',    base: SITE + 'books/' },
  notes:    { prefix: 'notes/',    base: SITE + 'notes/' },
  projects: { prefix: 'projects/', base: SITE + 'projects/' },
  blog:     { prefix: '',          base: SITE },
};
const P = (repo, file) => REPOS[repo].prefix + file;

// ---------- git helpers ----------
function git(_repo, args) {
  try {
    return execFileSync('git', ['-C', BLOG, ...args], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return ''; }
}
const REF = git('blog', ['rev-parse', '--verify', '-q', 'origin/main']).trim() ? 'origin/main' : 'HEAD';
const show = (repo, file) => git(repo, ['show', `${REF}:${P(repo, file)}`]);
const exists = (repo, file) => git(repo, ['cat-file', '-t', `${REF}:${P(repo, file)}`]).trim() === 'blob';
function firstLine(s) { return s.split('\n').map(l => l.trim()).filter(Boolean).pop() || null; }
// oldest pushed commit that added `file`
const firstAdded = (repo, file) =>
  firstLine(git(repo, ['log', REF, '--diff-filter=A', '--format=%aI', '--', P(repo, file)]));
// oldest pushed commit whose diff of `file` introduced `needle`
const firstSeen = (repo, file, needle) =>
  firstLine(git(repo, ['log', REF, '--format=%aI', `-S${needle}`, '--', P(repo, file)]));

// ---------- parsing helpers ----------
// Same bracket-matching trick the hub's Wander card already uses.
function extractArray(src, name) {
  const marker = `const ${name} = [`;
  const start = src.indexOf(marker);
  if (start === -1) return [];
  let depth = 0, end = -1, quote = null;
  for (let i = start + marker.length - 1; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) { end = i; break; }
  }
  if (end === -1) return [];
  return new Function('return ' + src.slice(start + marker.length - 1, end + 1))();
}
const decode = s => (s || '').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/<[^>]+>/g, '').trim();
function metaDescription(html) {
  const m = html.match(/<meta name="description" content="([^"]*)"/);
  return m ? decode(m[1]) : '';
}

// a page's picture for its Recently filed thumbnail: og:image, else its first <img>
function pageImage(html, pageUrl) {
  const og = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
  const first = (html.match(/<img[^>]+src="([^"]+)"/) || [])[1];
  const src = og || first;
  if (!src || src.startsWith('data:')) return null;
  return new URL(src, pageUrl).href;
}

let wanderCard = null;
const items = [];   // everything searchable
const add = o => items.push({ blurb: '', ...o });

// ---------- sites themselves ----------
add({ section: 'site', title: 'Books',   url: REPOS.books.base,  blurb: 'Reading log.' });
add({ section: 'site', title: 'Wander',  url: REPOS.wander.base, blurb: 'Photos and travel.' });
add({ section: 'site', title: 'Notes',   url: REPOS.notes.base,  blurb: 'Gadgets, writeups, essays.' });
add({ section: 'site', title: 'Projects', url: REPOS.projects.base, blurb: 'Things I built.' });
add({ section: 'site', title: 'Paws',    url: REPOS.blog.base + 'paws/', blurb: 'Pet photos.' });
add({ section: 'site', title: 'Contact', url: 'https://contact.varunagarwal.com/', blurb: 'Email, phone, vCard.' });
add({ section: 'site', title: 'CV',      url: 'https://varunagarwal.com/', blurb: 'Professional profile.' });

// ---------- wander ----------
{
  const hub = 'index.html';
  const src = show('wander', hub);
  const ALL = extractArray(src, 'PLACES');
  const PLACES = ALL.filter(p => p.status === 'live');
  // the hub's Wander card (stamp + ticker) — same rules wander's own page uses
  wanderCard = {
    count: ALL.filter(p => p.status === 'live' || p.status === 'story').length,
    ticker: ALL.flatMap(p => p.tickerNames || [p.name]),
  };
  // the page file's first commit wins; the hub-link date is only a fallback
  // for things with no page of their own (e.g. STRAAT, a filtered view).
  // (A slug can sit in PLACES as a draft long before its page exists.)
  const pageDate = (href, needle) =>
    (href.includes('?') ? null : firstAdded('wander', href.replace(/\/?$/, '/index.html')))
    || firstSeen('wander', hub, needle);
  for (const p of PLACES) {
    const secs = p.sections || [];
    const landing = `${p.slug}/`;
    const landingIsSection = secs.some(s => s.href === landing);
    // a place with sections folds into one row in Recently filed (see below)
    const group = secs.length ? { group: p.name,
      groupUrl: landingIsSection ? REPOS.wander.base : REPOS.wander.base + landing } : {};
    if (!landingIsSection && exists('wander', `${p.slug}/index.html`)) {
      add({
        section: 'wander', title: p.name, url: REPOS.wander.base + landing,
        keywords: [p.slug, ...(p.tickerNames || [])].join(' '),
        blurb: p.blurb || '', meta: [p.count, p.region].filter(Boolean).join(' · '),
        cover: p.cover ? REPOS.wander.base + p.cover : null,
        date: pageDate(landing, `slug:'${p.slug}'`), ...group,
      });
    }
    for (const s of secs) {
      add({
        section: 'wander', title: `${p.name}: ${s.tag}`, url: REPOS.wander.base + s.href,
        keywords: [s.label, s.href.replace(/[/?=]+/g, ' ')].join(' '),
        blurb: s.desc || '', meta: s.count || '',
        cover: s.cover ? REPOS.wander.base + s.cover : null,
        date: pageDate(s.href, `href:'${s.href}'`), ...group,
      });
    }
  }
  // standalone pages not in PLACES
  for (const [dir, title] of [['street-art', 'Street art']]) {
    const html = show('wander', `${dir}/index.html`);
    if (html) add({ section: 'wander', title, url: `${REPOS.wander.base}${dir}/`,
      blurb: metaDescription(html), cover: pageImage(html, `${REPOS.wander.base}${dir}/`),
      date: firstAdded('wander', `${dir}/index.html`) });
  }
  // concerts: every artist searchable (not dated — they're not separate pages)
  const CONCERTS = extractArray(show('wander', 'concerts/index.html'), 'DATA');
  for (const c of CONCERTS) {
    add({ section: 'wander', kind: 'gig', title: c.artist, url: `${REPOS.wander.base}concerts/`,
      blurb: [c.venue, c.city].filter(Boolean).join(', '), meta: c.date || '' });
  }
}

// ---------- books ----------
{
  const file = 'index.html';
  const src = show('books', file);
  for (const b of extractArray(src, 'DATA')) {
    add({ section: 'books', kind: 'book', title: b.title, url: REPOS.books.base,
      blurb: b.author || '', meta: b.note || '', cover: b.cover || null,
      date: firstSeen('books', file, `title: "${b.title}"`) });
  }
  // wider library: searchable, never dated
  for (const b of [...extractArray(src, 'DATA_HIGHLIGHTS'), ...extractArray(src, 'DATA_REST')]) {
    add({ section: 'books', kind: 'book', title: b.title, url: REPOS.books.base, blurb: b.author || '' });
  }
}

// ---------- notes ----------
{
  const file = 'index.html';
  const ENTRIES = extractArray(show('notes', file), 'ENTRIES');
  for (const e of ENTRIES) {
    if (e.status === 'live' && e.url) {
      // external live link: no page in this repo to read
      add({ section: 'notes', title: e.name, url: e.url, blurb: e.blurb || '',
        date: firstSeen('notes', file, `name:'${e.name}'`) || e.date });
    } else if (e.status === 'live') {
      const html = show('notes', `${e.slug}/index.html`);
      add({ section: 'notes', title: e.name, url: `${REPOS.notes.base}${e.slug}/`, keywords: e.slug,
        blurb: e.blurb || metaDescription(html), cover: pageImage(html, `${REPOS.notes.base}${e.slug}/`),
        date: firstAdded('notes', `${e.slug}/index.html`) || firstSeen('notes', file, `slug:'${e.slug}'`) });
      // one level of sub-pages (e.g. individual conversations)
      const subs = git('notes', ['ls-tree', '-d', '--name-only', REF, P('notes', `${e.slug}/`)]).split('\n').filter(Boolean).map(x => x.slice(REPOS.notes.prefix.length));
      for (const sub of subs) {
        const subHtml = show('notes', `${sub}/index.html`);
        if (!subHtml || sub.endsWith('/img') || sub.endsWith('/assets')) continue;
        const t = (subHtml.match(/<title>([^<]*)<\/title>/) || [])[1] || sub;
        add({ section: 'notes', title: decode(t).replace(/^★\s*|\s*★$/g, '').split(' — ')[0],
          url: `${REPOS.notes.base}${sub}/`, blurb: metaDescription(subHtml), cover: pageImage(subHtml, `${REPOS.notes.base}${sub}/`),
          date: firstAdded('notes', `${sub}/index.html`) });
      }
    } else if (e.status === 'locked') {
      add({ section: 'notes', title: e.name, url: e.url, blurb: e.meta || '' });
    }
  }
}

// ---------- projects (playable / usable things; dates fixed, see header) ----------
for (const pr of [
  { slug: 'brick',    name: 'Brick Game', date: '2026-10-03T00:00:00+05:30' },
  { slug: 'lab2life', name: 'Lab2Life',   date: '2026-11-23T00:00:00+05:30' },
]) {
  const html = show('projects', `${pr.slug}/index.html`);
  if (!html) continue;
  add({ section: 'projects', title: pr.name, url: `${REPOS.projects.base}${pr.slug}/`, keywords: pr.slug,
    blurb: metaDescription(html), cover: pageImage(html, `${REPOS.projects.base}${pr.slug}/`), date: pr.date });
}

// ---------- paws (root of the same repo) ----------
{
  const html = show('blog', 'paws/index.html');
  const cardRe = /<a class="pet-card[^"]*" href="([^"]+)">([\s\S]*?)<\/a>/g;
  for (const [, href, inner] of html.matchAll(cardRe)) {
    const name = decode((inner.match(/class="pet-name">([^<]*)/) || [])[1]);
    const tag = decode((inner.match(/class="pet-tag">([^<]*)/) || [])[1]);
    const blurb = decode((inner.match(/class="pet-blurb">([^<]*)/) || [])[1]);
    const cover = (inner.match(/src="([^"]+)"/) || [])[1];
    add({ section: 'paws', title: name, url: `${REPOS.blog.base}paws/${href}`, keywords: href.replace(/W+/g, ' '),
      blurb: [tag, blurb].filter(Boolean).join('. '),
      cover: cover ? `${REPOS.blog.base}paws/${cover}` : null,
      date: firstAdded('blog', `paws/${href}index.html`) });
  }
}

// ---------- recent: dated items, newest first ----------
// Books added in a batch on the same day collapse into one entry, so a bulk
// import doesn't bury everything else.
const dated = items.filter(i => i.date).sort((a, b) => new Date(b.date) - new Date(a.date));
const recent = [];
const bookDays = new Map();
for (const i of dated) {
  if (i.kind === 'book') {
    const day = i.date.slice(0, 10);
    if (!bookDays.has(day)) {
      const entry = { section: 'books', title: '', url: REPOS.books.base, date: i.date, cover: i.cover, books: [] };
      bookDays.set(day, entry);
      recent.push(entry);
    }
    bookDays.get(day).books.push(i.title);
  } else {
    recent.push(i);
  }
}
for (const e of bookDays.values()) {
  e.title = e.books.length === 1 ? e.books[0] : `${e.books.length} books`;
  e.blurb = e.books.length === 1 ? (dated.find(b => b.title === e.books[0]).blurb) : e.books.join(', ');
  delete e.books;
}

// Hub only: a place's pages (eUrope's sections, London's two walks) collapse
// into one row dated by its newest page, so one trip doesn't fill the list.
// The RSS feed keeps them separate — a reader wants each new page.
const recentHub = [];
const groups = new Map();
for (const i of recent) {
  if (!i.group) { recentHub.push(i); continue; }
  if (!groups.has(i.group)) {
    const g = { section: i.section, title: i.group, url: i.groupUrl, date: i.date, cover: i.cover, parts: [] };
    groups.set(i.group, g);
    recentHub.push(g);
  }
  groups.get(i.group).parts.push(i.title.replace(i.group + ': ', ''));
}
for (const g of groups.values()) {
  if (g.parts.length > 1) { g.count = g.parts.length; g.blurb = g.parts.join(', '); }
  else { const only = recent.find(i => i.group === g.title); Object.assign(g, { title: only.title, url: only.url, blurb: only.blurb }); }
  delete g.parts;
}

const strip = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== '' && v !== undefined));
const out = {
  _note: 'Generated by tools/build-index.mjs. Do not hand-edit; re-run the script.',
  generated: new Date().toISOString(),
  recent: recentHub.slice(0, 30).map(({ keywords, group, groupUrl, ...rest }) => strip(rest)),
  wander: wanderCard,
  // keywords: search-only terms (slugs, city names) never shown on the page
  search: items.map(({ date, cover, group, groupUrl, ...rest }) => strip(rest)),
};
writeFileSync(path.join(BLOG, 'filed.json'), JSON.stringify(out) + '\n');

// ---------- feed.xml (RSS 2.0) ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const label = { wander: 'Wander', books: 'Books', notes: 'Notes', paws: 'Paws', projects: 'Projects' };
const feedItems = recent.slice(0, 30).map(i => {
  const title = i.section === 'books' && !i.kind ? `Books: ${i.title}` : `${label[i.section] || ''}: ${i.title}`;
  const desc = [i.blurb, i.meta].filter(Boolean).join(' — ');
  const img = i.cover ? `<p><img src="${esc(i.cover)}" alt=""></p>` : '';
  const guid = `${i.url}#${i.date.slice(0, 10)}`;
  return `  <item>
    <title>${esc(title)}</title>
    <link>${esc(i.url)}</link>
    <guid isPermaLink="false">${esc(guid)}</guid>
    <pubDate>${new Date(i.date).toUTCString()}</pubDate>
    <description>${esc(img + (desc ? `<p>${esc(desc)}</p>` : ''))}</description>
  </item>`;
}).join('\n');
const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>lucidité</title>
  <link>https://blog.varunagarwal.com/</link>
  <atom:link href="https://blog.varunagarwal.com/feed.xml" rel="self" type="application/rss+xml"/>
  <description>New things filed across Varun Agarwal's sites: photos, books, notes.</description>
  <language>en</language>
  <lastBuildDate>${new Date(recent[0]?.date || Date.now()).toUTCString()}</lastBuildDate>
${feedItems}
</channel>
</rss>
`;
writeFileSync(path.join(BLOG, 'feed.xml'), feed);

console.log(`filed.json: ${items.length} searchable, ${recent.length} recent · feed.xml: ${Math.min(30, recent.length)} items`);
for (const r of recent.slice(0, 12)) console.log(`  ${r.date.slice(0, 10)}  ${r.section.padEnd(6)} ${r.title}`);
