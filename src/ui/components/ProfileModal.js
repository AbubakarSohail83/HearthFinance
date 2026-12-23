import { CURRENCIES } from '../../config/constants.js';
import {
  clamp,
  escapeHtml,
  getActiveSalaryCycle,
  getCurrencyMeta,
  isValidIsoDate,
  validateNonNegativeAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { store } from '../../state/store.js';

export function renderProfileModal(state) {
  const profile = state.profile || {};
  const currency = profile.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);
  const activeCycle = getActiveSalaryCycle(profile);

  return `
    <div class="modal-backdrop" data-modal-backdrop="true">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="profile-modal-title">Profile &amp; Workspace Preferences</h2>
            <p class="secondary" style="font-size:0.85rem;margin-top:3px;">
              Changes sync securely to your private account profile.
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
                <input class="input num" id="prof-budget" name="monthlyBudgetGoal" type="number" min="0" max="1000000000" step="50" value="${escapeHtml(profile.monthlyBudgetGoal ?? 5200)}" required />
              </div>
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="prof-cycle-start">Salary Month Start Date</label>
              <input class="input num" id="prof-cycle-start" name="cycleStart" type="date" value="${escapeHtml(activeCycle.startDate)}" required />
            </div>
            <div class="field">
              <label for="prof-cycle-end">Salary Month End Date</label>
              <input class="input num" id="prof-cycle-end" name="cycleEnd" type="date" value="${escapeHtml(activeCycle.endDate)}" required />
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
              <strong style="font-size:0.84rem;display:inline-flex;align-items:center;gap:6px;">
                ${icon('lock', 14)} Account Isolation
              </strong>
              <span class="badge badge-emerald">Encrypted &amp; Private</span>
            </div>
            <p style="font-size:0.8rem;color:var(--ink-secondary);line-height:1.5;">
              Your budgets, daily expenses, wishlists, grocery lists, and tax plans are strictly scoped to your authenticated user ID via database Row-Level Security.
            </p>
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
      const monthlyBudgetGoal = Number(fd.get('monthlyBudgetGoal'));
      const theme = String(fd.get('theme') || 'light');
      const cycleStart = String(fd.get('cycleStart') || '');
      const cycleEnd = String(fd.get('cycleEnd') || '');

      if (!displayName || displayName.length > 80) {
        store.toast('Display name must be between 1 and 80 characters.', 'error');
        return;
      }
      if (!validateNonNegativeAmount(monthlyBudgetGoal)) {
        store.toast('Monthly budget goal must be between 0 and 1,000,000,000.', 'error');
        return;
      }
      if (!isValidIsoDate(cycleStart) || !isValidIsoDate(cycleEnd) || cycleEnd < cycleStart) {
        store.toast('Salary month end date must be on or after the start date.', 'error');
        return;
      }

      const existingDraft = store.state.profile?.allocatorDraft || {};
      const payday = clamp(Number(cycleStart.slice(8, 10)) || 1, 1, 28);

      await withSubmitLock(form, async () => {
        try {
          await store.updateProfile({
            displayName,
            currency,
            monthlyBudgetGoal,
            theme,
            allocatorDraft: {
              ...existingDraft,
              salaryCycle: { payday, startDate: cycleStart, endDate: cycleEnd },
            },
          });
          store.closeModal();
        } catch (err) {
          store.toast(err.message || 'Could not save preferences.', 'error');
        }
      });
    });
  }
}
