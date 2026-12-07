import { describe, expect, it } from 'vitest';
import { luxuryMatch } from '@/lib/engine/luxury';

describe('luxuryMatch', () => {
  it('finds luxury brands active in the UAE', () => {
    expect(luxuryMatch('An Hermès Pop-Up Has Just Landed In Abu Dhabi')).toBe('Hermès');
    expect(luxuryMatch('Chopard Brings Four Chapters Of Haute Joaillerie To Dubai')).toBe('Chopard');
    expect(luxuryMatch('Memos From The Middle East: Ferragamo Puts a Thoughtful Spin on Festive Gifting', 'The house launches its gifting edit at Dubai Mall')).toBe('Ferragamo');
  });
  it('ignores side mentions, other countries and non-retail luxury', () => {
    expect(luxuryMatch('Sharjah Police staff get discounts', 'partners include Rivoli')).toBeNull();
    expect(luxuryMatch('Cartier opens new boutique in Paris')).toBeNull();
    expect(luxuryMatch('Bulgari Resort Dubai opens new villa wing')).toBeNull();
  });
});
