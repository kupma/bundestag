// Visitor statistics without cookies and without a third party. The server
// counts the pages it delivers; a visitor is told apart only by a hash of IP
// address, browser and a random salt that is replaced every day, and the old
// salts are deleted – so a visitor cannot be recognised across days, and the
// hashes cannot be turned back into IP addresses. Nothing is stored on the
// reader's device, so there is nothing to consent to.

import crypto from 'node:crypto';

import { berlinDate } from './text.js';

const BOT_RE =
  /bot\b|bot\/|crawl|spider|slurp|archiver|facebookexternalhit|whatsapp|telegram|embedly|preview|monitor|uptime|pingdom|lighthouse|headless|curl|wget|python|httpclient|axios|node-fetch|undici|go-http|java\/|scrapy|feedfetcher|rss|okhttp|railway/i;

// Pages worth counting: what readers see. Not the admin area, not machines.
const SKIP_RE = /^\/(admin|api|static|healthz|konto|feed\.xml|sitemap|robots\.txt|newsletter)/;

export function isBot(ua) {
  return !ua || BOT_RE.test(ua);
}

export function deviceOf(ua) {
  const s = String(ua || '');
  if (/iPad|Tablet/i.test(s)) return 'Tablet';
  if (/Mobi|Android|iPhone/i.test(s)) return 'Mobil';
  return 'Desktop';
}

export function referrerHost(referer, ownHost) {
  if (!referer) return '';
  try {
    const host = new URL(referer).hostname.toLowerCase().replace(/^www\./, '');
    const own = String(ownHost || '').toLowerCase().replace(/^www\./, '');
    return host && host !== own ? host.slice(0, 120) : '';
  } catch {
    return '';
  }
}

// Search engines, social networks and AI assistants under one readable name,
// so the report says "Google" rather than listing google.de, google.com,
// google.at …, and each with the channel it belongs to.
const KNOWN = [
  [/(^|\.)google\./, 'Google', 'suche'],
  [/(^|\.)bing\.com$/, 'Bing', 'suche'],
  [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo', 'suche'],
  [/(^|\.)ecosia\.org$/, 'Ecosia', 'suche'],
  [/(^|\.)qwant\.com$/, 'Qwant', 'suche'],
  [/(^|\.)startpage\.com$/, 'Startpage', 'suche'],
  [/(^|\.)yahoo\./, 'Yahoo', 'suche'],
  [/(^|\.)(facebook\.com|fb\.me)$/, 'Facebook', 'sozial'],
  [/(^|\.)instagram\.com$/, 'Instagram', 'sozial'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'X', 'sozial'],
  [/(^|\.)bsky\.app$/, 'Bluesky', 'sozial'],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'LinkedIn', 'sozial'],
  [/(^|\.)reddit\.com$/, 'Reddit', 'sozial'],
  [/(^|\.)(mastodon|social)\./, 'Mastodon', 'sozial'],
  [/(^|\.)threads\.net$/, 'Threads', 'sozial'],
  [/(^|\.)youtube\.com$/, 'YouTube', 'sozial'],
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, 'ChatGPT', 'ki'],
  [/(^|\.)perplexity\.ai$/, 'Perplexity', 'ki'],
  [/(^|\.)claude\.ai$/, 'Claude', 'ki'],
];

export function sourceName(host) {
  const h = String(host || '');
  const known = KNOWN.find(([re]) => re.test(h));
  return known ? known[1] : h;
}

// How people find the site, in groups an operator can do something about. A
// visit belongs to the first link it came by; one without any is "direkt".
export const CHANNELS = [
  ['direkt', 'Direkt', 'direkt', 'Adresse eingetippt, Lesezeichen, oder ein Link aus WhatsApp, Signal, Telegram oder einem E-Mail-Programm – die sagen nicht, woher jemand kommt.'],
  ['suche', 'Suchmaschinen', 'über Suchmaschinen', 'Google, Bing, DuckDuckGo, Ecosia …'],
  ['sozial', 'Soziale Netzwerke', 'über soziale Netzwerke', 'Bluesky, Mastodon, X, Facebook, Reddit …'],
  ['newsletter', 'Newsletter', 'über den Newsletter', 'Links aus der E-Mail am Sonntag.'],
  ['ki', 'KI-Assistenten', 'über KI-Assistenten', 'ChatGPT, Perplexity, Claude.'],
  ['andere', 'Andere Websites', 'über andere Websites', 'Links von anderen Seiten und Links mit eigenem Kürzel (?utm_source=…).'],
].map(([key, label, phrase, note]) => ({ key, label, phrase, note }));

export function channelOf({ referrer, source }) {
  if (source === 'newsletter') return 'newsletter';
  if (referrer) {
    const known = KNOWN.find(([re]) => re.test(referrer));
    return known ? known[2] : 'andere';
  }
  return source ? 'andere' : 'direkt';
}

export function shouldCount({ method, path, status, ua, user }) {
  if (method !== 'GET' || status !== 200) return false;
  if (SKIP_RE.test(path)) return false;
  if (user && user.is_admin) return false; // the operator's own clicks are not traffic
  return !isBot(ua);
}

export function createTracker(db, { now = () => new Date() } = {}) {
  let cached = { day: '', salt: '' };

  async function saltFor(day) {
    if (cached.day === day) return cached.salt;
    await db.query('insert into analytics_salts (day, salt) values ($1, $2) on conflict (day) do nothing', [
      day,
      crypto.randomBytes(24).toString('hex'),
    ]);
    const row = await db.one('select salt from analytics_salts where day = $1', [day]);
    await db.query('delete from analytics_salts where day < $1', [day]);
    cached = { day, salt: row.salt };
    return row.salt;
  }

  return async function record({ path, referer, ua, ip, ownHost, query }) {
    const day = berlinDate(now());
    const salt = await saltFor(day);
    const visitor = crypto.createHash('sha256').update(`${salt}|${ip}|${ua}`).digest('hex').slice(0, 20);
    const source = String((query && (query.get('utm_source') || query.get('ref'))) || '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 40);
    await db.query(
      `insert into page_views (day, path, referrer, source, device, visitor) values ($1, $2, $3, $4, $5, $6)`,
      [day, String(path).slice(0, 200), referrerHost(referer, ownHost), source, deviceOf(ua), visitor],
    );
  };
}

const dayPlus = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// Everything the statistics page shows, for the last `days` days, with the
// same number of days before them to compare with.
export async function trafficReport(db, { days = 30, today = berlinDate(new Date()) } = {}) {
  const from = dayPlus(today, -(days - 1));
  const range = [from, today];
  const before = [dayPlus(from, -days), dayPlus(from, -1)];
  const { rows: daily } = await db.query(
    `select day::text as day, count(*)::int as views, count(distinct visitor)::int as visitors
       from page_views where day between $1 and $2 group by day order by day`,
    range,
  );
  const byDay = new Map(daily.map((r) => [r.day, r]));
  const series = [];
  for (let i = 0; i < days; i++) {
    const day = dayPlus(from, i);
    series.push(byDay.get(day) || { day, views: 0, visitors: 0 });
  }
  const top = (col, where = 'true', limit = 15) =>
    db
      .query(
        `select ${col} as key, count(*)::int as views, count(distinct (day, visitor))::int as visitors
           from page_views where day between $1 and $2 and ${where}
          group by ${col} order by visitors desc, views desc limit ${limit}`,
        range,
      )
      .then((r) => r.rows);
  // Each visit by the first link it came with, if any.
  const arrivals = db
    .query(
      `with visits as (
         select (array_agg(referrer order by id) filter (where referrer <> '' or source <> ''))[1] as referrer,
                (array_agg(source order by id) filter (where referrer <> '' or source <> ''))[1] as source
           from page_views where day between $1 and $2 group by day, visitor)
       select coalesce(referrer, '') as referrer, coalesce(source, '') as source, count(*)::int as visits
         from visits group by 1, 2`,
      range,
    )
    .then((r) => r.rows);
  const [pages, devices, came, previous, first, live, people] = await Promise.all([
    top('path'),
    top('device'),
    arrivals,
    db.one(
      `select count(distinct (day, visitor))::int as visits, count(*)::int as views from page_views where day between $1 and $2`,
      before,
    ),
    db.one('select min(day)::text as day from page_views'),
    db.one(`select count(distinct visitor)::int as n from page_views where created_at > now() - interval '30 minutes'`),
    // What the visits lead to: accounts and confirmed newsletter subscriptions.
    db.one(
      `select (select count(*)::int from users where created_at >= $1::date and not is_admin) as accounts,
              (select count(*)::int from users where newsletter and email_verified_at >= $1::date) as subscribed,
              (select count(*)::int from users where newsletter and email_verified_at is not null) as subscribers,
              (select count(*)::int from users where newsletter and email_verified_at is null) as waiting`,
      [from],
    ),
  ]);

  const channels = CHANNELS.map((c) => ({ ...c, visits: 0 }));
  const detail = new Map();
  for (const r of came) {
    const channel = channelOf(r);
    channels.find((c) => c.key === channel).visits += r.visits;
    if (channel === 'direkt') continue;
    const name = r.referrer ? sourceName(r.referrer) : channel === 'newsletter' ? 'Newsletter' : r.source;
    const d = detail.get(name) || { key: name, channel: CHANNELS.find((c) => c.key === channel).label, visits: 0 };
    d.visits += r.visits;
    detail.set(name, d);
  }

  // Articles by their title rather than their address.
  const slugOf = (p) => (/^\/artikel\/([^/]+)/.exec(p) || [])[1];
  const slugs = [...new Set(pages.map((p) => slugOf(p.key)).filter(Boolean))];
  const { rows: articles } = slugs.length
    ? await db.query('select slug, title, sitting_date from articles where slug = any($1::text[])', [slugs])
    : { rows: [] };
  const article = new Map(articles.map((a) => [a.slug, a]));

  const sum = (k) => series.reduce((n, r) => n + r[k], 0);
  const last = (n, k) => series.slice(-n).reduce((s, r) => s + r[k], 0);
  const visits = sum('visitors');
  return {
    from,
    today,
    days,
    series,
    totals: {
      visits,
      views: sum('views'),
      today: series[series.length - 1],
      week: { visits: last(7, 'visitors'), views: last(7, 'views') },
      live: live ? live.n : 0,
      // Only a period the counting fully covers is worth comparing with.
      before: first && first.day && first.day <= before[0] ? previous : null,
    },
    channels: channels.sort((a, b) => b.visits - a.visits),
    sources: [...detail.values()].sort((a, b) => b.visits - a.visits).slice(0, 15),
    pages: pages.map((p) => {
      const a = article.get(slugOf(p.key));
      return { ...p, title: a ? a.title : '', sittingDate: a ? a.sitting_date : '', decision: !!a && p.key.includes('/beschluss/') };
    }),
    devices,
    people,
  };
}

export async function pruneTraffic(db, keepDays = 400) {
  await db.query(`delete from page_views where day < current_date - $1::int`, [keepDays]);
}
