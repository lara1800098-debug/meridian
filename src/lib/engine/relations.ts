/**
 * Public relationship map for target accounts, rebuilt daily from the articles Meridian already reads.
 * For each account it finds, in the same public article:
 *  - other organisations it works with (partners, investors, buyers, sister companies) — "bridges";
 *  - technology vendors working with it — a partner route;
 *  - industry events it takes part in — a place to meet;
 *  - named executives of other organisations appearing alongside it — an executive bridge.
 * Every item carries the article it came from. Nothing is inferred beyond a co-mention in a public article.
 */
export const VENDORS = ['Microsoft', 'Google Cloud', 'Google', 'Amazon Web Services', 'AWS', 'Oracle', 'SAP', 'Salesforce', 'ServiceNow', 'Genesys', 'NICE', 'Avaya', 'Cisco', 'Zendesk', 'Twilio', 'IBM', 'Huawei', 'G42', 'Core42', 'Nvidia', 'OpenAI', 'Accenture', 'Deloitte', 'PwC', 'EY', 'KPMG', 'McKinsey', 'Teleperformance', 'TTEC', 'Majorel'];
export const EVENT_NAMES: [string, RegExp][] = [
  ['GITEX Global', /\bGITEX\b/i], ['World Health Expo / Arab Health', /\b(WHX|World Health Expo|Arab Health)\b/i], ['Money20/20 Middle East', /\bMoney ?20\/20\b/i],
  ['Seamless Middle East', /\bSeamless (Middle East|Saudi)\b/i], ['LEAP', /\bLEAP 20\d\d\b|\bLEAP (conference|tech)\b/i], ['World Government Summit', /\bWorld Government Summit\b/i],
  ['Cityscape', /\bCityscape\b/i], ['Arabian Travel Market', /\bArabian Travel Market\b/i], ['Abu Dhabi Finance Week', /\bAbu Dhabi Finance Week\b/i],
  ['Global Health Exhibition', /\bGlobal Health Exhibition\b/i], ['Cairo ICT', /\bCairo ICT\b/i], ['Dubai FinTech Summit', /\bDubai FinTech Summit\b/i],
  ['Future Investment Initiative', /\b(Future Investment Initiative|FII Institute|FII\d?)\b/], ['Abu Dhabi International Petroleum Exhibition (ADIPEC)', /\bADIPEC\b/i], ['Dubai AI Week', /\bDubai AI Week\b/i],
];
export type Art = { title: string; text: string; url: string; date: string | null; outlet: string };
export type Org = { name: string; aliases: string[] };
export type Exec = { name: string; title: string; org: string };
export type Ref = { title: string; url: string; date: string | null; outlet: string };
export type Relations = {
  bridges: { org: string; ref: Ref }[];
  vendors: { name: string; ref: Ref }[];
  events: { name: string; ref: Ref }[];
  execs: { name: string; title: string; org: string; ref: Ref }[];
};
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const matchesOrg = (o: { long: RegExp | null; short: RegExp | null }, text: string) => !!(o.long?.test(text) || o.short?.test(text));
function compile(names: string[]) {
  const ok = [...new Set(names.map((n) => n.trim()).filter((n) => n.length >= 3))];
  const long = ok.filter((n) => n.length > 4).map(escRe), short = ok.filter((n) => n.length <= 4).map(escRe);
  const b = (xs: string[], f: string) => (xs.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${xs.join('|')})(?![\\p{L}\\p{N}])`, f) : null);
  return { long: b(long, 'iu'), short: b(short, 'u') };
}
const ref = (a: Art): Ref => ({ title: a.title, url: a.url, date: a.date, outlet: a.outlet });
const VENDOR_RE = VENDORS.map((v) => [v, compile([v])] as const);

// Not organisations we can be introduced through: politicians and heads of state.
const NOT_BRIDGE = /\b(Trump|Biden|Putin|Netanyahu|Herzog|Erdogan|Macron|Starmer|Modi|Xi Jinping|Sheikh|Prince|King|President|Minister|bin)\b/i;
// Fragments that slip into name lists as if they were organisations.
const GENERIC = /^(Investments?|Foreign|Enabling|Development|Holdings?|Group|Capital|Global|International|Government|Digital|National|Partners|Ventures|Everything|Hub|Less|Tough|Registration|Reprieve|Militants|Bitcoin|Moody|Exchange Commission|Data Cent(er|re))$|\b(Eid|Day|Season|Festival|Week)\b/i;
// Places and nationalities are not organisations we can be introduced through.
const PLACE = /^(France|Germany|Italy|Spain|UK|US|USA|EU|China|India|Japan|Russia|Iran|Iranian|Israel|Israeli|Houthi|Chechen|Argentina|Brazil|Cyprus|Greece|Turkey|Türkiye|Egypt|Jordan|Lebanon|Syria|Iraq|Yemen|Qatar|Kuwait|Bahrain|Oman|Pakistan|Delhi|Copenhagen|London|Paris|Dubai|Abu Dhabi|Riyadh|Jeddah|Cairo|Amman|Doha|Saudi Arabia|UAE|KSA|Gulf Cooperation Council|GCC)$/i;
export function buildRelations(targets: Org[], others: Org[], execs: Exec[], arts: Art[], max = 6, extract?: (text: string) => string[], trusted?: Set<string>): Record<string, Relations> {
  const all = [...targets, ...others.filter((o) => !targets.some((t) => t.name === o.name))];
  const comp = new Map(all.map((o) => [o.name, compile([o.name, ...o.aliases])]));
  const execRe = execs.filter((e) => e.name.split(/\s+/).length >= 2).map((e) => ({ ...e, re: compile([e.name]) }));
  const out: Record<string, Relations> = {};
  for (const t of targets) {
    const me = comp.get(t.name)!;
    const r: Relations = { bridges: [], vendors: [], events: [], execs: [] };
    const seen = new Set<string>();
    const hits = arts.filter((a) => matchesOrg(me, `${a.title} ${a.text}`)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    for (const a of hits) {
      const text = `${a.title} ${a.text}`;
      for (const o of all) {
        if (o.name === t.name || r.bridges.length >= max * 2) continue;
        const k = 'b:' + o.name.toLowerCase();
        if (seen.has(k)) continue;
        // Same group or a name inside the other (e.g. "Emirates NBD" vs "Emirates") is not a bridge.
        if (o.name.toLowerCase().includes(t.name.toLowerCase()) || t.name.toLowerCase().includes(o.name.toLowerCase())) continue;
        if (NOT_BRIDGE.test(o.name) || GENERIC.test(o.name) || PLACE.test(o.name) || isSelf(t, o.name)) continue;
        // One-word names from the automatic logo list ("France", "Hub") are too loose unless we know the organisation.
        if (trusted && !/\s/.test(o.name.trim()) && !/^[A-Z0-9&]{2,6}$/.test(o.name) && !trusted.has(o.name.toLowerCase())) continue;
        if (matchesOrg(comp.get(o.name)!, text)) { seen.add(k); r.bridges.push({ org: o.name, ref: ref(a) }); }
      }
      // Organisations named in the headline or summary that are not on our lists yet (e.g. a partner in a deal).
      if (extract) for (const raw of extract(`${a.title}. ${a.text.slice(0, 600)}`)) {
        const n = cleanOrg(raw); if (!n || GENERIC.test(n) || PLACE.test(n)) continue;
        const k = 'b:' + n.toLowerCase();
        if (seen.has(k) || r.bridges.length >= max * 2 || NOT_BRIDGE.test(n) || matchesOrg(me, n) || isSelf(t, n)) continue;
        if (r.bridges.some((b) => b.org.toLowerCase().startsWith(n.toLowerCase()) || n.toLowerCase().startsWith(b.org.toLowerCase()))) continue;
        if (VENDORS.some((v) => n.toLowerCase().startsWith(v.toLowerCase()))) continue;
        seen.add(k); r.bridges.push({ org: n, ref: ref(a) });
      }
      for (const [v, re] of VENDOR_RE) {
        const k = 'v:' + v; if (seen.has(k) || r.vendors.length >= max) continue;
        if (v === 'Google' && seen.has('v:Google Cloud')) continue;
        if (v === 'AWS' && seen.has('v:Amazon Web Services')) continue;
        if (matchesOrg(re, text) && !t.name.toLowerCase().includes(v.toLowerCase())) { seen.add(k); r.vendors.push({ name: v, ref: ref(a) }); }
      }
      for (const [n, re] of EVENT_NAMES) { const k = 'e:' + n; if (!seen.has(k) && r.events.length < max && re.test(text)) { seen.add(k); r.events.push({ name: n, ref: ref(a) }); } }
      for (const e of execRe) {
        const k = 'x:' + e.name; if (seen.has(k) || r.execs.length >= max || sameName(e.org, t.name)) continue;
        if (matchesOrg(e.re, text)) { seen.add(k); r.execs.push({ name: e.name, title: e.title, org: e.org, ref: ref(a) }); }
      }
    }
    r.bridges = r.bridges.slice(0, max * 2);
    if (r.bridges.length || r.vendors.length || r.events.length || r.execs.length) out[t.name] = r;
  }
  return out;
}
/** Tidy an extracted organisation name, or drop it if it is a fragment, a place, an event or a sentence join. */
export function cleanOrg(raw: string): string | null {
  let n = raw.trim().replace(/^(?:[A-Z][\p{L}-]*\s){0,2}[A-Z][\p{L}-]*['’]s\s+/u, '').replace(/^(the|a)\s+/i, '');
  if (/\.|,|:/.test(n) || n.length > 60 || /\b(Opens?|Launch(es)?|Signs?|Wins?|Joins?|Plans?)\b/.test(n)) return null;
  const words = n.split(/\s+/);
  if (words.length < 2 || words.some((w) => /^[a-z]/.test(w) && !/^(of|for|and|de|al|el|bin)$/.test(w))) return null;
  if (/\b(Eid|Day|Road|Roads|Street|Intersections?|Season|Festival|Week|Summit|Forum|Award|Awards|Cup|Programme|Program|Initiative|Strategy|Vision|Project|Edition)\b/.test(n)) return null;
  return n;
}
const initials = (n: string) => n.split(/\s+/).filter((w) => /^[A-Z]/.test(w) && !/^(Of|For|And|The)$/.test(w)).map((w) => w[0]).join('');
/** The account under another of its own names: an alias, a longer form, or the words behind its acronym. */
export function isSelf(t: Org, n: string): boolean {
  const l = n.toLowerCase(), names = [t.name, ...t.aliases].map((x) => x.toLowerCase());
  if (names.some((x) => x.includes(l) || l.includes(x))) return true;
  const first = (s: string) => s.toLowerCase().split(/\s+/)[0];
  if (first(t.name).length >= 4 && first(t.name).replace(/s$/, '') === first(n).replace(/s$/, '')) return true;
  return /^[A-Z&]{2,5}$/.test(t.name) && initials(n) === t.name.replace('&', '');
}
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
