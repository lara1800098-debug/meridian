import { describe, expect, it } from 'vitest';
import { classify } from '../../src/lib/engine/classify';
import { demandEvidence } from '../../src/lib/engine/evidence';
import { tenderScope } from '../../src/lib/engine/tenders';

describe('outsourcing and retail coverage', () => {
  it('classifies outsourcing and shared-services news', () => {
    expect(classify('Acme Bank to outsource back-office operations to a regional provider in Dubai').signalType).toBe('outsourcing');
    expect(classify('Riyadh group opens a shared services centre for finance and HR').signalType).toBe('outsourcing');
    expect(classify('الشركة تعتزم الاستعانة بمصادر خارجية لخدمة العملاء في الرياض').signalType).toBe('outsourcing');
  });
  it('keeps insourcing as a warning, not a lead', () => {
    expect(classify('Telco ends outsourcing and brings its call centre in-house').signalType).toBe('insourcing');
  });
  it('treats a stated plan to outsource as demand', () => {
    expect(demandEvidence({ type: 'outsourcing', title: 'Acme Bank plans to outsource customer support' }).evidence).toBe('demand');
    expect(demandEvidence({ type: 'outsourcing', title: 'Acme Bank opens shared services centre' }).evidence).toBe('trigger');
  });
  it('recognises retail businesses', () => {
    expect(classify('Lulu opens five new hypermarkets in Saudi Arabia').sector).toBe('retail');
    expect(classify('Quick commerce app expands to Cairo').sector).toBe('retail');
  });
  it('scopes back-office tenders to the operations line', () => {
    expect(tenderScope({ title: 'خدمات إدخال البيانات وأرشفة الملفات' })).toContain('ops');
    expect(tenderScope({ title: 'توريد أجهزة حاسوب', category: 'اللوازم' })).toEqual([]);
  });
});
describe('IT maintenance is not outsourcing we sell', () => {
  it('drops server and database support tenders', () => {
    expect(tenderScope({ title: 'خدمات الدعم الفني لمكونات غرفة السيرفر' })).toEqual([]);
    expect(tenderScope({ title: 'تجديد اتفاقية الدعم الفني لقواعد البيانات اوراكل' })).toEqual([]);
  });
});
