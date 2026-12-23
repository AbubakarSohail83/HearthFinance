import { escapeHtml } from './format.js';

/**
 * Renders a subtle accessible `?` tooltip trigger that works on hover (desktop)
 * and tap/focus (mobile). Text is rendered by a single floating portal element
 * in `main.js` so tooltips never clip inside overflow cards or narrow viewports.
 */
export function tip(text, label = 'More info') {
  if (!text) return '';
  return `<button type="button" class="tip-trigger" data-tip="${escapeHtml(text)}" aria-label="${escapeHtml(label)}">?</button>`;
}

let activeTrigger = null;
let portalEl = null;

function ensurePortal() {
  if (!portalEl) {
    portalEl = document.createElement('div');
    portalEl.id = 'hearth-tooltip-portal';
    portalEl.className = 'tip-portal';
    portalEl.setAttribute('role', 'tooltip');
    document.body.appendChild(portalEl);
  }
  return portalEl;
}

function positionPortal(trigger) {
  const portal = ensurePortal();
  const text = trigger.getAttribute('data-tip');
  if (!text) return;

  portal.textContent = text;
  portal.classList.add('visible');

  const rect = trigger.getBoundingClientRect();
  const pRect = portal.getBoundingClientRect();
  const margin = 12;

  let left = rect.left + rect.width / 2 - pRect.width / 2;
  left = Math.max(margin, Math.min(window.innerWidth - pRect.width - margin, left));

  let top = rect.top - pRect.height - 10;
  if (top < margin) {
    top = rect.bottom + 10;
  }

  portal.style.left = `${Math.round(left)}px`;
  portal.style.top = `${Math.round(top)}px`;
}

export function hideTooltip() {
  activeTrigger = null;
  if (portalEl) {
    portalEl.classList.remove('visible');
  }
}

/**
 * Installs a single delegated global tooltip listener (zero per-element memory overhead).
 */
export function initGlobalTooltips() {
  document.addEventListener('pointerover', (e) => {
    const trigger = e.target.closest?.('[data-tip]');
    if (trigger && e.pointerType !== 'touch') {
      activeTrigger = trigger;
      positionPortal(trigger);
    }
  });

  document.addEventListener('pointerout', (e) => {
    const trigger = e.target.closest?.('[data-tip]');
    if (trigger && trigger === activeTrigger) {
      hideTooltip();
    }
  });

  document.addEventListener('focusin', (e) => {
    const trigger = e.target.closest?.('[data-tip]');
    if (trigger) {
      activeTrigger = trigger;
      positionPortal(trigger);
    }
  });

  document.addEventListener('focusout', (e) => {
    const trigger = e.target.closest?.('[data-tip]');
    if (trigger && trigger === activeTrigger) {
      hideTooltip();
    }
  });

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest?.('[data-tip]');
    if (trigger) {
      e.preventDefault();
      e.stopPropagation();
      if (activeTrigger === trigger && portalEl?.classList.contains('visible')) {
        hideTooltip();
      } else {
        activeTrigger = trigger;
        positionPortal(trigger);
      }
      return;
    }
    if (activeTrigger) hideTooltip();
  });

  window.addEventListener('scroll', hideTooltip, { passive: true });
  window.addEventListener('resize', hideTooltip, { passive: true });
}
