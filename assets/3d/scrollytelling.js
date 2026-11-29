/**
 * AquaPave GSAP ScrollTrigger Scrollytelling Engine
 * Coordinates camera motions, vertical layer explosion, layer isolation/dimming,
 * and 3D pin registration across the 8 scroll sections.
 */

import * as THREE from './vendor/three.module.js';
import { ASSEMBLED_Y, EXPLODED_Y, CAMERA_PRESETS } from './prototype-layout.js';

const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;

if (gsap && ScrollTrigger && typeof gsap.registerPlugin === 'function') {
  gsap.registerPlugin(ScrollTrigger);
}

export function createScrollytellingController({
  camera,
  controls,
  layers,
  containmentCase,
  pinProjector,
  particleSystem,
  flowController,
  isFreeOrbit
}) {
  const assembledY = ASSEMBLED_Y;
  const explodedY = EXPLODED_Y;
  const reducedMotion = typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Camera preset positions
  const defaultCamPos = new THREE.Vector3(
    CAMERA_PRESETS.overview.position.x,
    CAMERA_PRESETS.overview.position.y,
    CAMERA_PRESETS.overview.position.z
  );
  const defaultTarget = new THREE.Vector3(
    CAMERA_PRESETS.overview.target.x,
    CAMERA_PRESETS.overview.target.y,
    CAMERA_PRESETS.overview.target.z
  );

  // Target values to animate towards
  const currentCamPos = defaultCamPos.clone();
  const currentCamTarget = defaultTarget.clone();

  let activeSectionIndex = 0;

  // Initialize all layers to assembled position
  layers.forEach((layer, idx) => {
    layer.group.position.y = assembledY[idx];
    layer.group.scale.set(1, 1, 1);
  });

  // Helper for resilient animation with or without GSAP
  function animateTo(target, props) {
    if (reducedMotion) {
      const cleanProps = { ...props };
      delete cleanProps.onUpdate;
      delete cleanProps.duration;
      delete cleanProps.ease;
      delete cleanProps.delay;
      Object.assign(target, cleanProps);
      if (props.onUpdate) props.onUpdate();
      return null;
    }
    if (gsap && typeof gsap.to === 'function') {
      return gsap.to(target, props);
    }
    const cleanProps = { ...props };
    const onUpdate = cleanProps.onUpdate;
    delete cleanProps.onUpdate;
    delete cleanProps.duration;
    delete cleanProps.ease;
    delete cleanProps.delay;
    Object.assign(target, cleanProps);
    if (onUpdate) onUpdate();
  }

  // 2. Setup ScrollTriggers for each section (with IntersectionObserver fallback)
  const sections = document.querySelectorAll('.narrative-section');
  const stageCounter = document.getElementById('stage-indicator');

  if (ScrollTrigger && typeof ScrollTrigger.create === 'function') {
    sections.forEach((sectionEl, sectionIndex) => {
      ScrollTrigger.create({
        trigger: sectionEl,
        start: 'top 50%',
        end: 'bottom 50%',
        onEnter: () => activateSection(sectionIndex),
        onEnterBack: () => activateSection(sectionIndex)
      });
    });
  } else if (typeof IntersectionObserver !== 'undefined') {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const idx = parseInt(entry.target.dataset.section, 10);
          if (!isNaN(idx)) activateSection(idx);
        }
      });
    }, { threshold: 0.4 });
    sections.forEach(sec => observer.observe(sec));
  }

  const stageNames = [
    'Assembled Model',
    'Pervious Concrete Slab',
    'Choker Course & Geotextile',
    'Silica Sand Filter Bed',
    'Activated Carbon Adsorption',
    'Volcanic Pumice Mineral Bed',
    'Perforated Underdrain',
    'Gravity Oil Separator',
    'Flow Simulation Test'
  ];

  function activateSection(index) {
    activeSectionIndex = index;

    if (flowController) {
      flowController.setSection(index, jumpToSection);
    }

    // Update Top-Bar Stage Counter
    if (stageCounter) {
      stageCounter.textContent = index < 10 ? `0${index}` : `${index}`;
    }

    const stageTitle = document.getElementById('stage-name-display');
    if (stageTitle && stageNames[index]) {
      stageTitle.textContent = stageNames[index];
    }

    // Highlight active card on left stream
    sections.forEach((sec, idx) => {
      if (idx === index) {
        sec.classList.add('is-active');
      } else {
        sec.classList.remove('is-active');
      }
    });

    // Highlight active scrubber button
    document.querySelectorAll('.scrubber-btn, .pipeline-step').forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === index);
    });

    if (index === 0) {
      // SECTION 0: Assembled Prototype View
      pinProjector.hideAll();
      containmentCase.setOpacity(1.0);

      layers.forEach((layer, idx) => {
        animateTo(layer.group.position, { y: assembledY[idx], duration: 1.2, ease: 'power2.out' });
        animateTo(layer.group.scale, { x: 1, y: 1, z: 1, duration: 0.8 });
        layer.setHighlight(false);
        layer.setOpacity(1.0);
      });

      animateCamera(defaultCamPos, defaultTarget);
    } else if (index >= 1 && index <= 7) {
      // SECTIONS 1 to 7: Individual Layer Deep-Dive
      const activeLayerIdx = index - 1;
      const activeLayer = layers[activeLayerIdx];

      containmentCase.setOpacity(0.0); // Hide outer casing during explosion

      // Separate layers into exploded positions
      layers.forEach((layer, idx) => {
        animateTo(layer.group.position, { y: explodedY[idx], duration: 1.0, ease: 'power2.out' });

        if (idx === activeLayerIdx) {
          // Highlight active layer: scale up 1.08x, full opacity, teal glow
          animateTo(layer.group.scale, { x: 1.08, y: 1.08, z: 1.08, duration: 0.6 });
          layer.setHighlight(true);
        } else {
          // Dim non-active layers
          animateTo(layer.group.scale, { x: 1, y: 1, z: 1, duration: 0.6 });
          layer.setHighlight(false);
          layer.setOpacity(0.2);
        }
      });

      // Camera focuses smoothly on the active layer's exploded position
      const layerTargetY = explodedY[activeLayerIdx];
      const targetCamPos = new THREE.Vector3(6.5, layerTargetY + 1.8, 7.8);
      const targetLookAt = new THREE.Vector3(0, layerTargetY, 0);
      animateCamera(targetCamPos, targetLookAt);

      // Register active 3D pins for 2D screen tracking.
      // Only the active layer's declared solid meshes participate in
      // occlusion testing, so dimmed layers and line segments cannot
      // produce false occlusions.
      pinProjector.setPins(
        activeLayer.localPins,
        activeLayer.group,
        activeLayer.occluders || [],
        activeLayer
      );
    } else if (index === 8) {
      // SECTION 8: Reassembly & Full Flow Simulation Ready (Activated via HUD button)
      pinProjector.hideAll();
      containmentCase.setOpacity(0.7);

      layers.forEach((layer, idx) => {
        animateTo(layer.group.position, { y: assembledY[idx], duration: 1.2, ease: 'power2.inOut' });
        animateTo(layer.group.scale, { x: 1, y: 1, z: 1, duration: 0.8 });
        layer.setHighlight(false);
        layer.setOpacity(1.0);
      });

      // Camera draws back to view the entire assembled operation,
      // including the external separator below the casing.
      const endCamPos = new THREE.Vector3(
        CAMERA_PRESETS.flow.position.x,
        CAMERA_PRESETS.flow.position.y,
        CAMERA_PRESETS.flow.position.z
      );
      const endTarget = new THREE.Vector3(
        CAMERA_PRESETS.flow.target.x,
        CAMERA_PRESETS.flow.target.y,
        CAMERA_PRESETS.flow.target.z
      );
      animateCamera(endCamPos, endTarget);
    }
  }

  function animateCamera(targetPos, targetLookAt, duration = 1.1) {
    // Free orbit owns the camera. Scroll-driven camera tweens must never
    // fight OrbitControls.
    if (isFreeOrbit && isFreeOrbit()) {
      currentCamPos.copy(camera.position);
      currentCamTarget.copy(controls ? controls.target : currentCamTarget);
      return;
    }

    animateTo(currentCamPos, {
      x: targetPos.x,
      y: targetPos.y,
      z: targetPos.z,
      duration,
      ease: 'power2.out',
      onUpdate: () => {
        camera.position.copy(currentCamPos);
      }
    });

    animateTo(currentCamTarget, {
      x: targetLookAt.x,
      y: targetLookAt.y,
      z: targetLookAt.z,
      duration,
      ease: 'power2.out',
      onUpdate: () => {
        if (controls) controls.target.copy(currentCamTarget);
        camera.lookAt(currentCamTarget);
      }
    });
  }

  function jumpToSection(idx) {
    const targetEl = document.querySelector(`.narrative-section[data-section="${idx}"]`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }

  function cancelCameraTweens() {
    if (gsap && typeof gsap.killTweensOf === 'function') {
      gsap.killTweensOf(currentCamPos);
      gsap.killTweensOf(currentCamTarget);
    }
  }

  function syncCameraState() {
    cancelCameraTweens();
    currentCamPos.copy(camera.position);
    currentCamTarget.copy(controls ? controls.target : currentCamTarget);
  }

  return {
    activateSection,
    jumpToSection,
    cancelCameraTweens,
    syncCameraState,
    getActiveSection: () => activeSectionIndex
  };
}

