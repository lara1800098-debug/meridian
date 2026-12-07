/** Re-read articles already collected (last 60 days, not yet a signal) with the current rules, so a rule improvement never leaves an opportunity behind in the archive. */
import { sql } from '../src/db';
import { classify } from '../src/lib/engine/classify';
import { processSnapshot, MAX_AGE_DAYS } from '../src/lib/ingest/pipeline';

const rows = await sql`
  SELECT sn.id, sn.source_id, sn.url, sn.title, sn.excerpt, sn.body, sn.lang, sn.published_at, sn.origin, sn.is_demo
  FROM snapshots sn
  WHERE NOT sn.is_demo AND coalesce(sn.published_at, sn.fetched_at) > now() - make_interval(days => ${MAX_AGE_DAYS})
    AND NOT EXISTS (SELECT 1 FROM signal_sources ss WHERE ss.snapshot_id = sn.id)
  ORDER BY sn.published_at NULLS LAST`;
const tally: Record<string, number> = {};
for (const r of rows) {
  const text = `${r.title}\n${r.excerpt}\n${r.body ?? ''}`.trim();
  if (!classify(text).relevant) { tally.not_signal = (tally.not_signal ?? 0) + 1; continue; }
  const res = await processSnapshot(r.id, { sourceId: r.source_id, url: r.url, title: r.title, excerpt: r.excerpt, body: r.body, publishedAt: r.published_at, origin: r.origin }, text, r.lang, r.published_at);
  tally[res.status] = (tally[res.status] ?? 0) + 1;
}
console.log(`✔ rescan: ${rows.length} unmatched articles re-read`, tally);
await sql.end();
