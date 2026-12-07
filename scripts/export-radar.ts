/**
 * Exports the data behind the hosted Meridian Radar page (radar-app/): plays, logos (by sector, with qualification),
 * market trends mapped to Concentrix offers, and sweep metadata. Run after `npm run ingest:once`.
 * Usage: npm run export:radar [-- --out radar-app]
 */
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { sql } from '../src/db';
import { classify, headlineSubject, isCompanyNews, isInternational, ORG_WORD, extractOrgs } from '../src/lib/engine/classify';
const AR_TEXT = /[؀-ۿ]/;
import { COUNTRIES, DELIVERY_COUNTRIES } from '../src/lib/taxonomy';
import { buyerCheck, AR_ALIASES } from '../src/lib/engine/clean';
import { briefFacts, counterpartOf } from '../src/lib/engine/brief';
import { industryOf } from '../src/lib/engine/industry';
import { luxuryMatch } from '../src/lib/engine/luxury';
import { buildRelations } from '../src/lib/engine/relations';
import { demandEvidence } from '../src/lib/engine/evidence';
import { SERVICE_OFFERS, SERVICE_VALUE, type ServiceCat } from '../src/lib/engine/tenders';

const outDir = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'radar-app';
mkdirSync(outDir, { recursive: true });
const MET = new Set<string>(COUNTRIES as readonly string[]);
const FOCUS = new Set(['AE', 'SA', 'EG', 'JO']); // the four markets this team sells into
const short = (id: string) => id.slice(0, 8);

// ---- plays (unchanged shape used by the Radar view)
const plays = await sql`
  SELECT p.id, p.headline, p.headline_ar, s.title, s.lang, s.signal_type AS type, s.track, s.country, s.sector, o.name_en AS org, o.name_ar AS org_ar,
    p.total, p.tier, p.confidence, p.scores, p.why_now AS why, p.risks, p.buyer_roles AS buyers, p.offer_keys AS offers, p.proof_point, p.value_low_usd, p.value_high_usd, p.size_band AS band, p.outreach,
    (SELECT json_agg(json_build_object('id', left(sn.id::text, 8), 'title', sn.title, 'excerpt', left(sn.excerpt, 500), 'url', sn.url, 'outlet', coalesce(src.name, ''), 'date', coalesce(sn.published_at, sn.fetched_at), 'lang', sn.lang) ORDER BY sn.published_at)
       FROM signal_sources ss JOIN snapshots sn ON sn.id = ss.snapshot_id LEFT JOIN sources src ON src.id = sn.source_id WHERE ss.signal_id = s.id) AS sources,
    (SELECT json_agg(json_build_object('name', pe.name, 'title', pe.title, 'url', pe.source_url) ORDER BY pe.seen_at DESC) FROM people pe WHERE pe.org_id = p.org_id AND NOT pe.is_demo) AS people,
    s.published_at, s.first_seen_at
  FROM plays p JOIN signals s ON s.id = p.signal_id LEFT JOIN organisations o ON o.id = p.org_id
  WHERE NOT s.is_demo AND coalesce(s.published_at, s.first_seen_at) > now() - interval '60 days' ORDER BY p.total DESC`;
// ---- signals (buying signals) with their logo
const signals = await sql`
  SELECT s.id, s.title, s.signal_type AS type, s.track, s.country, s.sector, s.total, s.tier, s.extracted, s.first_seen_at, o.id AS org_id, o.name_en, o.name_ar, o.is_competitor,
    p.id AS play_id, p.offer_keys,
    (SELECT json_build_object('url', sn.url, 'outlet', coalesce(src.name, ''), 'date', coalesce(sn.published_at, sn.fetched_at)) FROM signal_sources ss JOIN snapshots sn ON sn.id = ss.snapshot_id LEFT JOIN sources src ON src.id = sn.source_id WHERE ss.signal_id = s.id ORDER BY sn.published_at DESC NULLS LAST LIMIT 1) AS src
  FROM signals s LEFT JOIN organisations o ON o.id = s.org_id LEFT JOIN plays p ON p.signal_id = s.id
  WHERE NOT s.is_demo AND s.track <> 'against'
    AND coalesce(s.published_at, s.first_seen_at) > now() - interval '60 days'`;

type Upd = { title: string; url: string; outlet: string; date: string; type: string; total: number | null; playId: string | null };
type Logo = { id: string; name: string; sector: string; country: string; international: boolean; competitor: boolean; maxScore: number; tier: string | null; offers: Set<string>; updates: Upd[]; playIds: string[] };
const logos = new Map<string, Logo>();
const aliasRows = await sql`SELECT name_en, aliases FROM organisations WHERE cardinality(aliases) > 0`;
const ALIAS = new Map<string, string>(aliasRows.flatMap((o) => o.aliases.map((a: string) => [a.toLowerCase(), o.name_en] as [string, string])));
for (const [ar, en] of Object.entries(AR_ALIASES)) ALIAS.set(ar.toLowerCase(), en);
const trimOrg = (n: string) => n.replace(/\s+(?:Launches|Launch|Signs|Opens|Announces|Unveils|Marks|Begins|Wins|Raises|Acquires|Partners|Expands|Introduces|Rolls|Debuts|Reports|Posts|Records|Sees|Plans|Targets|Joins|Secures|Completes|Approves)\b.*$/, '').trim();
const canon = (n: string) => { const t = trimOrg(n); return ALIAS.get(t.toLowerCase()) ?? t; };
// Same logo whatever the plural or "International": "Al Othaim Developments" = "Al Othaim Development", "Al Maktoum International Airport" = "Al Maktoum Airport".
const key = (n: string) => canon(n).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\binternational\b/g, ' ').split(/\s+/).filter(Boolean).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w)).join(' ');
const allPlays = plays.map((p) => ({
  id: short(p.id), headline: p.headline, headline_ar: p.headline_ar, title: p.title, lang: p.lang, type: p.type, track: p.track, country: p.country, sector: p.sector,
  org: p.org ? canon(p.org) : p.org, org_ar: p.org_ar, total: p.total, tier: p.tier, confidence: p.confidence, scores: p.scores, why: p.why, risks: p.risks, buyers: p.buyers, offers: p.offers,
  proof: p.proof_point ? JSON.parse(p.proof_point) : null, low: Math.round(Number(p.value_low_usd)), high: Math.round(Number(p.value_high_usd)), band: p.band, outreach: p.outreach, sources: p.sources ?? [], people: (p.people ?? []).slice(0, 6), seen: p.published_at ?? p.first_seen_at,
  ...(() => { const e = demandEvidence({ type: p.type, title: p.title, excerpt: (p.sources ?? []).map((x: any) => x.excerpt ?? '').join(' ') }); return { evidence: e.evidence, evidenceKind: e.kind, evidenceWhy: { en: e.en, ar: e.ar } }; })(),
}));

// ---- clean buyers only: a named organisation we can sell to, one opportunity per logo (other signals become 'more' updates)
const screened: Record<string, number> = {};
const byOrg = new Map<string, any>();
for (const p of allPlays) {
  if (!FOCUS.has(p.country)) { screened.other_market = (screened.other_market ?? 0) + 1; continue; }
  const v = buyerCheck({ org: p.org, title: p.title, type: p.type, offers: p.offers, url: p.sources?.[0]?.url });
  if (!v.clean) { screened[v.reason!] = (screened[v.reason!] ?? 0) + 1; continue; }
  const k = key(p.org!);
  const cur = byOrg.get(k);
  if (!cur) { byOrg.set(k, { ...p, related: [] }); continue; }
  screened.merged = (screened.merged ?? 0) + 1;
  const rank = (x: any) => (x.evidence === 'demand' ? 1000 : 0) + x.total;
  const [keepP, other] = rank(p) > rank(cur) ? [{ ...p, related: cur.related }, cur] : [cur, p];
  keepP.related.push({ id: other.id, title: other.title, type: other.type, total: other.total, url: other.sources?.[0]?.url ?? null, date: other.seen });
  const urls = new Set(keepP.sources.map((x: any) => x.url));
  for (const src of other.sources ?? []) if (!urls.has(src.url)) keepP.sources.push(src);
  const names = new Set(keepP.people.map((x: any) => x.name.toLowerCase()));
  for (const pe of other.people ?? []) if (!names.has(pe.name.toLowerCase())) keepP.people.push(pe);
  keepP.offers = [...new Set([...(keepP.offers ?? []), ...(other.offers ?? [])])];
  byOrg.set(k, keepP);
}
const playsOut: any[] = [...byOrg.values()];

// ---- public tenders: open ones are live demand; recent / renewable contact-centre & AI contracts are triggers
const tenders = await sql`SELECT * FROM public_tenders WHERE closes IS NULL OR closes > now() - interval '3 years' ORDER BY closes DESC NULLS FIRST`;
const seenTender = new Set<string>(); // a re-issued tender (same buyer, same scope) is one item: keep the latest
const dayMs = 864e5, now = Date.now();
const iso = (d: any) => (d ? new Date(d).toISOString().slice(0, 10) : null);
for (const t of tenders) {
  const scope = (t.scope ?? []) as ServiceCat[];
  if (!scope.length) continue; // out of our service lines after re-scoping
  const tk = key(t.buyer) + '|' + [...t.scope].sort().join(',') + '|' + String(t.title).slice(0, 40);
  if (seenTender.has(tk)) continue; seenTender.add(tk);
  const closes = t.closes ? new Date(t.closes).getTime() : null;
  const open = closes == null || closes >= now - dayMs;
  const sinceClose = closes == null ? 0 : (now - closes) / dayMs;
  let evidence: 'demand' | 'trigger', kind: string, en: string, ar: string, followUp: string | null = null;
  if (open) { evidence = 'demand'; kind = 'tender_open'; en = `Open public tender ${t.ref} — bids close ${iso(t.closes)}`; ar = `مناقصة عامة مفتوحة رقم ${t.ref} — آخر موعد لتقديم العروض ${iso(t.closes)}`; }
  else if (sinceClose <= 180) { evidence = 'trigger'; kind = 'tender_recent'; en = `Tender ${t.ref} closed ${iso(t.closes)} — award stage: ask who won and position for follow-on work`; ar = `أُغلقت المناقصة ${t.ref} في ${iso(t.closes)} — مرحلة الترسية: اعرف الفائز وتموضع للأعمال اللاحقة`; }
  else if (scope.some((c) => c === 'cs' || c === 'auto')) {
    const cycle = Math.ceil(sinceClose / 365) * 365; const due = new Date(closes! + cycle * dayMs);
    followUp = iso(due); evidence = 'trigger'; kind = 'renewal';
    en = `Contract tendered ${iso(t.closes)} — likely up for renewal around ${followUp}. Engage before the re-tender.`; ar = `طُرح العقد في ${iso(t.closes)} — يُرجّح تجديده قرابة ${followUp}. تواصل قبل إعادة الطرح.`;
  } else continue;
  const [lo, hi] = scope.map((c) => SERVICE_VALUE[c]).reduce((a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
  playsOut.push({
    id: 'T' + String(t.ref).replace(/\D/g, '').slice(-7), title: t.title, lang: 'ar', type: open ? 'tender' : kind === 'renewal' ? 'tender_renewal' : 'tender_award', track: 'enterprise', country: t.country,
    sector: /شركة|company|bank|بنك/i.test(t.buyer) ? 'other' : 'government', org: canon(t.buyer), org_ar: t.buyer,
    total: open ? 90 : kind === 'renewal' ? 72 : 65, tier: open ? 'leader' : 'team', confidence: 'high', scores: null,
    why: [{ en, ar, snapshotId: 'tender' }], risks: [], buyers: [], offers: [...new Set(scope.flatMap((c) => SERVICE_OFFERS[c]))], cats: scope,
    proof: null, low: lo, high: hi, band: null, outreach: null, people: [], related: [],
    sources: [{ id: 'tender', title: t.title, excerpt: `${t.buyer} · ${t.category ?? ''} · ${t.ref}`, url: t.url, outlet: 'JONEPS — Jordan e-Procurement (public)', date: iso(t.published) ?? iso(t.first_seen_at), lang: 'ar' }],
    seen: iso(t.published) ?? iso(t.first_seen_at), deadline: open ? iso(t.closes) : null, followUp, tenderRef: t.ref,
    evidence, evidenceKind: kind, evidenceWhy: { en, ar },
  });
}
playsOut.sort((a, b) => (a.evidence === b.evidence ? 0 : a.evidence === 'demand' ? -1 : 1) || b.total - a.total);
const keptId = new Map<string, string>(playsOut.flatMap((p) => [[p.id, p.id], ...p.related.map((r: any) => [r.id, p.id])] as [string, string][]));

const add = (name: string, base: Omit<Logo, 'offers' | 'updates' | 'playIds' | 'maxScore' | 'tier' | 'name' | 'id'>, u: Upd, score: number | null, tier: string | null, offers: string[]) => {
  const k = key(name);
  const l = logos.get(k) ?? { id: Buffer.from(k).toString('base64url').slice(0, 16), name: canon(name), ...base, maxScore: 0, tier: null, offers: new Set<string>(), updates: [], playIds: [] };
  if (score != null && score > l.maxScore) { l.maxScore = score; l.tier = tier; }
  offers.forEach((o) => l.offers.add(o));
  if (!l.updates.some((x) => x.url === u.url)) l.updates.push(u);
  if (u.playId && !l.playIds.includes(u.playId)) l.playIds.push(u.playId);
  l.international ||= base.international;
  if (base.sector !== 'other' && l.sector === 'other') l.sector = base.sector;
  logos.set(k, l);
};
for (const s of signals) {
  if (!s.name_en || !MET.has(s.country) || s.is_competitor) continue;
  add(s.name_en, { sector: s.sector, country: s.country, international: isInternational(s.title, s.name_en), competitor: !!s.is_competitor },
    { title: s.title, url: s.src?.url ?? '', outlet: s.src?.outlet ?? '', date: s.src?.date ?? s.first_seen_at, type: s.type, total: s.total, playId: s.play_id ? short(s.play_id) : null },
    s.total, s.tier, s.offer_keys ?? []);
}
// ---- company news that is not (yet) a buying signal: makes the logo list inclusive ("Watching")
const news = await sql`
  SELECT sn.title, sn.excerpt, sn.url, coalesce(src.name, '') AS outlet, coalesce(sn.published_at, sn.fetched_at) AS date, src.country AS src_country
  FROM snapshots sn LEFT JOIN sources src ON src.id = sn.source_id
  WHERE NOT sn.is_demo AND NOT EXISTS (SELECT 1 FROM signal_sources ss WHERE ss.snapshot_id = sn.id) AND coalesce(sn.published_at, sn.fetched_at) > now() - interval '60 days'`;
const comps = (await sql`SELECT name, aliases FROM competitors`).flatMap((c) => [c.name, ...c.aliases]);
// Names that are places, people, events or headline words — never a logo.
const NAME_NOISE = /^(?:Japan|Poland|Qatar|Pakistan|West|East|Eastern Province|Western Region|Trump|Madbouly|Putin|Netanyahu|Erdogan|MoU|Missiles?|Coalition|Air Defenses?|Less|More|Attiyah|Al-Attiyah|Jennifer Lopez|Evanescence|Revived Egypt|Iliad)$|\b(?:Agreements?|Declares?|Delegates?|Destroys?|Safeguard|Hackathon|Cold Air|Emergency|Ballistic|Missiles?|Drones?|Sevens|7s|Concert|Tour|Ruler|Crown Prince|Discuss(?:es)?|Counterpart|-owned|-backed)\b|^Way /i;
// A name made only of generic words ("Digital Health", "Control Centre", "Saudi Arabia Bank") is not a logo.
const GENERIC_TOKENS = new Set('the of for and & al saudi arabia arabian uae emirates abu dhabi dubai egypt jordan west east gulf national international regional global united new best future digital health healthcare occupational control relief advisory monthly rent pay priority pass way development developments company group bank centre center council authority ministry department hospital university fund agency commission office services service airport airline airlines care medical clinic public private general holding holdings capital investment investments trade'.split(' '));
const allGeneric = (n: string) => n.toLowerCase().split(/[\s-]+/).every((w) => GENERIC_TOKENS.has(w));
const KNOWN_ORGS =new Set((await sql`SELECT lower(name_en) AS n FROM organisations WHERE NOT is_demo`).map((r) => r.n as string));
const compRe = comps.length ? new RegExp(`\\b(${comps.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i') : null;
for (const n of news) {
  const subj = headlineSubject(n.title);
  const ex = classify(`${n.title}\n${n.excerpt}`, comps);
  // Company news in the region: the headline's subject, plus the other party in a partnership or deal ("X signs MoU with Y").
  if (!MET.has(ex.country) || ex.competitors.length) continue;
  const base = (name: string) => ({ sector: ex.sector, country: ex.country, international: isInternational(n.title, name), competitor: false });
  const upd = { title: n.title, url: n.url, outlet: n.outlet, date: n.date, type: 'news', total: null, playId: null };
  const okName = (name: string) => !NAME_NOISE.test(name) && buyerCheck({ org: name, title: n.title, type: 'news', offers: ['x'] }).clean;
  // Headline subject: a company doing business, in a sector we serve (or with an organisation word in its name).
  if (isCompanyNews(n.title, subj) && (ex.sector !== 'other' || ORG_WORD.test(subj!)) && okName(subj!)) add(subj!, base(subj!), upd, null, null, []);
  // The other party in a deal or partnership, when it is clearly an organisation.
  const cp = counterpartOf(n.title, subj);
  if (cp && !(compRe?.test(cp)) && (ORG_WORD.test(cp) || KNOWN_ORGS.has(cp.toLowerCase())) && cp.split(/\s+/).length <= 5 && okName(cp)) add(cp, base(cp), upd, null, null, []);
  // Organisations named in the headline with an organisation word ("… Emirates NBD and Dubai Health Authority …").
  for (const o of extractOrgs(n.title)) if (o !== subj && o !== cp && !AR_TEXT.test(o) && !/^(The|A|An)\s/.test(o) && o.split(/\s+/).length <= 5 && !(compRe?.test(o)) && okName(o)) add(o, base(o), upd, null, null, []);
}
const logosOut = [...logos.values()].filter((l) => !NAME_NOISE.test(l.name) && (l.playIds.length > 0 || !allGeneric(l.name)) && buyerCheck({ org: l.name, title: '', type: 'news', offers: ['x'] }).clean).map((l) => {
  l.playIds = [...new Set(l.playIds.map((id) => keptId.get(id)).filter(Boolean) as string[])];
  const delivery = DELIVERY_COUNTRIES.includes(l.country);
  const signal = l.maxScore >= 55 && l.playIds.length > 0;
  const sellable = l.offers.size > 0;
  return {
    id: l.id, name: l.name, sector: l.sector, country: l.country, international: l.international, maxScore: l.maxScore, tier: l.tier,
    offers: [...l.offers], playIds: l.playIds,
    checks: { delivery, signal, sellable }, qualifies: delivery && signal && sellable,
    updates: l.updates.sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 6),
  };
}).sort((a, b) => Number(b.qualifies) - Number(a.qualifies) || b.maxScore - a.maxScore || a.name.localeCompare(b.name));

// ---- market trends mapped to offers we can sell and deliver
const THEMES = [
  { k: 'gov_ai', en: 'Government AI & digital services', ar: 'الذكاء الاصطناعي والخدمات الحكومية الرقمية', m: (s: any) => s.type === 'gov_cx_programme' || (s.sector === 'government' && ['expansion', 'new_entity', 'leader_appointed'].includes(s.type)), offers: ['ix_hello', 'cx_strategy', 'ix_hero'] },
  { k: 'cx_ops', en: 'Contact-centre & CX transformation', ar: 'تحويل مراكز الاتصال وتجربة العملاء', m: (s: any) => ['cc_transformation', 'service_ratings', 'complaints'].includes(s.type) || (['tender', 'tender_award'].includes(s.type) && /customer|contact|call cent|service|experience|CX|digital|خدمة|مركز اتصال|المتعاملين/i.test(s.title)), offers: ['managed_cc', 'ix_hero', 'cx_health_check'] },
  { k: 'health', en: 'Healthcare consolidation & new capacity', ar: 'اندماجات الرعاية الصحية والسعة الجديدة', m: (s: any) => s.sector === 'healthcare', offers: ['managed_cc', 'cx_health_check', 'ix_hello'] },
  { k: 'bank_mna', en: 'Banking & financial M&A', ar: 'الاستحواذ والاندماج في القطاع المالي', m: (s: any) => s.type === 'mna' && ['bfsi', 'fintech'].includes(s.sector), offers: ['managed_cc', 'cx_strategy', 'collections'] },
  { k: 'funding', en: 'Startup & fintech funding', ar: 'تمويل الشركات الناشئة والتقنية المالية', m: (s: any) => s.type === 'funding', offers: ['b2b_b2c_sales', 'managed_cc', 'collections', 'trust_safety'] },
  { k: 'intl', en: 'International firms setting up in the UAE', ar: 'شركات عالمية تؤسس حضورها في الإمارات', m: (s: any) => isInternational(s.title, s.name_en) || s.type === 'regional_hq', offers: ['managed_cc', 'b2b_b2c_sales', 'cx_strategy'] },
  { k: 'workforce', en: 'Emiratisation & workforce rules', ar: 'التوطين وتشريعات القوى العاملة', m: (s: any) => s.type === 'regulation', offers: ['training_quality', 'managed_cc'] },
  { k: 'outsourcing', en: 'Outsourcing & shared services', ar: 'الإسناد الخارجي والخدمات المشتركة', m: (s: any) => s.type === 'outsourcing', offers: ['back_office', 'managed_cc', 'tech_support'] },
  { k: 'retail', en: 'Retail & e-commerce growth', ar: 'نمو التجزئة والتجارة الإلكترونية', m: (s: any) => s.sector === 'retail', offers: ['ecom_cx', 'managed_cc', 'b2b_b2c_sales'] },
  { k: 'growth', en: 'Expansion, launches & new licences', ar: 'التوسع والإطلاقات والتراخيص الجديدة', m: (s: any) => ['expansion', 'cross_border', 'new_licence', 'seasonal_peak', 'hiring_cs'].includes(s.type), offers: ['managed_cc', 'b2b_b2c_sales'] },
];
const inRegion = signals.filter((s) => MET.has(s.country));
const trends = THEMES.map((th) => {
  const hits = inRegion.filter(th.m);
  const deliverable = hits.filter((s) => DELIVERY_COUNTRIES.includes(s.country)).length;
  return {
    k: th.k, en: th.en, ar: th.ar, offers: th.offers, count: hits.length, deliverable,
    logos: [...new Set(hits.map((s) => s.name_en).filter(Boolean))].slice(0, 8),
    avgScore: hits.length ? Math.round(hits.reduce((a, s) => a + s.total, 0) / hits.length) : 0,
    items: hits.sort((a, b) => b.total - a.total).slice(0, 4).map((s) => ({ title: s.title, url: s.src?.url ?? '', outlet: s.src?.outlet ?? '', date: s.src?.date ?? s.first_seen_at, playId: s.play_id ? short(s.play_id) : null })),
  };
}).filter((t) => t.count > 0).sort((a, b) => b.count * b.avgScore - a.count * a.avgScore);

const [{ articles }] = await sql`SELECT count(*)::int AS articles FROM snapshots WHERE NOT is_demo`;
const [{ sources }] = await sql`SELECT count(*)::int AS sources FROM sources WHERE enabled AND last_success_at IS NOT NULL`;
const meta = { articles, sources, date: new Date().toISOString(), plays: playsOut.length, demand: playsOut.filter((p) => p.evidence === 'demand').length, triggers: playsOut.filter((p) => p.evidence === 'trigger').length, tenders: tenders.length, screened, logos: logosOut.length, qualifying: logosOut.filter((l) => l.qualifies).length };
// ---- English only: the page shows no Arabic. Arabic text is replaced by its translation (AI translation stored on the
// snapshot, or data/translations-en.json); anything with no translation is left off the page and counted.
const AR = /[؀-ۿ]/;
const TR: Record<string, string> = JSON.parse(readFileSync('data/translations-en.json', 'utf8'));
const EXC: Record<string, string> = {};
for (const r of await sql`SELECT title, title_translated, excerpt, excerpt_translated FROM snapshots WHERE title_translated IS NOT NULL OR excerpt_translated IS NOT NULL`) {
  if (r.title_translated) TR[r.title.trim()] ??= r.title_translated;
  if (r.excerpt_translated) EXC[String(r.excerpt).slice(0, 500)] = r.excerpt_translated;
}
const en = (s: string | null | undefined): string | null => {
  if (!s || !AR.test(s)) return s ?? null;
  const t = TR[s.trim()];
  if (t) return t;
  // A sentence that quotes an Arabic headline we have translated ("Reported: “…” (outlet)")
  let out = s; for (const [a, e] of Object.entries(TR)) if (a.length > 12 && out.includes(a)) out = out.split(a).join(e);
  return AR.test(out) ? null : out;
};
const SCOPE_EN: Record<string, string> = { cs: 'Contact-centre & customer-service', auto: 'AI & automation', app: 'App & digital services', consult: 'Consultancy', ops: 'Back-office & data operations' };
// Outlet names: "Abu Dhabi Media Office — الصحة" → "Abu Dhabi Media Office (Arabic)"; "الشرق الأوسط (Asharq Al-Awsat, Arabic)" → "Asharq Al-Awsat (Arabic)".
const outletEn = (o: string) => {
  if (!AR.test(o)) return o;
  const inner = /\(([^)]*[A-Za-z][^)]*)\)/.exec(o)?.[1]?.replace(/,?\s*Arabic/i, '').trim();
  const base = inner || o.split(/\s—\s/).filter((x) => !AR.test(x)).join(' — ').trim() || 'Arabic-language outlet';
  return `${base} (Arabic)`;
};
const stripAr = (o: any): any => {
  if (Array.isArray(o)) return o.map(stripAr);
  if (o instanceof Date) return o.toISOString();
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'ar' && !k.endsWith('_ar')).map(([k, v]) => [k, k === 'outlet' && typeof v === 'string' ? outletEn(v) : stripAr(v)]));
  return o;
};
const VISIT = /\b(leader|president|prime minister|king|emir|crown prince|minister)\b.{0,60}\b(arrives?|visits?|for umrah|performs? umrah)\b/i;
const NOT_BUYER_ORG_EXPORT = /\b(chechen|chechnya)\b|\b(readies|eyes|prepares)\b/i;
let untranslated = 0;
const englishPlays: any[] = [];
for (const p of playsOut) {
  const isTender = String(p.id).startsWith('T');
  const org = en(p.org) ?? (isTender ? `Jordanian public entity (tender ${p.tenderRef})` : null);
  const title = en(p.title) ?? (isTender ? `${(p.cats ?? []).map((c: string) => SCOPE_EN[c]).filter(Boolean).join(' / ') || 'Services'} tender — ${org}` : null);
  if (!org || !title) { untranslated++; continue; }
  // Visits by heads of state or politicians are not buying signals, and an organisation name must not be a headline fragment.
  if (VISIT.test(title) || NOT_BUYER_ORG_EXPORT.test(org) || (org === title.replace(/\s+as\s+.*$/i, ''))) continue;
  const sources = (p.sources ?? []).map((s: any) => {
    const st = s.id === 'tender' ? title : en(s.title);
    if (!st) return null;
    const ex = s.id === 'tender' ? `${org} · tender ${p.tenderRef}` : AR.test(s.excerpt ?? '') ? (EXC[String(s.excerpt).slice(0, 500)] ?? '') : s.excerpt;
    return { ...s, title: st, excerpt: ex, lang: 'en' };
  }).filter(Boolean);
  const related = (p.related ?? []).map((r: any) => { const t = en(r.title); return t ? { ...r, title: t } : null; }).filter(Boolean);
  const why = (p.why ?? []).map((w: any) => { const t = en(w.en); return t ? { ...w, en: t } : null; }).filter(Boolean);
  const people = (p.people ?? []).map((x: any) => ({ ...x, name: en(x.name) ?? x.name, title: en(x.title) ?? x.title })).filter((x: any) => !AR.test(`${x.name} ${x.title}`));
  const outreach = p.outreach && !AR.test(JSON.stringify(p.outreach.en ?? '')) ? { en: p.outreach.en } : null;
  englishPlays.push(stripAr({ ...p, org, title, lang: 'en', headline: en(p.headline), sources, related, why, people, outreach }));
}
playsOut.length = 0; playsOut.push(...englishPlays);
const englishLogos = logosOut.map((l) => {
  const name = en(l.name);
  if (!name) { untranslated++; return null; }
  const updates = l.updates.map((u) => { const t = en(u.title); return t ? { ...u, title: t } : null; }).filter(Boolean) as typeof l.updates;
  return stripAr({ ...l, name, updates });
}).filter((l): l is NonNullable<typeof l> => !!l && l.updates.length > 0);
// A translated Arabic name can match an English logo already listed: merge them.
const byKey = new Map<string, (typeof englishLogos)[number]>();
for (const l of englishLogos) {
  const k = key(l.name), cur = byKey.get(k);
  if (!cur) { byKey.set(k, l); continue; }
  cur.updates = [...cur.updates, ...l.updates.filter((u) => !cur.updates.some((x) => x.url === u.url))].slice(0, 6);
  cur.playIds = [...new Set([...cur.playIds, ...l.playIds])]; cur.offers = [...new Set([...cur.offers, ...l.offers])];
  cur.maxScore = Math.max(cur.maxScore, l.maxScore); cur.qualifies ||= l.qualifies;
}
logosOut.length = 0; logosOut.push(...byKey.values());
const englishTrends = trends.map((t) => stripAr({ ...t, logos: t.logos.map(en).filter(Boolean), items: t.items.map((i) => { const x = en(i.title); return x ? { ...i, title: x } : null; }).filter(Boolean) }));
trends.length = 0; trends.push(...englishTrends);
Object.assign(meta, { untranslated, plays: playsOut.length, logos: logosOut.length, qualifying: logosOut.filter((l) => l.qualifies).length,
  demand: playsOut.filter((p) => p.evidence === 'demand').length, triggers: playsOut.filter((p) => p.evidence === 'trigger').length });

// Account-specific facts for the brief, copied word for word from the articles (main story first, then related news).
for (const p of playsOut as any[]) Object.assign(p, briefFacts(p.org ?? null, p.title, p.sources ?? []));
// Industry: the account's own name and the headline outrank side mentions in the article body.
for (const p of playsOut as any[]) if (!String(p.id).startsWith('T')) Object.assign(p, industryOf({ org: p.org, title: p.title, sector: p.sector }));
for (const l of logosOut as any[]) Object.assign(l, industryOf({ org: l.name, title: l.updates?.[0]?.title, sector: l.sector }));
// UAE luxury-retail watch: luxury houses and retailers active in the UAE in the last 120 days, from public articles.
const luxRows = await sql`SELECT sn.title, sn.title_translated, sn.excerpt, sn.excerpt_translated, sn.url, sn.published_at, coalesce(src.name, '') AS outlet
  FROM snapshots sn LEFT JOIN sources src ON src.id = sn.source_id WHERE NOT sn.is_demo AND coalesce(sn.published_at, sn.fetched_at) > now() - interval '120 days'`;
const luxury = new Map<string, any>();
for (const r of luxRows as any[]) {
  const title = r.title_translated || r.title || '', ex = r.excerpt_translated || r.excerpt || '';
  if (AR_TEXT.test(title)) continue;
  const brand = luxuryMatch(title, ex); if (!brand) continue;
  const e = luxury.get(brand) ?? { name: brand, country: 'AE', sector: 'retail', segment: 'luxury', updates: [] as any[] };
  if (!e.updates.some((u: any) => u.title === title)) e.updates.push({ title, date: r.published_at ? new Date(r.published_at).toISOString().slice(0, 10) : null, url: r.url, outlet: r.outlet });
  luxury.set(brand, e);
}
const luxuryOut = [...luxury.values()].map((e) => ({ ...e, updates: e.updates.sort((a: any, b: any) => String(b.date).localeCompare(String(a.date))).slice(0, 5) }))
  .sort((a, b) => String(b.updates[0]?.date).localeCompare(String(a.updates[0]?.date)));
const w = (f: string, d: unknown) => writeFileSync(path.join(outDir, f), JSON.stringify(d));
w('luxury.json', luxuryOut);
// Public relationship map: who each target account appears with in the news (partners, vendors, events, executives).
const orgRows = await sql`SELECT name_en, coalesce(aliases, '{}') AS aliases, is_competitor FROM organisations WHERE NOT is_demo`;
const aliasOf = new Map((orgRows as any[]).map((o) => [String(o.name_en).toLowerCase(), (o.aliases as string[]).filter((a) => !AR_TEXT.test(a))]));
const tNames = [...new Set([...(playsOut as any[]).map((p) => p.org), ...(logosOut as any[]).map((l) => l.name), ...luxuryOut.map((l) => l.name)].filter(Boolean))] as string[];
const relTargets = tNames.map((n) => ({ name: n, aliases: aliasOf.get(n.toLowerCase()) ?? [] }));
const relOthers = (orgRows as any[]).filter((o) => !o.is_competitor && !tNames.some((n) => n.toLowerCase() === String(o.name_en).toLowerCase())).map((o) => ({ name: o.name_en, aliases: aliasOf.get(String(o.name_en).toLowerCase()) ?? [] }));
const execRows = await sql`SELECT pe.name, coalesce(pe.title, '') AS title, o.name_en AS org FROM people pe JOIN organisations o ON o.id = pe.org_id WHERE NOT pe.is_demo`;
const artRows = await sql`SELECT coalesce(sn.title_translated, sn.title) AS title, concat_ws(' ', coalesce(sn.excerpt_translated, sn.excerpt), left(sn.body, 4000)) AS text, sn.url, sn.published_at, coalesce(src.name, '') AS outlet
  FROM snapshots sn LEFT JOIN sources src ON src.id = sn.source_id WHERE NOT sn.is_demo AND coalesce(sn.published_at, sn.fetched_at) > now() - interval '365 days'`;
const arts = (artRows as any[]).filter((a) => !AR_TEXT.test(a.title)).map((a) => ({ title: a.title, text: a.text || '', url: a.url, date: a.published_at ? new Date(a.published_at).toISOString().slice(0, 10) : null, outlet: a.outlet }));
const relations = buildRelations(relTargets, relOthers, (execRows as any[]).map((e) => ({ name: e.name, title: e.title, org: e.org })), arts, 6, extractOrgs, new Set([...(orgRows as any[]).map((o) => String(o.name_en).toLowerCase()), ...(playsOut as any[]).map((p) => String(p.org || '').toLowerCase()), ...luxuryOut.map((l) => l.name.toLowerCase())]));
w('relations.json', relations);
w('plays.json', playsOut); w('logos.json', logosOut); w('trends.json', trends); w('meta.json', meta);
console.log(`✔ exported to ${outDir}: ${playsOut.length} plays, ${logosOut.length} logos (${meta.qualifying} qualify), ${trends.length} trends, ${luxuryOut.length} UAE luxury accounts, ${Object.keys(relations).length} relationship maps, ${articles} articles from ${sources} sources`);
await sql.end();
