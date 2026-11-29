/**
 * Camera-facing section cutaway for the flow simulation.
 *
 * The plane removes the near half of the model (relative to the camera) so
 * the routed droplets remain visible while orbiting. Particles, water
 * volumes, and the oil film are deliberately not clipped.
 */

import * as THREE from './vendor/three.module.js';

export function createFlowCutaway({ camera, controls, focusPoint = new THREE.Vector3(0, -0.35, 0) }) {
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  const cameraDirection = new THREE.Vector3();
  let enabled = false;

  function setEnabled(value) {
    enabled = Boolean(value);
  }

  function update() {
    if (!enabled) return;

    const target = controls ? controls.target : focusPoint;
    cameraDirection.subVectors(camera.position, target).normalize();
    // The normal points away from the camera, so the near half is removed.
    plane.normal.copy(cameraDirection).negate();
    plane.constant = -plane.normal.dot(focusPoint);
  }

  function getPlanes() {
    return enabled ? [plane] : [];
  }

  return {
    plane,
    setEnabled,
    update,
    getPlanes,
    isEnabled: () => enabled
  };
}

/** Apply clipping to every mesh material under a scene object. */
export function applyClippingToObject(root, planes, exclude = new Set()) {
  root.traverse((object) => {
    if (!object.isMesh || !object.material) return;
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of materials) {
      if (!material || exclude.has(material)) continue;
      material.clippingPlanes = planes;
      material.needsUpdate = true;
    }
  });
}
