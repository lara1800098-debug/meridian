/**
 * Account-specific facts for the brief. Everything returned is copied word for word from the public articles
 * (sentences, figures, names), so the brief never states a fact the news did not.
 */
export type BriefSource = { title?: string | null; excerpt?: string | null; url?: string | null; outlet?: string | null; date?: string | null };
export type BriefFact = { text: string; url: string | null; outlet: string | null };
export type BriefFacts = { facts: BriefFact[]; scale: string[]; counterpart: string | null; outlets: string[] };

// Figures that size the account: money, counts of customers/branches/staff/passengers, growth rates.
const MONEY = /(?:US\$|\$|USD|AED|Dhs?|SAR|SR|EGP|JOD)\s?\d[\d,.]*\s?(?:bn|billion|mn|million|m|k|thousand)?\b(?:\s?\([^)]{0,30}\))?|\b\d[\d,.]*\s?(?:billion|million|bn|mn)\s?(?:dirhams?|riyals?|dollars|pounds|dinars)\b/gi;
const COUNT = /\b\d[\d,.]*\s?(?:million|m|k|thousand)?\+?\s(?:customers|clients|users|subscribers|members|passengers|visitors|patients|students|employees|staff|jobs|agents|branches|stores|outlets|hypermarkets|clinics|hospitals|beds|flights|routes|destinations|countries|cities|markets|orders|transactions|policyholders|accounts|cards|services)\b/gi;
const PCT = /\b\d[\d.]*\s?(?:%|per cent|percent)\s(?:growth|increase|rise|jump|expansion)/gi;
const AR_FIG = /[\d٠-٩][\d٠-٩,.]*\s?(?:ألف|مليون|مليار)?\s?(?:درهم|ريال|دولار|جنيه|دينار|عميل|متعامل|مستخدم|مسافر|موظف|فرع|متجر|عيادة|مستشفى|رحلة|خدمة|طالب|مريض)/g;
const BUSINESS = /\b(customers?|clients?|users|passengers|patients|branches|stores|launch|expan|acquir|merg|operat|service|digital|app|platform|contact|support|growth|hire|hiring|jobs|market|licen|contract|tender|outsourc|AI|programme|strategy)\w*/i;
const AR_BUSINESS = /(العملاء|المتعاملين|خدمة|خدمات|منصة|تطبيق|إطلاق|توسع|استحواذ|اندماج|فروع|عقد|مناقصة|رقمي|الذكاء الاصطناعي|تشغيل|المسافرين)/;
const NOISE = /\bThe post\b|\[(…|\.\.\.)\]|\b(subscribe|newsletter|click here|read more|follow us|get updated|whatsapp channel|cookie|all rights reserved|podcast|episode)\b/i;

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s"“'‘«-]+|[\s"”'’»]+$/g, '').trim();
const sentences = (t: string) => clean(t).split(/(?<=[.!?؟])\s+(?=[A-Z"“«؀-ۿ0-9])/).map(clean).filter((s) => s.length >= 40);

/** The other party in a merger, acquisition or partnership headline: "X to acquire Emirates Islamic to form …" → "Emirates Islamic". */
export function counterpartOf(title: string, org: string | null): string | null {
  const deal = /(partner|MoU|memorandum|agreement|deal|acqui|merg|joint venture|teams? up|alliance)/i.test(title);
  const m = (deal ? /\b(?:to acquire|acquires?|acquired|to buy|buys|to merge with|merges? with|takeover of|acquisition of|with|and)\s+((?:[A-Z][\w&'’.-]*\s?){1,5})/ : /\b(?:to acquire|acquires?|acquired|to buy|buys|to merge with|merges? with|takeover of|acquisition of)\s+((?:[A-Z][\w&'’.-]*\s?){1,5})/).exec(title);
  if (!m) return null;
  const c = m[1].trim().replace(/\s(?:to|for|in|at|from|as|on)$/i, '').replace(/['’]s$/, '').trim();
  if (!c || c.length < 3 || (org && (org.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(org.toLowerCase())))) return null;
  if (/^(Saudi Vision|Vision 2030|The|A|An|UAE|Saudi|Egypt|Jordan|Dubai|Abu Dhabi|Riyadh|Cairo|Amman)$/i.test(c)) return null;
  return c;
}

export function briefFacts(org: string | null, title: string, sources: BriefSource[]): BriefFacts {
  const orgRe = org ? new RegExp(org.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'i') : null;
  const titleWords = new Set(title.toLowerCase().match(/[\p{L}\d]{5,}/gu) ?? []);
  const seen = new Set<string>();
  const scored: (BriefFact & { score: number })[] = [];
  const scale: string[] = [];
  const numKey = (v: string) => (v.match(/\d[\d,.]*/)?.[0] ?? v).replace(/,/g, '');
  // One entry per figure: "Dh585 billion ($159.2 billion)" and "Dh585bn" are the same number.
  const addScale = (s: string) => { const v = clean(s); if (v.length >= 3 && !scale.some((x) => numKey(x) === numKey(v)) && scale.length < 4) scale.push(v); };
  sources.forEach((src, si) => {
    for (const s of sentences(src.excerpt ?? '')) {
      if (NOISE.test(s) || seen.has(s.toLowerCase()) || s.split(/\s+/).length < 8) continue;
      seen.add(s.toLowerCase());
      const ar = /[؀-ۿ]/.test(s);
      const aboutOrg = orgRe ? orgRe.test(s) : false;
      const overlap = (s.toLowerCase().match(/[\p{L}\d]{5,}/gu) ?? []).filter((w) => titleWords.has(w)).length;
      // A sentence must be about this account (names it, or shares the headline's words) to count as a fact about it.
      if (!aboutOrg && overlap < 2) continue;
      const figs = [...s.matchAll(MONEY), ...s.matchAll(COUNT), ...s.matchAll(PCT), ...s.matchAll(AR_FIG)].map((m) => m[0]);
      figs.forEach(addScale);
      const score = (aboutOrg ? 3 : 0) + Math.min(overlap, 4) + figs.length * 2 + ((ar ? AR_BUSINESS : BUSINESS).test(s) ? 2 : 0) - si * 0.5;
      scored.push({ text: s.length > 260 ? s.slice(0, 257).replace(/\s\S*$/, '') + '…' : s, url: src.url ?? null, outlet: src.outlet ?? null, score });
    }
  });
  for (const m of title.matchAll(MONEY)) addScale(m[0]);
  const facts = scored.sort((a, b) => b.score - a.score).slice(0, 3).map(({ score, ...f }) => f);
  const outlets = [...new Set(sources.map((s) => (s.outlet ?? '').split(' —')[0].trim()).filter(Boolean))];
  return { facts, scale, counterpart: counterpartOf(title, org), outlets };
}
