/* Everything about the company and what it charges. Change these numbers and every quote follows. The company and its prices are made up. */
window.COMPANY = {
  name: 'Fernhollow Roofing',
  shingles: [
    { id: 'arch', name: 'Architectural', about: 'The standard choice', square: 330 },
    { id: 'impact', name: 'Impact rated', about: 'Thicker, made for hail', square: 425 },
  ],
  /* each color is three tones, dark to light, the way real shingles are blended. The middle one is the button. */
  colors: [
    { name: 'Charcoal', tones: ['#222427', '#383b40', '#585c62'] }, { name: 'Weathered wood', tones: ['#41382e', '#645544', '#877762'] }, { name: 'Pewter', tones: ['#62666a', '#85898c', '#a5a8aa'] },
    { name: 'Harbor blue', tones: ['#27353f', '#3d5163', '#5d7488'] }, { name: 'Forest', tones: ['#232e27', '#36483c', '#52665a'] }, { name: 'Brick red', tones: ['#42201a', '#6b3026', '#8e4a3c'] },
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
