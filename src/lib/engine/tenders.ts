/**
 * Public tenders = hard demand evidence. Parses public tender listings (no login) and keeps only tenders whose
 * scope is something we sell: customer service / contact centre, automation & AI, app & digital build, CX consultancy.
 */
export type TenderRow = { ref: string; title: string; buyer: string; category: string; published: string | null; closes: string | null };
export type ServiceCat = 'cs' | 'auto' | 'app' | 'consult' | 'ops';

const cell = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const dmy = (s: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/** Jordan e-Procurement (JONEPS) public tender list: rows of [ref, title, buyer, category, published dd/mm/yyyy, closes dd/mm/yyyy]. */
export function parseJonepsList(html: string): TenderRow[] {
  const out: TenderRow[] = [];
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const c = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => cell(m[1]));
    if (c.length === 6 && /^\d{10}-\d{2}$/.test(c[0])) out.push({ ref: c[0], title: c[1], buyer: c[2], category: c[3], published: dmy(c[4]), closes: dmy(c[5]) });
  }
  return out;
}

const SCOPE: Record<ServiceCat, RegExp> = {
  ops: /إدخال (?:ال)?بيانات|ادخال (?:ال)?بيانات|أرشفة|ارشفة|الأرشفة الإلكترونية|رقمنة|مسح ضوئي|تدقيق (?:ال)?بيانات|معالجة (?:ال)?(?:طلبات|معاملات|مطالبات)|مكتب الدعم|تعهيد|الاستعانة بمصادر خارجية|data entry|archiv\w*|digiti[sz]ation|document (?:management|processing)|claims processing|help ?desk|service ?desk|outsourc\w*|\bBPO\b/i,
  cs: /مركز (?:ال)?اتصال|الاتصال الموحد|خدمة (?:ال)?عملاء|خدمة الجمهور|خدمة المراجعين|خدمة المتعاملين|الرد على (?:ال)?(?:مكالمات|استفسارات|شكاوى)|الخط الساخن|مكتب المساعدة|استقبال الشكاوى|call ?cent(?:er|re)|contact ?cent(?:er|re)|customer (?:service|care|support)|help ?desk/i,
  auto: /ذكاء اصطناعي|الذكاء الاصطناعي|روبوت|محادثة آلية|المحادثة الذكية|المساعد الافتراضي|الرد الآلي|الرد الصوتي التفاعلي|أتمتة|اتمتة|chat ?bot|virtual assistant|\bAI\b|artificial intelligence|automation|\bRPA\b|\bIVR\b/i,
  app: /تطبيق(?:ات)? (?:ال)?(?:هاتف|هواتف|موبايل|ذكي|خدمات|سند)|تطبيقات الهواتف|تطوير (?:ال)?تطبيق|ربط .{0,30}مع تطبيق|موقع (?:ال)?[إا]لكتروني|بوابة (?:ال)?[إا]لكترونية|منصة (?:ال)?(?:[إا]لكترونية|رقمية)|تطوير (?:ال)?(?:نظام|أنظمة|انظمة|برمجيات|برنامج)|برمجيات|الخدمات (?:ال)?[إا]لكترونية|mobile app|website|web portal|e-?services|software development|digital platform/i,
  consult: /استشار\S*\s+(?:\S+\s+){0,5}?(?:تجربة|رضا|التحول الرقمي|خدمة (?:ال)?(?:عملاء|جمهور|متعاملين)|خدمات (?:ال)?(?:عملاء|جمهور|متعاملين)|تحسين (?:ال)?خدمات|إعادة هندسة|اعادة هندسة)|دراسة (?:رضا|تجربة)|قياس (?:مستوى )?رضا|رضا (?:ال)?(?:متعاملين|مراجعين|عملاء|مواطنين)|تجربة (?:ال)?(?:متعامل|عملاء|مستخدم)|المتسوق الخفي|التحول الرقمي|تحسين (?:ال)?خدمات (?:ال)?حكومية|إعادة هندسة (?:ال)?إجراءات|CX consult|mystery shop|customer experience|digital transformation/i,
};
// Engineering, construction and goods — never ours even when a scope word appears ("study and design of a road").
const NOT_OURS = /سيرفر|خوادم|الخوادم|قواعد البيانات|قاعدة البيانات|اوراكل|أوراكل|oracle|شبكة|الشبكات|صيانة|ترخيص البرمجيات|اجهزة|أجهزة|server|database|network|maintenance|رخص|امان|أمان|ترخيص|licen[cs]e|اختبار الاختراق|الاختراق|أمن|امن |السيبراني|قانوني|ضريب|محاسب|تدقيق|طاقة|شمسية|تدريب|تدريبي|توعية|الوعي|ايزو|الأيزو|حوكمة|تسويق الاستثمار|التأمين|اعتمادية|طرق|طريق|مبان|مبنى|إنشاء|انشاء|إشراف|اشراف|هندسي|إنشائي|مياه|صرف صحي|كهربائ|ميكانيك|توريد|أجهزة|اجهزة|معدات|أثاث|اثاث|سيارات|مركبات|أدوية|ادوية|تنظيف|حراسة|صيانة|ترميم|بيئي|زراعي|جيولوج|مساح/;
const GOODS_OR_WORKS = /اللوازم|أشغال|اشغال|أدوية|ادوية|supplies|works|goods/i;

export const SERVICE_OFFERS: Record<ServiceCat, string[]> = {
  ops: ['back_office', 'tech_support'], cs: ['managed_cc', 'ix_hero'], auto: ['ix_hello', 'ix_hero'], app: ['digital_experience'], consult: ['cx_strategy', 'cx_health_check'],
};
/** Indicative contract size by service line (USD), used until the tender's own value is known. */
export const SERVICE_VALUE: Record<ServiceCat, [number, number]> = { ops: [100_000, 500_000], cs: [150_000, 600_000], auto: [100_000, 450_000], app: [80_000, 350_000], consult: [50_000, 250_000] };

/** Which of our service lines a tender is for; empty when it is not ours. */
export function tenderScope(t: { title: string; category?: string }): ServiceCat[] {
  if (t.category && GOODS_OR_WORKS.test(t.category)) return [];
  const cats = (Object.keys(SCOPE) as ServiceCat[]).filter((k) => SCOPE[k].test(t.title));
  if (!cats.length) return [];
  if (NOT_OURS.test(t.title) && !cats.includes('cs')) return [];
  return cats;
}

/** Search terms used on public tender lists (title search). */
export const TENDER_TERMS = ['بيانات', 'أرشفة', 'ارشفة', 'رقمنة', 'الدعم الفني', 'اتصال', 'العملاء', 'المتعاملين', 'المراجعين', 'تطبيق', 'الكتروني', 'إلكتروني', 'منصة', 'استشار', 'رضا', 'ذكاء', 'رقمي', 'برمج', 'تجربة'];
