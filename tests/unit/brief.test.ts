import { describe, it, expect } from 'vitest';
import { briefFacts, counterpartOf } from '../../src/lib/engine/brief';

describe('account brief facts', () => {
  const src = [{ excerpt: 'Dubai Islamic Bank has agreed to acquire Emirates Islamic Bank in an all-share deal that would create a lender with Dh585 billion ($159.2 billion) in assets. Get updated faster and subscribe to our newsletter for more stories today. The weather in Dubai will be sunny and warm for most of the week ahead.', url: 'https://x.test/a', outlet: 'The National — business' }];
  const f = briefFacts('Dubai Islamic Bank', 'Dubai Islamic Bank to acquire Emirates Islamic to form Dh585bn company', src);
  it('keeps only sentences about the account, word for word', () => {
    expect(f.facts).toHaveLength(1);
    expect(src[0].excerpt.includes(f.facts[0].text)).toBe(true);
  });
  it('pulls the figures that size the account', () => expect(f.scale[0]).toBe('Dh585 billion ($159.2 billion)'));
  it('names the other party in a deal', () => expect(f.counterpart).toBe('Emirates Islamic'));
  it('lists the outlets', () => expect(f.outlets).toEqual(['The National']));
  it('finds no counterpart without a deal word', () => {
    expect(counterpartOf('JEPCO Launches Daily Electricity Monitoring and Bill-Cap Service', 'JEPCO')).toBeNull();
    expect(counterpartOf('Saudi Awwal Bank signs MoU with Sharakat to support graduates', 'Awwal Bank')).toBe('Sharakat');
  });
  it('drops RSS boilerplate', () => {
    const g = briefFacts('Trella', 'Trella raises $22m', [{ excerpt: 'Trella […] The post Trella raises $22m pre-Series C round led by Beltone first appeared on Dailynewsegypt. Trella, the Egyptian logistics technology company, has raised $22m to fund growth across Egypt and Saudi Arabia.' }]);
    expect(g.facts.every((x) => !/The post/.test(x.text))).toBe(true);
  });
});
