/**
 * AquaPave 3D-to-2D Callout Pin Projector
 * Projects 3D anchor coordinates onto an overlay SVG and HTML layer.
 * Features anchored SVG leader lines and camera-to-anchor raycast occlusion culling.
 */

import * as THREE from './vendor/three.module.js';

export function createPinProjector(containerEl, camera, getOcclusionTargets) {
  let pinsContainer = document.getElementById('pins-overlay');
  if (!pinsContainer) {
    pinsContainer = document.createElement('div');
    pinsContainer.id = 'pins-overlay';
    containerEl.appendChild(pinsContainer);
  }

  // Create SVG element for leader lines
  let svgEl = document.getElementById('leader-lines-svg');
  if (!svgEl) {
    svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgEl.id = 'leader-lines-svg';
    svgEl.setAttribute('aria-hidden', 'true');
    pinsContainer.appendChild(svgEl);
  }

  const MAX_PINS = 4;
  const pinElements = [];
  const svgPolylines = [];
  const svgAnchorDots = [];

  for (let i = 0; i < MAX_PINS; i++) {
    // SVG Anchor dot on 3D surface
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('r', '3.5');
    dot.setAttribute('class', 'leader-dot');
    svgEl.appendChild(dot);
    svgAnchorDots.push(dot);

    // SVG Polyline
    const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    polyline.setAttribute('class', 'leader-line');
    svgEl.appendChild(polyline);
    svgPolylines.push(polyline);

    // HTML Callout card / label
    const el = document.createElement('button');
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
  let onPinSelectCallback = null;
  const raycaster = new THREE.Raycaster();
  const worldAnchor = new THREE.Vector3();
  const ndcVec = new THREE.Vector3();
  const rayDir = new THREE.Vector3();

  pinElements.forEach(el => {
    el.addEventListener('click', () => {
      const pinId = parseInt(el.dataset.pinId, 10);
      highlightPin(pinId);
      if (onPinSelectCallback) onPinSelectCallback(pinId);
    });
  });

  function setPins(pins, layerGroup) {
    currentPins = pins || [];
    currentLayerGroup = layerGroup;

    for (let i = 0; i < MAX_PINS; i++) {
      if (i < currentPins.length) {
        const pin = currentPins[i];
        pinElements[i].querySelector('.pin-tooltip').textContent = pin.name || `Point ${pin.id}`;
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
    pinElements.forEach(el => {
      el.classList.toggle('active', parseInt(el.dataset.pinId, 10) === id);
    });
    for (let i = 0; i < MAX_PINS; i++) {
      const isActive = parseInt(pinElements[i].dataset.pinId, 10) === id;
      svgPolylines[i].classList.toggle('active', isActive);
      svgAnchorDots[i].classList.toggle('active', isActive);
    }
  }

  function update() {
    if (!currentPins.length || !currentLayerGroup) {
      hideAll();
      return;
    }

    const width = containerEl.clientWidth;
    const height = containerEl.clientHeight;
    svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const occlusionTargets = typeof getOcclusionTargets === 'function' ? getOcclusionTargets() : [];

    for (let i = 0; i < currentPins.length; i++) {
      const pin = currentPins[i];

      // Convert local coordinate to world space
      worldAnchor.copy(pin.position);
      currentLayerGroup.localToWorld(worldAnchor);

      // Check distance & raycast occlusion
      const distToCamera = camera.position.distanceTo(worldAnchor);
      rayDir.subVectors(worldAnchor, camera.position).normalize();
      raycaster.set(camera.position, rayDir);

      let isOccluded = false;
      if (occlusionTargets.length > 0) {
        const hits = raycaster.intersectObjects(occlusionTargets, true);
        if (hits.length > 0 && hits[0].distance < distToCamera - 0.12) {
          isOccluded = true;
        }
      }

      // Project onto normalized device coordinates [-1, 1]
      ndcVec.copy(worldAnchor).project(camera);

      // Clip if behind camera or occluded
      if (ndcVec.z > 1.0 || isOccluded) {
        pinElements[i].style.opacity = '0';
        pinElements[i].style.pointerEvents = 'none';
        svgPolylines[i].style.opacity = '0';
        svgAnchorDots[i].style.opacity = '0';
        continue;
      }

      // Convert NDC to screen pixels
      const x1 = (ndcVec.x * 0.5 + 0.5) * width;
      const y1 = (-(ndcVec.y * 0.5) + 0.5) * height;

      // Screen boundary check
      if (x1 < 20 || x1 > width - 20 || y1 < 20 || y1 > height - 20) {
        pinElements[i].style.opacity = '0';
        pinElements[i].style.pointerEvents = 'none';
        svgPolylines[i].style.opacity = '0';
        svgAnchorDots[i].style.opacity = '0';
        continue;
      }

      // Determine leader line elbow offset (orient toward nearest margin)
      const isLeftSide = x1 < width * 0.5;
      const elbowX = isLeftSide ? x1 - 32 : x1 + 32;
      const elbowY = y1 - 22;

      // Anchor dot
      svgAnchorDots[i].setAttribute('cx', x1);
      svgAnchorDots[i].setAttribute('cy', y1);
      svgAnchorDots[i].style.opacity = '1';

      // Polyline points: "x1,y1 elbowX,elbowY"
      svgPolylines[i].setAttribute('points', `${x1},${y1} ${elbowX},${elbowY}`);
      svgPolylines[i].style.opacity = '1';

      // Place badge pill at elbow point
      pinElements[i].style.transform = `translate3d(${elbowX}px, ${elbowY}px, 0)`;
      pinElements[i].style.opacity = '1';
      pinElements[i].style.pointerEvents = 'auto';
    }
  }

  function hideAll() {
    for (let i = 0; i < MAX_PINS; i++) {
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
    hideAll
  };
}
