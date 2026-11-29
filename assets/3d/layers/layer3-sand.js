/**
 * Layer 3: Upper Sub-Base Bed — Washed River Sand Layer
 * Lead Disciplines: Chemical & Environmental Engineering
 * Specs: Depth Filtration | Target Influent: 186–561 mg/L TSS & 187–483 NTU Turbidity
 */

import * as THREE from '../vendor/three.module.js';
import { createSandTexture } from '../textures.js';

export function createLayer3(dimensions = { width: 5.0, depth: 3.0, height: 0.6 }) {
  const { width: W, depth: D, height: H } = dimensions;
  const group = new THREE.Group();
  group.name = 'Layer3_RiverSand';

  const sandTex = createSandTexture();

  const geom = new THREE.BoxGeometry(W, H, D, 6, 2, 6);
  const material = new THREE.MeshStandardMaterial({
    map: sandTex,
    bumpMap: sandTex,
    bumpScale: 0.035,
    roughness: 0.82,
    metalness: 0.03,
    color: '#D4A373',
    transparent: true,
    opacity: 1.0
  });

  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Exact 3D Pin Placement from Addendum
  const localPins = [
    { id: 1, feature: 'sand', name: 'Graded Washed Silica Sand Matrix', position: new THREE.Vector3(-1.0, H / 2, 0.5) },
    { id: 2, feature: 'barrier', name: 'Anti-Blinding Pre-Filter Barrier', position: new THREE.Vector3(0.8, -H / 2, D / 2) },
    { id: 3, feature: 'distribution', name: 'Uniform Hydraulic Distribution', position: new THREE.Vector3(1.8, 0, 0.0) }
  ];

  function setHighlight(active) {
    material.emissive = new THREE.Color(active ? '#D4A373' : '#000000');
    material.emissiveIntensity = active ? 0.3 : 0;
  }

  function setFeatureHighlight(featureId, active) {
    if (!['sand', 'barrier', 'distribution'].includes(featureId)) return;
    setHighlight(active);
  }

  function setOpacity(value) {
    material.opacity = value;
  }

  function setFlowClipping(planes) {
    material.clippingPlanes = planes;
    material.needsUpdate = true;
  }

  return {
    group,
    mesh,
    localPins,
    occluders: [mesh],
    setHighlight,
    setFeatureHighlight,
    setOpacity,
    setFlowClipping,
    layerHeight: H
  };
}

