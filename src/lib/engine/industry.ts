/**
 * Industry of an account, decided from the strongest evidence first:
 *   1. the organisation's own name ("… Hospital", "… Bank", a known luxury group),
 *   2. the headline (luxury retail words, then the sector rules),
 *   3. the sector stored at ingest time (which reads the whole article and can be pulled off by side mentions).
 * Also marks the luxury-retail segment, which has no sector of its own.
 */
import { SECTOR_RULES } from './classify';

export type Industry = { sector: string; segment: 'luxury' | null };

// Organisation names → sector. Real, well-known regional names are listed only to recognise them in news, never to create leads.
const ORG_RULES: [string, RegExp][] = [
  ['healthcare', /\b(hospitals?|health(care)?|medical|clinics?|pharma(cy|cies|ceuticals?)?|diagnostics?|dental|M42|Mediclinic|Aster|Burjeel|NMC|PureHealth|Sulaiman Al Habib|Dallah|Fakeeh|Saudi German|Cleopatra|Andalusia|Nahdi|Al Dawaa|Mouwasat|NUPCO|SEHA)\b/i],
  ['government', /\b(free zone|authority|ministry|municipality|government|council)\b/i],
  ['fintech', /\b(pay|payments?|fintech|wallet|Tabby|Tamara|Ziina|Paymob|Fawry|MNT-Halan|valU|Sympl|STC Pay|Network International|Checkout\.com|Telr|PayTabs|Geidea|HyperPay|Tarabut|Alaan|Mamo|BitOasis|Sarwa|Baraka|Wio|Moyasar|Lean Technologies|Khazna|Thndr)\b/i],
  ['bfsi', /\b(bank|banking|insurance|insurer|takaful|exchange|securities|asset management|investments?|capital markets|ADX|DFM|Tadawul|EGX|Nasdaq Dubai|Standard Chartered|HSBC|Emirates NBD|Mashreq|ADCB|FAB|Al Rajhi|SNB|Riyad Bank|Alinma|QNB|Arab Bank|CIB|Banque Misr)\b/i],
  ['real_estate', /\b(developments?|properties|real estate|realty|Emaar|Aldar|Nakheel|DAMAC|Sobha|Meraas|ROSHN|Dar Al Arkan|Talaat Moustafa|SODIC|Palm Hills|Mountain View)\b/i],
  ['retail', /\b(Chalhoub|Al Tayer|Rivoli|Tiffany|Cartier|Louis Vuitton|LVMH|Chanel|Dior|Gucci|Herm[eè]s|Prada|Rolex|Richemont|Kering|Bulgari|Burberry|Van Cleef|Saint Laurent|Balenciaga|Valentino|Fendi|Bottega Veneta|Harvey Nichols|Bloomingdale'?s|Galeries Lafayette|Level Shoes|Tryano|Ounass|Damas|Joyalukkas|Malabar Gold|L'?azurde|Sephora|Ferragamo|Majid Al Futtaim|Lulu|Apparel Group|Landmark Group|Alshaya|Al-Futtaim|Carrefour|Noon|Namshi|Jarir|Panda Retail|BinDawood|Othaim|Americana|retail(er)?|stores?|malls?|boutiques?|jewell?ery|watches)\b/i],
  ['technology', /\b(information technology|technolog(y|ies)|software|systems|IT services|cloud|data cent(er|re)s?)\b/i],
  ['travel', /\b(airlines?|airways|air|airport|hotels?|resorts?|hospitality|cruises?|tourism)\b/i],
  ['professional', /\b(law firm|LLP|advocates|legal|consult(ing|ancy|ants)|accountants|audit)\b/i],
];
const LUXURY_ORG = /\b(Chalhoub|Al Tayer|Rivoli|Tiffany|Cartier|Louis Vuitton|LVMH|Chanel|Dior|Gucci|Herm[eè]s|Prada|Rolex|Richemont|Kering|Bulgari|Burberry|Van Cleef|Saint Laurent|Balenciaga|Valentino|Fendi|Bottega Veneta|Harvey Nichols|Bloomingdale'?s|Galeries Lafayette|Level Shoes|Tryano|Ounass|Damas|Joyalukkas|L'?azurde|Ferragamo|boutiques?|jewell?ery|watches|luxury)\b/i;
// In a headline, "luxury" alone could be a hotel or a tower; it marks luxury retail only next to a retail word.
const LUXURY_TITLE = /\b(luxury|boutique|flagship|haute couture|maison|jewell?ery|watchmaker|fine jewell?ery)\b/i;
const RETAIL_CUE = /\b(boutique|stores?|flagship|jewell?ery|watch(es|maker)?|fashion|beauty|fragrance|maison|couture|brand|retail(er)?|mall|collection|concept store)\b/i;

const sectorFrom = (text: string) => SECTOR_RULES.find(([, re]) => re.test(text))?.[0] ?? null;

export function industryOf(x: { org?: string | null; title?: string | null; sector?: string | null }): Industry {
  const org = (x.org ?? '').trim(), title = (x.title ?? '').trim();
  const byOrg = org ? ORG_RULES.find(([, re]) => re.test(org))?.[0] ?? null : null;
  const luxTitle = LUXURY_TITLE.test(title) && RETAIL_CUE.test(title);
  const proTitle = /\b(law firm|legal firm|consultancy|consulting firm|accounting firm|audit firm)\b/i.test(title) ? 'professional' : null;
  let sector = byOrg ?? proTitle ?? (luxTitle ? 'retail' : null) ?? (title ? sectorFrom(title) : null) ?? x.sector ?? 'other';
  // A name like "X Pay" is fintech even if the headline says "bank"; but a bank's name beats fintech words in the headline.
  if (!byOrg && sector === 'other' && x.sector) sector = x.sector;
  const luxury = sector === 'retail' && ((org && LUXURY_ORG.test(org)) || luxTitle);
  return { sector, segment: luxury ? 'luxury' : null };
}
