import RAPIER from '@dimforge/rapier3d-compat';
import { perimeter, shoreDistance } from './layout';

let ready;
export async function createCollision(obstacles) {
  const clear = (x, z) =>
    Math.hypot(x / perimeter.x, z / perimeter.z) < 1 &&
    shoreDistance(x, z) > 0.95 &&
    obstacles.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > (p.r + 0.36) ** 2);
  try {
    ready = ready || RAPIER.init();
    await ready;
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    for (const { x, z, r } of obstacles)
      world.createCollider(RAPIER.ColliderDesc.cylinder(2, r).setTranslation(x, 0, z));
    const player = world.createCollider(RAPIER.ColliderDesc.ball(0.36));
    const controller = world.createCharacterController(0.02);
    world.step();
    return {
      clear,
      move(s, x, z) {
        player.setTranslation({ x: s.x, y: 0, z: s.z });
        controller.computeColliderMovement(player, { x, y: 0, z });
        return controller.computedMovement();
      },
      dispose: () => world.free(),
    };
  } catch (error) {
    // Browsers that disallow WASM still get a solid shoreline and tree trunks.
    return {
      clear,
      move(s, x, z) {
        return { x: clear(s.x + x, s.z) ? x : 0, z: clear(s.x, s.z + z) ? z : 0 };
      },
      dispose() {},
    };
  }
}
