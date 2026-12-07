/**
 * Reads public tender listings (no login, robots.txt respected, polite rate) and stores tenders in our service lines.
 * Today: Jordan e-Procurement (JONEPS) public tender list. UAE, KSA and Egypt portals are not read because their
 * tender pages are disallowed by robots.txt, behind bot protection or unreachable — tenders there still arrive via news.
 * Usage: npm run ingest:tenders
 */
import { sql } from '../src/db';
import { politeFetch } from '../src/lib/ingest/crawler';
import { parseJonepsList, tenderScope, TENDER_TERMS } from '../src/lib/engine/tenders';

const LIST = 'https://www.joneps.gov.jo/ep/invt/selectListTendInvitAL.do?menuId=EP03000000&upperMenuId=EP03010000&subMenuId=EP03010100&noneMn=Y&recordCountPerPage=100&currentPageNo=1';
const DETAIL = (ref: string) => { const [no, seq] = ref.split('-'); return `https://www.joneps.gov.jo/ep/supp/selectDetailTendInvitCommon.do?screenType=DETAIL_ALL_USERSS&tendNo=${no}&tendSeq=${seq}&menuId=EP03000000&upperMenuId=EP03010000&subMenuId=EP03010100&noneMn=Y`; };

let read = 0, kept = 0, failed = 0;
const today = new Date().toISOString().slice(0, 10);
for (const term of ['', ...TENDER_TERMS]) {
  try {
    const { text } = await politeFetch(LIST + (term ? `&searchTendNm=${encodeURIComponent(term)}` : ''), { delayMs: 4000, timeoutMs: 40000 });
    for (const t of parseJonepsList(text)) {
      read++;
      const scope = tenderScope(t);
      if (!scope.length) continue; // closed ones stay as renewal intelligence
      await sql`INSERT INTO public_tenders (id, source, country, ref, title, buyer, category, published, closes, url, scope)
        VALUES (${'joneps:' + t.ref}, 'joneps', 'JO', ${t.ref}, ${t.title}, ${t.buyer}, ${t.category}, ${t.published}, ${t.closes}, ${DETAIL(t.ref)}, ${scope})
        ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, closes = EXCLUDED.closes, scope = EXCLUDED.scope, last_seen_at = now()`;
      kept++;
    }
  } catch (e: any) { failed++; console.log(`skip tender search "${term}": ${String(e.message).slice(0, 80)}`); }
}
const [{ open }] = await sql`SELECT count(*)::int AS open FROM public_tenders WHERE closes IS NULL OR closes >= current_date`;
console.log(`✔ tenders: read ${read} listings, ${kept} in our service lines (${open} open in total)${failed ? `, ${failed} searches failed` : ''}`);
await sql.end();
