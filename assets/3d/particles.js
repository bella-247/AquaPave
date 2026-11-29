/**
 * AquaPave — Routed Water Treatment Simulation
 *
 * Droplets follow the real treatment train defined by prototype-layout.js:
 * surface -> filter beds -> slotted underdrain -> sweep elbow -> baffled
 * separator -> reuse tank. Progress is measured in route distance, not
 * normalised t, so velocity does not jump at segment boundaries.
 */

import * as THREE from './vendor/three.module.js';
import { createWaterRoute } from './water-route.js';
import { SEPARATOR, FOOTPRINT } from './prototype-layout.js';

const STATE = Object.freeze({
  OFF: 'OFF',
  READY: 'READY',
  RUNNING: 'RUNNING',
  PAUSED: 'PAUSED'
});

const WATER_FRACTION = 0.92;
const SURFACE_PRIME_STRIDE = 6;

function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value |= 0;
    value = (value + 0x6D2B79F5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(min, max, value) {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return x * x * (3 - 2 * x);
}

export function createParticleFlowSystem(count = 146) {
  const route = createWaterRoute();
  const random = mulberry32(0xA9A7C3);

  const geometry = new THREE.SphereGeometry(0.038, 8, 8);
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.16,
    metalness: 0.10,
    transparent: true,
    opacity: 0.92,
    depthWrite: false
  });

  const instancedMesh = new THREE.InstancedMesh(geometry, material, count);
  instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  instancedMesh.frustumCulled = false;
  instancedMesh.renderOrder = 3;

  const particles = [];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const position = new THREE.Vector3();

  for (let i = 0; i < count; i += 1) {
    const isOil = i >= Math.floor(count * WATER_FRACTION);
    const startX = (random() - 0.5) * (FOOTPRINT.width - 0.5);
    const startZ = (random() - 0.5) * (FOOTPRINT.depth - 0.5);
    const stagger = random() * 3.2;

    particles.push({
      index: i,
      isOil,
      startX,
      startZ,
      phase: random() * Math.PI * 2,
      speedScale: 0.88 + random() * 0.28,
      stagger,
      distance: -stagger,
      isPrimeSeed: i % SURFACE_PRIME_STRIDE === 0,
      trapped: false,
      trapElapsed: 0,
      oilStart: new THREE.Vector3(),
      oilTarget: new THREE.Vector3(),
      scale: 1
    });

    // Allocate instanceColor before the first render.
    instancedMesh.setColorAt(i, color.set('#78350F'));
  }
  if (instancedMesh.instanceColor) {
    instancedMesh.instanceColor.needsUpdate = true;
  }

  let state = STATE.OFF;

  function resetParticle(particle) {
    particle.distance = -particle.stagger;
    particle.trapped = false;
    particle.trapElapsed = 0;
    particle.startX = (random() - 0.5) * (FOOTPRINT.width - 0.5);
    particle.startZ = (random() - 0.5) * (FOOTPRINT.depth - 0.5);
    particle.isPrimeSeed = particle.index % SURFACE_PRIME_STRIDE === 0;
  }

  function resetAll() {
    particles.forEach(resetParticle);
  }

  function primeSurface() {
    resetAll();
    // A sparse wetting film at the surface. The full cohort only appears
    // when the user starts the flow.
    particles.forEach((particle) => {
      particle.distance = particle.isPrimeSeed ? 0 : -1;
    });
    state = STATE.READY;
    instancedMesh.visible = true;
  }

  function start() {
    if (state === STATE.OFF || state === STATE.READY) {
      if (state === STATE.OFF) resetAll();
      particles.forEach((particle) => {
        if (particle.distance > 0) {
          particle.distance = -particle.stagger;
        }
      });
    }
    state = STATE.RUNNING;
    instancedMesh.visible = true;
  }

  function pause() {
    if (state === STATE.RUNNING) state = STATE.PAUSED;
    instancedMesh.visible = true;
  }

  function stop() {
    state = STATE.OFF;
    resetAll();
    instancedMesh.visible = false;
  }

  function setState(nextState) {
    switch (nextState) {
      case STATE.READY:
        primeSurface();
        break;
      case STATE.RUNNING:
        start();
        break;
      case STATE.PAUSED:
        pause();
        break;
      case STATE.OFF:
      default:
        stop();
        break;
    }
    return state;
  }

  function evaluateTrappedOil(particle, delta) {
    particle.trapElapsed += delta;
    const rise = smoothstep(0, 1.3, particle.trapElapsed);
    position.lerpVectors(particle.oilStart, particle.oilTarget, rise);
    color.set('#EAB308');

    // Dwell on the oil film before recycling the droplet.
    if (particle.trapElapsed > 3.4) {
      resetParticle(particle);
      return { scale: 0 };
    }

    return {
      scale: THREE.MathUtils.lerp(1.15, 1.45, rise)
    };
  }

  function advanceParticle(particle, delta) {
    // Determine the local route speed before advancing distance.
    const preview = route.sample(particle.distance, position, color);
    particle.distance += preview.speed * particle.speedScale * delta;

    if (particle.distance > route.length) {
      resetParticle(particle);
      return { scale: 0 };
    }

    const sample = route.sample(particle.distance, position, color);

    if (particle.isOil &&
        !particle.trapped &&
        (sample.stage === 'baffle-1' || sample.stage === 'chamber-a')) {
      particle.trapped = true;
      particle.trapElapsed = 0;
      particle.oilStart.copy(position);
      particle.oilTarget.set(
        SEPARATOR.chamberA.minX + 0.18 + random() * 0.32,
        SEPARATOR.waterLevelY + 0.025,
        (random() - 0.5) * 0.9
      );
    }

    if (particle.trapped) {
      return evaluateTrappedOil(particle, delta);
    }

    // Lateral pore wander fades out as water converges on the pipe axis.
    const lateralStrength = sample.lateral;
    const jitter = lateralStrength > 0.02
      ? Math.sin(particle.phase + particle.distance * 2.4) * 0.035
      : 0;
    position.x += particle.startX * lateralStrength + jitter;
    position.z += particle.startZ * lateralStrength + jitter * 0.6;

    let scale = 1.0;
    if (particle.isOil) scale = 1.25;

    // Fade in after the stagger delay and fade out at the tank outlet.
    if (particle.distance < 0) {
      scale = 0;
    } else if (particle.distance < 0.25) {
      scale *= particle.distance / 0.25;
    }

    const remaining = route.length - particle.distance;
    if (remaining < 0.45) {
      scale *= Math.max(0, remaining / 0.45);
    }

    return { scale };
  }

  function renderParticle(particle, scale) {
    const visible = scale > 0.001;
    dummy.position.copy(position);
    dummy.scale.setScalar(visible ? scale : 0.0001);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    instancedMesh.setMatrixAt(particle.index, dummy.matrix);
    instancedMesh.setColorAt(particle.index, color);
  }

  function renderReady() {
    for (const particle of particles) {
      if (!particle.isPrimeSeed) {
        dummy.position.set(0, 0, 0);
        dummy.scale.setScalar(0.0001);
        dummy.updateMatrix();
        instancedMesh.setMatrixAt(particle.index, dummy.matrix);
        continue;
      }
      route.sample(0, position, color);
      position.x += particle.startX;
      position.z += particle.startZ;
      dummy.position.copy(position);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      instancedMesh.setMatrixAt(particle.index, dummy.matrix);
      instancedMesh.setColorAt(particle.index, color);
    }
    instancedMesh.instanceMatrix.needsUpdate = true;
    if (instancedMesh.instanceColor) instancedMesh.instanceColor.needsUpdate = true;
  }

  function renderPaused() {
    // PAUSED is only reachable from RUNNING, so the last rendered matrices
    // are already the frozen frame. Do not overwrite them with the priming
    // positions.
    instancedMesh.userData.lastRenderedState = STATE.PAUSED;
  }

  function update(delta = 0.016) {
    if (state === STATE.READY) {
      renderReady();
      instancedMesh.userData.lastRenderedState = STATE.READY;
      return;
    }

    if (state === STATE.PAUSED) {
      renderPaused();
      return;
    }

    if (state !== STATE.RUNNING) return;

    const clampedDelta = Math.min(delta, 0.05);

    for (const particle of particles) {
      const result = advanceParticle(particle, clampedDelta);
      renderParticle(particle, result.scale);
    }

    instancedMesh.instanceMatrix.needsUpdate = true;
    if (instancedMesh.instanceColor) instancedMesh.instanceColor.needsUpdate = true;
    instancedMesh.userData.lastRenderedState = STATE.RUNNING;
  }

  return {
    mesh: instancedMesh,
    route,
    update,
    setState,
    reset: stop,
    primeSurface,
    start,
    pause,
    stop,
    getState: () => state,
    getParticles: () => particles
  };
}
