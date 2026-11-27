// Tuning constants in one place: world size, unit conversions and the aircraft's performance numbers.

export const WORLD = {
  size: 12800, // metres across the square sector
  cells: 256, // heightfield cells per side
  seaLevel: 0,
};
WORLD.cell = WORLD.size / WORLD.cells;
WORLD.half = WORLD.size / 2;

export const UNITS = {
  KT: 1.94384, // metres per second to knots
  FT: 3.28084, // metres to feet
  FPM: 196.85, // metres per second to feet per minute
};

export const GRAVITY = 9.81;

// Performance of the Pipit, the game's single-engine mail plane (speeds in m/s).
export const PIPIT = {
  stallClean: 24,
  stallFullFlap: 19.5,
  rotate: 28,
  neverExceed: 82,
  maxThrustAccel: 5.2,
  thrustFade: 0.55, // thrust lost at top speed
  topSpeed: 66,
  parasiteDrag: 0.00062,
  inducedDrag: 380,
  flapDrag: 0.42,
  pullG: 2.1,
  pushG: 1.5,
  maxBank: 1.02, // radians held with full roll input
  rollRate: 2.3,
  gearHeight: 1.62, // wheels below the centre of mass
  tankLitres: 90,
  idleBurn: 0.03, // litres per second
  fullBurn: 0.19,
  hardLanding: 2.6, // m/s of sink that starts to bend the gear
  gearCollapse: 4.6, // m/s of sink that ends the flight
  rollingFriction: 0.45,
  brakeDecel: 5.2,
};

export const CAMERA = {
  chaseDistance: 13.5,
  chaseHeight: 4.6,
  fovChase: 58,
  fovCockpit: 68,
  near: 1.2,
  far: 46000,
};
