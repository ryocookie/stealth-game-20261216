// Laser traps: red beams strung between wall-mounted emitters, blinking on
// fixed cycles the thief can learn. A beam is either lit (crossing trips
// the alarm) or dark (safe to slip through, with the emitters still
// glowing faintly so the trap's span stays readable).
//
// Tripping a beam is loud, not lethal: every guard's meter jumps, the
// nearest guards run to the trip point, and the alarm lights burn for a
// few seconds. A short cooldown after each trip stops one bad crossing
// from chaining into instant capture while the thief scrambles for cover.

import {
  LASER_TRIP_DETECTION, LASER_TRIP_RADIUS, LASER_ALARM_SECONDS,
  LASER_TRIP_COOLDOWN, LASER_GUARDS_SUMMONED, ALARM_LOOK_SECONDS,
  clamp, dist, pointSegmentDistance,
} from './config.js';
import { sendToInvestigate } from './guards.js';

// Beam state at a moment in the wing's clock. `lit` is the dangerous part
// of the cycle; `untilChange` feeds the emitter warning blink in the
// renderer (emitters flutter just before a dark beam relights).
export function laserStateAt(laser, clock) {
  // A beam with a missing or non-positive cycle has no meaningful blink
  // pattern; treat it as permanently dark rather than dividing by zero.
  if (!Number.isFinite(laser.period) || laser.period <= 0) {
    return { lit: false, untilChange: Infinity };
  }
  const period = laser.period;
  const onSeconds = clamp(Number.isFinite(laser.onSeconds) ? laser.onSeconds : 0, 0, period);
  const phase = Number.isFinite(laser.phase) ? laser.phase : 0;
  const raw = Number.isFinite(clock) ? clock + phase : phase;
  const t = ((raw % period) + period) % period;
  const lit = t < onSeconds;
  return { lit, untilChange: lit ? onSeconds - t : period - t };
}

export function makeLaserSystem(level) {
  return {
    beams: level.lasers,
    clock: 0,
    alarmLeft: 0, // seconds of alarm lights remaining
    cooldownLeft: 0,
    trips: 0, // trips this wing (the clean-hands bonus cares)
    forceLit: false, // screenshot scenes pin every beam on
    lastTrip: null, // {x, y} of the most recent trip, for effects
  };
}

// Advance the clock, refresh each beam's lit flag, and test the thief
// against every lit beam. Returns a trip event {x, y, beam} or null; the
// caller owns sound, banners and the caught check.
export function updateLasers(sys, dt, player, guards, level) {
  sys.clock += dt;
  sys.alarmLeft = Math.max(0, sys.alarmLeft - dt);
  sys.cooldownLeft = Math.max(0, sys.cooldownLeft - dt);
  let trip = null;
  for (const beam of sys.beams) {
    const state = laserStateAt(beam, sys.clock);
    beam.lit = sys.forceLit || state.lit;
    beam.untilChange = state.untilChange;
    if (trip || !beam.lit || sys.cooldownLeft > 0) continue;
    const d = pointSegmentDistance(player.x, player.y, beam.a.x, beam.a.y, beam.b.x, beam.b.y);
    if (d < LASER_TRIP_RADIUS) {
      trip = { x: player.x, y: player.y, beam };
    }
  }
  if (trip) {
    sys.trips += 1;
    sys.alarmLeft = LASER_ALARM_SECONDS;
    sys.cooldownLeft = LASER_TRIP_COOLDOWN;
    sys.lastTrip = { x: trip.x, y: trip.y };
    for (const g of guards) {
      g.alert = clamp(g.alert + LASER_TRIP_DETECTION, 0, 1);
    }
    const byDistance = [...guards].sort(
      (p, q) => dist(p.x, p.y, trip.x, trip.y) - dist(q.x, q.y, trip.x, trip.y),
    );
    for (const g of byDistance.slice(0, LASER_GUARDS_SUMMONED)) {
      sendToInvestigate(g, level, trip.x, trip.y, 'alarm', ALARM_LOOK_SECONDS);
    }
  }
  return trip;
}

export function alarmActive(sys) {
  return sys.alarmLeft > 0;
}
