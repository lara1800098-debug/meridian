import { describe, expect, it } from 'vitest';
import { industryOf } from '@/lib/engine/industry';

describe('industryOf', () => {
  it('uses the organisation name first', () => {
    expect(industryOf({ org: 'American Hospital', title: 'A new medical city is rising in Dubai', sector: 'real_estate' }).sector).toBe('healthcare');
    expect(industryOf({ org: 'SIAC Developments', title: 'SIAC Developments signs four partnerships to expand services at Rewaya project', sector: 'healthcare' }).sector).toBe('real_estate');
    expect(industryOf({ org: 'Bär & Karrer', title: 'Swiss Law Firm Bär & Karrer Opens DIFC Office in Dubai', sector: 'fintech' }).sector).toBe('professional');
    expect(industryOf({ org: 'Ziina', title: 'Ziina raises $52 million Series B', sector: 'technology' }).sector).toBe('fintech');
    expect(industryOf({ org: 'Dubai Islamic Bank', title: 'Dubai Islamic Bank to acquire Emirates Islamic', sector: 'government' }).sector).toBe('bfsi');
  });
  it('marks luxury retail only with a retail cue', () => {
    expect(industryOf({ org: 'Chalhoub Group', title: 'Chalhoub Group opens new store in Riyadh', sector: 'other' })).toEqual({ sector: 'retail', segment: 'luxury' });
    expect(industryOf({ org: 'Maison X', title: 'Luxury maison opens its first boutique in Dubai Mall', sector: 'other' })).toEqual({ sector: 'retail', segment: 'luxury' });
    expect(industryOf({ org: 'Red Sea Global', title: 'Red Sea Ritz-Carlton luxury resort opens', sector: 'travel' }).segment).toBeNull();
  });
  it('falls back to the stored sector', () => {
    expect(industryOf({ org: 'Mubadala', title: 'Mubadala signs agreement', sector: 'government' }).sector).toBe('government');
  });
});
