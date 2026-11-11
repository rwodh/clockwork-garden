// Camera director for Story mode: plays shots along Catmull-Rom splines with easing, look-at targets, FOV zoom and
// blends between shots, plus a damped tracking shot that follows Tiko.
import * as THREE from 'three';

// Easing curves: map linear time 0..1 to smooth motion.
const ease = (value, kind) => kind === 'easeInOutCubic'
  ? value < 0.5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2
  : kind === 'easeOutCubic' ? 1 - (1 - value) ** 3
  : kind === 'easeInOutSine' ? 0.5 - 0.5 * Math.cos(Math.PI * value) : value;

export function createDirector(camera, getTiko) {
  let shot = null;
  let target = new THREE.Vector3(0, 1.5, 0);
  let token = 0;
  // Scratch vectors for follow shots (reused every frame, no per-frame allocation).
  const followDir = new THREE.Vector3(0, 0, -1);
  const followWanted = new THREE.Vector3();
  const followLook = new THREE.Vector3();
  const followToward = new THREE.Vector3();
  const followScratch = new THREE.Vector3();

  // Tracking shot: camera sits `back` metres behind Tiko (relative to the direction he is heading,
  // i.e. toward spec.follow.toward), `side` metres to his right and `height` metres up, looking just
  // ahead of him so the route stays in frame. Position and aim are critically damped, so the shot starts
  // from wherever the previous shot left the camera. Ends when spec.until() is true (after spec.min s)
  // or after spec.dur seconds.
  function updateFollow(current, dt) {
    const tiko = getTiko();
    const f = current.spec.follow;
    if (!tiko) return;
    const at = tiko.root.position;
    followToward.set(f.toward[0], 0, f.toward[2]);
    followScratch.set(followToward.x - at.x, 0, followToward.z - at.z);
    const remaining = followScratch.length();
    if (!current.followStarted) {
      current.followStarted = true;
      if (remaining > 0.5) followDir.copy(followScratch).normalize();
    } else if (remaining > 1.5) {
      // 2.5 = how fast the follow direction turns with Tiko (safe 1-5).
      followDir.lerp(followScratch.normalize(), 1 - Math.exp(-dt * 2.5)).normalize();
    }
    followWanted.copy(at).addScaledVector(followDir, -f.back);
    followWanted.x -= followDir.z * f.side; // (-dz, dx) is the heading's right-hand side
    followWanted.z += followDir.x * f.side;
    followWanted.y = at.y + f.height;
    followLook.copy(at).addScaledVector(followDir, Math.min(f.ahead, remaining * 0.6));
    followLook.y = at.y + 0.9;
    // 2.6 = follow stiffness: how fast the camera catches up (safe 1-6; lower = floatier).
    const k = 1 - Math.exp(-dt * (f.stiffness ?? 2.6));
    camera.position.lerp(followWanted, k);
    target.lerp(followLook, k);
    camera.lookAt(target);
  }

  function resolveLook(look) {
    if (look === 'tiko') return getTiko()?.root.position.clone().add(new THREE.Vector3(0, 0.9, 0)) ?? target.clone();
    if (Array.isArray(look)) return new THREE.Vector3(...look);
    return target.clone();
  }

  // Start a shot; returns a promise that resolves true when it finishes, false if cancelled.
  function playShot(spec) {
    token++;
    const thisToken = token;
    const from = camera.position.clone();
    const fromTarget = target.clone();
    if (spec.follow) {
      let resolve;
      const promise = new Promise((done) => { resolve = done; });
      shot = { spec, from, fromTarget, fovFrom: camera.fov, elapsed: 0, resolve, token: thisToken, followStarted: false };
      return promise;
    }
    const points = Array.isArray(spec.pos[0])
      ? spec.pos.map((point) => new THREE.Vector3(...point))
      : [new THREE.Vector3(...spec.pos)];
    // 3+ points: a smooth Catmull-Rom spline through all of them.
    const curve = points.length >= 3 ? new THREE.CatmullRomCurve3(points) : null;
    const to = points.at(-1);
    const fovFrom = camera.fov;
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    shot = { spec, from, fromTarget, points, curve, to, fovFrom, elapsed: 0, resolve, token: thisToken };
    return promise;
  }

  // Per frame: advance the shot, place the camera, aim it and update the FOV.
  function update(dt, active) {
    if (!shot || !active) return;
    const current = shot;
    current.elapsed = Math.min(current.elapsed + dt, current.spec.dur);
    const p = Math.min(1, current.elapsed / current.spec.dur);
    if (current.spec.follow) {
      updateFollow(current, dt);
      if (current.spec.fov) {
        // 1.2 s = FOV ease time at the start of a follow shot.
        camera.fov = THREE.MathUtils.lerp(current.fovFrom, current.spec.fov[1], ease(Math.min(1, current.elapsed / 1.2), 'easeInOutCubic'));
        camera.updateProjectionMatrix();
      }
      const done = p >= 1 || (current.elapsed >= (current.spec.min ?? 0) && current.spec.until?.());
      if (done) {
        shot = null;
        current.resolve(current.token === token);
      }
      return;
    }
    const eased = ease(p, current.spec.ease);
    let position;
    if (current.curve) position = current.curve.getPoint(eased);
    else if (current.points.length === 2) position = current.points[0].clone().lerp(current.to, eased);
    else position = current.from.clone().lerp(current.to, eased);
    target.copy(resolveLook(current.spec.look));
    // Blend from where the last shot left the camera, so cuts become smooth moves.
    if (current.spec.blend > 0 && current.elapsed < current.spec.blend) {
      const blend = ease(current.elapsed / current.spec.blend, 'easeInOutCubic');
      position.lerpVectors(current.from, position, blend);
      const nextTarget = target.clone();
      target.lerpVectors(current.fromTarget, nextTarget, blend);
    }
    camera.position.copy(position);
    camera.lookAt(target);
    if (current.spec.fov) {
      camera.fov = THREE.MathUtils.lerp(current.fovFrom, current.spec.fov[1], eased);
      camera.updateProjectionMatrix();
    }
    if (p >= 1) {
      shot = null;
      current.resolve(current.token === token);
    }
  }

  // Cancel the current shot (Reset, Restart or mode change).
  function cancel() {
    token++;
    if (shot) shot.resolve(false);
    shot = null;
  }

  return {
    playShot,
    update,
    cancel,
    get target() { return target; },
    get active() { return Boolean(shot); },
  };
}
