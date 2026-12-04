// Every kind of building the valley can hold. Nothing here says where a building stands:
// src/sim/placement.js scores plots against `place` and picks the best one when it is built.
//
// Fields
//   name               what the chronicle and labels call it
//   w, h               footprint in cells
//   indoor             people shelter there from storms
//   home               people live there
//   kind               home | civic | work | sacred | open | field | works
//   archetype          3D shape family (see src/view/archetypes.js)
//   features           extra 3D details: waterwheel, sign, bell, spire, chimney, stack, well, cross, stalls, crops
//   place              placement rules, scored by src/sim/placement.js:
//     centre / edge      prefer the middle of the settlement / its edges (weight)
//     nearWater          prefer closeness to the river (weight)
//     riverbank          must touch the river bank (true)
//     fertile, flat, dry prefer good soil / level ground / ground that does not flood (weight)
//     wooded             prefer standing woodland, to fell it (weight); otherwise woodland counts against a plot
//     high               prefer ground well above the settlement, where the wind is (weight)
//     road               prefer well-trodden ground (weight)
//     near, away         { kind or building id: weight }  prefer to be close to / far from
//     line               must stand beside a line (canal, railway)
//     maxSlope, maxFlood hard limits (defaults 0.35 and 0.15)
//   founding           order in which the first village is laid out (lower first); absent = built later
//   hue                household colour for a founding home
//   purpose            what it is for, and how the simulation shows it is used (decided 3 Dec: a fundamental rule).
//                      Every building that is not a home or a ruin has one; the use audit checks it (harness/use.mjs).
//     what               a plain phrase for the place card
//     staff              worked by these trades on working days: { jobs, want, hours, seasons, sundays }
//                          want: people it expects (a number, { season: n }, or an effect name); default 1
//                          hours: working hours (default [7, 18]); seasons: when it is worked (default all)
//     visits             { acts, perYear, who }  the visits that count as use, and how many a year it expects in a
//                          village of 20 (more or fewer with its size); who: 'pupils' = only while there are any
//     gathers, perYear   the gatherings held there, and how many a year it expects
//     recruit            { job, from, whileWage }  when nobody works it, someone from these trades takes it on (or a
//                          newcomer comes); whileWage { effect, min }: only while the trade still pays that much
//   legacy             what the valley does with it as time passes:
//                        replaceable  pulled down and replaced (cottages, fields)
//                        adaptable    rebuilt or put to new use on the same site (inn, mill, hall)
//                        enduring     kept as a landmark, and later a ruin or protected site (green, chapel, cross)
export const BUILDINGS = {
  square:   { name: 'the Green', purpose: { what: 'where the village meets, talks and plays', visits: { acts: ['social', 'play', 'fair', 'stroll'], perYear: 40 } },
              legacy: 'enduring', w: 8, h: 6, indoor: false, kind: 'open', archetype: 'green', features: ['well'],
              place: { centre: 4, flat: 3, dry: 2 }, founding: 1 },
  chapel:   { name: 'the Chapel', purpose: { what: 'Sunday worship, weddings and burials', visits: { acts: ['chapel', 'gather'], perYear: 8 } },
              legacy: 'enduring', w: 4, h: 4, indoor: true, kind: 'sacred', archetype: 'sacred', features: ['spire'],
              place: { centre: 3, flat: 2, dry: 2, near: { square: 2 } }, founding: 2 },
  tavern:   { name: 'The Plough', purpose: { what: 'ale, a hot meal and company', staff: { jobs: ['innkeeper'], hours: [10, 23], sundays: true }, visits: { acts: ['meal', 'social'], perYear: 40 } },
              legacy: 'adaptable', w: 6, h: 4, indoor: true, kind: 'civic', archetype: 'long', features: ['sign', 'chimney'],
              place: { centre: 3, near: { square: 3 }, road: 1 }, founding: 3 },
  market:   { name: 'the Market Cross', purpose: { what: 'where goods come and go by cart', staff: { jobs: ['carter', 'pedlar'] }, recruit: { job: 'pedlar', from: ['labourer', 'farmhand'] } },
              legacy: 'enduring', w: 6, h: 3, indoor: false, kind: 'open', archetype: 'market', features: ['cross', 'stalls'],
              place: { centre: 3, near: { square: 3 }, road: 1 }, founding: 4 },
  hall:     { name: 'the Moot Hall', purpose: { what: 'the reeve\'s business, the court and the vote', staff: { jobs: ['reeve'] }, gathers: ['court', 'election'] },
              legacy: 'adaptable', w: 4, h: 3, indoor: true, kind: 'civic', archetype: 'civic',
              place: { centre: 3, near: { square: 2 } }, founding: 5 },
  mill:     { name: 'the Watermill', purpose: { what: 'grinds the village\'s corn', staff: { jobs: ['miller', 'labourer'] } },
              legacy: 'adaptable', w: 5, h: 4, indoor: true, kind: 'work', archetype: 'workshop', features: ['waterwheel'],
              place: { riverbank: true, centre: 2, maxFlood: 1, maxSlope: 0.5 }, founding: 6 },
  fields:   { name: 'the South Fields', purpose: { what: 'grows the village\'s corn', staff: { jobs: ['farmer', 'farmhand'], seasons: [0, 1, 2] } },
              legacy: 'replaceable', w: 12, h: 5, indoor: false, kind: 'field', archetype: 'field', features: ['crops'],
              place: { fertile: 4, flat: 3, nearWater: 1, edge: 1, away: { sacred: 1 }, maxFlood: 0.6 }, founding: 7 },
  forge:    { name: 'the Forge', purpose: { what: 'shoes the horses and mends the tools', staff: { jobs: ['smith'] } },
              legacy: 'adaptable', w: 4, h: 3, indoor: true, kind: 'work', archetype: 'workshop', features: ['chimney'],
              place: { centre: 2, flat: 1, away: { sacred: 1 } }, founding: 8 },
  bakery:   { name: 'the Bakehouse', purpose: { what: 'bakes the village\'s bread', staff: { jobs: ['baker'] }, visits: { acts: ['buy', 'steal'], perYear: 40 } },
              legacy: 'adaptable', w: 4, h: 3, indoor: true, kind: 'work', archetype: 'workshop', features: ['chimney'],
              place: { centre: 2, near: { market: 2 } }, founding: 9 },
  weaving:  { name: 'the Weaving Shed', purpose: { what: 'where the weavers work their looms', staff: { jobs: ['weaver'] }, recruit: { job: 'weaver', from: ['labourer', 'farmhand', 'pedlar'], whileWage: { effect: 'weaverWage', min: 0.06 } } },
              legacy: 'adaptable', w: 5, h: 4, indoor: true, kind: 'work', archetype: 'long',
              place: { centre: 1, flat: 2, near: { home: 1 } }, founding: 10 },
  garden:   { name: 'the Physic Garden', purpose: { what: 'herbs for physic, and a place for children', staff: { jobs: ['herbalist'], seasons: [0, 1, 2] }, visits: { acts: ['play', 'stroll'] } },
              legacy: 'replaceable', w: 5, h: 3, indoor: false, kind: 'open', archetype: 'garden', features: ['beds'],
              place: { fertile: 1, centre: 3, near: { sacred: 3 } }, founding: 11 },
  holt:     { name: 'Holt Cottage', legacy: 'replaceable', w: 4, h: 3, indoor: true, home: true, kind: 'home', archetype: 'house', features: ['chimney'],
              place: { centre: 2, near: { home: 2 }, dry: 2 }, founding: 12, hue: 12 },
  pendle:   { name: 'Pendle Cottage', legacy: 'replaceable', w: 4, h: 3, indoor: true, home: true, kind: 'home', archetype: 'house', features: ['chimney'],
              place: { centre: 2, near: { mill: 2, home: 1 }, dry: 2 }, founding: 13, hue: 208 },
  barrow:   { name: 'Barrow Cottage', legacy: 'replaceable', w: 4, h: 3, indoor: true, home: true, kind: 'home', archetype: 'house', features: ['chimney'],
              place: { centre: 2, near: { forge: 2, home: 1 }, dry: 2 }, founding: 14, hue: 36 },
  fair:     { name: 'Fairclough Farmhouse', legacy: 'replaceable', w: 4, h: 3, indoor: true, home: true, kind: 'home', archetype: 'house', features: ['chimney'],
              place: { near: { fields: 4 }, centre: 1, dry: 2 }, founding: 15, hue: 128 },
  calder:   { name: 'Calder Cottage', legacy: 'replaceable', w: 4, h: 3, indoor: true, home: true, kind: 'home', archetype: 'house', features: ['chimney'],
              place: { centre: 2, near: { garden: 2, home: 1 }, dry: 2 }, founding: 16, hue: 285 },
  greaves:  { name: 'Greaves House', legacy: 'replaceable', w: 4, h: 3, indoor: true, home: true, kind: 'home', archetype: 'house', features: ['chimney'],
              place: { centre: 3, near: { hall: 2, home: 1 }, dry: 2 }, founding: 17, hue: 172 },
  cottage:  { name: 'Cottage', legacy: 'replaceable', w: 4, h: 3, indoor: true, home: true, kind: 'home', archetype: 'house', features: ['chimney'],
              place: { centre: 2, near: { home: 3 }, road: 1, dry: 2, flat: 1 } },
  assart:   { name: 'the Intake Fields', purpose: { what: 'more corn from cleared ground', staff: { jobs: ['farmer', 'farmhand'], seasons: [0, 1, 2], want: 1 } },
              legacy: 'replaceable', w: 10, h: 5, indoor: false, kind: 'field', archetype: 'field', features: ['crops'],
              place: { wooded: 4, fertile: 2, flat: 2, near: { fields: 2, home: 1 }, maxFlood: 0.6, maxSlope: 0.45 } },
  barn:     { name: 'the Tithe Barn', purpose: { what: 'stores the harvest, and is where it is threshed in winter', staff: { jobs: ['farmer', 'farmhand'], seasons: [2, 3], want: { 2: 1, 3: 99 } } },
              legacy: 'adaptable', w: 3, h: 4, indoor: true, kind: 'work', archetype: 'long',
              place: { near: { fields: 5 }, dry: 2 } },
  school:   { name: 'the School', purpose: { what: 'teaches the children their letters', visits: { acts: ['lessons'], perYear: 10, who: 'pupils' } },
              legacy: 'adaptable', w: 4, h: 3, indoor: true, kind: 'civic', archetype: 'civic', features: ['bell', 'chimney'],
              place: { centre: 2, near: { home: 2, sacred: 1 }, away: { works: 2 } } },
  cottonmill: { name: 'the Cotton Mill', purpose: { what: 'spins cotton by water power', staff: { jobs: ['millhand'], want: 'millHandsCap' } },
              legacy: 'adaptable', w: 6, h: 4, indoor: true, kind: 'works', archetype: 'industrial', features: ['stack'],
              place: { riverbank: true, centre: 1, away: { sacred: 2 }, maxFlood: 1, maxSlope: 0.5 } },
  wharf:    { name: 'the Canal Wharf', purpose: { what: 'where boats load and unload', staff: { jobs: ['carter', 'navvy'], want: 1 }, recruit: { job: 'carter', from: ['labourer', 'farmhand', 'pedlar', 'weaver'] } },
              legacy: 'adaptable', w: 4, h: 2, indoor: false, kind: 'open', archetype: 'wharf', features: ['crane'],
              place: { line: 'canal', centre: 3 } },
  fulling:  { name: 'the Fulling Mill', purpose: { what: 'beats the weavers\' cloth by water power', staff: { jobs: ['fuller'], want: 1 }, recruit: { job: 'fuller', from: ['labourer', 'weaver', 'farmhand', 'pedlar'] } },
              legacy: 'adaptable', w: 4, h: 3, indoor: true, kind: 'work', archetype: 'workshop', features: ['waterwheel'],
              place: { riverbank: true, centre: 1, away: { sacred: 1 }, maxFlood: 1, maxSlope: 0.5 } },
  chantry:  { name: 'the Chantry', purpose: { what: 'a priest sings for the dead and teaches the children', visits: { acts: ['lessons'], perYear: 10, who: 'pupils' } },
              legacy: 'adaptable', w: 3, h: 3, indoor: true, kind: 'civic', archetype: 'civic', features: ['bell'],
              place: { centre: 2, near: { sacred: 4 } } },
  // What is left of a building the valley no longer uses: low walls in the grass. Its name and size are
  // the old building's; it stands where it stood (made by the interludes, src/sim/interlude.js).
  windmill: { name: 'the Windmill', purpose: { what: 'grinds corn on the hill', staff: { jobs: ['miller', 'labourer'], want: 1 }, recruit: { job: 'labourer', from: ['farmhand', 'carter', 'pedlar'] } },
              legacy: 'adaptable', w: 3, h: 3, indoor: true, kind: 'work', archetype: 'windmill',
              place: { high: 4, edge: 1, dry: 2, away: { home: 1, sacred: 1 }, maxSlope: 0.5 } },
  guildhall: { name: 'the Guild Hall', purpose: { what: 'the guild\'s feasts, where quarrels are set aside', gathers: ['feast'], perYear: 3 },
              legacy: 'adaptable', w: 4, h: 3, indoor: true, kind: 'civic', archetype: 'civic', features: ['chimney'],
              place: { centre: 3, near: { square: 2, sacred: 1 } } },
  ruin:     { name: 'the ruins', legacy: 'enduring', w: 4, h: 3, indoor: false, kind: 'open', archetype: 'ruin', place: {} },
  tollhouse: { name: 'the Toll House', purpose: { what: 'takes the tolls on the turnpike', staff: { jobs: ['tollkeeper'], want: 1, sundays: true }, recruit: { job: 'tollkeeper', from: ['carter', 'labourer', 'pedlar'] } },
              legacy: 'adaptable', w: 3, h: 3, indoor: true, kind: 'civic', archetype: 'house', features: ['chimney'],
              place: { line: 'turnpike', centre: 3 } },
  station:  { name: 'the Station', purpose: { what: 'trains to Manchester, and those who come and go by them', staff: { jobs: ['porter'], want: 1 }, recruit: { job: 'porter', from: ['carter', 'labourer', 'millhand'] } },
              legacy: 'adaptable', w: 5, h: 2, indoor: true, kind: 'civic', archetype: 'station',
              place: { line: 'railway', centre: 3 } },
};

// Housing for the named cast. About 30 people are simulated in full (decided 27 Oct), which needs
// at most about 16 homes; homes are built only when someone needs one, and never beyond this.
// Everyone else will live as townsfolk groups in terrace blocks (Phase 4).
export const MAX_HOMES = 16;

// Cottage names are built from old Lancashire field and place-name words, in an order set by the valley.
// The first two match the plots of the v5 village, so old saves keep their names.
export const COTTAGE_FIRST = ['Market Row', 'Lane End'];
export const NAME_PARTS = ['Brook', 'Fold', 'Brow', 'Clough', 'Hollin', 'Ing', 'Moss', 'Intack', 'Holme', 'Ash', 'Withy', 'Rake',
  'Croft', 'Carr', 'Lea', 'Heys', 'Shaw', 'Height', 'Bank', 'Nook', 'Laithe', 'Gill', 'Royd', 'Hey Top', 'Mill Brow', 'Well'];
// A house built in the cottage or mill years is a cottage; later ones are houses.
export const HOUSE_WORD = era => (era <= 1 ? 'Cottage' : 'House');
// Household colours for new homes.
export const COTTAGE_HUES = [240, 95, 330, 20, 160, 265, 60, 190, 300, 120, 0, 220, 80, 350];

// Long works that cut across the valley, routed along a contour when their idea is built.
//   target: height above the hearth to follow; smooth: how hard the route resists bending
//   steady: needs a steady gradient, so a valley too steep and narrow cannot take it (src/sim/signals.js railCountry)
//   water: a waterway, which must keep one level (so not every valley can carry one)
export const LINES = {
  canal:   { name: 'the canal', target: 0.4, smooth: 2.5, width: 1, water: true },
  railway: { name: 'the railway', target: 2.2, smooth: 6, width: 1, steady: true },
  turnpike: { name: 'the turnpike', target: 1.2, smooth: 3, width: 1 },
};

// Ways over the river. The first village fords it; the stone bridge idea replaces the ford.
export const CROSSINGS = {
  ford: { name: 'the ford' },
  bridge: { name: 'the bridge' },
};

// The legacies a building can have (see `legacy` above).
export const LEGACIES = ['replaceable', 'adaptable', 'enduring'];
// Archetypes whose look follows the era style, so rebuilding them shows (the rest keep their first look).
export const STYLED_ARCHETYPES = ['house', 'long', 'workshop', 'civic'];

// Inherited influence (decided 30 Oct): the valley remembers where things stood, and a new building is drawn
// to where its kind stood in an earlier age, on the remembered site itself or beside the ruin of it.
//   site    weight for standing on the remembered site of a building of the same kind (same building, or
//           both homes, or both fields), falling off with distance out to `reach` cells
//   ruin    weight for standing beside the ruin of the same building, out to `reach`
export const MEMORY = { site: 3, ruin: 2.5, reach: 10 };
