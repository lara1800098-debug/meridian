import { describe, expect, it } from 'vitest';
import { extractPeople } from '@/lib/engine/people';

describe('people named in the news (business role only)', () => {
  it('finds "Name, Title" and "Title Name"', () => {
    const p = extractPeople('“We are scaling fast,” said Ahmed Al Mansoori, Chief Executive Officer of Vision Makers. Head of Customer Experience Sara Khan added that the app will relaunch.');
    expect(p).toEqual(expect.arrayContaining([{ name: 'Ahmed Al Mansoori', title: 'Chief Executive Officer' }, { name: 'Sara Khan', title: 'Head of Customer Experience' }]));
  });
  it('skips royals and rulers (not sales contacts)', () => {
    expect(extractPeople('Sheikh Mohammed bin Rashid, Vice President of the UAE, approved the plan.')).toEqual([]);
  });
  it('reads Arabic titles', () => {
    const p = extractPeople('وقال سعادة محمد أحمد الكعبي، المدير العام للهيئة، إن الخدمات الرقمية تتوسع.');
    expect(p[0]?.name).toBe('محمد أحمد الكعبي');
    expect(p[0]?.title).toContain('المدير العام');
  });
});
describe('people noise', () => {
  it('drops product/org names and honorifics', () => {
    const p = extractPeople('Kareem Shaheen, CEO of the Digital Health Solutions Platform, joined. His Excellency Dr Mohamed Al Askar, Director General, spoke.');
    expect(p.map((x) => x.name)).toEqual(['Kareem Shaheen', 'Mohamed Al Askar']);
  });
});

describe('extractPeople with organisation check', () => {
  it('drops politicians and people of other organisations', () => {
    const t = 'Dubai Islamic Bank shares rose after President Donald Trump spoke. Omar Al Naqbi, Chief Executive Officer of Healthpoint, said the new clinic opens.';
    expect(extractPeople(t, 6, ['Dubai Islamic Bank']).map((p) => p.name)).toEqual([]);
    expect(extractPeople(t, 6, ['Healthpoint']).map((p) => p.name)).toEqual(['Omar Al Naqbi']);
  });
  it('drops garbled names', () => {
    expect(extractPeople('Air Arabia, Chairman of the board, said. National Revenue, Director of Finance', 6)).toEqual([]);
  });
});

describe('extractPeople ties people to the organisation', () => {
  it('keeps "Org\'s Title Name" and drops people of firms the regulator approved', () => {
    expect(extractPeople("Healthpoint's Chief Executive Officer Omar Al Naqbi said beds will double.", 6, ['Healthpoint']).map((p) => p.name)).toEqual(['Omar Al Naqbi']);
    expect(extractPeople('The FRA approved the licence. Mounir Nakhla, Founder and CEO of MNT-Halan, welcomed it.', 6, ['FRA'])).toEqual([]);
  });
});

describe('extractPeople English text needs of/at', () => {
  it('drops "GEA Chairman X announced that Riyadh Season…" for Riyadh Season', () => {
    expect(extractPeople('General Entertainment Authority (GEA) Chairman Turki Al-Sheikh announced that Riyadh Season welcomed visitors.', 6, ['Riyadh Season'])).toEqual([]);
  });
});
