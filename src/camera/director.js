import * as THREE from 'three';

const ease = (value, kind) => kind === 'easeInOutCubic'
  ? value < 0.5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2
  : kind === 'easeOutCubic' ? 1 - (1 - value) ** 3 : value;

export function createDirector(camera, getTiko) {
  let shot = null;
  let target = new THREE.Vector3(0, 1.5, 0);
  let token = 0;

  function resolveLook(look) {
    if (look === 'tiko') return getTiko()?.root.position.clone().add(new THREE.Vector3(0, 0.9, 0)) ?? target.clone();
    if (Array.isArray(look)) return new THREE.Vector3(...look);
    return target.clone();
  }

  function playShot(spec) {
    token++;
    const thisToken = token;
    const from = camera.position.clone();
    const fromTarget = target.clone();
    const points = Array.isArray(spec.pos[0])
      ? spec.pos.map((point) => new THREE.Vector3(...point))
      : [new THREE.Vector3(...spec.pos)];
    const curve = points.length >= 3 ? new THREE.CatmullRomCurve3(points) : null;
    const to = points.at(-1);
    const fovFrom = camera.fov;
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    shot = { spec, from, fromTarget, points, curve, to, fovFrom, elapsed: 0, resolve, token: thisToken };
    return promise;
  }

  function update(dt, active) {
    if (!shot || !active) return;
    const current = shot;
    current.elapsed = Math.min(current.elapsed + dt, current.spec.dur);
    const p = Math.min(1, current.elapsed / current.spec.dur);
    const eased = ease(p, current.spec.ease);
    let position;
    if (current.curve) position = current.curve.getPoint(eased);
    else if (current.points.length === 2) position = current.points[0].clone().lerp(current.to, eased);
    else position = current.from.clone().lerp(current.to, eased);
    target.copy(resolveLook(current.spec.look));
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
