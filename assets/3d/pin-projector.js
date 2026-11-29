/**
 * AquaPave 3D-to-2D Callout Pin Projector
 *
 * Projects world-space anchor points to a DOM/SVG overlay, routes labels into
 * left and right rails with vertical collision resolution, and raycasts the
 * active layer's own meshes for occlusion. Leader lines run anchor -> elbow ->
 * label edge, so they stay anchored while the camera moves.
 */

import * as THREE from './vendor/three.module.js';
import { resolveLabelLane, partitionBySide, LABEL_HEIGHT } from './label-layout.js';

const MAX_PINS = 4;
const PIN_GAP = 8;
const EDGE_PADDING = 20;
const ANCHOR_INSET = 14;

export function createPinProjector(containerEl, camera, getOcclusionTargets) {
  let pinsContainer = document.getElementById('pins-overlay');
  if (!pinsContainer) {
    pinsContainer = document.createElement('div');
    pinsContainer.id = 'pins-overlay';
    containerEl.appendChild(pinsContainer);
  }

  let svgEl = document.getElementById('leader-lines-svg');
  if (!svgEl) {
    svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgEl.id = 'leader-lines-svg';
    svgEl.setAttribute('aria-hidden', 'true');
    pinsContainer.appendChild(svgEl);
  }

  const pinElements = [];
  const svgPolylines = [];
  const svgAnchorDots = [];

  for (let i = 0; i < MAX_PINS; i += 1) {
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('r', '3.5');
    dot.setAttribute('class', 'leader-dot');
    svgEl.appendChild(dot);
    svgAnchorDots.push(dot);

    const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    polyline.setAttribute('class', 'leader-line');
    svgEl.appendChild(polyline);
    svgPolylines.push(polyline);

    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'hotspot-pin';
    el.dataset.pinId = i + 1;
    el.innerHTML = `
      <span class="pin-marker">${i + 1}</span>
      <span class="pin-tooltip"></span>
    `;
    pinsContainer.appendChild(el);
    pinElements.push(el);
  }

  let currentPins = [];
  let currentLayerGroup = null;
  let currentOccluders = [];
  let currentLayer = null;
  let onPinSelectCallback = null;
  let activePinId = null;
  let activeFeature = null;
  let pinsDirty = true;
  const pinWidths = new Array(MAX_PINS).fill(180);
  const pinHeights = new Array(MAX_PINS).fill(LABEL_HEIGHT);

  const raycaster = new THREE.Raycaster();
  const worldAnchor = new THREE.Vector3();
  const ndcVec = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  const cameraDirection = new THREE.Vector3();
  const projected = new Array(MAX_PINS).fill(null).map(() => ({
    visible: false,
    anchorX: 0,
    anchorY: 0,
    index: 0
  }));

  pinElements.forEach((el) => {
    el.addEventListener('click', () => {
      const pinId = parseInt(el.dataset.pinId, 10);
      highlightPin(pinId);
      if (onPinSelectCallback) onPinSelectCallback(pinId);
    });
  });

  function clearFeatureHighlight() {
    if (activeFeature && currentLayer && typeof currentLayer.setFeatureHighlight === 'function') {
      currentLayer.setFeatureHighlight(activeFeature, false);
    }
    activeFeature = null;
  }

  function applyFeatureHighlight(pin) {
    if (!pin || !pin.feature) return;
    if (currentLayer && typeof currentLayer.setFeatureHighlight === 'function') {
      currentLayer.setFeatureHighlight(pin.feature, true);
      activeFeature = pin.feature;
    }
  }

  function setPins(pins, layerGroup, occluders = [], layer = null) {
    clearFeatureHighlight();
    currentPins = (pins || []).slice(0, MAX_PINS);
    currentLayerGroup = layerGroup;
    currentOccluders = occluders || [];
    currentLayer = layer;
    pinsDirty = true;

    for (let i = 0; i < MAX_PINS; i += 1) {
      if (i < currentPins.length) {
        const pin = currentPins[i];
        const tooltip = pinElements[i].querySelector('.pin-tooltip');
        tooltip.textContent = pin.name || `Point ${pin.id}`;
        tooltip.title = pin.name || '';
        pinElements[i].dataset.pinId = pin.id;
        pinElements[i].querySelector('.pin-marker').textContent = pin.id;
        pinElements[i].style.display = 'flex';
        svgPolylines[i].style.display = 'block';
        svgAnchorDots[i].style.display = 'block';
      } else {
        pinElements[i].style.display = 'none';
        svgPolylines[i].style.display = 'none';
        svgAnchorDots[i].style.display = 'none';
      }
    }
  }

  function highlightPin(id) {
    activePinId = id;

    pinElements.forEach((el) => {
      el.classList.toggle('active', parseInt(el.dataset.pinId, 10) === id);
    });
    svgPolylines.forEach((line, index) => {
      line.classList.toggle('active', parseInt(pinElements[index].dataset.pinId, 10) === id);
    });
    svgAnchorDots.forEach((dot, index) => {
      dot.classList.toggle('active', parseInt(pinElements[index].dataset.pinId, 10) === id);
    });

    clearFeatureHighlight();
    const pin = currentPins.find((item) => item.id === id);
    applyFeatureHighlight(pin);
  }

  function measurePins() {
    for (let i = 0; i < currentPins.length; i += 1) {
      const el = pinElements[i];
      pinWidths[i] = Math.max(120, el.offsetWidth || 180);
      pinHeights[i] = Math.max(LABEL_HEIGHT, el.offsetHeight || LABEL_HEIGHT);
    }
    pinsDirty = false;
  }

  function hideIndex(i) {
    pinElements[i].classList.add('is-occluded');
    pinElements[i].style.opacity = '0';
    pinElements[i].style.pointerEvents = 'none';
    svgPolylines[i].style.opacity = '0';
    svgAnchorDots[i].style.opacity = '0';
  }

  function showIndex(i, x, y, points, side) {
    const el = pinElements[i];
    el.classList.remove('is-occluded');
    el.classList.toggle('is-left', side === 'left');
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    el.style.opacity = '1';
    el.style.pointerEvents = 'auto';

    svgAnchorDots[i].setAttribute('cx', projected[i].anchorX);
    svgAnchorDots[i].setAttribute('cy', projected[i].anchorY);
    svgAnchorDots[i].style.opacity = '1';

    svgPolylines[i].setAttribute('points', points);
    svgPolylines[i].style.opacity = '1';
  }

  function update() {
    if (!currentPins.length || !currentLayerGroup) {
      hideAll();
      return;
    }

    const width = containerEl.clientWidth;
    const height = containerEl.clientHeight;
    if (width < 2 || height < 2) return;

    svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
    if (pinsDirty) measurePins();

    camera.getWorldDirection(cameraDirection);
    const occlusionTargets = currentOccluders.length > 0
      ? currentOccluders
      : (typeof getOcclusionTargets === 'function' ? getOcclusionTargets() : []);

    const visibleEntries = [];

    for (let i = 0; i < currentPins.length; i += 1) {
      const pin = currentPins[i];

      worldAnchor.copy(pin.position);
      currentLayerGroup.localToWorld(worldAnchor);

      // Behind the camera.
      rayDir.subVectors(worldAnchor, camera.position);
      if (rayDir.dot(cameraDirection) <= 0) {
        projected[i].visible = false;
        hideIndex(i);
        continue;
      }

      const distToCamera = rayDir.length();
      rayDir.normalize();
      raycaster.set(camera.position, rayDir);

      let isOccluded = false;
      if (occlusionTargets.length > 0) {
        const hits = raycaster.intersectObjects(occlusionTargets, true);
        if (hits.length > 0 && hits[0].distance < distToCamera - 0.12) {
          isOccluded = true;
        }
      }

      ndcVec.copy(worldAnchor).project(camera);
      if (ndcVec.z > 1 || isOccluded) {
        projected[i].visible = false;
        hideIndex(i);
        continue;
      }

      const anchorX = (ndcVec.x * 0.5 + 0.5) * width;
      const anchorY = (-(ndcVec.y * 0.5) + 0.5) * height;

      if (anchorX < 0 || anchorX > width || anchorY < 0 || anchorY > height) {
        projected[i].visible = false;
        hideIndex(i);
        continue;
      }

      projected[i].visible = true;
      projected[i].anchorX = anchorX;
      projected[i].anchorY = anchorY;
      projected[i].index = i;
      visibleEntries.push(projected[i]);
    }

    const { left, right } = partitionBySide(visibleEntries, width);

    const maxHeight = Math.max(
      LABEL_HEIGHT,
      ...pinHeights.slice(0, currentPins.length)
    );

    resolveLabelLane(left, { viewportHeight: height, labelHeight: maxHeight, gap: PIN_GAP, padding: EDGE_PADDING });
    resolveLabelLane(right, { viewportHeight: height, labelHeight: maxHeight, gap: PIN_GAP, padding: EDGE_PADDING });

    for (const entry of [...left, ...right]) {
      const i = entry.index;
      const side = entry.anchorX < width * 0.5 ? 'left' : 'right';
      const labelWidth = pinWidths[i];
      const labelHeight = pinHeights[i];
      const dir = side === 'left' ? -1 : 1;

      const labelX = side === 'left'
        ? EDGE_PADDING
        : width - labelWidth - EDGE_PADDING;
      const labelY = entry.labelY;

      // Marker sits on the side of the label that faces the model.
      const markerX = side === 'left'
        ? labelX + labelWidth - 12
        : labelX + 12;
      const markerY = labelY + labelHeight / 2;

      const elbowX = entry.anchorX + dir * 28;
      const approachX = markerX - dir * ANCHOR_INSET;
      const points = [
        `${entry.anchorX.toFixed(1)},${entry.anchorY.toFixed(1)}`,
        `${elbowX.toFixed(1)},${entry.anchorY.toFixed(1)}`,
        `${approachX.toFixed(1)},${markerY.toFixed(1)}`,
        `${markerX.toFixed(1)},${markerY.toFixed(1)}`
      ].join(' ');

      showIndex(i, labelX, labelY, points, side);
    }
  }

  function hideAll() {
    clearFeatureHighlight();
    for (let i = 0; i < MAX_PINS; i += 1) {
      pinElements[i].classList.add('is-occluded');
      pinElements[i].style.opacity = '0';
      pinElements[i].style.pointerEvents = 'none';
      svgPolylines[i].style.opacity = '0';
      svgAnchorDots[i].style.opacity = '0';
    }
  }

  return {
    setPins,
    highlightPin,
    update,
    onPinSelect: (cb) => { onPinSelectCallback = cb; },
    hideAll,
    getActivePin: () => activePinId
  };
}
