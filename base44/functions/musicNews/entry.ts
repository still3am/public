const FEED = 'https://pitchfork.com/feed/feed-news/rss';
const TTL = 15 * 60 * 1000;
let cached = null;
let pending = null;

function field(item, tag) {
  return (item.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>'))?.[1] || '')
    .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, entity) =>
      ({amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'"})[entity])
    .trim();
}

async function fetchHeadlines() {
  const response = await fetch(FEED, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw Error('Feed unavailable');
  const xml = await response.text();
  const articles = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const title = field(item, 'title');
    const url = field(item, 'link');
    const date = Date.parse(field(item, 'pubDate'));
    if (!title || !/^https:\/\/pitchfork\.com\/(?:story|news)\//.test(url) || !Number.isFinite(date)) return [];
    return [{ title, url, publishedAt: new Date(date).toISOString(), topics: field(item, 'media:keywords') }];
  }).slice(0, 30);
  if (!articles.length) throw Error('Feed empty');
  cached = { articles, expires: Date.now() + TTL };
  return articles;
}

export default async function handleRequest(req) {
  if (req.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405 });
  try {
    if (cached?.expires > Date.now()) return Response.json({ articles: cached.articles });
    pending ??= fetchHeadlines().finally(() => { pending = null; });
    return Response.json({ articles: await pending });
  } catch {
    if (cached) return Response.json({ articles: cached.articles });
    return Response.json({ error: 'Music news is temporarily unavailable' }, { status: 503 });
  }
}

if (typeof Deno !== 'undefined') Deno.serve(handleRequest);
