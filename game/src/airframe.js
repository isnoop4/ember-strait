// Fuel and damage: what the engine burns, what a hard landing or an overspeed costs the airframe, and
// how much power and drag a damaged aircraft is left with.

import { PIPIT } from './config.js';
import { clamp } from './math3d.js';

export function createAirframe(fuelLitres = PIPIT.tankLitres, damage = 0) {
  return { fuel: fuelLitres, damage, engineOut: false, lastDamageCause: null };
}

// Litres per second at a throttle setting; a rough engine drinks a little more.
export function fuelFlow(airframe, throttle) {
  if (airframe.engineOut) return 0;
  return (PIPIT.idleBurn + (PIPIT.fullBurn - PIPIT.idleBurn) * throttle * throttle) * (1 + airframe.damage * 0.25);
}

export function burnFuel(airframe, throttle, dt) {
  airframe.fuel = Math.max(0, airframe.fuel - fuelFlow(airframe, throttle) * dt);
  if (airframe.fuel <= 0) airframe.engineOut = true;
}

// Minutes of flying left at the current throttle.
export function enduranceMinutes(airframe, throttle) {
  const flow = fuelFlow(airframe, Math.max(throttle, 0.15));
  return flow > 0 ? airframe.fuel / flow / 60 : 0;
}

export function enginePower(airframe) {
  return airframe.engineOut ? 0 : 1 - 0.55 * airframe.damage;
}

export const damageDrag = (airframe) => 1 + airframe.damage * 0.6;

export function addDamage(airframe, amount, cause) {
  if (amount <= 0) return;
  airframe.damage = clamp(airframe.damage + amount, 0, 1);
  airframe.lastDamageCause = cause;
}

export const airframeHealth = (airframe) => 1 - airframe.damage;
export const isWrecked = (airframe) => airframe.damage >= 1;
