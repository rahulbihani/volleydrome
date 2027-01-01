// Special skills: three for each moment of play, paid for from a team's energy.
export const FULL = 100, START = 40;
export const SKILLS = {
  serve: [
    { id: 'jump', name: 'Jump serve', cost: 30, color: '#ff7a3d', note: 'Hit from the air, faster and flatter' },
    { id: 'float', name: 'Float serve', cost: 20, color: '#8fe3ff', note: 'Wobbles on the way, so it is hard to pass' },
    { id: 'drop', name: 'Drop serve', cost: 20, color: '#c9a2ff', note: 'Loops over and falls just behind the net' },
  ],
  pass: [
    { id: 'dive', name: 'Super dive', cost: 20, color: '#ff7a3d', note: 'Reaches a ball far out of range' },
    { id: 'arms', name: 'Iron arms', cost: 25, color: '#ffd21f', note: 'A perfect pass, however hard the ball comes' },
    { id: 'feet', name: 'Quick feet', cost: 15, color: '#7dff6a', note: 'Your whole team runs faster for three seconds' },
  ],
  set: [
    { id: 'golden', name: 'Golden set', cost: 20, color: '#ffd21f', note: 'A perfect set that helps the hitter time the spike' },
    { id: 'decoy', name: 'Decoy', cost: 30, color: '#c9a2ff', note: 'The other side jumps for the wrong hitter: no block' },
    { id: 'slow', name: 'Slow motion', cost: 25, color: '#8fe3ff', note: 'Time slows until the spike, so it is easier to time' },
  ],
  attack: [
    { id: 'thunder', name: 'Thunder spike', cost: 40, color: '#ff7a3d', note: 'Hit from higher and harder. Goes straight through a block' },
    { id: 'curve', name: 'Curve shot', cost: 30, color: '#7dff6a', note: 'Bends in the air, around the block' },
    { id: 'roll', name: 'Roll shot', cost: 30, color: '#c9a2ff', note: 'Floats over the block and drops into a gap' },
  ],
  block: [
    { id: 'wall', name: 'Iron wall', cost: 30, color: '#ffd21f', note: 'A wider, higher block that sends the ball back down' },
    { id: 'triple', name: 'Triple block', cost: 35, color: '#ff7a3d', note: 'All three front players jump together' },
    { id: 'read', name: 'Read the play', cost: 15, color: '#8fe3ff', note: 'Shows where their spike is going to land' },
  ],
};
export const MOMENTS = { serve: 'Serving', pass: 'Passing', set: 'Setting', attack: 'Spiking', block: 'Blocking' };
export const skill = (id) => Object.values(SKILLS).flat().find((s) => s.id === id);
