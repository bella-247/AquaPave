/**
 * Layer 7: Post-Filtration Skimming & IoT Storage
 * Baffled Stokes' Law oil separator, clarified reuse tank, and ESP32 node.
 *
 * All chamber, baffle, weir, and water-level dimensions come from
 * prototype-layout.js.
 */

import * as THREE from '../vendor/three.module.js';
import {
  SEPARATOR,
  SEPARATOR_CENTER_Y,
  SEPARATOR_HEIGHT
} from '../prototype-layout.js';

const localY = (worldY) => worldY - SEPARATOR_CENTER_Y;

function applyOpacity(material, value, baseOpacity = 1) {
  if (!material) return;
  material.opacity = value * baseOpacity;
  material.transparent = material.opacity < 0.999;
  material.depthWrite = material.opacity > 0.98;
}

export function createLayer7(dimensions = {
  width: SEPARATOR.width,
  depth: SEPARATOR.depth,
  height: SEPARATOR_HEIGHT
}) {
  const W = dimensions.width;
  const D = dimensions.depth;
  const H = dimensions.height;
  const group = new THREE.Group();
  group.name = 'Layer7_BaffledSeparatorAndReuseTank';

  const wall = SEPARATOR.wallThickness;
  const halfH = H / 2;
  const waterLevel = localY(SEPARATOR.waterLevelY);
  const reuseLevel = localY(SEPARATOR.reuseWaterLevelY);
  const waterBottom = localY(SEPARATOR.waterBottomY);
  const crest = localY(SEPARATOR.weir.crestY);
  const bottomY = -halfH;

  // -------------------------------------------------------------
  // Acrylic enclosure: five panels, not a solid transparent box.
  // -------------------------------------------------------------
  const acrylicMat = new THREE.MeshStandardMaterial({
    color: '#DCE8F5',
    transparent: true,
    opacity: 0.30,
    roughness: 0.12,
    metalness: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const acrylicPanels = [];
  function addPanel(geometry, position) {
    const mesh = new THREE.Mesh(geometry, acrylicMat);
    mesh.position.copy(position);
    group.add(mesh);
    acrylicPanels.push(mesh);
    return mesh;
  }

  addPanel(
    new THREE.BoxGeometry(W, wall, D),
    new THREE.Vector3(0, bottomY + wall / 2, 0)
  );
  addPanel(
    new THREE.BoxGeometry(wall, H, D),
    new THREE.Vector3(-W / 2 + wall / 2, 0, 0)
  );
  addPanel(
    new THREE.BoxGeometry(wall, H, D),
    new THREE.Vector3(W / 2 - wall / 2, 0, 0)
  );
  addPanel(
    new THREE.BoxGeometry(W, H, wall),
    new THREE.Vector3(0, 0, D / 2 - wall / 2)
  );
  addPanel(
    new THREE.BoxGeometry(W, H, wall),
    new THREE.Vector3(0, 0, -D / 2 + wall / 2)
  );

  const frameEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)),
    new THREE.LineBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.32
    })
  );
  group.add(frameEdges);

  // -------------------------------------------------------------
  // Weir plate between Chamber A and Chamber B.
  // -------------------------------------------------------------
  const weirHeight = crest - bottomY;
  const weirGeom = new THREE.BoxGeometry(wall, weirHeight, D - 0.12);
  const weirMat = new THREE.MeshStandardMaterial({
    color: '#0369A1',
    roughness: 0.35,
    metalness: 0.10,
    transparent: true,
    opacity: 0.88
  });
  const weirMesh = new THREE.Mesh(weirGeom, weirMat);
  weirMesh.position.set(SEPARATOR.weir.x, bottomY + weirHeight / 2, 0);
  group.add(weirMesh);

  // -------------------------------------------------------------
  // Three baffles: underflow, overflow, underflow.
  // -------------------------------------------------------------
  const baffleMat = new THREE.MeshStandardMaterial({
    color: '#0284C7',
    transparent: true,
    opacity: 0.82,
    roughness: 0.22,
    metalness: 0.08
  });
  const baffleMeshes = [];
  for (const baffle of SEPARATOR.baffles) {
    const bottom = localY(baffle.bottomY);
    const top = localY(baffle.topY);
    const height = top - bottom;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, height, D - 0.14),
      baffleMat
    );
    mesh.position.set(baffle.x, bottom + height / 2, 0);
    mesh.userData.baffleType = baffle.type;
    group.add(mesh);
    baffleMeshes.push(mesh);
  }

  // -------------------------------------------------------------
  // Water volumes.
  // -------------------------------------------------------------
  const chamberA = SEPARATOR.chamberA;
  const chamberB = SEPARATOR.chamberB;
  const waterDepthA = waterLevel - waterBottom;
  const waterDepthB = reuseLevel - waterBottom;

  const waterMatA = new THREE.MeshStandardMaterial({
    color: '#0F766E',
    transparent: true,
    opacity: 0.46,
    roughness: 0.08,
    metalness: 0.10,
    depthWrite: false
  });
  const waterAMesh = new THREE.Mesh(
    new THREE.BoxGeometry(chamberA.maxX - chamberA.minX, waterDepthA, D - 0.16),
    waterMatA
  );
  waterAMesh.position.set(
    (chamberA.minX + chamberA.maxX) / 2,
    waterBottom + waterDepthA / 2,
    0
  );
  group.add(waterAMesh);

  const waterMatB = new THREE.MeshStandardMaterial({
    color: '#28A7AC',
    transparent: true,
    opacity: 0.55,
    roughness: 0.06,
    metalness: 0.08,
    depthWrite: false
  });
  const waterBMesh = new THREE.Mesh(
    new THREE.BoxGeometry(chamberB.maxX - chamberB.minX, waterDepthB, D - 0.16),
    waterMatB
  );
  waterBMesh.position.set(
    (chamberB.minX + chamberB.maxX) / 2,
    waterBottom + waterDepthB / 2,
    0
  );
  group.add(waterBMesh);

  // Animated free surfaces (subtle sine displacement).
  function createSurface(width, level, opacity) {
    const geometry = new THREE.PlaneGeometry(width, D - 0.18, 16, 10);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity,
      roughness: 0.05,
      metalness: 0.15,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = level;
    const base = geometry.attributes.position.array.slice();
    group.add(mesh);
    return { mesh, base, level };
  }

  const surfaceA = createSurface(chamberA.maxX - chamberA.minX, waterLevel, 0.42);
  surfaceA.mesh.position.x = (chamberA.minX + chamberA.maxX) / 2;
  const surfaceB = createSurface(chamberB.maxX - chamberB.minX, reuseLevel, 0.48);
  surfaceB.mesh.position.x = (chamberB.minX + chamberB.maxX) / 2;

  // -------------------------------------------------------------
  // Trapped oil film in the first compartment of Chamber A.
  // -------------------------------------------------------------
  const oilWidth = Math.abs(SEPARATOR.baffles[0].x - chamberA.minX) - 0.04;
  const oilMat = new THREE.MeshStandardMaterial({
    color: '#EAB308',
    roughness: 0.12,
    metalness: 0.32,
    transparent: true,
    opacity: 0.9,
    depthWrite: false
  });
  const oilMesh = new THREE.Mesh(
    new THREE.BoxGeometry(oilWidth, 0.028, D - 0.18),
    oilMat
  );
  oilMesh.position.set(
    (chamberA.minX + SEPARATOR.baffles[0].x) / 2,
    waterLevel + 0.018,
    0
  );
  group.add(oilMesh);

  // -------------------------------------------------------------
  // Reuse-tank suction nozzle.
  // -------------------------------------------------------------
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    metalness: 0.6,
    roughness: 0.3
  });
  const nozzleGeom = new THREE.CylinderGeometry(0.075, 0.075, 0.30, 16);
  nozzleGeom.rotateZ(Math.PI / 2);
  const nozzleMesh = new THREE.Mesh(nozzleGeom, nozzleMat);
  nozzleMesh.position.set(chamberB.outletX + 0.02, localY(-3.08), 0);
  group.add(nozzleMesh);

  const nozzleFlange = new THREE.Mesh(
    new THREE.TorusGeometry(0.10, 0.022, 8, 20),
    nozzleMat
  );
  nozzleFlange.rotation.y = Math.PI / 2;
  nozzleFlange.position.set(chamberB.maxX + 0.02, localY(-3.08), 0);
  group.add(nozzleFlange);

  // -------------------------------------------------------------
  // ESP32 telemetry node, level transducer, turbidity probe, cables.
  // -------------------------------------------------------------
  const telemetry = SEPARATOR.telemetry;
  const telemetryBodyMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.4,
    metalness: 0.55
  });
  const enclosurePosition = new THREE.Vector3(
    telemetry.enclosure.x,
    localY(telemetry.enclosure.y),
    telemetry.enclosure.z
  );
  const enclosureMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.50, 0.22, 0.40),
    telemetryBodyMat
  );
  enclosureMesh.position.copy(enclosurePosition);
  group.add(enclosureMesh);

  const bracketMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.24, 0.10),
    telemetryBodyMat
  );
  bracketMesh.position.set(
    enclosurePosition.x - 0.20,
    enclosurePosition.y - 0.16,
    enclosurePosition.z
  );
  group.add(bracketMesh);

  const antennaMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10),
    telemetryBodyMat
  );
  antennaMesh.position.set(
    enclosurePosition.x + 0.18,
    enclosurePosition.y + 0.21,
    enclosurePosition.z
  );
  group.add(antennaMesh);

  const ledMat = new THREE.MeshStandardMaterial({
    color: '#10B981',
    emissive: '#10B981',
    emissiveIntensity: 0.8,
    roughness: 0.3
  });
  const ledMesh = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 12), ledMat);
  ledMesh.position.set(
    enclosurePosition.x - 0.14,
    enclosurePosition.y + 0.13,
    enclosurePosition.z + 0.19
  );
  group.add(ledMesh);

  const probeMat = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    metalness: 0.75,
    roughness: 0.22
  });

  // Downward ultrasonic level transducer.
  const levelProbeWorldX = telemetry.levelProbe.x;
  const levelProbeWorldZ = telemetry.levelProbe.z;
  const levelTopLocal = localY(telemetry.levelProbe.y) + 0.02;
  const levelBottomLocal = reuseLevel + 0.08;
  const levelLength = levelTopLocal - levelBottomLocal;
  const levelProbeMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, levelLength, 14),
    probeMat
  );
  levelProbeMesh.position.set(
    levelProbeWorldX,
    levelBottomLocal + levelLength / 2,
    levelProbeWorldZ
  );
  group.add(levelProbeMesh);

  const levelHorn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.035, 0.07, 16, 1, true),
    probeMat
  );
  levelHorn.position.set(levelProbeWorldX, levelBottomLocal + 0.035, levelProbeWorldZ);
  group.add(levelHorn);

  // Optical turbidity probe inserted near the discharge weir.
  const turbidityPosition = new THREE.Vector3(
    telemetry.turbidityProbe.x,
    localY(telemetry.turbidityProbe.y),
    telemetry.turbidityProbe.z
  );
  const turbidityProbeMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.68, 14),
    new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0EA5E9',
      emissiveIntensity: 0.18,
      metalness: 0.45,
      roughness: 0.2
    })
  );
  turbidityProbeMesh.position.copy(turbidityPosition);
  group.add(turbidityProbeMesh);

  // Cable runs from the enclosure to both probes.
  const cableMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.9
  });
  function addCable(points) {
    const curve = new THREE.CatmullRomCurve3(points);
    const geometry = new THREE.TubeGeometry(curve, 24, 0.012, 6, false);
    group.add(new THREE.Mesh(geometry, cableMat));
  }
  addCable([
    enclosurePosition.clone().add(new THREE.Vector3(-0.12, -0.06, 0.05)),
    new THREE.Vector3(levelProbeWorldX + 0.12, localY(-2.34), levelProbeWorldZ),
    new THREE.Vector3(levelProbeWorldX, localY(-2.42), levelProbeWorldZ)
  ]);
  addCable([
    enclosurePosition.clone().add(new THREE.Vector3(-0.16, -0.04, 0.12)),
    new THREE.Vector3(0.4, localY(-2.30), -0.4),
    new THREE.Vector3(turbidityPosition.x, localY(-2.36), turbidityPosition.z)
  ]);

  // Local pins: actual baffle edge, tank water surface, probe tip.
  const localPins = [
    {
      id: 1,
      feature: 'baffles',
      name: "Baffled Stokes' Law Separator (API 421)",
      position: new THREE.Vector3(
        SEPARATOR.baffles[1].x,
        localY(SEPARATOR.baffles[1].topY),
        (D / 2) - wall - 0.02
      )
    },
    {
      id: 2,
      feature: 'reuse-tank',
      name: 'Clarified Non-Potable Reuse Tank',
      position: new THREE.Vector3(1.45, reuseLevel + 0.02, 0.45)
    },
    {
      id: 3,
      feature: 'telemetry',
      name: 'ESP32 Telemetry Node & Turbidity Probe',
      position: new THREE.Vector3(
        turbidityPosition.x,
        turbidityPosition.y - 0.30,
        turbidityPosition.z
      )
    }
  ];

  const allMaterials = [
    acrylicMat,
    weirMat,
    baffleMat,
    waterMatA,
    waterMatB,
    oilMat,
    nozzleMat,
    telemetryBodyMat,
    ledMat,
    probeMat
  ];

  function setHighlight(active) {
    waterMatB.color.set(active ? '#38BDF8' : '#28A7AC');
    baffleMat.emissive = new THREE.Color(active ? '#0D7377' : '#000000');
    baffleMat.emissiveIntensity = active ? 0.28 : 0;
    acrylicMat.opacity = active ? 0.42 : 0.30;
  }

  function setFeatureHighlight(featureId, active) {
    if (featureId === 'baffles') {
      baffleMat.emissive = new THREE.Color(active ? '#2DD4BF' : '#000000');
      baffleMat.emissiveIntensity = active ? 0.6 : 0;
    } else if (featureId === 'reuse-tank') {
      waterMatB.emissive = new THREE.Color(active ? '#0EA5E9' : '#000000');
      waterMatB.emissiveIntensity = active ? 0.35 : 0;
    } else if (featureId === 'telemetry') {
      telemetryBodyMat.emissive = new THREE.Color(active ? '#2DD4BF' : '#000000');
      telemetryBodyMat.emissiveIntensity = active ? 0.45 : 0;
    }
  }

  function setOpacity(value) {
    applyOpacity(acrylicMat, value, 0.30);
    applyOpacity(weirMat, value, 0.88);
    applyOpacity(baffleMat, value, 0.82);
    applyOpacity(waterMatA, value, 0.46);
    applyOpacity(waterMatB, value, 0.55);
    applyOpacity(oilMat, value, 0.90);
    applyOpacity(nozzleMat, value, 1);
    applyOpacity(telemetryBodyMat, value, 1);
    applyOpacity(probeMat, value, 1);
    surfaceA.mesh.material.opacity = value * 0.42;
    surfaceB.mesh.material.opacity = value * 0.48;
    ledMat.opacity = value;
    frameEdges.material.opacity = value * 0.32;
  }

  function setFlowClipping(planes) {
    [
      acrylicMat,
      weirMat,
      baffleMat,
      nozzleMat,
      telemetryBodyMat,
      probeMat,
      cableMat
    ].forEach((material) => {
      material.clippingPlanes = planes;
      material.needsUpdate = true;
    });
  }

  function update(elapsed) {
    // Gentle free-surface displacement.
    const animate = (surface, phase) => {
      const position = surface.mesh.geometry.attributes.position;
      const base = surface.base;
      for (let i = 0; i < position.count; i += 1) {
        const x = base[i * 3];
        const z = base[i * 3 + 2];
        position.setY(
          i,
          Math.sin(x * 3.1 + elapsed * 1.4 + phase) * 0.006 +
          Math.cos(z * 4.3 + elapsed * 1.1 + phase) * 0.004
        );
      }
      position.needsUpdate = true;
      surface.mesh.geometry.computeVertexNormals();
    };
    animate(surfaceA, 0);
    animate(surfaceB, 1.8);

    ledMat.emissiveIntensity = 0.55 + Math.sin(elapsed * 2.0) * 0.25;
  }

  return {
    group,
    mesh: waterAMesh,
    waterMesh: waterBMesh,
    oilMesh,
    localPins,
    occluders: [
      ...baffleMeshes,
      weirMesh,
      enclosureMesh,
      levelProbeMesh,
      turbidityProbeMesh,
      nozzleMesh
    ],
    setHighlight,
    setFeatureHighlight,
    setOpacity,
    setFlowClipping,
    update,
    layerHeight: H
  };
}
