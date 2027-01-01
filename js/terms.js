// The words of volleyball: what each point is called on screen, and the glossary in the menu.
// Reasons in js/sim.js never change, since rules, coaches and tests rely on them. Only the wording lives here.

// What to call a point. e: the 'point' event from js/sim.js. Returns the big word and a few words of detail.
export function callFor(e) {
  const s = e.shot, by = s?.type;
  if (e.reason === 'Ace') return ['Ace', e.touched ? 'Reception error' : e.split ? 'Between two receivers' : ''];
  if (e.reason === 'Block') return e.touched ? ['Stuff block', ''] : ['Roof', 'Straight back down'];
  if (e.reason === 'Joust') return ['Joust won', ''];
  if (e.wipe) return ['Wipe', 'Off the block and out'];
  if (e.reason === 'Kill' || e.reason === 'Off the hands') {
    if (by === 'tip') return ['Dink', 'Dropped in softly']; if (by === 'roll') return ['Off-speed hit', '']; if (by === 'over') return ['Free ball drops', ''];
    const where = { line: 'Line shot', alley: 'Power alley' }[s?.way], how = s?.back ? 'Back row attack' : s?.quick ? 'Quick attack' : '';
    return where ? [where, how] : how ? [how, 'Kill'] : ['Kill', ''];
  }
  if (e.reason === 'Serve into the net') return ['Service error', 'Into the net'];
  if (e.reason === 'Too slow to serve') return ['Service error', 'Too slow to serve'];
  if (e.reason === 'Foot fault') return ['Service error', 'Foot fault'];
  if (e.reason === 'Red card') return ['Red card', 'Delay'];
  if (e.fault === 'serve') return ['Service error', 'Out'];
  if (e.fault === 'attack') return ['Attack error', { Out: 'Out', 'Ball down': 'Into the net' }[e.reason] || e.reason];
  if (e.reason === 'Four touches') return ['Four hits', 'Ball handling error']; if (e.reason === 'Double touch') return ['Double hit', 'Ball handling error'];
  return [e.reason, ''];
}

export const OFFENCES = [
  { id: '5-1', name: 'Five-one', note: 'One setter all the way round, five hitters.' },
  { id: '6-2', name: 'Six-two', note: 'Two setters. The one in the back row sets, so there are always three hitters in front.' },
  { id: '4-2', name: 'Four-two', note: 'Two setters. The one in the front row sets, so passes are shorter but only two hit in front.' },
];
export const DEFENCES = [
  { id: 'back', name: 'Middle-back', note: 'The middle back player stays deep for hard spikes.' },
  { id: 'up', name: 'Middle-up', note: 'The middle back player moves in behind the block for dinks. The deep middle is open.' },
];

// The glossary, in plain words. Third entry: where to meet it in this game.
export const GLOSSARY = [
  ['Serving', [
    ['Ace', 'A serve that wins the point at once.', 'Called after the point'],
    ['Floater', 'A serve with no spin, so it wobbles on the way.', 'Skill: Float serve'],
    ['Foot fault', 'Stepping on or over the end line before hitting the serve.', 'A run-up jump serve with far too much power'],
    ['Jump serve', 'Throwing the ball up, jumping and hitting it on the way down.', 'Skill: Jump serve'],
    ['Overhand serve', 'Hitting the serve with the hand above the shoulder.', 'Your normal serve'],
    ['Point of service', 'A point won because the serve could not be returned.', 'Counted as an ace'],
    ['Server', 'The player who puts the ball in play.', 'Whoever has rotated to back right'],
    ['Service error', 'A serve that hits the net, lands out, or breaks a rule.', 'Called, and counted'],
    ['Service winner', 'Any point a team wins while it is serving.', 'Shown as Point, not Side out'],
    ['Underhand serve', 'A gentle serve hit from below, near the waist. Safe, but easy to pass.', 'The Tip key while serving'],
  ]],
  ['Passing and defending', [
    ['Beach dig', 'Taking a hard ball with open hands. Also called a deep dish.', 'Words only'],
    ['Bump, forearm pass', 'Playing the ball off joined forearms.', 'Your normal pass'],
    ['Dig', 'Keeping a hard spike off the floor.', 'Called, and counted'],
    ['Free ball', 'An easy ball sent over without a spike.', 'Called out by the commentator'],
    ['Husband and wife', 'A serve that drops between two receivers who each left it.', 'Called: Between two receivers'],
    ['Middle-back', 'A defence with the middle back player deep, for hard spikes.', 'Team tactics'],
    ['Middle-up', 'A defence with the middle back player close in, for dinks.', 'Team tactics'],
    ['Overhand pass', 'A pass with the fingers of both hands, just above the forehead.', 'Slow, high balls'],
    ['Pancake', 'A hand slid flat on the floor so that the ball bounces off the back of it.', 'The last chance on a dive'],
    ['Ready position', 'Knees bent, weight forward, waiting to move.', 'How every player waits'],
    ['Reception error', 'Failing to pass a serve that could have been played.', 'Counted when a serve is an ace'],
    ['Roll', 'Rolling over the shoulder after a dive, to get up quickly.', 'Words only'],
  ]],
  ['Setting', [
    ['Assist', 'The set or pass that leads straight to a kill.', 'Named after the point, and counted'],
    ['Back set', 'A set sent behind the setter.', 'Set to the hitter behind your setter'],
    ['Five-one', 'A team with one setter and five hitters.', 'Team tactics'],
    ['Four-two', 'Two setters. The one in the front row sets.', 'Team tactics'],
    ['Quick set', 'A low, fast set to a hitter who is already on the way up.', 'The Tip key while setting'],
    ['Set', 'Placing the ball where a teammate can spike it.', 'The second touch'],
    ['Setter', 'The player who takes the second touch and runs the attack.', 'S on the line-up'],
    ['Six-two', 'Two setters. The one in the back row sets, and the other hits.', 'Team tactics'],
  ]],
  ['Attacking', [
    ['Approach', "The spiker's quick steps before the jump.", 'Every spike'],
    ['Attack, hit, spike', 'Hitting the ball hard to win the point.', 'The Spike key'],
    ['Attack error', 'An attack that goes out, into the net, or is blocked for a point.', 'Called, and counted'],
    ['Back row attack', 'A spike by a back row player, taking off behind the attack line.', 'Choose Back row when setting'],
    ['Dink, tip', 'A soft push over or around the block.', 'The Tip key while spiking'],
    ['Hitter, attacker', 'A player who spikes.', 'Everyone but the setter and libero'],
    ['Hitting percentage', 'How many attacks were kills.', 'On the results page'],
    ['Kill', 'An attack that wins the point at once.', 'Called, and counted'],
    ['Line shot', 'A spike straight down the nearest sideline.', 'Aim at your own side'],
    ['Off-speed hit', 'A spike hit softer, with spin.', 'Skill: Roll shot'],
    ['Outside hitter', 'Attacks from the left or right of the front row.', 'OH on the line-up'],
    ['Power alley', 'A spike across the court to its furthest corner.', 'Aim deep on the other side'],
    ['Power tip', 'A tip pushed with some force, usually deep.', 'Tip while aiming forward'],
    ['Strong side', 'For a right-handed hitter, the left front.', 'Everyone here is right-handed'],
    ['Weak side', 'For a right-handed hitter, the right front.', 'The opposite attacks from here'],
    ['Wipe', 'Pushing the ball off the block so that it goes out.', 'Called after the point'],
  ]],
  ['At the net', [
    ['Block', 'Jumping with open hands to stop a spike.', 'The Block key'],
    ['Double block', 'Two players blocking together.', 'Computer blockers often pair up'],
    ['Joust', 'Two opponents pushing the same ball above the net.', 'Press Block as the ball reaches the net'],
    ['Offside block', "The blocker on the far side from the attack.", 'Drops back to cover'],
    ['Roof', "A block straight down to the floor on the attacker's side.", 'Called after the point'],
    ['Six pack', 'A blocker hit in the face by a spike.', 'When a Thunder spike goes through'],
    ['Stuff', 'A block that sends the ball back and wins the point.', 'Called after the point'],
    ['Turning in', 'The outside blocker turning towards the court, so the ball drops in.', 'Words only'],
  ]],
  ['Rules and the court', [
    ['Antenna', 'The striped rods at the edges of the net. The ball must pass between them.', 'On the net'],
    ['Attack line', 'The line three metres (ten feet) from the net.', 'On the court'],
    ['Backcourt', 'From the attack line to the end line.', 'The part furthest from the net'],
    ['Ball handling error', 'A double hit, a lift or a thrown ball.', 'Players here keep to clean touches, so it is not called'],
    ['Center line', 'The line under the net between the two halves.', 'Players keep to their own side, so it is not called'],
    ['Double hit', 'The same player touching the ball twice running. A block does not count.', 'Players take turns by themselves, so it is not called'],
    ['Foul, fault', 'Breaking a rule. The other team gets the point.', 'The whistle goes'],
    ['Held ball', 'Catching or carrying the ball instead of hitting it.', 'Words only'],
    ['Libero', 'The defender in a different shirt, who never serves or attacks above the net.', 'L on the line-up'],
    ['Line', 'A ball that touches the line is in.', 'Every rally'],
    ['Overlap', 'Being out of order when the ball is served.', 'Players line up by themselves, so it is not called'],
    ['Red card', 'A penalty: the other team gets a point.', 'Asking for a time-out again and again with none left'],
    ['Rotation', 'Moving round one place, clockwise, after a side out.', 'Automatic'],
    ['Side out', 'Winning the point while the other team serves, and so the serve.', 'Shown with the point'],
    ['Yellow card', 'A warning. It costs no point.', 'Comes before the red card'],
  ]],
  ['Talk and history', [
    ['Jungle ball', 'Friendly volleyball without much skill, or many rules.', 'Words only'],
    ['Key', "Reading a team's habits to guess the next play.", 'Skill: Read the play'],
    ['Mintonette', 'The first name of volleyball, given by William Morgan.', 'Words only'],
    ['Power volleyball', 'A fast, competitive style linked with Japan.', 'Words only'],
  ]],
];
