import { describe, it, expect } from 'vitest';
import { parseJonepsList, tenderScope } from '../../src/lib/engine/tenders';
import { demandEvidence } from '../../src/lib/engine/evidence';

describe('public tenders', () => {
  it('parses JONEPS rows', () => {
    const html = '<table><tr><td>2025002559-03</td><td>شراء خدمات مركز اتصال لاستقبال الشكاوى</td><td>هيئة تنظيم قطاع الاتصالات</td><td>خدمات</td><td>01/08/2025</td><td>13/08/2025</td></tr><tr><td>x</td></tr></table>';
    expect(parseJonepsList(html)).toEqual([{ ref: '2025002559-03', title: 'شراء خدمات مركز اتصال لاستقبال الشكاوى', buyer: 'هيئة تنظيم قطاع الاتصالات', category: 'خدمات', published: '2025-08-01', closes: '2025-08-13' }]);
  });
  it('keeps only our service lines', () => {
    expect(tenderScope({ title: 'شراء خدمات مركز اتصال لاستقبال وتسجيل الشكاوى والمكالمات', category: 'خدمات' })).toEqual(['cs']);
    expect(tenderScope({ title: 'مشروع تطوير منصة الوكلاء الصوتيين بالذكاء الاصطناعي وإدارة المعرفة', category: 'خدمات' })).toContain('auto');
    expect(tenderScope({ title: 'تطوير تطبيقات الهواتف المحمولة (iOS وAndroid) وبوابة الويب', category: 'خدمات' })).toContain('app');
  });
  it('drops goods, works, licences, security, legal and training', () => {
    expect(tenderScope({ title: 'توريد فلاتر لاجهزة التكييف', category: 'اللوازم' })).toEqual([]);
    expect(tenderScope({ title: 'شراء تجديد رخص برمجيات اوراكل', category: 'خدمات' })).toEqual([]);
    expect(tenderScope({ title: 'مشروع شراء خدمة اختبار الاختراق لتطبيقات الموبايل', category: 'خدمات' })).toEqual([]);
    expect(tenderScope({ title: 'تقديم خدمات الاستشارة القانونية والتدقيق القانوني', category: 'خدمات' })).toEqual([]);
    expect(tenderScope({ title: 'خدمات استشارية لتطبيق مخرجات مراجعة الاسواق', category: 'خدمات' })).toEqual([]);
  });
});

describe('demand evidence vs account trigger', () => {
  it('treats ordinary company news as a trigger', () => {
    expect(demandEvidence({ type: 'mna', title: 'Dubai Islamic Bank to acquire Emirates Islamic' }).evidence).toBe('trigger');
    expect(demandEvidence({ type: 'gov_cx_programme', title: 'Ministry of Tourism makes 5 digital services available through Tawakkalna App' }).evidence).toBe('trigger');
  });
  it('treats tenders, hiring and stated plans as demand', () => {
    expect(demandEvidence({ type: 'tender', title: 'RTA invites bids for customer service centre operations' }).evidence).toBe('demand');
    expect(demandEvidence({ type: 'hiring_cs', title: 'Airline to hire 300 customer service agents in Dubai' }).evidence).toBe('demand');
    expect(demandEvidence({ type: 'expansion', title: 'Bank plans to open a new contact centre in Cairo' }).evidence).toBe('demand');
  });
});
