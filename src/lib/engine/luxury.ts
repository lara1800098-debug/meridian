/**
 * UAE luxury-retail watch: luxury houses and luxury retailers doing something in the UAE (boutique openings,
 * launches, pop-ups, exhibitions, partnerships), read from public articles. Names are listed only to recognise
 * them in news, never to create leads on their own: an account appears only when a real article mentions it.
 */
export const LUXURY_BRANDS: string[] = [
  // UAE luxury retailers and groups
  'Chalhoub Group', 'Al Tayer', 'Rivoli', 'Ahmed Seddiqi', 'Seddiqi', 'Damas', 'Ounass', 'Level Shoes', 'Tryano', 'Paris Gallery', 'Harvey Nichols', "Bloomingdale's", 'Galeries Lafayette', 'Harrods', 'BinSulaiman',
  // Houses
  'Louis Vuitton', 'Dior', 'Chanel', 'Hermès', 'Hermes', 'Gucci', 'Prada', 'Miu Miu', 'Saint Laurent', 'Balenciaga', 'Bottega Veneta', 'Valentino', 'Fendi', 'Loewe', 'Celine', 'Givenchy', 'Burberry', 'Versace', 'Dolce & Gabbana', 'Armani', 'Ferragamo', 'Moncler', 'Loro Piana', 'Brunello Cucinelli', 'Zegna', 'Jimmy Choo', 'Christian Louboutin', 'Alaïa', 'Tom Ford',
  // Jewellery and watches
  'Cartier', 'Van Cleef', 'Bulgari', 'Bvlgari', 'Tiffany', 'Boucheron', 'Chopard', 'Piaget', 'Graff', 'De Beers', 'Messika', 'Rolex', 'Patek Philippe', 'Audemars Piguet', 'Richard Mille', 'Hublot', 'Omega', 'IWC', 'Jaeger-LeCoultre', 'Vacheron Constantin', 'TAG Heuer', 'Breitling', 'Swarovski',
  // Beauty and fragrance (prestige)
  'Charlotte Tilbury', 'La Mer', 'Guerlain', 'Creed', 'Maison Francis Kurkdjian', 'Amouage', 'Ajmal', 'Sephora',
];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BRAND_RE = new RegExp(`(?<![\\p{L}])(${LUXURY_BRANDS.map(esc).join('|')})(?![\\p{L}])`, 'iu');
export const UAE_PLACE = /\b(UAE|U\.A\.E|Emirates|Emirati|Dubai|Abu Dhabi|Sharjah|Ajman|Ras Al Khaimah|Fujairah|Al Ain|Dubai Mall|Mall of the Emirates|Galleria|Yas|Saadiyat|DIFC|Mall of the Emirates|City Walk|Dubai Hills)\b/i;
// Something the brand is doing that brings customers and contacts: a store, a launch, an event, a deal.
const ACTIVITY = /\b(opens?|opening|open(ed)? (its|a|the)|launch(es|ed|ing)?|unveil(s|ed)?|debut(s|ed)?|boutique|store|flagship|pop-?up|concept|collection|exhibition|showcase|partner(s|ship)?|collaborat\w*|expands?|expansion|arrives?|lands?|brings?|hosts?|residency|capsule|exclusive|acquir\w*|appoint\w*)\b/i;
const NOT_RETAIL = /\b(hotel|resort|villa|yacht|boat|car|sedan|SUV|restaurant|dining|menu|chef|cricket|football|apartment|residential|tower|penthouse|real estate|property)\b/i;

export type LuxuryItem = { brand: string; title: string; date: string | null; url: string; outlet: string };
export function luxuryMatch(title: string, excerpt = ''): string | null {
  const text = `${title} ${excerpt}`;
  const b = title.match(BRAND_RE); // the brand must be the story, not a side mention
  if (!b) return null;
  if (!UAE_PLACE.test(text) || !ACTIVITY.test(text) || NOT_RETAIL.test(title)) return null;
  const name = LUXURY_BRANDS.find((x) => x.toLowerCase() === b[1].toLowerCase()) ?? b[1];
  return name === 'Hermes' ? 'Hermès' : name === 'Bvlgari' ? 'Bulgari' : name === 'Seddiqi' ? 'Ahmed Seddiqi' : name;
}
