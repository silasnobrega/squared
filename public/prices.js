/* Everything about the company and what it charges. Change these numbers and every quote follows. The company and its prices are made up. */
window.COMPANY = {
  name: 'Fernhollow Roofing',
  shingles: [
    { id: 'arch', name: 'Architectural', about: 'The standard choice', square: 330 },
    { id: 'impact', name: 'Impact rated', about: 'Thicker, made for hail', square: 425 },
  ],
  colors: [
    { name: 'Charcoal', hue: '#62656b' }, { name: 'Weathered wood', hue: '#a08a70' }, { name: 'Pewter', hue: '#b0b3b2' },
    { name: 'Harbor blue', hue: '#6c849b' }, { name: 'Forest', hue: '#5f7a66' }, { name: 'Brick red', hue: '#a9584a' },
  ],
  tearOff: 110,      // per square (100 sq ft): take off the old roof and haul it away
  flat: 680,         // per square of nearly flat roof, where shingles can't go
  edges: 5.5,        // per foot of eaves and rakes: starter shingles and metal edge
  ice: 4,            // per foot of eaves and valleys: ice and water shield
  caps: 7,           // per foot of ridges and hips
  flashing: 12,      // per foot where the roof meets a wall
  steep: 65,         // per square on slopes of 8/12 or more
  high: 30,          // per square on a house of two stories or more
  waste: [.10, .15], // extra shingles for cuts: a simple roof, then one with long hips and valleys
  spread: { measured: .06, rough: .15 }, // how wide the price range is
};
