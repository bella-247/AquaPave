/**
 * Layer 6: Collection Plumbing — Slotted PVC Underdrain & Gravel Bedding
 * Lead Disciplines: Electromechanical Engineering
 *
 * Geometry is derived from prototype-layout.js so the collector, elbow,
 * downspout, and particle route cannot drift apart.
 */

import * as THREE from '../vendor/three.module.js';
import { createGravelTexture } from '../textures.js';
import { ASSEMBLED_Y, UNDERDRAIN } from '../prototype-layout.js';

function createSlotAlphaTexture(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // White = solid PVC, black = slot opening.
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#000000';

  const columns = 8;
  const rows = 16;
  const gapX = size / columns;
  const gapY = size / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col * gapX + gapX * 0.34;
      const y = row * gapY + gapY * 0.22;
      ctx.fillRect(x, y, gapX * 0.32, gapY * 0.56);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  return texture;
}

function setMaterialOpacity(material, value) {
  if (!material) return;
  material.opacity = value;
  material.transparent = value < 0.999;
  material.depthWrite = value > 0.98;
}

export function createLayer6(dimensions = { width: 5.0, depth: 3.0, height: 0.55 }) {
  const { width: W, depth: D, height: H } = dimensions;
  const group = new THREE.Group();
  group.name = 'Layer6_UnderdrainPlumbing';

  const layerCenterY = ASSEMBLED_Y[5];
  const localPipeY = UNDERDRAIN.pipeY - layerCenterY;
  const gravelTex = createGravelTexture();
  const slotAlpha = createSlotAlphaTexture();

  // 1. Gravel bedding base
  const gravelGeom = new THREE.BoxGeometry(W, H, D, 8, 2, 8);
  const gravelMat = new THREE.MeshStandardMaterial({
    map: gravelTex,
    bumpMap: gravelTex,
    bumpScale: 0.045,
    roughness: 0.9,
    metalness: 0.04,
    color: '#59616C',
    transparent: false,
    opacity: 1.0
  });
  const gravelMesh = new THREE.Mesh(gravelGeom, gravelMat);
  gravelMesh.castShadow = true;
  gravelMesh.receiveShadow = true;
  group.add(gravelMesh);

  // Visible coarse aggregate on the exposed top surface.
  const stoneGeom = new THREE.IcosahedronGeometry(0.085, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#7B8490',
    roughness: 0.82,
    metalness: 0.04
  });
  const stoneCount = 64;
  const stones = new THREE.InstancedMesh(stoneGeom, stoneMat, stoneCount);
  const dummy = new THREE.Object3D();
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < stoneCount; i++) {
    dummy.position.set(
      (random() - 0.5) * (W - 0.20),
      H / 2 + 0.02 + random() * 0.035,
      (random() - 0.5) * (D - 0.20)
    );
    dummy.rotation.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
    const scale = 0.7 + random() * 0.8;
    dummy.scale.set(scale, scale * 0.65, scale);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
  }
  stones.instanceMatrix.needsUpdate = true;
  group.add(stones);

  // 2. Slotted PVC collector
  const pipeLength = UNDERDRAIN.pipeEndX - UNDERDRAIN.pipeStartX;
  const pipeCenterX = (UNDERDRAIN.pipeStartX + UNDERDRAIN.pipeEndX) / 2;
  const pipeGeom = new THREE.CylinderGeometry(
    UNDERDRAIN.pipeRadius,
    UNDERDRAIN.pipeRadius,
    pipeLength,
    32,
    1,
    true
  );
  pipeGeom.rotateZ(Math.PI / 2);

  const pipeMat = new THREE.MeshStandardMaterial({
    color: '#F4F7FA',
    roughness: 0.32,
    metalness: 0.05,
    alphaMap: slotAlpha,
    alphaTest: 0.45,
    side: THREE.DoubleSide
  });
  const pipeMesh = new THREE.Mesh(pipeGeom, pipeMat);
  pipeMesh.position.set(pipeCenterX, localPipeY, 0);
  pipeMesh.castShadow = true;
  group.add(pipeMesh);

  // Dark inner sleeve reads as the pipe void through the slots.
  const sleeveGeom = new THREE.CylinderGeometry(
    UNDERDRAIN.pipeRadius * 0.82,
    UNDERDRAIN.pipeRadius * 0.82,
    pipeLength - 0.04,
    24,
    1,
    true
  );
  sleeveGeom.rotateZ(Math.PI / 2);
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: '#09121C',
    roughness: 0.95,
    metalness: 0.0,
    side: THREE.BackSide
  });
  const sleeveMesh = new THREE.Mesh(sleeveGeom, sleeveMat);
  sleeveMesh.position.copy(pipeMesh.position);
  group.add(sleeveMesh);

  // 3. Upstream end cap
  const capGeom = new THREE.CylinderGeometry(
    UNDERDRAIN.pipeRadius * 1.08,
    UNDERDRAIN.pipeRadius * 1.08,
    0.07,
    24
  );
  capGeom.rotateZ(Math.PI / 2);
  const capMat = new THREE.MeshStandardMaterial({
    color: '#E5EAF0',
    roughness: 0.3,
    metalness: 0.08
  });
  const capMesh = new THREE.Mesh(capGeom, capMat);
  capMesh.position.set(UNDERDRAIN.pipeEndX + 0.035, localPipeY, 0);
  group.add(capMesh);

  // 4. 90-degree sweep elbow on the downstream left end
  const elbowGeom = new THREE.TorusGeometry(
    UNDERDRAIN.elbowRadius,
    UNDERDRAIN.pipeRadius,
    16,
    28,
    Math.PI / 2
  );
  elbowGeom.rotateZ(-Math.PI / 2);
  const elbowMesh = new THREE.Mesh(elbowGeom, pipeMat);
  elbowMesh.position.set(
    UNDERDRAIN.elbowCenterX,
    localPipeY,
    0
  );
  group.add(elbowMesh);

  // 5. Vertical downspout into Chamber A
  const downspoutStartY = localPipeY - UNDERDRAIN.elbowRadius;
  const downspoutEndY = UNDERDRAIN.downspoutEndY - layerCenterY;
  const downspoutLength = Math.max(0.08, downspoutStartY - downspoutEndY);
  const downspoutGeom = new THREE.CylinderGeometry(
    UNDERDRAIN.pipeRadius,
    UNDERDRAIN.pipeRadius,
    downspoutLength,
    24,
    1,
    true
  );
  const downspoutMesh = new THREE.Mesh(downspoutGeom, pipeMat);
  downspoutMesh.position.set(
    UNDERDRAIN.elbowCenterX,
    downspoutEndY + downspoutLength / 2,
    0
  );
  group.add(downspoutMesh);

  // Gasketed bulkhead collar where the downspout penetrates the casing base.
  const collarY = -2.15 - layerCenterY;
  const collarGeom = new THREE.TorusGeometry(UNDERDRAIN.pipeRadius + 0.045, 0.03, 10, 24);
  collarGeom.rotateX(Math.PI / 2);
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.8,
    metalness: 0.15
  });
  const collarMesh = new THREE.Mesh(collarGeom, collarMat);
  collarMesh.position.set(UNDERDRAIN.elbowCenterX, collarY, 0);
  group.add(collarMesh);

  // 6. Stage-wise sampling port with isolation valve
  const portX = UNDERDRAIN.samplingPortX;
  const portTopY = UNDERDRAIN.samplingPortTopY - layerCenterY;
  const riserHeight = portTopY - localPipeY;
  const portMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    roughness: 0.38,
    metalness: 0.35
  });
  const riserGeom = new THREE.CylinderGeometry(0.055, 0.055, riserHeight, 16);
  const riserMesh = new THREE.Mesh(riserGeom, portMat);
  riserMesh.position.set(portX, localPipeY + riserHeight / 2, 0);
  group.add(riserMesh);

  const portStubGeom = new THREE.CylinderGeometry(0.055, 0.055, portX - UNDERDRAIN.pipeEndX, 16);
  portStubGeom.rotateZ(Math.PI / 2);
  const portStubMesh = new THREE.Mesh(portStubGeom, portMat);
  portStubMesh.position.set((portX + UNDERDRAIN.pipeEndX) / 2, localPipeY, 0);
  group.add(portStubMesh);

  const valveBodyGeom = new THREE.SphereGeometry(0.085, 14, 12);
  const valveBodyMesh = new THREE.Mesh(valveBodyGeom, portMat);
  valveBodyMesh.position.set(portX, portTopY - 0.06, 0);
  group.add(valveBodyMesh);

  const valveHandleGeom = new THREE.TorusGeometry(0.09, 0.016, 8, 18);
  const valveHandleMesh = new THREE.Mesh(valveHandleGeom, new THREE.MeshStandardMaterial({
    color: '#0EA5A9',
    roughness: 0.42,
    metalness: 0.25
  }));
  valveHandleMesh.position.set(portX, portTopY + 0.015, 0);
  valveHandleMesh.rotation.x = Math.PI / 2;
  group.add(valveHandleMesh);

  const localPins = [
    {
      id: 1,
      feature: 'collector',
      name: 'Perforated / Slotted PVC Collector Pipe',
      position: new THREE.Vector3(pipeCenterX - 0.4, localPipeY + UNDERDRAIN.pipeRadius * 0.9, 0.06)
    },
    {
      id: 2,
      feature: 'gravel',
      name: '10–20 mm Coarse Gravel Envelope',
      position: new THREE.Vector3(-1.6, H / 2 - 0.02, 0.9)
    },
    {
      id: 3,
      feature: 'sampling-port',
      name: 'Stage-Wise Sampling Port & Valve',
      position: new THREE.Vector3(portX, portTopY + 0.06, 0)
    }
  ];

  const materials = [gravelMat, pipeMat, capMat, portMat, stoneMat];

  function setHighlight(active) {
    pipeMat.emissive = new THREE.Color(active ? '#28A7AC' : '#000000');
    pipeMat.emissiveIntensity = active ? 0.42 : 0;
    gravelMat.emissive = new THREE.Color(active ? '#0D7377' : '#000000');
    gravelMat.emissiveIntensity = active ? 0.18 : 0;
  }

  function setFeatureHighlight(featureId, active) {
    const target = {
      collector: pipeMat,
      gravel: gravelMat,
      'sampling-port': portMat
    }[featureId];
    if (!target) return;
    target.emissive = new THREE.Color(active ? '#2DD4BF' : '#000000');
    target.emissiveIntensity = active ? 0.55 : 0;
  }

  function setOpacity(value) {
    materials.forEach((material) => setMaterialOpacity(material, value));
  }

  function setFlowClipping(planes) {
    materials.forEach((material) => {
      material.clippingPlanes = planes;
      material.needsUpdate = true;
    });
    sleeveMat.clippingPlanes = planes;
    sleeveMat.needsUpdate = true;
  }

  return {
    group,
    mesh: gravelMesh,
    pipeMesh,
    localPins,
    occluders: [gravelMesh, pipeMesh, riserMesh, valveBodyMesh],
    setHighlight,
    setFeatureHighlight,
    setOpacity,
    setFlowClipping,
    layerHeight: H
  };
}
