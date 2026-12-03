// Select wording from facts already in the save. Reading prose never draws weather.
export function choose(turn, variants) {
  return variants[turn % variants.length];
}

const seasons = ['spring', 'summer', 'autumn', 'winter'];
export const seasonOf = turn => seasons[turn % 4];
export const when = turn => `the ${seasonOf(turn)} of ${1284 + Math.floor(turn / 4)}`;
const small = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
export const households = n => `${small[n] ?? n} household${n === 1 ? '' : 's'}`;
export const upper = s => s[0].toUpperCase() + s.slice(1);

const voices = {
  highfell: {
    home: "our hill farms",
    hearing: ["I came down from the fell", "I spoke for the hill farms"],
    grain: ['send the grain up to our hill farms', 'give our people grain to carry home', 'send a load for the families on the fell'],
    granary: ['build us a store up on the fell', 'let us keep a granary close to our hill farms'],
    toll: ['give our carriers free passage up the hill', 'let grain reach the fell free of toll'],
    compensation: ['pay us for the sacks we carried down', 'make good the grain taken from the fell'],
    leave: ['I speak for the fell when I give the claimant my word', 'the hill farms will stand with the claimant'],
    back: ['I bring the fell back under your rule', 'you have my word again for the hill farms'],
  },
  greenholt: {
    home: "the households in the wood",
    hearing: ["I came from the forest gate", "I spoke for the foresters"],
    grain: ['send grain along the forest road', 'put grain on a cart bound for the wood', 'give our foresters a load to take home'],
    granary: ['grant us timber and leave to build a granary', 'let us put a grain store inside the wood'],
    toll: ['let the carts through the forest gate', 'give the carriers a free road through our wood'],
    compensation: ['pay for what left the wood in those sacks', 'settle what you owe our foresters for that grain'],
    leave: ['the claimant has my word for the wood', 'I will answer to the claimant at our forest gate'],
    back: ['I hold the forest gate for you again', 'the wood comes back under your rule'],
  },
  kingsbridge: {
    home: "the households by the bridge",
    hearing: ["I brought the town’s claim before the court", "I spoke on behalf of Kingsbridge"],
    grain: ['set aside grain for the households here at court', 'order grain for the people by the bridge', 'send the missing grain to the town'],
    granary: ['grant the town a granary of its own', 'authorize a grain store here by the bridge'],
    toll: ['rule that our carts may cross free of toll', 'give the town a warrant for free passage'],
    compensation: ['order payment of what is due to the town', 'settle the town’s claim for the grain'],
    leave: ['I give the claimant the town’s allegiance', 'I shall speak for the claimant here at court'],
    back: ['I can answer for the Crown in town again', 'I give you my word here before the court'],
  },
  barleywick: {
    home: "the farms on the open fields",
    hearing: ["I came in from the fields", "I spoke for our growers"],
    grain: ['send bread grain to the open fields', 'fill the gap before we must eat our seed', 'give our growers their share of grain'],
    granary: ['give us a granary for the grain our fields yield', 'let us put the next crop under a granary roof'],
    toll: ['keep the road free for our grain wagons', 'let us haul the harvest without a toll'],
    compensation: ['pay the growers whose grain you took', 'make good the grain that left our fields'],
    leave: ['I stand with the claimant on behalf of our growers', 'our fields will answer to the claimant'],
    back: ['our growers will answer to the Crown again', 'I pledge the open fields to you again'],
  },
  reedmere: {
    home: "our farms by the mere",
    hearing: ["I came up from the marsh", "I spoke for the low farms"],
    grain: ['bring the sacks to the marsh edge', 'send a cart of grain down to the mere', 'send grain for the low farms'],
    granary: ['build a dry grain store here by the mere', 'give us a granary where we can keep the sacks dry'],
    toll: ['give us a clear road out of the marsh', 'lift the toll on carts bound for the mere'],
    compensation: ['pay us for the sacks taken from the marsh', 'make good what our low farms supplied'],
    leave: ['I take the claimant’s side here in the marsh', 'the mere will answer to the claimant'],
    back: ['I stand for you again here by the mere', 'you have my word for the low farms again'],
  },
  thornabbey: {
    home: "the households at the abbey gate",
    hearing: ["I came from the abbey market", "I spoke for the people at our table"],
    grain: ['send grain for those who eat at our table', 'give us bread grain to share at the abbey gate', 'send a load for the abbey kitchens'],
    granary: ['grant a store for the grain we share at table', 'give us a granary beside the abbey market'],
    toll: ['give the carts a free road to our market', 'let the carriers reach the abbey free of toll'],
    compensation: ['restore the price of that grain to our common table', 'pay for the grain our households supplied'],
    leave: ['I give the claimant my word at the abbey gate', 'I shall speak for the claimant at our market'],
    back: ['I pledge the abbey households to you again', 'I can speak for you at our gate once more'],
  },
};

export const homeOf = shire => voices[shire.id].home;

export function voice(shire, kind, turn, recordIndex = shire.record?.length ?? 0) {
  return choose(turn + recordIndex, voices[shire.id][kind]);
}

export function grainPlea(state, shire, prior, crowded) {
  const { shortage, bought, weatherLoss } = shire.report;
  let trouble;
  if (weatherLoss && ['flood', 'frost', 'dry'].includes(state.weather)) {
    trouble = { flood: 'The river took part of our crop', frost: 'The frost bit into our harvest', dry: 'Our crop suffered in the dry weather' }[state.weather];
  } else if (prior?.bought > bought) {
    trouble = bought ? 'Less grain came down the road' : 'No grain came down the road';
  } else if (crowded) {
    trouble = 'Our stores cannot feed all the households on this land';
  } else {
    trouble = choose(state.turn, ['Our harvest and stores fell short', 'Our grain ran out', 'We emptied the bins', 'We could not feed every household']);
  }
  const home = voices[shire.id].home;
  const request = voice(shire, 'grain', state.turn);
  return choose(state.turn + shortage, [
    `${trouble} this ${seasonOf(state.turn)}, leaving us ${shortage} grain short, so ${request}.`,
    `To feed ${home} we still need ${shortage} grain this ${seasonOf(state.turn)}. ${trouble}, so ${request}.`,
    `${trouble} and we still lack ${shortage} grain. To feed ${home}, ${request} this ${seasonOf(state.turn)}.`,
  ]);
}

export const disputeSubject = kind => ({
  migration: 'the newcomers’ board', shipment: 'the next shipment', repayment: 'the missing grain', roadClaim: 'the road toll',
})[kind];

export function judgment(p, ruling, first, other, bench) {
  const subject = disputeSubject(p.kind);
  if (ruling === 'settle') {
    const terms = { migration: 'share the cost of feeding the newcomers', shipment: 'set aside part of the next load for the buyer',
      repayment: 'return part of the grain', roadClaim: 'reduce the toll' };
    return `${first} and ${other} agreed to ${terms[p.kind]}${bench ? ' at the Kingsbridge bench' : ' before the Crown'}.`;
  }
  if (ruling === 'claimant' || ruling === 'respondent') {
    const wins = ruling === 'claimant';
    const consequence = {
      migration: wins ? `${other} must help feed the families now in ${first}` : `${first} must feed the newcomers from its own stores`,
      shipment: wins ? `${first} has first call on the next surplus load` : `${other} keeps control of its next shipment`,
      repayment: wins ? `${other} must return the grain it can spare` : `${other} may keep the grain`,
      roadClaim: wins ? `${first} may use the charter road free of toll` : `${other} may still collect the toll`,
    };
    return `The Crown found for ${wins ? first : other} over ${subject}, and ${consequence[p.kind]}.`;
  }
  if (ruling === 'withdrawn') return `The charter expired before the Crown could hear ${first}’s case against ${other}.`;
  return ruling === 'decline' ? `The Crown left ${first} and ${other} to settle ${subject} themselves.`
    : `${first} and ${other} left court without a judgment on ${subject}.`;
}

// Draw on the recorded harvest and the grain that actually reached the shire.
function cropTrouble(state, report) {
  if (!report.weatherLoss) return '';
  return { flood: 'floodwater covered the fields', frost: 'frost cut the crop', dry: 'the fields dried out' }[state.weather] ?? '';
}

export function movingAccount(state, origin, from, to, moving) {
  const { bought, shortage } = origin.report;
  const group = households(moving);
  const district = { highfell: 'the uplands', greenholt: 'the forest', barleywick: 'the open fields',
    reedmere: 'the marsh', kingsbridge: 'the town by the bridge', thornabbey: 'the abbey market' }[origin.id];
  const weather = cropTrouble(state, origin.report);
  const last = origin.record?.findLast(e => e.kind === 'lost');
  const evidence = [to ? `From ${district} at ${from}, ${group} went to join the households of ${to} after a shortage of ${shortage} grain.`
    : `With bread scarce in ${district} at ${from}, ${group} went beyond the border to find it.`];
  if (weather) evidence.push(to
    ? `After ${weather} at ${from}, ${to} made room for ${group}. The crop at home fell ${shortage} grain short of feeding everyone.`
    : `At ${from}, ${weather}. With ${shortage} grain missing from the harvest and stores, ${group} sought food beyond the border.`);
  if (bought) evidence.push(to
    ? `Even the ${bought} grain brought into ${from} did not stretch to every table. Across in ${to}, ${group} found food and a place to live.`
    : `Grain reached ${from}, but the shire was still ${shortage} short. For ${group} the search for food led out of the realm.`);
  if (last && state.turn - last.turn <= 3) evidence.push(to
    ? `Families had already been leaving ${from}. Now ${to} has taken in ${group} after another shortfall, this time of ${shortage} grain.`
    : `Hunger has emptied more homes in ${from}. This time ${group} crossed the border, with the shire still ${shortage} grain short.`);
  evidence.push(...(to ? [
    `${from} could not feed ${group} on what was left of its grain. There was room for them in ${to}.`,
    `${to} opened its stores to ${group} from ${from} after the grain there ran short.`,
    `When the grain ran out in ${from}, ${group} made a new home in ${to}.`,
    `There was still food in ${to} when the stores in ${from} gave out, and ${group} moved there.`,
    `The shortage of ${shortage} grain in ${from} brought ${group} to ${to} in search of a living.`,
  ] : [
    `${from} had too little grain for ${group}, who sought a home beyond the realm when none of the neighboring shires could receive them.`,
    `The border road carried ${group} away from ${from} after a shortfall of ${shortage} grain.`,
    `By ${when(state.turn)}, the shortage at ${from} had cost the realm ${group}.`,
    `${upper(group)} left ${from} to look outside the realm for food.`,
  ]));
  return choose(state.turn + (origin.record?.length ?? 0) + shortage, evidence);
}

export function shortageAccount(state, shire, name, previous) {
  const { shortage, bought, fairDue } = shire.report;
  const trouble = cropTrouble(state, shire.report);
  if (fairDue) return `The abbey kept ${fairDue} grain from a shipment for ${name}. The shire ended ${shortage} short.`;
  if (previous?.shortage && previous.shortage !== shortage) return shortage > previous.shortage
    ? `Hunger deepened in ${name}. Its households now need ${shortage} more grain.`
    : `The shortage eased in ${name}, though the shire still wanted ${shortage} grain.`;
  const accounts = [
    `${name} came to the end of its stores with ${shortage} grain still needed at table.`,
    `The reeve counted the grain left for ${homeOf(shire).replace(/^our /, 'the ')}. Another ${shortage} grain would have fed them all.`,
  ];
  if (bought) accounts.push(`Neighbors sent ${bought} grain to ${name}. Another ${shortage} would have fed the whole shire.`);
  if (trouble) accounts.push(`In ${name}, ${trouble} and the shire came up ${shortage} grain short.`);
  return choose(state.turn + shortage, accounts);
}

export function growthAccount(state, settled, total) {
  const largest = settled.reduce((a, b) => a.count >= b.count ? a : b);
  const places = settled.length === 6 ? 'all six shires' : new Intl.ListFormat('en').format(settled.map(s => s.name));
  return choose(state.turn + largest.count + settled.length, [
    `The harvest fed new households as well as old ones in ${places}.`,
    `In ${places}, ${households(total)} found room on land already open for settlement.`,
    `The reeve at ${largest.name} counted ${households(largest.count)} newly settled there, part of the ${households(total)} who found land across the realm.`,
    `Families put down roots in ${places} while there was grain to spare.`,
    `${upper(households(total))} found room on the land in ${places}.`,
  ]);
}

export function delegatedGrain(state, shire, name) {
  const home = homeOf(shire);
  const lost = shire.record?.findLast(e => e.kind === 'lost');
  const accounts = [
    [`The Crown sent the reeve of ${name} home empty-handed.`, `I went home to ${home} without the grain I had asked for.`],
    [`Feeding ${name} fell to its own households when the court declined to send grain.`, `We must find the bread for ${home} ourselves.`],
    [`No royal grain was set aside for ${name} at the ${seasonOf(state.turn)} hearing.`, `When I asked for grain for ${home}, the court told me to look for it here.`],
  ];
  if (state.weather === 'frost' && shire.report?.weatherLoss) accounts.push([`Frost had cut the crop at ${name}, but the court sent no grain to replace it.`, `We came for grain after the frost and had to go back without it.`]);
  if (shire.report?.bought) accounts.push([`${name} had drawn grain from the neighboring shires. The Crown declined to make up the rest.`, `You left us to seek more grain along the roads into ${name}.`]);
  if (shire.report?.shortage) accounts.push([`The reeve asked for ${shire.report.shortage} grain to feed ${name} and came away without an order for relief.`, `We were short of ${shire.report.shortage} grain when you left us to feed ${home}.`]);
  if (lost?.turn === state.turn) accounts.push([`${name} had already lost ${households(lost.households)} to hunger when the Crown declined its plea for grain.`, `Even after hunger drove ${households(lost.households)} away, my plea for relief went unanswered.`]);
  return choose(state.turn + (shire.record?.length ?? 0), accounts);
}
