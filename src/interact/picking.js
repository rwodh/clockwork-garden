// Mouse picking with a Raycaster: screen pixel -> normalised device coordinates -> ray from the camera -> first hit.
// Hover enlarges the object by 2.5 %; a click (under 5 px of movement) repairs a machine or triggers a critter.
import * as THREE from 'three';

export function createPicking(camera, canvas, interactables, { getMode, getBusy, onHover, onRepair, onReact }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const down = new THREE.Vector2();
  let pressed = false;
  let hovered = null;

  function setHover(item) {
    if (hovered === item) return;
    if (hovered) {
      hovered.root.scale.copy(hovered.previousScale);
      onHover(null, null);
    }
    hovered = item;
    if (hovered) {
      hovered.previousScale = hovered.root.scale.clone();
      // 1.025 = hover scale (safe 1.0-1.1).
      hovered.root.scale.multiplyScalar(1.025);
      onHover(hovered.label, hovered.root);
    }
  }

  function pick(event) {
    // Pixel position -> NDC (-1..1) for Raycaster.setFromCamera.
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(interactables.map((item) => item.root), true)[0];
    if (!hit) return null;
    return interactables.find((item) => item.root === hit.object || item.root.getObjectById(hit.object.id)) ?? null;
  }

  function move(event) {
    const mode = getMode();
    if (mode === 'story') { setHover(null); canvas.style.cursor = ''; return; }
    const item = pick(event);
    setHover(item);
    canvas.style.cursor = item && mode === 'interact' && !getBusy() ? 'pointer' : '';
  }

  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', (event) => {
    pressed = true;
    down.set(event.clientX, event.clientY);
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!pressed) return;
    pressed = false;
    // 5 px = drag threshold, so orbit drags do not count as clicks.
    const distance = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    if (distance >= 5 || getMode() !== 'interact' || getBusy()) return;
    const item = pick(event);
    if (item?.type === 'reaction') onReact(item.id);
    else if (item) onRepair(item.id);
  });
  canvas.addEventListener('pointerleave', () => { pressed = false; setHover(null); canvas.style.cursor = ''; });
  return { clear: () => setHover(null) };
}
