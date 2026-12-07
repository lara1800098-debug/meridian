/**
 * Clean-buyer gate: an opportunity is shown to sales only when it names a real organisation that could buy from us
 * and the news is a buying signal we can sell into. Everything else stays visible as market news (Trends), never as a lead.
 */
export type BuyerInput = { org: string | null | undefined; title: string; type: string; offers?: string[] | null; url?: string | null };
export type BuyerVerdict = { clean: boolean; reason: null | 'no_org' | 'generic_org' | 'investor' | 'too_small' | 'no_offer' | 'advertorial' | 'not_cx' | 'not_business' };

// Umbrella names — a government or a place is market context, not a buyer we can contact.
const GENERIC_ORG = /^(?:the\s+)?(?:(?:government of\s+)?(?:abu dhabi|dubai|sharjah|ajman|ras al khaimah|fujairah|umm al quwain|uae|united arab emirates|the uae|emirates|saudi arabia|saudi|ksa|kingdom of saudi arabia|egypt|jordan|gcc|mena|middle east|gulf)(?:\s+government)?|government|federal government|ministry|authority|council|cabinet)$/i;
const GENERIC_AR = /^(?:حكومة\s+)?(?:أبوظبي|دبي|الشارقة|الإمارات|دولة الإمارات|السعودية|المملكة|مصر|الأردن)$|^(?:الحكومة|الوزارة|الهيئة|المجلس)$/;
// Investors and funds are not service buyers — the companies they back are.
const INVESTOR_ORG = /\b(?:partners|ventures|venture capital|capital|fund|funds|investments?|asset management|private equity|angels?|vc|accelerator|incubator)\b/i;
const FUND_NEWS = /\b(?:closes?|closing|launch(?:es|ed)?|raises?)\b[^.]{0,40}\bfund\b|\bfund (?:close|closing)\b|صندوق/i;
const ADVERTORIAL = /\b(?:a hub for|offers? seamless|why (?:an?|the) .+ is a smart|buyer'?s guide|guide to|tips for|things to (?:do|know)|best .+ to buy|how to|deals? of the (?:day|week)|review:)\b/i;
const NON_CX_CONTRACT = /\b(?:construct|build(?:ing)?|villas?|towers?|roads?|bridges?|infrastructure|civil works|EPC|pipeline|drilling|dredging|substation|metro line)\b/i;
const CX_WORDS = /customer|contact cent|call cent|service|experience|\bCX\b|digital|app|platform|support|خدمة|المتعاملين|مركز اتصال/i;
// Not a business story: conflict, crime, courts, accidents, protocol visits. Never a sales lead, whoever is named.
const NOT_BUYER_ORG = /\b(?:houthis?|hamas|hezbollah|isis|daesh|taliban|al-?qaeda|militia|rebels?|court|courts|prosecution|security council|united nations|public prosecutor|police|army|armed forces|chechen|chechnya)\b|الحوثي|حماس|حزب الله|محكمة|مجلس الأمن|الأمم المتحدة|النيابة|الشرطة/i;
const NOT_BUSINESS = /\b(?:attacks?|attacked|kill(?:s|ed|ing)?|dies|died|dead|death|injur(?:ed|ies)|missile|drone strike|explosion|court (?:orders|rules|ruling|sentences)|sentenced|jailed|arrested|convicted|lawsuit|sues|fraud|scam|smuggl\w*|crash|fire breaks|earthquake|flood|weather|rain|condolences?|mourns|tours? .{0,40}pavilion|visits? .{0,40}(?:pavilion|stand|booth))\b|هجوم|مقتل|وفاة|حادث|محكمة|حكم بال|القبض|يعزي|تعزية/i;
// Not an organisation: people and their titles, events and festivals, stray headline words.
const PERSON_OR_EVENT = /\b(?:minister|ministers|ambassador|secretary|president|ceo|chairman|candidate|official|officials|residents|pilgrims|workers?|festival|celebration|eid|national day|week|summit|expo|exhibition|forum|conference|awards?|season|cup|championship|marathon|gitex)\b|مرشح|وزير|سفير|مهرجان|احتفال|معرض|منتدى|مؤتمر/i;
const STRAY_WORD = /^(?:everything|foreign|hub|enabling|militants|global|national|international|local|new|top|best|first|why|how|what|when|where|inside|exclusive|breaking|update|watch|explainer|opinion|editorial|analysis|report|study|survey|experts?|investors?|shoppers?|travellers?|tourists?|customers?|residents?|people|women|men|children|students?|families|drivers?)$/i;
const ADVERTORIAL_URL = /\/(?:advertorial|sponsored|partner-content|gn-focus|brand-?studio|promoted)\//i;
const ANNIVERSARY = /\bmarks? \d+ years\b|\banniversary\b|\bcelebrat\w+|\bwins? (?:a )?car\b|ذكرى|احتفال/i;
const FUND_APPROVAL = /\b(?:approves?|approved|launch(?:es|ed)?|closes?|closed|unveils?)\b[^.]{0,50}\bfund\b/i;
const SMALL_ROUND = /\b(?:pre-?seed|seed|angel|pre-series a)\b/i;

/** Parse the largest money amount in a headline, in USD (USD, AED/Dh, SAR, EGP, JOD). Null when none is stated. */
export function amountUsd(text: string): number | null {
  const fx: Record<string, number> = { usd: 1, '$': 1, us$: 1, aed: 1 / 3.6725, dh: 1 / 3.6725, dhs: 1 / 3.6725, sar: 1 / 3.75, sr: 1 / 3.75, egp: 1 / 48, jod: 1.41 };
  const unit: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
  let best: number | null = null;
  const re = /(us\$|\$|usd|aed|dhs?|sar|sr|egp|jod)\s?(\d+(?:[.,]\d+)?)\s?(k|thousand|mn|m|million|bn|b|billion)?\b/gi;
  for (const m of text.matchAll(re)) {
    const v = parseFloat(m[2].replace(',', '.')) * (m[3] ? unit[m[3].toLowerCase()] : 1) * fx[m[1].toLowerCase()];
    if (!isNaN(v) && (best == null || v > best)) best = v;
  }
  return best;
}

export function buyerCheck(p: BuyerInput): BuyerVerdict {
  const org = String(p.org ?? '').trim();
  if (!org || org.length < 3 || /^\d+$/.test(org)) return { clean: false, reason: 'no_org' };
  if (GENERIC_ORG.test(org) || GENERIC_AR.test(org)) return { clean: false, reason: 'generic_org' };
  if (STRAY_WORD.test(org) || PERSON_OR_EVENT.test(org) || org.split(/\s+/).length > 6) return { clean: false, reason: 'no_org' };
  if (p.url && ADVERTORIAL_URL.test(p.url)) return { clean: false, reason: 'advertorial' };
  if (ANNIVERSARY.test(p.title)) return { clean: false, reason: 'not_business' };
  if (FUND_APPROVAL.test(p.title)) return { clean: false, reason: 'investor' };
  if (INVESTOR_ORG.test(org) || (p.type === 'funding' && FUND_NEWS.test(p.title))) return { clean: false, reason: 'investor' };
  if (NOT_BUYER_ORG.test(org) || NOT_BUSINESS.test(p.title)) return { clean: false, reason: 'not_business' };
  if (ADVERTORIAL.test(p.title)) return { clean: false, reason: 'advertorial' };
  if (!(p.offers ?? []).length) return { clean: false, reason: 'no_offer' };
  if (['tender_award', 'tender'].includes(p.type) && NON_CX_CONTRACT.test(p.title) && !CX_WORDS.test(p.title)) return { clean: false, reason: 'not_cx' };
  if (p.type === 'funding') {
    // A round has to be big enough that the company will buy outsourced CX or sales capacity within a year.
    const usd = amountUsd(p.title);
    if (SMALL_ROUND.test(p.title) || usd == null || usd < 10e6) return { clean: false, reason: 'too_small' };
  }
  return { clean: true, reason: null };
}

/** Arabic names of organisations that also appear in English, so one logo is not shown twice. */
export const AR_ALIASES: Record<string, string> = {
  'بيورهيلث': 'PureHealth', 'بيور هيلث': 'PureHealth', 'دائرة التمكين الحكومي': 'Department of Government Enablement',
  'دائرة التمكين الحكومي – أبوظبي': 'Department of Government Enablement', 'مصرف دبي الإسلامي': 'Dubai Islamic Bank', 'بنك دبي الإسلامي': 'Dubai Islamic Bank',
  'الإمارات دبي الوطني': 'Emirates NBD', 'بنك الإمارات دبي الوطني': 'Emirates NBD', 'الإمارات الإسلامي': 'Emirates Islamic', 'مصرف الإمارات الإسلامي': 'Emirates Islamic',
  'اتصالات': 'e&', 'دو': 'du', 'طيران الإمارات': 'Emirates', 'الاتحاد للطيران': 'Etihad Airways', 'هيئة كهرباء ومياه دبي': 'DEWA', 'ديوا': 'DEWA',
  'هيئة الطرق والمواصلات': 'RTA',
  'هيئة تنظيم قطاع الاتصالات': 'Telecommunications Regulatory Commission (Jordan)', 'وزارة الاقتصاد الرقمي والريادة': 'Ministry of Digital Economy and Entrepreneurship (Jordan)',
  'وكالة الأنباء الأردنية': 'Jordan News Agency (Petra)', 'وزارة النقل': 'Ministry of Transport (Jordan)', 'وزارة العدل': 'Ministry of Justice (Jordan)',
  'مستشفى الأمير حمزة': 'Prince Hamzah Hospital', 'دائرة المشتريات الحكومية': 'Government Procurement Department (Jordan)', 'وزارة الداخلية': 'Ministry of Interior (Jordan)',
  'وزارة التربية والتعليم': 'Ministry of Education (Jordan)', 'شركة الكهرباء الوطنية': 'National Electric Power Company (Jordan)', 'هيئة تنظيم النقل البري': 'Land Transport Regulatory Commission (Jordan)', 'إم 42': 'M42', 'مبادلة': 'Mubadala', 'أدنوك': 'ADNOC', 'الدار': 'Aldar', 'إعمار': 'Emaar', 'نخيل': 'Nakheel',
  'مستشفى هيلث بوينت': 'Healthpoint', 'هيلث بوينت': 'Healthpoint',
  'دائرة الصحة – أبوظبي': 'Department of Health – Abu Dhabi', 'دائرة الصحة - أبوظبي': 'Department of Health – Abu Dhabi',
};

// Public service brands that headlines name without a company word. Shown exactly as written in the news.
const SERVICE_BRANDS = /\b(TAMM|GDRFA|Saudia|Nusuk|Absher|Tawakkalna|Sehhaty|ICP|Etihad Rail|Dubai Taxi|Salik|Parkin|Riyadh Air|flynas|flyadeal|flydubai|Air Arabia|Noon|Talabat|Careem|Tabby|Tamara|Jahez|HungerStation|Ninja|Keeta)\b/;

/**
 * The buyer an item is about. Tries, in order: the headline's subject; a known Arabic name (mapped to its English name);
 * a public service brand named in the headline; the other organisations named in the text. Each candidate must pass the
 * buyer gate, so places, people, events and funds are never chosen. Null when the news names no buyer.
 */
export function pickBuyer(title: string, subject: string | null, names: string[] = []): string | null {
  const ok = (c: string | null | undefined) => !!c && !/^(Arabia|Saudi Arabia)$/i.test(c.trim()) && !/\n/.test(c) && !/-(led|based|backed)\b/i.test(c) && buyerCheck({ org: c, title: '', type: 'news', offers: ['x'] }).clean;
  if (ok(subject)) return subject!.trim();
  for (const [ar, en] of Object.entries(AR_ALIASES)) if (ar.length >= 4 && title.includes(ar)) return en;
  const brand = SERVICE_BRANDS.exec(title)?.[1];
  if (brand) return brand;
  for (const n of names) { const c = n.trim().replace(/[،,]$/, ''); if (ok(c) && c !== subject && title.includes(c)) return c; }
  return null;
}

