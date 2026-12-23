import { GOAL_CATEGORIES, GOAL_PRESETS } from '../../config/constants.js';
import {
  escapeHtml,
  getCurrencyMeta,
  validateNonNegativeAmount,
  validatePositiveAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { tip } from '../../utils/tooltips.js';
import { store } from '../../state/store.js';

export function renderGoalModal(state) {
  const editing = state.modal?.payload || null;
  const currency = state.profile?.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);

  const name = editing?.name || '';
  const horizon = editing?.horizon || 'short';
  const category = editing?.category || 'milestone';
  const targetAmount = editing?.targetAmount ?? '';
  const savedAmount = editing?.savedAmount ?? 0;
  const months = editing?.months ?? 12;

  return `
    <div class="modal-backdrop" data-modal-backdrop="true">
      <div class="modal-panel modal-panel-lg" role="dialog" aria-modal="true" aria-labelledby="goal-modal-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="goal-modal-title">${editing ? 'Edit Goal' : 'Add Financial Goal'}</h2>
            <p class="secondary" style="font-size:0.85rem;margin-top:3px;">
              Classify your goal as Short-Term or Long-Term and choose whether it is a Must-Have, Life Milestone, Wealth asset, or Want.
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-action="close-modal" aria-label="Close">
            ${icon('x', 18)}
          </button>
        </div>

        ${
          !editing
            ? `
          <div style="margin-bottom:16px;">
            <div class="section-label" style="margin-bottom:8px;">Quick Templates (Click to Prefill)</div>
            <div class="preset-strip">
              ${GOAL_PRESETS.map(
                (p, i) => `
                <button type="button" class="preset-chip" data-goal-preset="${i}">+ ${escapeHtml(p.name)}</button>
              `
              ).join('')}
            </div>
          </div>
        `
            : ''
        }

        <form id="goal-modal-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field">
            <label for="gm-name">Goal Name</label>
            <input class="input" id="gm-name" name="name" type="text" maxlength="90" placeholder="e.g. Marriage / Wedding Fund, Emergency Fund, New Laptop" value="${escapeHtml(name)}" required />
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="gm-horizon">
                Time Horizon ${tip('Short-Term goals are typically 0–24 months (keep safe in cash/savings). Long-Term goals are 2+ years (can be invested for growth).')}
              </label>
              <select class="select" id="gm-horizon" name="horizon">
                <option value="short" ${horizon === 'short' ? 'selected' : ''}>Short-Term (0–24 months)</option>
                <option value="long" ${horizon === 'long' ? 'selected' : ''}>Long-Term (2+ years)</option>
              </select>
            </div>

            <div class="field">
              <label for="gm-cat">
                Goal Type ${tip('Must-Have = essential safety; Life Milestone = marriage, home, family; Wealth = investing/retirement; Want = travel, tech, lifestyle.')}
              </label>
              <select class="select" id="gm-cat" name="category">
                ${GOAL_CATEGORIES.map(
                  (c) => `<option value="${c.id}" ${category === c.id ? 'selected' : ''}>${escapeHtml(c.label)}</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <div class="form-grid-3">
            <div class="field">
              <label for="gm-target">Target Amount (${escapeHtml(currency)})</label>
              <div class="input-prefix-wrap">
                <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                <input class="input num" id="gm-target" name="targetAmount" type="number" min="1" max="1000000000" step="10" placeholder="10000" value="${escapeHtml(targetAmount)}" required />
              </div>
            </div>

            <div class="field">
              <label for="gm-saved">Saved So Far (${escapeHtml(currency)})</label>
              <div class="input-prefix-wrap">
                <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                <input class="input num" id="gm-saved" name="savedAmount" type="number" min="0" max="1000000000" step="10" value="${escapeHtml(savedAmount)}" />
              </div>
            </div>

            <div class="field">
              <label for="gm-months">
                Target Months ${tip('How many months from now you want to reach this goal. Helps calculate your monthly saving pace.')}
              </label>
              <input class="input num" id="gm-months" name="months" type="number" min="1" max="360" value="${escapeHtml(months)}" required />
            </div>
          </div>

          <div class="modal-footer" style="justify-content:space-between;">
            <div>
              ${
                editing
                  ? `<button type="button" class="btn btn-danger btn-sm" id="gm-delete">${icon('trash', 15)} Delete</button>`
                  : ''
              }
            </div>
            <div style="display:flex;gap:10px;">
              <button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>
              <button type="submit" class="btn btn-primary">${editing ? 'Save Goal' : 'Create Goal'}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function bindGoalModalEvents(root, state) {
  const editing = state.modal?.payload || null;

  root.querySelectorAll('[data-goal-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = GOAL_PRESETS[Number(btn.getAttribute('data-goal-preset'))];
      if (!preset) return;
      const setVal = (id, v) => {
        const el = root.querySelector(`#${id}`);
        if (el) el.value = String(v);
      };
      setVal('gm-name', preset.name);
      setVal('gm-horizon', preset.horizon);
      setVal('gm-cat', preset.category);
      setVal('gm-target', preset.targetAmount);
      setVal('gm-months', preset.months);
    });
  });

  const form = root.querySelector('#goal-modal-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const name = String(fd.get('name') || '').trim();
      const targetAmount = Number(fd.get('targetAmount'));
      const savedAmount = Math.max(0, Number(fd.get('savedAmount') || 0));
      const months = Math.max(1, Number(fd.get('months') || 12));

      if (!name || name.length > 90) {
        store.toast('Goal name must be between 1 and 90 characters.', 'error');
        return;
      }
      if (!validatePositiveAmount(targetAmount)) {
        store.toast('Target amount must be between 1 and 1,000,000,000.', 'error');
        return;
      }
      if (!validateNonNegativeAmount(savedAmount)) {
        store.toast('Saved amount must be between 0 and 1,000,000,000.', 'error');
        return;
      }
      if (!Number.isFinite(months) || months < 1 || months > 360) {
        store.toast('Target timeline must be between 1 and 360 months.', 'error');
        return;
      }

      await withSubmitLock(form, async () => {
        try {
          await store.upsertGoal({
            ...(editing ? { id: editing.id } : {}),
            name,
            horizon: String(fd.get('horizon') || 'short'),
            category: String(fd.get('category') || 'milestone'),
            targetAmount,
            savedAmount,
            months,
          });
          store.closeModal();
        } catch (err) {
          store.toast(err.message || 'Could not save goal.', 'error');
        }
      });
    });
  }

  root.querySelector('#gm-delete')?.addEventListener('click', async (e) => {
    if (!editing) return;
    await withSubmitLock(e.currentTarget, async () => {
      try {
        await store.removeGoal(editing.id);
        store.closeModal();
      } catch (err) {
        store.toast(err.message || 'Could not delete goal.', 'error');
      }
    });
  });
}
