import { authService } from '../../services/authService.js';
import { CURRENCIES } from '../../config/constants.js';
import { escapeHtml } from '../../utils/format.js';
import { icon } from '../../utils/icons.js';
import { store } from '../../state/store.js';

let authMode = 'login'; // 'login' | 'signup' | 'reset' | 'confirm-sent'
let pendingConfirmEmail = '';
let authError = '';
let authSuccess = '';
let authSubmitting = false;

export function resetAuthView() {
  authMode = 'login';
  authError = '';
  authSuccess = '';
  authSubmitting = false;
}

export function renderAuthPage(state) {
  const isLive = authService.isLiveMode();
  const isDark = state.theme === 'dark';
  const isRecovery = Boolean(state.passwordRecovery);

  const heading = isRecovery
    ? 'Choose a new password'
    : authMode === 'confirm-sent'
    ? 'Check your inbox'
    : authMode === 'signup'
    ? 'Create your private ledger'
    : authMode === 'reset'
    ? 'Reset your password'
    : 'Welcome back';

  const subtext = isRecovery
    ? 'Your password reset link is verified. Enter a new password for your Hearth account.'
    : authMode === 'confirm-sent'
    ? `We sent a confirmation link to ${pendingConfirmEmail}. Click the link in your email to activate your account, then sign in.`
    : authMode === 'signup'
    ? 'Start tracking daily expenses, groceries, remittances, and tax-aware salary splits.'
    : authMode === 'reset'
    ? 'Enter your email address and we will send a password recovery link.'
    : 'Sign in to access your protected budgeting and wealth workspace.';

  return `
    <div class="auth-layout">
      <section class="auth-editorial">
        <div class="auth-editorial-inner">
          <div style="display:flex;align-items:center;gap:12px;">
            <div class="brand-mark" style="background:#3EA580;color:#141311;">H</div>
            <div>
              <div class="brand-name" style="color:#F4EFE6;">Hearth</div>
              <div class="brand-tag" style="color:rgba(244,239,230,0.62);">Personal Budgeting &amp; Expat Wealth</div>
            </div>
          </div>

          <h1 class="auth-headline">
            Calm clarity for every <em>paycheck</em>, grocery run, and transfer home.
          </h1>
          <p class="auth-subcopy">
            Built for internationally mobile professionals balancing local living costs, progressive residency taxes, family remittances, and long-term wealth goals.
          </p>

          <div class="auth-preview-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <span style="font-size:0.75rem;letter-spacing:0.08em;text-transform:uppercase;color:rgba(244,239,230,0.65);font-weight:600;">
                Sample Singapore Expat Split
              </span>
              <span class="badge" style="background:rgba(62,165,128,0.22);color:#9EE0C5;">Zero-Based Plan</span>
            </div>
            <div class="auth-preview-grid">
              <div class="auth-preview-stat">
                <span>Monthly Salary</span>
                <strong class="num">S$ 9,000</strong>
              </div>
              <div class="auth-preview-stat">
                <span>Est. Take-Home</span>
                <strong class="num" style="color:#9EE0C5;">S$ 8,452</strong>
              </div>
              <div class="auth-preview-stat">
                <span>Locked PF + Match</span>
                <strong class="num" style="color:#E4B66D;">S$ 900/mo</strong>
              </div>
            </div>
          </div>
        </div>

        <div class="auth-editorial-inner" style="display:flex;align-items:center;gap:10px;font-size:0.8rem;color:rgba(244,239,230,0.62);margin-top:36px;">
          ${icon('lock', 15)}
          <span>Strict per-user Supabase Postgres RLS &bull; Private by architecture</span>
        </div>
      </section>

      <section class="auth-form-pane">
        <div class="auth-top-controls">
          <span class="badge ${isLive ? 'badge-emerald' : 'badge-amber'}">
            <span class="mode-dot ${isLive ? 'live' : ''}"></span>
            ${isLive ? 'Supabase Live' : 'Local Demo Mode'}
          </span>
          <button type="button" class="btn btn-secondary btn-icon" data-action="toggle-theme" title="Toggle theme" aria-label="Toggle Light or Dark mode">
            ${icon(isDark ? 'sun' : 'moon', 17)}
          </button>
        </div>

        <div class="auth-card">
          <h2 class="auth-card-title">${heading}</h2>
          <p class="auth-card-sub">${escapeHtml(subtext)}</p>

          ${
            authError
              ? `<div class="alert-box alert-terracotta" style="margin-top:18px;">
                  ${icon('alert', 17)}
                  <span>${escapeHtml(authError)}</span>
                </div>`
              : ''
          }

          ${
            authSuccess
              ? `<div class="alert-box alert-emerald" style="margin-top:18px;">
                  ${icon('check', 17)}
                  <span>${escapeHtml(authSuccess)}</span>
                </div>`
              : ''
          }

          ${
            isRecovery
              ? `
            <form class="auth-form" id="recovery-form" novalidate>
              <div class="field">
                <label for="rec-password">New Password</label>
                <input class="input" id="rec-password" name="newPassword" type="password" placeholder="At least 6 characters" autocomplete="new-password" required />
              </div>
              <div class="field">
                <label for="rec-confirm">Confirm New Password</label>
                <input class="input" id="rec-confirm" name="confirmPassword" type="password" placeholder="Re-enter new password" autocomplete="new-password" required />
              </div>
              <button type="submit" class="btn btn-primary btn-lg btn-block" ${authSubmitting ? 'disabled' : ''}>
                ${authSubmitting ? 'Updating...' : 'Update Password & Continue'}
              </button>
            </form>
          `
              : authMode === 'confirm-sent'
              ? `
            <div class="card-tinted" style="margin-top:22px;display:flex;flex-direction:column;gap:14px;">
              <div style="display:flex;align-items:center;gap:10px;color:var(--accent-ink);font-weight:600;">
                ${icon('send', 18)}
                <span>Verification link sent</span>
              </div>
              <p style="font-size:0.86rem;color:var(--ink-secondary);line-height:1.55;">
                Open the confirmation email sent to <strong>${escapeHtml(pendingConfirmEmail)}</strong> and click the link to verify your account. Once verified, you can sign right in.
              </p>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary" data-auth-mode="login" style="flex:1;">
                  Go to Sign In
                </button>
                <button type="button" class="btn btn-secondary" id="btn-resend-confirm" ${authSubmitting ? 'disabled' : ''}>
                  ${authSubmitting ? 'Sending...' : 'Resend Link'}
                </button>
              </div>
            </div>
          `
              : `
            <form class="auth-form" id="auth-form" novalidate>
              ${
                authMode === 'signup'
                  ? `
                <div class="field">
                  <label for="auth-name">Full Name</label>
                  <input class="input" id="auth-name" name="displayName" type="text" placeholder="e.g. Alex Tan" autocomplete="name" required />
                </div>
                <div class="field">
                  <label for="auth-currency">Primary Currency</label>
                  <select class="select" id="auth-currency" name="currency">
                    ${CURRENCIES.map(
                      (c) => `<option value="${c.code}" ${c.code === 'SGD' ? 'selected' : ''}>${c.code} (${c.symbol}) — ${c.name}</option>`
                    ).join('')}
                  </select>
                </div>
              `
                  : ''
              }

              <div class="field">
                <label for="auth-email">Email Address</label>
                <input class="input" id="auth-email" name="email" type="email" placeholder="you@example.com" autocomplete="email" value="${escapeHtml(pendingConfirmEmail)}" required />
              </div>

              ${
                authMode !== 'reset'
                  ? `
                <div class="field">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <label for="auth-password">Password</label>
                    ${
                      authMode === 'login'
                        ? `<button type="button" class="link-btn" style="font-size:0.78rem;" data-auth-mode="reset">Forgot password?</button>`
                        : ''
                    }
                  </div>
                  <input class="input" id="auth-password" name="password" type="password" placeholder="${
                    authMode === 'signup' ? 'At least 6 characters' : 'Enter your password'
                  }" autocomplete="${authMode === 'signup' ? 'new-password' : 'current-password'}" required />
                </div>
              `
                  : ''
              }

              ${
                authMode === 'signup'
                  ? `
                <div class="field">
                  <label for="auth-confirm">Confirm Password</label>
                  <input class="input" id="auth-confirm" name="confirmPassword" type="password" placeholder="Re-enter your password" autocomplete="new-password" required />
                </div>
              `
                  : ''
              }

              <button type="submit" class="btn btn-primary btn-lg btn-block" ${authSubmitting ? 'disabled' : ''}>
                ${
                  authSubmitting
                    ? 'Please wait...'
                    : authMode === 'signup'
                    ? 'Create Account'
                    : authMode === 'reset'
                    ? 'Send Reset Link'
                    : 'Sign In'
                }
              </button>
            </form>

            <div class="auth-divider">or preview with sample SGD data</div>
            <div class="auth-demo-box">
              <div style="margin-bottom:10px;">
                <div style="font-size:0.84rem;font-weight:700;">Local Sample Sandbox</div>
                <div style="font-size:0.78rem;color:var(--ink-secondary);margin-top:2px;">
                  Explore 6 months of sample Singapore data locally without touching your live Supabase database.
                </div>
              </div>
              <button type="button" class="btn btn-secondary btn-block" data-action="enter-demo">
                ${icon('compass', 16)}
                <span>Open Demo Workspace (Local)</span>
              </button>
            </div>

            <div class="auth-footer-link">
              ${
                authMode === 'login'
                  ? `New to Hearth? <button type="button" class="link-btn" data-auth-mode="signup">Create an account</button>`
                  : `Already have an account? <button type="button" class="link-btn" data-auth-mode="login">Back to sign in</button>`
              }
            </div>
          `
          }
        </div>
      </section>
    </div>
  `;
}

export function bindAuthPageEvents(root) {
  root.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      authMode = btn.getAttribute('data-auth-mode');
      authError = '';
      authSuccess = '';
      store.notify();
    });
  });

  const demoBtn = root.querySelector('[data-action="enter-demo"]');
  if (demoBtn) {
    demoBtn.addEventListener('click', async () => {
      authError = '';
      authSuccess = '';
      try {
        await authService.enterDemoAccount();
        store.toast('Opened Local Demo Workspace (SGD sample data).');
      } catch (err) {
        authError = err.message;
        store.notify();
      }
    });
  }

  const resendBtn = root.querySelector('#btn-resend-confirm');
  if (resendBtn) {
    resendBtn.addEventListener('click', async () => {
      if (!pendingConfirmEmail) return;
      authError = '';
      authSuccess = '';
      authSubmitting = true;
      store.notify();
      try {
        const res = await authService.resendConfirmationEmail(pendingConfirmEmail);
        authSuccess = res.message;
      } catch (err) {
        authError = err.message || 'Could not resend confirmation email.';
      } finally {
        authSubmitting = false;
        store.notify();
      }
    });
  }

  const recoveryForm = root.querySelector('#recovery-form');
  if (recoveryForm) {
    recoveryForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      authError = '';
      authSuccess = '';
      const fd = new FormData(recoveryForm);
      const newPassword = String(fd.get('newPassword') || '');
      const confirmPassword = String(fd.get('confirmPassword') || '');

      if (newPassword.length < 6) {
        authError = 'Password must be at least 6 characters long.';
        store.notify();
        return;
      }
      if (newPassword !== confirmPassword) {
        authError = 'Passwords do not match.';
        store.notify();
        return;
      }

      authSubmitting = true;
      store.notify();
      try {
        await authService.updateRecoveredPassword(newPassword);
        store.toast('Password updated! You are now signed in.');
      } catch (err) {
        authError = err.message || 'Could not update password.';
      } finally {
        authSubmitting = false;
        store.notify();
      }
    });
  }

  const form = root.querySelector('#auth-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      authError = '';
      authSuccess = '';
      const fd = new FormData(form);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const confirmPassword = String(fd.get('confirmPassword') || '');
      const displayName = String(fd.get('displayName') || '').trim();
      const currency = String(fd.get('currency') || 'SGD');

      if (authMode === 'signup' && password !== confirmPassword) {
        authError = 'Passwords do not match.';
        store.notify();
        return;
      }

      authSubmitting = true;
      store.notify();
      try {
        if (authMode === 'login') {
          await authService.login({ email, password });
          store.toast('Welcome back to Hearth.');
        } else if (authMode === 'signup') {
          const result = await authService.signUp({ displayName, email, password, currency });
          if (result.needsEmailConfirmation) {
            pendingConfirmEmail = result.email;
            authMode = 'confirm-sent';
            authSuccess = 'Account created! Please confirm your email via the link we just sent.';
          } else {
            store.toast('Account created! Default categories are ready.');
          }
        } else {
          const res = await authService.resetPassword(email);
          authSuccess = res.message;
        }
      } catch (err) {
        authError = err.message || 'Authentication error.';
      } finally {
        authSubmitting = false;
        store.notify();
      }
    });
  }
}
