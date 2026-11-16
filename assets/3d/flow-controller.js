/**
 * AquaPave 3D Explorer — Deterministic Flow Controller
 * Single source of truth for flow simulation lifecycle.
 * Manages transitions between OFF, READY, RUNNING, and PAUSED states.
 */

export const FLOW_STATE = {
  OFF: 'OFF',
  READY: 'READY',
  RUNNING: 'RUNNING',
  PAUSED: 'PAUSED'
};

export function createFlowController({ onStateChange } = {}) {
  let currentState = FLOW_STATE.OFF;
  let currentSection = 0;
  const listeners = new Set();

  if (onStateChange) {
    listeners.add(onStateChange);
  }

  function notify(prevState) {
    listeners.forEach(fn => {
      try {
        fn(currentState, prevState, currentSection);
      } catch (err) {
        console.error('[FlowController] Error in subscriber:', err);
      }
    });
  }

  function setSection(index, jumpToSectionFn) {
    const prev = currentState;
    currentSection = index;

    if (index !== 8) {
      // Flow is only physically valid in Stage 8 (Operating System Flow Test)
      currentState = FLOW_STATE.OFF;
    } else {
      // Entering Stage 8: ready for user activation, never auto-plays
      if (currentState === FLOW_STATE.OFF) {
        currentState = FLOW_STATE.READY;
      }
    }

    if (currentState !== prev) {
      notify(prev);
    }
  }

  function toggleFlow(jumpToSectionFn) {
    const prev = currentState;

    if (currentSection !== 8) {
      // If triggered outside stage 8, navigate to stage 8 first and start running
      if (typeof jumpToSectionFn === 'function') {
        jumpToSectionFn(8);
      }
      currentSection = 8;
      currentState = FLOW_STATE.RUNNING;
    } else {
      if (currentState === FLOW_STATE.READY || currentState === FLOW_STATE.PAUSED) {
        currentState = FLOW_STATE.RUNNING;
      } else if (currentState === FLOW_STATE.RUNNING) {
        currentState = FLOW_STATE.PAUSED;
      } else {
        currentState = FLOW_STATE.RUNNING;
      }
    }

    notify(prev);
    return currentState;
  }

  function subscribe(fn) {
    listeners.add(fn);
    // Immediately emit current state to new subscriber
    fn(currentState, null, currentSection);
    return () => listeners.delete(fn);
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

