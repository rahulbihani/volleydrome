// The head coach's book: short tips and tricks for every part of the game. The coach works through them without repeating one
// until all that fit have been told. Each is [name, subject, words, when it fits]. The words get the names of the controls in use.
const official = (m) => m.cfg.official, skills = (m) => m.cfg.skills, alone = (m) => !m.cfg.human.every(Boolean), run = (m) => !m.cfg.assist;
export const BOOK = [
  // Serving
  ['s-corner', 'Serving', () => 'Hold a direction while you serve. The corners make them run before they can pass.'],
  ['s-middle', 'Serving', () => 'Serve between two passers. Each one may leave it to the other.'],
  ['s-low', 'Serving', () => 'Let go at the near edge of the yellow band for a shorter serve. It drags their passers forward.'],
  ['s-deep', 'Serving', () => 'Let go late in the yellow band to push them to the back line. A long pass is hard to set.'],
  ['s-vary', 'Serving', () => 'Never serve the same spot three times running. Change the side or the depth.'],
  ['s-safe', 'Serving', () => 'Just won a long rally? Put the next serve safely in and keep the pressure on.'],
  ['s-under', 'Serving', (k) => `Nervous on a big point? ${k.do('tip', 'Underhand')} for a gentle, safe serve.`, official],
  ['s-clock', 'Serving', () => 'You have eight seconds to serve. Use a few of them to pick your target.', official],
  // Passing
  ['p-high', 'Passing', (k) => `${k.hold('hit', 'Pass')} on an easy ball to send it higher. That gives your setter time to arrive.`],
  ['p-ring', 'Passing', () => 'Look at the ring on the floor, not the ball. The ring never lies about the landing spot.'],
  ['p-path', 'Passing', () => 'The dotted line shows the way the ball will travel. Follow its end, not its beginning.', (m, o) => o.guide],
  ['p-calm', 'Passing', () => 'Against a hard spike, a quick tap is enough. Save the long hold for slow balls.'],
  ['p-three', 'Passing', () => 'You have three touches. Pass, set, spike. Do not send it back early without a reason.'],
  ['p-run', 'Passing', () => 'Start moving the moment they hit it. Roughly the right way is enough, your player does the last steps.', run],
  ['p-out', 'Passing', (k) => `See OUT on the ring? ${k.do('leave', 'Let it go')} and take the free point.`],
  // Setting
  ['t-high', 'Setting', (k) => `${k.hold('hit', 'Set')} for a higher ball. Your hitter gets a longer run-up and you get more time.`],
  ['t-quick', 'Setting', (k) => `${k.do('tip', 'Quick set')} after a good pass. The hitter is up before their block is ready.`],
  ['t-far', 'Setting', () => 'Set to the side far from their blockers. They have to run, and late blocks leave holes.'],
  ['t-back', 'Setting', (k) => `Use the back row. ${k.pick(3)} and the attack comes from behind the three metre line, where few expect it.`],
  ['t-pick', 'Setting', (k) => `Choose your hitter early: ${k.hitters()}. Decide before the pass comes down.`],
  ['t-hide', 'Setting', () => 'Set the middle once early in the game. After that, their middle blocker has to stay honest.'],
  ['t-strong', 'Setting', () => 'All our hitters are right-handed. The left front is their strongest side.'],
  // Attack
  ['a-line', 'Attack', () => 'Aim straight down the nearest sideline. A block set for the cross-court shot cannot reach it.'],
  ['a-cross', 'Attack', () => 'Hit across to the far corner. It is the longest path on court, so there is more room for error.'],
  ['a-deep', 'Attack', () => 'Hold towards their back line as you spike. Deep balls are the hardest to dig.'],
  ['a-short', 'Attack', () => 'Hold back towards the net as you spike to land it short, in front of their diggers.'],
  ['a-hard', 'Attack', (k) => `${k.hold('jump', 'Spike')} for more power. But the harder you hit, the harder it is to place.`],
  ['a-tip', 'Attack', (k) => `Two big spikes, then a soft one. ${k.do('tip', 'Tip')} while they lean back.`],
  ['a-trap', 'Attack', () => 'Dink twice and they pull a player in behind the block. Then hit deep into the space that player left.', (m) => official(m) && alone(m)],
  ['a-hands', 'Attack', () => 'No gap in the block? Hit it hard anyway. Off their hands and out is our point.', official],
  ['a-tight', 'Attack', () => 'Mistimed your jump? Do not swing for the lines. Keep it in the middle and play the next ball.'],
  ['a-free', 'Attack', () => 'Bad set, no swing? Send it deep and high, then get back into position.'],
  // Blocking
  ['b-wait', 'Blocking', () => 'Jump when the hitter swings, not when the hitter jumps.'],
  ['b-setter', 'Blocking', () => 'Watch where their set is going, then slide. Chasing the ball gets you there late.'],
  ['b-swap', 'Blocking', (k) => `Wrong blocker? ${k.do('swap', 'Change blocker')} to take the one nearest the set.`],
  ['b-line', 'Blocking', () => 'Block one side on purpose. Your diggers then know where the ball must go.'],
  ['b-free', 'Blocking', () => 'If their set is poor, forget the block. Drop back and take the easy ball.'],
  // Defence
  ['d-dive', 'Defence', () => 'Too far to run? Press anyway. Your player dives, and one hand under the ball keeps it alive.'],
  ['d-joust', 'Defence', () => 'Ball right above the net? Both sides push. Press as the ring closes to win it.', official],
  ['d-up', 'Defence', (k) => `Losing the short balls? Pause and pick middle-up in Team tactics.`, (m, o) => official(m) && m.defence?.[o.team] !== 'up'],
  // Tactics and the team
  ['c-sixtwo', 'Tactics', () => 'Try a six-two in Team tactics. The setter comes from the back, so you always have three hitters in front.', official],
  ['c-sub', 'Team', () => 'You have six substitutions a set. Use them before legs get heavy, not after.', official],
  ['c-tired', 'Team', () => 'The bar over each player is energy. Tired players run slower, so spread the work.', official],
  ['c-timeout', 'Team', (k) => `Two time-outs a set. ${k.do('time', 'Time-out')} between rallies to stop their run.`, (m, o) => official(m) && m.timeouts[o.team] > 0],
  ['c-libero', 'Team', () => 'The odd shirt is our libero, the best passer we have. Let the libero take the hard serves.', official],
  // Skills
  ['k-earn', 'Skills', () => 'You earn skill energy even on lost points. Behind is a good time to spend it.', skills],
  ['k-float', 'Skills', () => 'Float serve has no spin at all. Use it on a passer who has already made a mistake.', skills],
  ['k-drop', 'Skills', () => 'When they stand deep, use Drop serve. It falls just behind the net.', skills],
  ['k-arms', 'Skills', () => 'Keep Iron arms for their hardest hitter. It turns any spike into a perfect pass.', skills],
  ['k-decoy', 'Skills', () => 'Decoy sends their block to the wrong hitter. Save it for a point you must win.', skills],
  ['k-slow', 'Skills', () => 'Timing trouble? Slow motion on the set gives you longer to time the spike.', skills],
  ['k-roll', 'Skills', () => 'A tall block in your way? Roll shot goes over it and drops in the gap.', skills],
  ['k-thunder', 'Skills', () => 'Thunder spike goes straight through a block. It is costly, so keep it for the end of a set.', skills],
  ['k-read', 'Skills', () => 'Read the play is cheap and shows where their spike will land. Use it when they have a clean set.', skills],
  // Mind and rhythm
  ['m-next', 'Mindset', () => 'Lost that one? Forget it. The next ball is the only one you can play.'],
  ['m-rhythm', 'Mindset', () => 'Find a rhythm: breathe out, watch the ring, press. The same every time.'],
  ['m-early', 'Mindset', () => 'Win the first touch and you win most rallies. Give it all your attention.'],
  ['m-watch', 'Mindset', () => 'Watch who they set when they are under pressure. It is nearly always the same player.'],
  ['m-end', 'Mindset', () => 'After twenty points, stop taking risks on the serve. Make them earn every one.', (m) => official(m) && Math.max(...m.score) > 14],
];
