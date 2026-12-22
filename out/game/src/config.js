// Turbo Kart GP: every tuning number and colour in one place. The race is a top-down
// 2D kart race on a closed loop: 8 karts, 3 laps, item boxes, drift boost, 1280x720 view.
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race, karts on the grid, and the track's half width in world units. */
export const RACE = { laps: 3, karts: 8, gridRows: 4 };
export const TRACK = { halfWidth: 82, samplePerSegment: 42, checkpointEvery: 46 };

export const KART = {
  radius: 17,
  accel: 380,
  brake: 620,
  reverseMax: 150,
  /** Base top speed; each kart scales it by its own skill. */
  topSpeed: 330,
  steerRate: 2.9,
  /** Off the asphalt the kart is dragged down to this share of its top speed. */
  offTrackFactor: 0.42,
  /** Holding drift while steering turns harder and charges a mini-turbo. */
  driftSteer: 1.55,
  driftChargeRate: 1.15,
  driftMinCharge: 0.45,
  boostSpeed: 180,
  boostSeconds: 1.15,
  spinSeconds: 1.25,
  /** A shell that hits a kart spins it once, exactly once. */
  shellSpeed: 560,
  shellLife: 4,
};

/** Item-box pads sit on the track at these fractions of its length. */
export const ITEM_BOXES = [0.08, 0.24, 0.38, 0.55, 0.68, 0.86];
export const ITEM_RESPAWN = 6;
/** Boost pads sit on the inside line of corners, at these fractions of the track. */
export const BOOST_PADS = [0.18, 0.47, 0.74, 0.93];

/** The three items: boost, shell, oil. Weights for the random roll. */
export const ITEMS = { BOOST: 'boost', SHELL: 'shell', OIL: 'oil' };
export const ITEM_WEIGHTS = [[ITEMS.BOOST, 0.4], [ITEMS.SHELL, 0.35], [ITEMS.OIL, 0.25]];

/** Grid colours and names: the player is Nova (red); the seven rivals are distinct. */
export const DRIVERS = [
  { name: 'Nova', color: '#e5484d', player: true },
  { name: 'Pip', color: '#f2a93b' },
  { name: 'Moss', color: '#46a758' },
  { name: 'Skye', color: '#3e9bff' },
  { name: 'Violet', color: '#8e6cc8' },
  { name: 'Ember', color: '#f76b15' },
  { name: 'Pearl', color: '#e8e8e8' },
  { name: 'Onyx', color: '#3a3f4a' },
];

/** The loop's control points, in world units; Catmull-Rom turns them into the centreline. */
export const CONTROL_POINTS = [
  [700, 2350], [1600, 2420], [2600, 2380], [3400, 2150], [3900, 1700],
  [3950, 1000], [3600, 450], [2900, 280], [2000, 300], [1300, 380],
  [700, 550], [380, 1000], [350, 1700], [480, 2150],
];

export const PALETTE = {
  grass: '#3d7a3a',
  grassDark: '#356b33',
  asphalt: '#3c3f46',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d64040',
  kerbWhite: '#f2f2f2',
  startWhite: '#f5f5f5',
  startBlack: '#1c1c1c',
  line: '#ffd23e',
  tire: '#22242a',
  tree: '#2c5e2a',
  treeLight: '#3a7a35',
  sand: '#c9a86a',
  boostPad: '#19c2ff',
  itemBox: '#ffd23e',
  itemBoxEdge: '#7a5b00',
  hud: '#10131a',
  hudPanel: 'rgba(16, 19, 26, 0.78)',
  text: '#f4f6f8',
  muted: '#aab2bd',
  gold: '#ffd23e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'turbo-kart-gp.best';
