/**
 * AquaPave 3D Explorer — Deterministic Flow Controller
 *
 * Single source of truth for the water-flow lifecycle. The controller is
 * intentionally pure: it knows nothing about Three.js, particles, or the DOM.
 * `main.js` subscribes and applies the state to the particle system and HUD.
 *
 * States:
 *   OFF     — simulation is stopped and reset.
 *   READY   — Section 8 is active; particles are primed at the surface.
 *   RUNNING — simulation is advancing.
 *   PAUSED  — simulation is frozen in place and still visible.
 *
 * Transition rules:
 *   enter section 8       OFF -> READY
 *   enter any other stage any -> OFF
 *   toggle at section 8   READY|PAUSED -> RUNNING, RUNNING -> PAUSED
 *   toggle outside 8      navigate to section 8; do not auto-start
 */

export const FLOW_STATE = Object.freeze({
  OFF: 'OFF',
  READY: 'READY',
  RUNNING: 'RUNNING',
  PAUSED: 'PAUSED'
});

export function createFlowController({ onStateChange } = {}) {
  let currentState = FLOW_STATE.OFF;
  let currentSection = 0;
  const listeners = new Set();

  if (typeof onStateChange === 'function') {
    listeners.add(onStateChange);
  }

  function notify(previousState) {
    const snapshot = {
      state: currentState,
      previousState,
      section: currentSection
    };
    listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch (error) {
        console.error('[FlowController] Subscriber failed:', error);
      }
    });
  }

  function setSection(index) {
    const previousState = currentState;
    currentSection = index;

    if (index === 8) {
      if (currentState === FLOW_STATE.OFF) {
        currentState = FLOW_STATE.READY;
      }
    } else {
      currentState = FLOW_STATE.OFF;
    }

    if (currentState !== previousState) {
      notify(previousState);
    }
    return currentState;
  }

  function toggleFlow(jumpToSection) {
    // Outside the flow stage the control is a navigation action. It never
    // auto-starts the simulation while smooth-scrolling through sections 1-7.
    if (currentSection !== 8) {
      if (typeof jumpToSection === 'function') {
        jumpToSection(8);
      }
      return currentState;
    }

    const previousState = currentState;

    if (currentState === FLOW_STATE.READY || currentState === FLOW_STATE.PAUSED) {
      currentState = FLOW_STATE.RUNNING;
    } else if (currentState === FLOW_STATE.RUNNING) {
      currentState = FLOW_STATE.PAUSED;
    } else {
      // Defensive recovery if Section 8 becomes active without the
      // ScrollTrigger notification (for example, a restored scroll position).
      currentState = FLOW_STATE.READY;
    }

    if (currentState !== previousState) {
      notify(previousState);
    }
    return currentState;
  }

  function subscribe(listener) {
    listeners.add(listener);
    listener({
      state: currentState,
      previousState: null,
      section: currentSection
    });
    return () => listeners.delete(listener);
  }

  return {
    getState: () => currentState,
    getSection: () => currentSection,
    setSection,
    toggleFlow,
    subscribe,
    FLOW_STATE
  };
}
