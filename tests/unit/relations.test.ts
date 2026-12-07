import { describe, expect, it } from 'vitest';
import { buildRelations, cleanOrg, isSelf } from '@/lib/engine/relations';

const art = (title: string, text = '') => ({ title, text, url: 'https://example.com/a', date: '2026-12-01', outlet: 'Test' });
describe('relations', () => {
  it('cleans extracted organisation names', () => {
    expect(cleanOrg("Saudi Arabia's Capital Market Authority")).toBe('Capital Market Authority');
    expect(cleanOrg('Investments')).toBeNull();
    expect(cleanOrg('UK. The Ministry of Foreign Affairs')).toBeNull();
    expect(cleanOrg('Al Qudra Road Key Intersections Development')).toBeNull();
  });
  it('recognises the account under its other names', () => {
    expect(isSelf({ name: 'PIF', aliases: [] }, 'Public Investment Fund')).toBe(true);
    expect(isSelf({ name: 'SIAC Developments', aliases: [] }, 'SIAC Development')).toBe(true);
    expect(isSelf({ name: 'RTA', aliases: ['Roads and Transport Authority'] }, 'Transport Authority')).toBe(true);
    expect(isSelf({ name: 'Mubadala', aliases: [] }, 'Aldar Properties')).toBe(false);
  });
  it('links co-mentioned partners, vendors and events, with the source', () => {
    const r = buildRelations([{ name: 'Mubadala', aliases: [] }], [{ name: 'Aldar', aliases: [] }, { name: 'Trump', aliases: [] }], [],
      [art('Mubadala and Aldar launch ADGM expansion', 'Built with Microsoft, unveiled at GITEX; Trump attended.')]);
    expect(r.Mubadala.bridges.map((b) => b.org)).toEqual(['Aldar']);
    expect(r.Mubadala.vendors.map((v) => v.name)).toEqual(['Microsoft']);
    expect(r.Mubadala.events.map((e) => e.name)).toEqual(['GITEX Global']);
    expect(r.Mubadala.bridges[0].ref.url).toBe('https://example.com/a');
  });
});
