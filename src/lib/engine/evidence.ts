/**
 * Demand evidence. An item is an OPPORTUNITY only when there is public evidence the organisation is buying something we sell:
 * a published tender, large-scale customer-service hiring, a stated plan to set up / outsource customer operations, or a
 * rule that forces CX action by a date. Everything else is an ACCOUNT TRIGGER: a good reason to reach out, with no pipeline value.
 */
export type Evidence = { evidence: 'demand' | 'trigger'; kind: string; en: string; ar: string };

const CX = /customer (?:service|care|support|experience|happiness)|contact[- ]cent(?:er|re)|call[- ]cent(?:er|re)|\bCX\b|chatbot|virtual assistant|AI agents?|digital (?:services|platform|channels)|mobile app|خدمة (?:ال)?عملاء|مركز (?:ال)?اتصال|سعادة المتعاملين|خدمة المتعاملين|تجربة (?:ال)?(?:عملاء|متعاملين)|تطبيق|منصة رقمية/i;
const PLAN = /\b(?:launch(?:es|ing)?|open(?:s|ing)?|set(?:s|ting)? up|establish(?:es|ing)?|build(?:s|ing)?|outsourc\w*|seek(?:s|ing)?|invites?|plans? to|to (?:launch|open|build|set up|establish|outsource|hire|recruit))\b.{0,50}(?:contact[- ]cent(?:er|re)|call[- ]cent(?:er|re)|customer (?:service|care|support|happiness) (?:cent(?:er|re)|operations|team)|service cent(?:er|re))|(?:تطلق|افتتاح|إنشاء|انشاء|تأسيس|إطلاق).{0,30}مركز (?:ال)?(?:اتصال|خدمة|سعادة)/i;
const MANDATE = /\b(?:must|required to|mandat\w*|deadline|by (?:january|february|march|april|may|june|july|august|september|october|november|december|q[1-4]|20\d\d)|from (?:january|february|march|april|may|june|july|august|september|october|november|december) 20\d\d|comes? into (?:force|effect))\b|يلزم|إلزام|اعتباراً من|ابتداءً من|مهلة/i;
const HIRE_SCALE = /\b\d{2,}\s*(?:\+\s*)?(?:new\s+)?(?:jobs|roles|positions|agents|staff|employees|vacancies)\b|\d{2,}\s*(?:وظيفة|موظف)/i;

export function demandEvidence(p: { type: string; title: string; excerpt?: string }): Evidence {
  const text = `${p.title} ${p.excerpt ?? ''}`;
  if (p.type === 'tender' && CX.test(text)) return { evidence: 'demand', kind: 'tender_news', en: 'A tender in our scope was announced', ar: 'أُعلن عن مناقصة ضمن نطاق خدماتنا' };
  if (p.type === 'hiring_cs' && (HIRE_SCALE.test(text) || /contact|call cent|customer/i.test(text))) return { evidence: 'demand', kind: 'hiring', en: 'They are hiring customer-service staff — capacity is needed now', ar: 'يوظفون في خدمة العملاء — الحاجة إلى الطاقة الاستيعابية قائمة الآن' };
  if (PLAN.test(text)) return { evidence: 'demand', kind: 'stated_plan', en: 'They have stated a plan to set up or expand customer operations', ar: 'أعلنوا خطة لإنشاء أو توسيع عمليات خدمة العملاء' };
  if (p.type === 'regulation' && CX.test(text) && MANDATE.test(text)) return { evidence: 'demand', kind: 'mandate', en: 'A rule requires customer-service changes by a date', ar: 'تشريع يلزم بتغييرات في خدمة العملاء بموعد محدد' };
  return { evidence: 'trigger', kind: p.type, en: 'A reason to reach out — no confirmed need yet. Qualify it in a call.', ar: 'سبب للتواصل — لا حاجة مؤكدة بعد. تحقق منها في اتصال.' };
}
