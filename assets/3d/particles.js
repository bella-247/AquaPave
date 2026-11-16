/**
 * AquaPave Water Treatment Flow Simulation
 * Physically routed 3-phase hydraulic treatment path:
 * Phase 1: Surface gravity infiltration through pervious concrete, geotextile, sand, charcoal, and pumice.
 * Phase 2: Underdrain funneling into central perforated PVC pipe and conduit conveyance.
 * Phase 3: Baffled Stokes' Law oil separator (hydrocarbon flotation) and clarified reuse tank.
 */

import * as THREE from './vendor/three.module.js';

export function createParticleFlowSystem(count = 160) {
  const geom = new THREE.SphereGeometry(0.042, 10, 10);
  const mat = new THREE.MeshStandardMaterial({
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.9,
    depthWrite: false
  });

  const instancedMesh = new THREE.InstancedMesh(geom, mat, count);
  instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // Color checkpoints along the treatment train
  const colorRawInfluent = new THREE.Color('#78350F'); // Murky brown raw wash effluent (TSS 186-561 mg/L)
  const colorStrained    = new THREE.Color('#D97706'); // Amber turbid water (sand & charcoal adsorption)
  const colorPolished    = new THREE.Color('#0D9488'); // Mineral clarified (pumice cation exchange)
  const colorPurified    = new THREE.Color('#28A7AC'); // Crystal clear effluent (<20 NTU reuse)
  const colorOilSheen    = new THREE.Color('#EAB308'); // Floating separated oil layer (Stokes' flotation)

  const particles = [];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    // Stagger t along the complete loop so particles flow continuously
    const t = Math.random();
    const speed = 0.14 + Math.random() * 0.06;
    const startX = (Math.random() - 0.5) * 4.4; // 500 mm prototype scaled
    const startZ = (Math.random() - 0.5) * 2.2; // 300 mm prototype scaled
    const isOilFraction = Math.random() < 0.12;  // ~12% oil/grease globules

    particles.push({
      t,
      speed,
      startX,
      startZ,
      isOilFraction,
      currentX: startX,
      currentY: 1.6,
      currentZ: startZ
    });
  }

  let active = false;

  function evaluatePath(p, targetPos, targetColor) {
    const t = p.t;

    if (t < 0.55) {
      // -------------------------------------------------------------
      // Phase 1: Vertical Matrix Percolation (Y: +1.6 -> -0.7)
      // -------------------------------------------------------------
      const p1 = t / 0.55;

      // Darcy velocity gradient: faster in concrete slab, slower in sand bed
      let yProgress = p1;
      if (p1 < 0.2) {
        yProgress = p1 * 1.2; // Quick surface entry
      } else if (p1 < 0.5) {
        yProgress = 0.24 + (p1 - 0.2) * 0.7; // Slower Darcy filtration in sand
      } else {
        yProgress = 0.45 + (p1 - 0.5) * 1.1; // Pumice & coarse bed
      }

      const y = 1.6 - yProgress * 2.3;

      // Lateral pore micro-wander
      const jitterX = Math.sin(p1 * 14 + p.startX * 2) * 0.04;
      let x = p.startX + jitterX;

      // Sub-base slope funnels Z toward center pipe as it reaches underdrain
      let z = p.startZ;
      if (p1 > 0.65) {
        const funnel = (p1 - 0.65) / 0.35;
        z = THREE.MathUtils.lerp(p.startZ, 0, funnel * 0.85);
      }

      targetPos.set(x, y, z);

      // Color transfer from raw brown to amber to mineral teal
      if (p.isOilFraction && p1 > 0.4) {
        targetColor.copy(colorOilSheen);
      } else if (p1 < 0.25) {
        targetColor.copy(colorRawInfluent);
      } else if (p1 < 0.6) {
        targetColor.copy(colorRawInfluent).lerp(colorStrained, (p1 - 0.25) / 0.35);
      } else {
        targetColor.copy(colorStrained).lerp(colorPolished, (p1 - 0.6) / 0.4);
      }

    } else if (t < 0.72) {
      // -------------------------------------------------------------
      // Phase 2: Perforated Underdrain & Pipe Conveyance (Y: -0.7 -> -1.0)
      // -------------------------------------------------------------
      const p2 = (t - 0.55) / 0.17;

      // Convergence into central PVC pipe axis (Z = 0) and lateral discharge to X = -1.6
      const pipeStartX = p.startX * 0.3;
      const pipeEndX = -1.75; // Separator Chamber A inlet
      const x = THREE.MathUtils.lerp(pipeStartX, pipeEndX, p2);
      const y = THREE.MathUtils.lerp(-0.72, -1.02, p2);
      const z = Math.sin(p2 * Math.PI * 3) * 0.03; // Contained in pipe cylinder

      targetPos.set(x, y, z);

      if (p.isOilFraction) {
        targetColor.copy(colorOilSheen);
      } else {
        targetColor.copy(colorPolished).lerp(colorPurified, p2);
      }

    } else {
      // -------------------------------------------------------------
      // Phase 3: Baffled Stokes' Separator & Reuse Storage (X: -1.75 -> +1.5)
      // -------------------------------------------------------------
      const p3 = (t - 0.72) / 0.28;

      if (p.isOilFraction) {
        // Stokes' Law: Hydrocarbon particles rise to the surface of Chamber A and trap
        const oilX = -1.75 + Math.min(p3 * 1.4, 0.65);
        const oilY = THREE.MathUtils.lerp(-1.02, -0.84, Math.min(p3 * 3, 1.0));
        const oilZ = (Math.random() - 0.5) * 0.6;
        targetPos.set(oilX, oilY, oilZ);
        targetColor.copy(colorOilSheen);
      } else {
        // Water flows through underflow/overflow baffles into Chamber B
        let x, y, z;

        if (p3 < 0.5) {
          // Navigating Chamber A baffles (X: -1.75 -> -0.1)
          const bP = p3 / 0.5;
          x = THREE.MathUtils.lerp(-1.75, -0.1, bP);
          // Undulate under baffle 1, over baffle 2, under baffle 3
          y = -1.15 + Math.sin(bP * Math.PI * 2.5) * 0.18;
          z = Math.cos(bP * Math.PI * 2) * 0.15;
          targetColor.copy(colorPolished).lerp(colorPurified, 0.7);
        } else {
          // Overflow weir into Chamber B (Clarified Storage Tank, X: 0.1 -> 1.7)
          const tP = (p3 - 0.5) / 0.5;
          x = THREE.MathUtils.lerp(0.1, 1.6, tP);
          y = THREE.MathUtils.lerp(-0.95, -1.25, tP); // Spills over weir, settles into storage
          z = (Math.sin(tP * 6 + p.startX) * 0.4);
          targetColor.copy(colorPurified);
        }

        targetPos.set(x, y, z);
      }
    }
  }

  function update(delta = 0.016) {
    if (!active) return;

    for (let i = 0; i < count; i++) {
      const p = particles[i];
      p.t += p.speed * delta;

      // Loop smoothly
      if (p.t >= 1.0) {
        p.t = p.t - 1.0;
        p.startX = (Math.random() - 0.5) * 4.4;
        p.startZ = (Math.random() - 0.5) * 2.2;
      }

      evaluatePath(p, dummy.position, color);

      // Scale: slightly smaller in sand, standard at surface and tank
      let scale = 1.0;
      if (p.t > 0.15 && p.t < 0.45) {
        scale = 0.75;
      } else if (p.t > 0.92) {
        scale = (1.0 - p.t) / 0.08; // Smooth fade-out at end of tank
      }
      dummy.scale.setScalar(Math.max(scale, 0.01));
      dummy.updateMatrix();

      instancedMesh.setMatrixAt(i, dummy.matrix);
      instancedMesh.setColorAt(i, color);
    }

    instancedMesh.instanceMatrix.needsUpdate = true;
    if (instancedMesh.instanceColor) instancedMesh.instanceColor.needsUpdate = true;
  }

  function setActive(val) {
    active = val;
    instancedMesh.visible = val;
    if (!val) {
      // Reset particles when deactivated
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      for (let i = 0; i < count; i++) {
        instancedMesh.setMatrixAt(i, dummy.matrix);
      }
      instancedMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    mesh: instancedMesh,
    update,
    setActive,
    isActive: () => active
  };
}
