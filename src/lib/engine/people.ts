/** Extract people named with a business title in article text (EN + AR). Public business role only; no contact details. */
export type NamedPerson = { name: string; title: string };

const EN_TITLE = String.raw`(?:Group\s+)?(?:Chief Executive Officer|CEO|Chief [A-Z][a-z]+(?: [A-Z][a-z]+)? Officer|C[DTXIO]O|Managing Director|Director[- ]General|Executive Director|Deputy Director[- ]General|General Manager|Director of [A-Z][\w &]+|Head of [A-Z][\w &]+|Chairman|Chairperson|Vice Chairman|Founder(?: and CEO)?|Co-founder(?: and CEO)?|President|Undersecretary|Assistant Undersecretary|Secretary[- ]General|Minister of [A-Z][\w &]+)`;
const NAME = String.raw`((?:Dr\.?|Eng\.?|H\.?E\.?|Mr\.?|Ms\.?|Mrs\.?)\s+)?([A-Z][a-z]+(?:[ -](?:al|Al|bin|Bin|bint|Bint|Abu|El|el|[A-Z][a-z'’]+)){1,4})`;
// "Name, Title of Org" | "Name, the Title" | "Title Name"
const EN1 = new RegExp(`${NAME},?\\s+(?:the\\s+)?(${EN_TITLE})`, 'g');
const EN2 = new RegExp(`(${EN_TITLE}),?\\s+${NAME}`, 'g');
const ROYAL = /^(Sheikh|Shaikh|HH|His|Her|Prince|Princess|King|Crown)/;
const NOT_NAME = /^(The|This|That|In|On|At|For|With|Abu Dhabi|Dubai|Saudi|United|Emirates|Group|Company|Ministry|Department|Authority|Chairman|Chairperson|President|Minister|CEO|Founder|Director|Head|Air|National|Islamic)\b|\b(Platform|Solutions|Mobility|Health|Group|Bank|Services|Digital|Rail|Airways|Arabia|Holding|Capital|Ventures|Technologies|Technology|Information|Systems|Network|Centre|Center|Council|Office|Fund|Affairs|Revenue|Finance)\b|['’]s$/;
// Heads of state and politicians are never sales contacts.
const POLITICAL = /^(President|Minister of .+|Undersecretary|Assistant Undersecretary)$/;
const KNOWN_POLITICIANS = /\b(Trump|Biden|Putin|Netanyahu|Herzog|Erdogan|Aliyev|Macron|Starmer|Modi|Xi Jinping|Mohammed bin Rashid|Mohamed bin Zayed)\b/;

const AR_TITLE = String.raw`(?:الرئيس التنفيذي(?: لل[؀-ۿ]+)?|المدير التنفيذي|المدير العام|مدير عام [؀-ۿ]+|رئيس مجلس الإدارة|نائب رئيس مجلس الإدارة|المؤسس|وكيل وزارة [؀-ۿ]+|الوكيل المساعد|مدير إدارة [؀-ۿ]+|الأمين العام)`;
const AR = new RegExp(String.raw`(?:سعادة|معالي|الدكتور|الدكتورة|المهندس|المهندسة)?\s*([؀-ۿ]+(?:\s[؀-ۿ]+){1,3})،\s*(${AR_TITLE})`, 'g');
const AR_STOP = /^(قال|وقال|أكد|وأكد|أوضح|وأوضح|أشار|وأشار|من|في|على|إلى|عن|مع|بحضور|سمو|الشيخ)/;

const escRe = (n: string) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
/** The organisation's own names (no guessed abbreviations). */
function orgPatterns(names: string[]): string[] {
  return [...new Set(names.filter((n) => n && n.trim().length >= 3).map(escRe))];
}

/**
 * People named with a title. When `orgNames` is given, a person is kept only if the organisation is named right next to
 * them ("Name, CEO of Org" or "Org's CEO Name"), so a CEO of another company in the same article is never
 * filed under this account. Politicians and heads of state are always left out.
 */
export function extractPeople(text: string, max = 6, orgNames?: string[]): NamedPerson[] {
  const out = new Map<string, NamedPerson>();
  const pats = orgNames?.length ? orgPatterns(orgNames) : null;
  // The text must tie the person to the organisation: "Name, Title of/at Org" (org right after the title, same sentence)
  // or "Org's Title Name" / "Org Title Name" (org right before).
  const after = pats && new RegExp(`^[^.;\n]{0,25}?\\b(?:of|at|for)\\s+(?:the\\s+)?(?:${pats.join('|')})\\b`, 'i');
  const before = pats && new RegExp(`\\b(?:${pats.join('|')})(?:['’]s)?,?\\s*(?:(?:new|newly appointed|former)\\s+)?$`, 'i');
  const arAfter = pats && new RegExp(`^[^.؛\n]{0,25}?(?:${pats.join('|')})`);
  const near = (idx: number, len: number, titleFirst: boolean) => {
    if (!pats) return true;
    const tail = text.slice(idx + len, idx + len + 80), head = text.slice(Math.max(0, idx - 60), idx);
    return after!.test(tail) || (/[؀-ۿ]/.test(text.slice(idx, idx + len)) && arAfter!.test(tail)) || (titleFirst && before!.test(head)) || (!titleFirst && before!.test(head.replace(/[\s,]+$/, '')) && /['’]s\s*$/.test(head));
  };
  const add = (name: string, title: string, idx: number, len: number, titleFirst = false) => {
    name = name.replace(/\s+/g, ' ').trim().replace(/^(?:(?:و?قال|و?أكد|و?أوضح|و?أشار|سعادة|معالي|الدكتور|الدكتورة|المهندس|المهندسة)\s+)+/, '').replace(/^(?:(?:His|Her)\s+)?(?:Excellency|Dr\.?|Eng\.?|H\.?E\.?)\s+/g, '').replace(/^(?:Excellency|Dr\.?)\s+/, ''); title = title.replace(/\s+/g, ' ').trim().replace(/\s+at\s+.*$/, '').replace(/\s+and$/, '');
    const parts = name.split(' ');
    if (parts.length < 2 || name.length > 50 || parts[parts.length - 1].length < 3 || ROYAL.test(name) || NOT_NAME.test(name) || AR_STOP.test(name)) return;
    if (POLITICAL.test(title) || KNOWN_POLITICIANS.test(name)) return;
    if (!near(idx, len, titleFirst)) return;
    if (!out.has(name.toLowerCase())) out.set(name.toLowerCase(), { name, title });
  };
  for (const m of text.matchAll(EN1)) add(m[2], m[3], m.index!, m[0].length);
  for (const m of text.matchAll(EN2)) add(m[3], m[1], m.index!, m[0].length, true);
  for (const m of text.matchAll(AR)) add(m[1], m[2], m.index!, m[0].length);
  return [...out.values()].slice(0, max);
}
