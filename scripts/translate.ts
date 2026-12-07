/** Translate recent Arabic articles to English so the English-only page can show them. Needs ANTHROPIC_API_KEY; without it this does nothing. */
import { sql } from '../src/db';
import { aiAvailable } from '../src/lib/ai/client';
import { aiTranslate } from '../src/lib/ai/tasks';

if (!aiAvailable()) {
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM snapshots WHERE lang = 'ar' AND title_translated IS NULL AND coalesce(published_at, fetched_at) > now() - interval '60 days'`;
  console.log(`translate: no ANTHROPIC_API_KEY — ${n} recent Arabic articles stay off the English page`);
} else {
  const LIMIT = Number(process.env.TRANSLATE_LIMIT ?? 200); // daily cap keeps cost predictable
  // Articles that became signals first, then the newest of the rest.
  const rows = await sql`
    SELECT sn.id, sn.title, sn.excerpt FROM snapshots sn
    WHERE sn.lang = 'ar' AND sn.title_translated IS NULL AND NOT sn.is_demo AND coalesce(sn.published_at, sn.fetched_at) > now() - interval '60 days'
    ORDER BY EXISTS (SELECT 1 FROM signal_sources ss WHERE ss.snapshot_id = sn.id) DESC, coalesce(sn.published_at, sn.fetched_at) DESC
    LIMIT ${LIMIT}`;
  let ok = 0;
  for (const r of rows) {
    const tr = await aiTranslate(r.id, r.title, r.excerpt, 'English');
    if (!tr) continue;
    await sql`UPDATE snapshots SET title_translated = ${tr.title}, excerpt_translated = ${tr.excerpt} WHERE id = ${r.id}`;
    await sql`UPDATE signals s SET title_en = ${tr.title} FROM signal_sources ss WHERE ss.snapshot_id = ${r.id} AND ss.signal_id = s.id AND s.title_en IS NULL`;
    ok++;
  }
  console.log(`✔ translated ${ok} of ${rows.length} Arabic articles`);
}
await sql.end();
