/**
 * AquaPave 3D Explorer — Prototype Layout Source of Truth
 *
 * All scene geometry is derived from this module. Layer modules, the
 * scrollytelling controller, the particle route, and the leader-line
 * anchors must never hardcode positions that are defined here.
 *
 * Coordinate system: X = width, Y = up, Z = depth.
 * Scene scale: 1 unit = 100 mm (the 500 x 300 mm bed is 5.0 x 3.0 units).
 */

export const SCALE = 0.01;

export const FOOTPRINT = Object.freeze({ width: 5.0, depth: 3.0 });

export const STACK_TOP = 2.0;

/**
 * Engineering layer heights, expressed in scene units (100 mm each).
 * These match the narrative specifications:
 *   80 mm slab, 50 mm choker, 60 mm sand, 80 mm carbon, 80 mm pumice,
 *   55 mm underdrain bed.
 */
export const LAYER_HEIGHTS = Object.freeze([0.8, 0.5, 0.6, 0.8, 0.8, 0.55, 1.1]);

export const LAYER_NAMES = Object.freeze([
  'Pervious Concrete Slab',
  'Choker Course & Geotextile',
  'Silica Sand Filter Bed',
  'Activated Carbon Adsorption',
  'Volcanic Pumice Mineral Bed',
  'Perforated Underdrain',
  'Gravity Oil Separator'
]);

export const STACK_BOTTOM =
  STACK_TOP - LAYER_HEIGHTS.slice(0, 6).reduce((sum, heights) => sum + heights, 0);

/** Casing encloses layers 1-6 only. Layer 7 sits externally below it. */
export const CASING_TOP = 2.1;
export const CASING_BASE = STACK_BOTTOM - 0.10;
export const CASING_HEIGHT = CASING_TOP - CASING_BASE;

export const CASING = Object.freeze({
  width: 5.25,
  depth: 3.25,
  top: CASING_TOP,
  base: CASING_BASE,
  height: CASING_HEIGHT,
  centerY: (CASING_TOP + CASING_BASE) / 2
});

/** Layer 7 is an external unit bolted below the casing base. */
export const SEPARATOR_TOP = CASING_BASE;
export const SEPARATOR_HEIGHT = LAYER_HEIGHTS[6];
export const SEPARATOR_CENTER_Y = SEPARATOR_TOP - SEPARATOR_HEIGHT / 2;
export const SEPARATOR_BOTTOM = SEPARATOR_TOP - SEPARATOR_HEIGHT;

/** Assembled centres: layers 1-6 stack down; layer 7 hangs below the casing. */
export const ASSEMBLED_Y = (() => {
  const positions = [];
  let top = STACK_TOP;
  for (let index = 0; index < 6; index += 1) {
    const height = LAYER_HEIGHTS[index];
    positions.push(top - height / 2);
    top -= height;
  }
  positions.push(SEPARATOR_CENTER_Y);
  return Object.freeze(positions);
})();

export const EXPLODED = Object.freeze({ topCentre: 3.3, gap: 1.15 });

export const EXPLODED_Y = Object.freeze(
  LAYER_HEIGHTS.map((_, index) => EXPLODED.topCentre - index * EXPLODED.gap)
);

/**
 * Underdrain plumbing.
 * The collector runs along X, with the 90-degree elbow on the left.
 */
export const UNDERDRAIN = Object.freeze({
  pipeRadius: 0.18,
  pipeY: ASSEMBLED_Y[5] - 0.045,
  pipeStartX: -2.05,
  pipeEndX: 2.55,
  elbowCenterX: -2.05,
  elbowCenterY: ASSEMBLED_Y[5] - 0.045,
  elbowRadius: 0.24,
  downspoutEndY: SEPARATOR_TOP - 0.18,
  pipeCenterX: 0.25,
  samplingPortX: 2.72,
  samplingPortTopY: -1.3,
  pipeSlots: Object.freeze({ firstX: -1.75, lastX: 2.35, count: 17 })
});

/**
 * External baffled separator and reuse tank.
 * Chamber A: x in [-2.34, -0.06]; Chamber B: x in [0.06, 2.34].
 * The weir plate sits at x = 0 and the crest is the shared water line.
 */
export const SEPARATOR = Object.freeze({
  width: 4.8,
  depth: 2.4,
  wallThickness: 0.06,
  top: SEPARATOR_TOP,
  bottom: SEPARATOR_BOTTOM,
  centerY: SEPARATOR_CENTER_Y,
  innerWidth: 4.8 - 0.12,
  chamberA: Object.freeze({ minX: -2.34, maxX: -0.06, inletX: -2.05 }),
  chamberB: Object.freeze({ minX: 0.06, maxX: 2.34, outletX: 2.4 }),
  weir: Object.freeze({ x: 0, crestY: SEPARATOR_TOP - 0.62 }),
  waterLevelY: SEPARATOR_TOP - 0.62,
  reuseWaterLevelY: SEPARATOR_TOP - 0.70,
  waterBottomY: SEPARATOR_BOTTOM + 0.07,
  baffles: Object.freeze([
    { x: -1.75, type: 'underflow', topY: -2.45, bottomY: SEPARATOR_BOTTOM + 0.02 },
    { x: -1.15, type: 'overflow', topY: -2.92, bottomY: SEPARATOR_BOTTOM + 0.02 },
    { x: -0.55, type: 'underflow', topY: -2.45, bottomY: SEPARATOR_BOTTOM + 0.02 }
  ]),
  oilFilmY: SEPARATOR_TOP - 0.66,
  telemetry: Object.freeze({
    enclosure: Object.freeze({ x: 1.45, y: SEPARATOR_TOP + 0.14, z: -0.62 }),
    levelProbe: Object.freeze({ x: 1.45, y: SEPARATOR_TOP + 0.02, z: -0.25 }),
    turbidityProbe: Object.freeze({ x: -0.18, y: SEPARATOR_TOP - 0.32, z: 0.20 })
  })
});

/** Layer dimensions passed to layer constructors. */
export function layerDimensions(index) {
  return {
    width: FOOTPRINT.width,
    depth: FOOTPRINT.depth,
    height: LAYER_HEIGHTS[index]
  };
}

export function assembledYFor(index) {
  return ASSEMBLED_Y[index];
}

export function explodedYFor(index) {
  return EXPLODED_Y[index];
}

/** Camera framing presets. The overview includes the external separator. */
export const CAMERA_PRESETS = Object.freeze({
  overview: Object.freeze({
    position: Object.freeze({ x: 8.6, y: 4.6, z: 9.6 }),
    target: Object.freeze({ x: 0, y: -0.55, z: 0 })
  }),
  flow: Object.freeze({
    position: Object.freeze({ x: 8.2, y: 3.9, z: 9.2 }),
    target: Object.freeze({ x: 0, y: -0.9, z: 0 })
  })
});

/**
 * Named route nodes used by the flow simulation. Positions that refer to
 * layers are resolved from the assembled layout in water-route.js.
 */
export const ROUTE_STAGE_NAMES = Object.freeze([
  'surface',
  'slab',
  'choker',
  'sand',
  'charcoal',
  'pumice',
  'gravel',
  'collector',
  'elbow',
  'chamber-a',
  'baffle-1',
  'baffle-2',
  'baffle-3',
  'weir',
  'reuse-tank'
]);
