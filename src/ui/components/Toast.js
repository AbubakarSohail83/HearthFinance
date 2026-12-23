import { escapeHtml } from '../../utils/format.js';

export function renderToasts(toasts = []) {
  if (!toasts.length) return '';
  return `
    <div class="toast-stack" role="status" aria-live="polite">
      ${toasts
        .map(
          (t) => `
        <div class="toast toast-${escapeHtml(t.tone || 'success')}">
          <span class="toast-dot"></span>
          <span>${escapeHtml(t.message)}</span>
        </div>
      `
        )
        .join('')}
    </div>
  `;
}
