import { CURRENCIES } from '../../config/constants.js';
import { authService } from '../../services/authService.js';
import { escapeHtml, getCurrencyMeta } from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { store } from '../../state/store.js';

export function renderProfileModal(state) {
  const profile = state.profile || {};
  const isLive = authService.isLiveMode() && !state.user?.isDemo;
  const currency = profile.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);

  return `
    <div class="modal-backdrop" data-modal-backdrop="true">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="profile-modal-title">Profile &amp; Workspace Preferences</h2>
            <p class="secondary" style="font-size:0.85rem;margin-top:3px;">
              Changes sync to your user profile in Supabase Postgres.
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-action="close-modal" aria-label="Close">
            ${icon('x', 18)}
          </button>
        </div>

        <form id="profile-form" style="display:flex;flex-direction:column;gap:15px;">
          <div class="field">
            <label for="prof-name">Display Name</label>
            <input class="input" id="prof-name" name="displayName" type="text" maxlength="80" value="${escapeHtml(profile.displayName || '')}" required />
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="prof-currency">Display Currency</label>
              <select class="select" id="prof-currency" name="currency">
                ${CURRENCIES.map(
                  (c) => `<option value="${c.code}" ${c.code === currency ? 'selected' : ''}>${c.code} (${c.symbol})</option>`
                ).join('')}
              </select>
            </div>
            <div class="field">
              <label for="prof-budget">Monthly Budget Goal</label>
              <div class="input-prefix-wrap">
                <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                <input class="input num" id="prof-budget" name="monthlyBudgetGoal" type="number" min="0" step="50" value="${escapeHtml(profile.monthlyBudgetGoal ?? 5400)}" required />
              </div>
            </div>
          </div>

          <div class="field">
            <label for="prof-theme">Theme Appearance</label>
            <select class="select" id="prof-theme" name="theme">
              <option value="light" ${state.theme === 'light' ? 'selected' : ''}>Warm Editorial Light</option>
              <option value="dark" ${state.theme === 'dark' ? 'selected' : ''}>Smoked Walnut Dark</option>
            </select>
          </div>

          <div class="card-tinted">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <strong style="font-size:0.84rem;">Storage Backend</strong>
              <span class="badge ${isLive ? 'badge-emerald' : 'badge-amber'}">${isLive ? 'Supabase Postgres Live' : 'Local Demo Sandbox'}</span>
            </div>
            <p style="font-size:0.8rem;color:var(--ink-secondary);line-height:1.5;">
              ${
                isLive
                  ? 'Connected live to Supabase Authentication & PostgreSQL with strict per-user Row-Level Security.'
                  : 'Currently viewing local SGD sample data in your browser. Sign out and create or log in with a real account to save to your live Supabase database.'
              }
            </p>
            ${
              !isLive && state.user?.isDemo
                ? `<div style="margin-top:12px;">
                    <button type="button" class="btn btn-secondary btn-sm" id="btn-reset-demo">
                      ${icon('refresh', 14)} <span>Restore Sample Demo Data</span>
                    </button>
                  </div>`
                : ''
            }
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Preferences</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function bindProfileModalEvents(root) {
  const form = root.querySelector('#profile-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const displayName = String(fd.get('displayName') || '').trim();
      const currency = String(fd.get('currency') || 'SGD');
      const monthlyBudgetGoal = Math.max(0, Number(fd.get('monthlyBudgetGoal') || 0));
      const theme = String(fd.get('theme') || 'light');

      if (!displayName) {
        store.toast('Display name cannot be empty.', 'error');
        return;
      }

      await store.updateProfile({ displayName, currency, monthlyBudgetGoal, theme });
      store.closeModal();
    });
  }

  const resetBtn = root.querySelector('#btn-reset-demo');
  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      await store.resetDemoWorkspace();
      store.closeModal();
    });
  }
}
