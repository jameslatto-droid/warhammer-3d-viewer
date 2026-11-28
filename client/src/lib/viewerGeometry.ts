import { Box3, Object3D, Quaternion, Vector3 } from "three";

export function rotationToGround(normal: Vector3, current: Quaternion): Quaternion {
  if (!Number.isFinite(normal.lengthSq()) || normal.lengthSq() < 1e-12) {
    throw new Error("Cannot use a face with an invalid normal as the base.");
  }
  return new Quaternion().setFromUnitVectors(normal.clone().normalize(), new Vector3(0, -1, 0)).multiply(current);
}

export function groundModel(model: Object3D): Box3 {
  model.position.set(0, 0, 0);
  model.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(model);
  const center = bounds.getCenter(new Vector3());
  model.position.set(-center.x, -bounds.min.y, -center.z);
  model.updateMatrixWorld(true);
  return new Box3().setFromObject(model);
}

export function fitDistance(radius: number, aspect: number, fov = 45): number {
  const vertical = fov * Math.PI / 360;
  const horizontal = Math.atan(Math.tan(vertical) * aspect);
  return radius * 1.12 / Math.sin(Math.min(vertical, horizontal));
}
