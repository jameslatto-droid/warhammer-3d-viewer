import { describe, expect, it } from "vitest";
import { BoxGeometry, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { fitDistance, groundModel, rotationToGround } from "./viewerGeometry";

describe("viewer orientation", () => {
  it("puts a selected face downward and rests a rotated model on the floor", () => {
    const mesh = new Mesh(new BoxGeometry(2, 3, 5), new MeshBasicMaterial());
    mesh.rotation.set(-Math.PI / 2, 0.4, 0.2);
    const face = new Vector3(0, 0, 1);
    const worldNormal = face.clone().applyQuaternion(mesh.quaternion);
    mesh.quaternion.copy(rotationToGround(worldNormal, mesh.quaternion));
    const aligned = face.applyQuaternion(mesh.quaternion);
    expect(aligned.distanceTo(new Vector3(0, -1, 0))).toBeLessThan(1e-6);
    const bounds = groundModel(mesh);
    expect(bounds.min.y).toBeCloseTo(0);
    const center = bounds.getCenter(new Vector3());
    expect(center.x).toBeCloseTo(0);
    expect(center.z).toBeCloseTo(0);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });

  it("rejects unusable face normals instead of changing orientation", () => {
    expect(() => rotationToGround(new Vector3(), new Quaternion())).toThrow("invalid normal");
    expect(() => rotationToGround(new Vector3(NaN, 0, 0), new Quaternion())).toThrow("invalid normal");
  });

  it("fits the full bounding sphere in both narrow and wide viewports", () => {
    for (const aspect of [0.35, 1, 2.5]) {
      const distance = fitDistance(2, aspect);
      const halfVertical = Math.PI / 8;
      const halfHorizontal = Math.atan(Math.tan(halfVertical) * aspect);
      expect(distance * Math.sin(halfVertical)).toBeGreaterThan(2);
      expect(distance * Math.sin(halfHorizontal)).toBeGreaterThan(2);
    }
  });
});
