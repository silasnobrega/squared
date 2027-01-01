/* Everything about the company and what it charges. Change these numbers and every quote follows.

   YOUR OWN PRICE: set `mine` below to what you charge per square (100 sq ft of roof), all in, for a simple one-story roof. It then replaces the
   researched prices and the state adjustment. Only steep slopes, height, wall flashing and cut-up roofs are still added, from the lines below.

   WHERE THE RESEARCHED PRICES COME FROM (checked January 2027)
   - Each line: a public insurance estimate on the April 2026 Xactimate price list for Kansas (KSKS8X_APR26), published by the City of Paola,
     https://cityofpaola.com/DocumentCenter/View/4160/Adjusters-Estimate-April-Hail-Storm, turned into US average prices with the Kansas factor in `states`.
   - Impact rated: the usual $100 to $200 a square over architectural, https://theroofingbrief.com/roof-replacement-cost-per-square/ and https://theroofbill.com/cost/roofing-labor-cost-per-square
   - Nearly flat roof: TPO and EPDM at $823 to $1,054 a square with no tear-off, same TheRoofBill page.
   - Setup, and the width of the price range: real bids from November 2025 to October 2026, https://roofmarketplace.com/roof-replacement-guide/roof-replacement-cost/
     (median $10,350 for 15 squares, $13,250 for 20, $16,350 for 25, $19,300 for 30; half of them within about 8 or 9% of the middle). `node tools/check_prices.js` compares.
   - States: the average of two things. One is half roofer pay (BLS, May 2025, median against the US median of $26.65) and half the price of goods
     (BEA regional price parities, 2025). The other is a contractor's own list, https://theroofingmanual.com/prices/. Pay alone overstates states where many
     roofers work on union commercial jobs, such as Illinois and Minnesota. */
window.COMPANY = {
  name: 'Squared',
  shingles: [
    { id: 'arch', name: 'Architectural', about: 'The standard choice', square: 283, mine: null },
    { id: 'impact', name: 'Impact rated', about: 'Thicker, made for hail', square: 427, mine: null },
  ],
  /* each color is three tones, dark to light, the way real shingles are blended. The middle one is the button. */
  colors: [
    { id: 'charcoal', name: 'Charcoal', tones: ['#222427', '#383b40', '#585c62'] }, { id: 'weathered', name: 'Weathered wood', tones: ['#41382e', '#645544', '#877762'] }, { id: 'pewter', name: 'Pewter', tones: ['#62666a', '#85898c', '#a5a8aa'] },
    { id: 'harbor', name: 'Harbor blue', tones: ['#27353f', '#3d5163', '#5d7488'] }, { id: 'forest', name: 'Forest', tones: ['#232e27', '#36483c', '#52665a'] }, { id: 'brick', name: 'Brick red', tones: ['#42201a', '#6b3026', '#8e4a3c'] },
  ],
  /* US average prices. Each is multiplied by the state's number in `states`. */
  tearOff: 65,       // per square: take off one old layer and haul it away
  felt: 44,          // per square: underlayment
  flat: 900,         // per square of nearly flat roof (under 2/12), where shingles can't go
  edges: 5.05,       // per foot of eaves and rakes: starter shingles 1.96 and metal drip edge 3.08
  ice: 1.8,          // per square foot of ice and water shield: along the eaves where it freezes, and in every valley
  caps: 8.9,         // per foot of ridges and hips
  flashing: 11.4,    // per foot where the roof meets a wall
  pipes: 162,        // three pipe boots, which can't be counted from the air
  steep: [[6.5, 66], [9.5, 98], [12.5, 126]], // per square on slopes from 7/12, from 10/12 and over 12/12
  high: 28,          // per square on a house of two stories or more
  setup: 1100,       // per job: permit, dumpster, crew and cleanup
  layer: 65,         // per square if there turns out to be a second old layer. Not in the price, only mentioned
  waste: q => Math.min(.17, .10 + .01 * q), // extra shingles for cuts: q is the feet of hips and valleys for each square of roof
  spread: { measured: .09, rough: .17 }, // how wide the price range is
  freezes: 'AK CO CT DE ID IL IN IA KS ME MA MI MN MO MT NE NH NJ NY ND OH PA RI SD UT VT WV WI WY DC', // where code usually asks for ice shield along the eaves
  states: { AL: 0.89, AK: 1.21, AZ: 0.94, AR: 0.88, CA: 1.17, CO: 1.01, CT: 1.09, DE: 1.01, DC: 1.15, FL: 0.96, GA: 0.93, HI: 1.23, ID: 0.99, IL: 1.12, IN: 0.96, IA: 0.92, KS: 0.9, KY: 0.9, LA: 0.91, ME: 0.97, MD: 1.05, MA: 1.17, MI: 0.98, MN: 1.1, MS: 0.87, MO: 0.92, MT: 0.99, NE: 0.9, NV: 0.99, NH: 1.04, NJ: 1.19, NM: 0.91, NY: 1.17, NC: 0.93, ND: 0.97, OH: 0.93, OK: 0.87, OR: 1.07, PA: 1, RI: 1.07, SC: 0.91, SD: 0.9, TN: 0.91, TX: 0.92, UT: 0.97, VT: 1.02, VA: 0.97, WA: 1.1, WV: 0.9, WI: 0.99, WY: 0.91 },
};
