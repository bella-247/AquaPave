/**
 * Flow HUD adapter — translates flow-controller state into accessible DOM.
 */

import { FLOW_STATE } from './flow-controller.js';

const COPY = Object.freeze({
  [FLOW_STATE.OFF]: {
    label: 'Go to Flow Test',
    title: 'Jump to the full treatment-train flow test',
    status: 'Flow: Off',
    dot: ''
  },
  [FLOW_STATE.READY]: {
    label: 'Start Water Flow',
    title: 'Show water moving through the full treatment path',
    status: 'Flow: Ready',
    dot: 'is-ready'
  },
  [FLOW_STATE.RUNNING]: {
    label: 'Pause Water Flow',
    title: 'Pause the water-flow simulation',
    status: 'Flow: Running',
    dot: 'is-running'
  },
  [FLOW_STATE.PAUSED]: {
    label: 'Resume Water Flow',
    title: 'Resume the water-flow simulation',
    status: 'Flow: Paused',
    dot: 'is-paused'
  }
});

export function createFlowHud({ button, statusText, statusDot } = {}) {
  function update({ state, section }) {
    const copy = COPY[state] || COPY[FLOW_STATE.OFF];
    const atFlowStage = section === 8;
    const label = state === FLOW_STATE.OFF && !atFlowStage
      ? COPY[FLOW_STATE.OFF].label
      : copy.label;

    if (button) {
      const labelEl = button.querySelector('.btn-label');
      if (labelEl) {
        labelEl.textContent = label;
      } else {
        button.textContent = label;
      }
      button.classList.toggle('is-active', state === FLOW_STATE.RUNNING);
      button.setAttribute('aria-pressed', state === FLOW_STATE.RUNNING ? 'true' : 'false');
      button.dataset.flowState = state;
      button.title = copy.title;
    }

    if (statusText) {
      statusText.textContent = copy.status;
    }

    if (statusDot) {
      statusDot.className = `ctrl-indicator ${copy.dot}`.trim();
    }
  }

  return { update };
}
