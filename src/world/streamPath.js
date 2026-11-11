// The stream's centre line, shared by the waterfall (geometry), the grass (no blades in the channel) and the
// island rim rocks (none on the channel). A Catmull-Rom spline through STREAM_POINTS on the ground (y = 0).
import * as THREE from 'three';
import { STREAM_POINTS } from '../config.js';

export const streamCurve = new THREE.CatmullRomCurve3(STREAM_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.5);

// The curve as a polyline of 96 points, for quick distance tests in JavaScript.
const polyline = streamCurve.getSpacedPoints(96).map((p) => [p.x, p.z]);

// Shortest ground distance (metres) from (x, z) to the stream centre line.
export function distanceToStream(x, z) {
  let best = Infinity;
  for (let i = 0; i < polyline.length - 1; i++) {
    const [ax, az] = polyline[i];
    const [bx, bz] = polyline[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}
