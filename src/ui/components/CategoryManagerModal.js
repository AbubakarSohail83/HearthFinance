import { CATEGORY_COLOR_SWATCHES, CATEGORY_ICONS } from '../../config/constants.js';
import {
  escapeHtml,
  formatCurrency,
  getCurrencyMeta,
  validateNonNegativeAmount,
  withSubmitLock,
} from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { store } from '../../state/store.js';

let draftCat = {
  editingId: null,
  name: '',
  color: CATEGORY_COLOR_SWATCHES[0].hex,
  icon: 'tag',
  monthlyLimit: '',
};

export function resetCategoryDraft() {
  draftCat = {
    editingId: null,
    name: '',
    color: CATEGORY_COLOR_SWATCHES[0].hex,
    icon: 'tag',
    monthlyLimit: '',
  };
}

export function renderCategoryManagerModal(state) {
  const currency = state.profile?.currency || 'SGD';
  const curMeta = getCurrencyMeta(currency);

  return `
    <div class="modal-backdrop" data-modal-backdrop="true">
      <div class="modal-panel modal-panel-lg" role="dialog" aria-modal="true" aria-labelledby="cat-modal-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="cat-modal-title">Manage Spending Categories</h2>
            <p class="secondary" style="font-size:0.85rem;margin-top:3px;">
              Customize icons, warm color tags, and monthly targets — or add your own custom categories.
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon-sm" data-action="close-modal" aria-label="Close">
            ${icon('x', 18)}
          </button>
        </div>

        <!-- Add / Edit Form -->
        <form id="cat-form" class="card-tinted" style="margin-bottom:20px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="section-label">${draftCat.editingId ? 'Editing Category' : 'New Custom Category'}</span>
            ${
              draftCat.editingId
                ? `<button type="button" class="link-btn" style="font-size:0.78rem;" id="cat-cancel-edit">Cancel edit</button>`
                : ''
            }
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="cat-name-input">Category Name</label>
              <input class="input" id="cat-name-input" type="text" maxlength="48" placeholder="e.g. Gym & Health, Pet Care, Subscriptions" value="${escapeHtml(draftCat.name)}" required />
            </div>
            <div class="field">
              <label for="cat-limit-input">Monthly Soft Limit (${escapeHtml(currency)}, optional)</label>
              <div class="input-prefix-wrap">
                <span class="input-prefix">${escapeHtml(curMeta.symbol)}</span>
                <input class="input num" id="cat-limit-input" type="number" min="0" max="1000000000" step="10" placeholder="No limit" value="${escapeHtml(draftCat.monthlyLimit)}" />
              </div>
            </div>
          </div>

          <div class="field">
            <label>Color Accent</label>
            <div class="swatch-grid">
              ${CATEGORY_COLOR_SWATCHES.map(
                (sw) => `
                <button type="button" class="swatch-btn ${draftCat.color === sw.hex ? 'active' : ''}" data-cat-color="${sw.hex}" style="background:${sw.hex};" title="${sw.name}" aria-label="${sw.name}"></button>
              `
              ).join('')}
            </div>
          </div>

          <div class="field">
            <label>Icon</label>
            <div class="icon-picker-grid">
              ${CATEGORY_ICONS.map(
                (ic) => `
                <button type="button" class="icon-pick-btn ${draftCat.icon === ic.key ? 'active' : ''}" data-cat-icon="${ic.key}" title="${ic.label}" aria-label="${ic.label}">
                  ${icon(ic.key, 17)}
                </button>
              `
              ).join('')}
            </div>
          </div>

          <div style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm">
              ${icon(draftCat.editingId ? 'check' : 'plus', 15)}
              <span>${draftCat.editingId ? 'Update Category' : 'Add Category'}</span>
            </button>
          </div>
        </form>

        <!-- Existing Categories List -->
        <div class="section-label" style="margin-bottom:10px;">Your Categories (${state.categories.length})</div>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:290px;overflow-y:auto;padding-right:4px;">
          ${state.categories
            .map(
              (cat) => `
            <div style="display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid var(--border);border-radius:12px;background:var(--bg-surface);">
              <div class="cat-icon-badge" style="width:34px;height:34px;background:${escapeHtml(cat.color)}1A;color:${escapeHtml(cat.color)};">
                ${icon(cat.icon, 16)}
              </div>
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <strong style="font-size:0.9rem;">${escapeHtml(cat.name)}</strong>
                  ${cat.isDefault ? '<span class="badge badge-neutral" style="font-size:0.68rem;">Default</span>' : '<span class="badge badge-emerald" style="font-size:0.68rem;">Custom</span>'}
                </div>
                <div style="font-size:0.76rem;color:var(--ink-muted);" class="num">
                  ${cat.monthlyLimit ? `Monthly target: ${formatCurrency(cat.monthlyLimit, currency, { decimals: 0 })}` : 'No monthly limit set'}
                </div>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-ghost btn-icon-sm" data-cat-edit="${escapeHtml(cat.id)}" title="Edit category">
                  ${icon('edit', 15)}
                </button>
                ${
                  !cat.isDefault
                    ? `<button type="button" class="btn btn-ghost btn-icon-sm" style="color:var(--terracotta);" data-cat-delete="${escapeHtml(cat.id)}" title="Delete custom category">
                        ${icon('trash', 15)}
                      </button>`
                    : ''
                }
              </div>
            </div>
          `
            )
            .join('')}
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-action="close-modal">Done</button>
        </div>
      </div>
    </div>
  `;
}

export function bindCategoryManagerEvents(root, state) {
  const nameInput = root.querySelector('#cat-name-input');
  const limitInput = root.querySelector('#cat-limit-input');

  if (nameInput) {
    nameInput.addEventListener('input', () => {
      draftCat.name = nameInput.value;
    });
  }
  if (limitInput) {
    limitInput.addEventListener('input', () => {
      draftCat.monthlyLimit = limitInput.value;
    });
  }

  root.querySelectorAll('[data-cat-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftCat.color = btn.getAttribute('data-cat-color');
      store.notify('modal');
    });
  });

  root.querySelectorAll('[data-cat-icon]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draftCat.icon = btn.getAttribute('data-cat-icon');
      store.notify('modal');
    });
  });

  const cancelEdit = root.querySelector('#cat-cancel-edit');
  if (cancelEdit) {
    cancelEdit.addEventListener('click', () => {
      resetCategoryDraft();
      store.notify('modal');
    });
  }

  root.querySelectorAll('[data-cat-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = state.categories.find((c) => c.id === btn.getAttribute('data-cat-edit'));
      if (!cat) return;
      draftCat = {
        editingId: cat.id,
        name: cat.name,
        color: cat.color,
        icon: cat.icon,
        monthlyLimit: cat.monthlyLimit !== null && cat.monthlyLimit !== undefined ? String(cat.monthlyLimit) : '',
      };
      store.notify('modal');
    });
  });

  root.querySelectorAll('[data-cat-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-cat-delete');
      try {
        await store.removeCategory(id);
        if (draftCat.editingId === id) resetCategoryDraft();
      } catch (err) {
        store.toast(err.message || 'Could not delete category.', 'error');
      }
    });
  });

  const form = root.querySelector('#cat-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (nameInput?.value || '').trim();
      const monthlyLimit = limitInput?.value ?? '';
      if (!name || name.length > 48) {
        store.toast('Category name must be between 1 and 48 characters.', 'error');
        return;
      }
      const dup = state.categories.some(
        (c) => c.id !== draftCat.editingId && c.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (dup) {
        store.toast(`A category named "${name}" already exists.`, 'error');
        return;
      }
      if (monthlyLimit !== '' && !validateNonNegativeAmount(monthlyLimit)) {
        store.toast('Monthly limit must be between 0 and 1,000,000,000.', 'error');
        return;
      }

      await withSubmitLock(form, async () => {
        try {
          if (draftCat.editingId) {
            await store.editCategory(draftCat.editingId, {
              name,
              color: draftCat.color,
              icon: draftCat.icon,
              monthlyLimit,
            });
          } else {
            await store.addCategory({
              name,
              type: 'expense',
              color: draftCat.color,
              icon: draftCat.icon,
              monthlyLimit,
            });
          }
          resetCategoryDraft();
        } catch (err) {
          store.toast(err.message || 'Could not save category.', 'error');
        }
      });
    });
  }
}
