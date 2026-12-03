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
    `${trouble} this ${seasonOf(state.turn)}, leaving ${home} short of ${shortage} grain, so ${request}.`,
    `To feed ${home} we still need ${shortage} grain this ${seasonOf(state.turn)}. ${trouble}, so ${request}.`,
    `${trouble} and we still lack ${shortage} grain. For the sake of ${home}, ${request} this ${seasonOf(state.turn)}.`,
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
