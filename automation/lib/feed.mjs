import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@' });
const text = v => (typeof v === 'object' && v !== null ? (v['#text'] ?? '') : (v ?? '')).toString();
const strip = s => text(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export function parseFeed(xml, name) {
  const d = parser.parse(xml);
  const rss = d.rss?.channel?.item;
  const atom = d.feed?.entry;
  const items = [].concat(rss || atom || []);
  return items.map(it => {
    const link = rss ? text(it.link) : [].concat(it.link || []).find(l => !l['@rel'] || l['@rel'] === 'alternate')?.['@href'];
    const date = new Date(text(it.pubDate || it.published || it.updated || it['dc:date']));
    return { source: name, title: strip(it.title), link: link || '', date: isNaN(date) ? null : date, summary: strip(it.description || it.summary || it.content).slice(0, 600) };
  });
}

