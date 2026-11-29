/**
 * AquaPave — Parametric Water Treatment Route
 *
 * Builds a world-space route from prototype-layout.js. The route is
 * arc-length parameterised, so droplet speed is consistent across segments
 * and does not jump when the path changes slope or direction.
 */

import * as THREE from './vendor/three.module.js';
import {
  ASSEMBLED_Y,
  LAYER_HEIGHTS,
  UNDERDRAIN,
  SEPARATOR
} from './prototype-layout.js';

const RAW = new THREE.Color('#78350F');
const AMBER = new THREE.Color('#D97706');
const PALE = new THREE.Color('#65A30D');
const POLISHED = new THREE.Color('#0D9488');
const CLARIFIED = new THREE.Color('#28A7AC');
const OIL = new THREE.Color('#EAB308');

const layerTop = (index) => ASSEMBLED_Y[index] + LAYER_HEIGHTS[index] / 2;
const layerBottom = (index) => ASSEMBLED_Y[index] - LAYER_HEIGHTS[index] / 2;

function node(x, y, z, speed, color, lateral, stage) {
  return { x, y, z, speed, color, lateral, stage };
}

function pushElbow(points, speed, color) {
  const cx = UNDERDRAIN.elbowCenterX;
  const cy = UNDERDRAIN.pipeY;
  const radius = UNDERDRAIN.elbowRadius;
  const steps = 5;
  for (let i = 0; i <= steps; i += 1) {
    const angle = -(i / steps) * (Math.PI / 2);
    points.push(node(
      cx + Math.cos(angle) * radius,
      cy + Math.sin(angle) * radius,
      0,
      speed,
      color,
      0,
      'elbow'
    ));
  }
}

function buildRoute() {
  const nodes = [];

  // Segment A: surface percolation through the six filter beds.
  nodes.push(node(0, layerTop(0) - 0.02, 0, 0.85, RAW, 1.0, 'surface'));
  nodes.push(node(0, layerBottom(0), 0, 1.05, RAW.clone().lerp(AMBER, 0.30), 0.88, 'slab'));
  nodes.push(node(0, layerBottom(1), 0, 0.82, AMBER, 0.70, 'choker'));
  nodes.push(node(0, layerBottom(2), 0, 0.48, AMBER.clone().lerp(PALE, 0.35), 0.48, 'sand'));
  nodes.push(node(0, layerBottom(3), 0, 0.62, PALE, 0.28, 'charcoal'));
  nodes.push(node(0, layerBottom(4), 0, 0.74, POLISHED, 0.12, 'pumice'));
  nodes.push(node(0, UNDERDRAIN.pipeY + UNDERDRAIN.pipeRadius, 0, 1.05, CLARIFIED, 0.02, 'gravel'));

  // Segment B: collector pipe, sweep elbow, and downspout.
  nodes.push(node(0, UNDERDRAIN.pipeY, 0, 1.85, CLARIFIED, 0, 'collector'));
  nodes.push(node(UNDERDRAIN.elbowCenterX + UNDERDRAIN.elbowRadius, UNDERDRAIN.pipeY, 0, 1.7, CLARIFIED, 0, 'collector'));
  pushElbow(nodes, 1.35, CLARIFIED);
  nodes.push(node(
    UNDERDRAIN.elbowCenterX,
    UNDERDRAIN.downspoutEndY,
    0,
    1.25,
    CLARIFIED,
    0,
    'elbow'
  ));

  // Segment C: Chamber A baffles, weir, and reuse tank.
  nodes.push(node(
    UNDERDRAIN.elbowCenterX,
    SEPARATOR.waterLevelY - 0.06,
    0,
    0.52,
    CLARIFIED,
    0,
    'chamber-a'
  ));
  nodes.push(node(
    SEPARATOR.baffles[0].x,
    SEPARATOR.baffles[0].bottomY + 0.09,
    0,
    0.35,
    CLARIFIED,
    0,
    'baffle-1'
  ));
  nodes.push(node(
    SEPARATOR.baffles[0].x + 0.18,
    SEPARATOR.waterLevelY - 0.24,
    0,
    0.36,
    CLARIFIED,
    0,
    'chamber-a'
  ));
  nodes.push(node(
    SEPARATOR.baffles[1].x,
    SEPARATOR.baffles[1].topY + 0.06,
    0,
    0.32,
    CLARIFIED,
    0,
    'baffle-2'
  ));
  nodes.push(node(
    SEPARATOR.baffles[1].x + 0.18,
    SEPARATOR.waterLevelY - 0.20,
    0,
    0.34,
    CLARIFIED,
    0,
    'chamber-a'
  ));
  nodes.push(node(
    SEPARATOR.baffles[2].x,
    SEPARATOR.baffles[2].bottomY + 0.09,
    0,
    0.34,
    CLARIFIED,
    0,
    'baffle-3'
  ));
  nodes.push(node(
    SEPARATOR.weir.x,
    SEPARATOR.weir.crestY + 0.015,
    0,
    0.42,
    CLARIFIED,
    0,
    'weir'
  ));
  nodes.push(node(
    SEPARATOR.chamberB.minX + 0.12,
    SEPARATOR.reuseWaterLevelY + 0.02,
    0,
    0.40,
    CLARIFIED,
    0,
    'reuse-tank'
  ));
  nodes.push(node(
    1.35,
    SEPARATOR.reuseWaterLevelY - 0.16,
    0,
    0.26,
    CLARIFIED,
    0,
    'reuse-tank'
  ));

  return nodes;
}

export function createWaterRoute() {
  const nodes = buildRoute();
  const segments = [];
  let totalLength = 0;
  let totalDuration = 0;

  for (let i = 0; i < nodes.length - 1; i += 1) {
    const from = nodes[i];
    const to = nodes[i + 1];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (length < 1e-6) continue;
    const averageSpeed = Math.max(0.05, (from.speed + to.speed) / 2);
    const duration = length / averageSpeed;
    segments.push({
      from,
      to,
      length,
      duration,
      startLength: totalLength,
      startTime: totalDuration
    });
    totalLength += length;
    totalDuration += duration;
  }

  const total = totalLength;
  const duration = totalDuration;

  /**
   * Sample by distance from the route start. Returns the point, colour,
   * lateral offset strength, and named stage.
   */
  function sample(distance, targetPosition, targetColor) {
    const clamped = Math.max(0, Math.min(total, distance));
    let segment = segments[segments.length - 1];
    for (let i = 0; i < segments.length; i += 1) {
      const current = segments[i];
      if (clamped <= current.startLength + current.length) {
        segment = current;
        break;
      }
    }

    const local = clamped - segment.startLength;
    const fraction = segment.length > 0 ? local / segment.length : 0;
    const from = segment.from;
    const to = segment.to;

    targetPosition.set(
      THREE.MathUtils.lerp(from.x, to.x, fraction),
      THREE.MathUtils.lerp(from.y, to.y, fraction),
      THREE.MathUtils.lerp(from.z, to.z, fraction)
    );

    if (targetColor) {
      targetColor.copy(from.color).lerp(to.color, fraction);
    }

    return {
      stage: fraction > 0.5 ? to.stage : from.stage,
      lateral: THREE.MathUtils.lerp(from.lateral, to.lateral, fraction),
      speed: segment.length / Math.max(0.001, segment.duration)
    };
  }

  function createDebugLine() {
    const points = nodes.map((n) => new THREE.Vector3(n.x, n.y, n.z));
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: '#F59E0B',
      transparent: true,
      opacity: 0.9
    });
    return new THREE.Line(geometry, material);
  }

  return {
    nodes,
    segments,
    length: total,
    duration,
    sample,
    createDebugLine,
    colors: { RAW, AMBER, PALE, POLISHED, CLARIFIED, OIL }
  };
}
