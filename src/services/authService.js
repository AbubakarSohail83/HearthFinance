import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient.js';
import { DEMO_EMAIL, DEMO_USER_ID } from '../data/mockSeed.js';
import { generateId, validateEmail } from '../utils/format.js';

const LOCAL_ACCOUNTS_KEY = 'hearth_local_accounts_v2';
const LOCAL_SESSION_KEY = 'hearth_local_session_v2';

const listeners = new Set();
let passwordRecoveryMode = false;

function loadLocalAccounts() {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const accounts = Array.isArray(parsed) ? parsed : [];
    if (!accounts.some((a) => a.email === DEMO_EMAIL)) {
      accounts.unshift({
        uid: DEMO_USER_ID,
        email: DEMO_EMAIL,
        displayName: 'Alex Tan',
        passwordHash: simpleHash('demo1234'),
        currency: 'SGD',
        isDemo: true,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
    }
    return accounts;
  } catch {
    return [
      {
        uid: DEMO_USER_ID,
        email: DEMO_EMAIL,
        displayName: 'Alex Tan',
        passwordHash: simpleHash('demo1234'),
        currency: 'SGD',
        isDemo: true,
      },
    ];
  }
}

function saveLocalAccounts(accounts) {
  localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
}

function simpleHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `demo_${(h >>> 0).toString(16)}`;
}

function readLocalDemoSession() {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalDemoSession(user) {
  if (user) {
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  }
  notifyListeners(user);
}

function notifyListeners(user) {
  listeners.forEach((cb) => cb(user, { passwordRecovery: passwordRecoveryMode }));
}

function mapSupabaseUser(sbUser) {
  if (!sbUser) return null;
  return {
    uid: sbUser.id,
    email: sbUser.email || '',
    displayName:
      sbUser.user_metadata?.display_name ||
      sbUser.email?.split('@')[0] ||
      'Member',
    currency: sbUser.user_metadata?.currency || 'SGD',
    isDemo: false,
  };
}

function friendlySupabaseAuthError(err) {
  const msg = String(err?.message || '').trim();
  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address first using the verification link sent to your inbox.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('rate limit')) {
    return 'Too many email requests in a short window. Please wait a minute and try again.';
  }
  return msg || 'Authentication failed. Please try again.';
}

function getEmailRedirectUrl() {
  try {
    return `${window.location.origin}${window.location.pathname}`;
  } catch {
    return undefined;
  }
}

export const authService = {
  isLiveMode() {
    return isSupabaseConfigured();
  },

  isPasswordRecovery() {
    return passwordRecoveryMode;
  },

  clearPasswordRecovery() {
    passwordRecoveryMode = false;
  },

  async subscribe(callback) {
    listeners.add(callback);

    // If user explicitly entered local demo session, restore it cleanly
    const localSession = readLocalDemoSession();
    if (localSession) {
      queueMicrotask(() => callback(localSession, { passwordRecovery: false }));
    }

    if (isSupabaseConfigured()) {
      try {
        const supabase = await getSupabaseClient();
        const { data: sessionData } = await supabase.auth.getSession();
        const sbUser = mapSupabaseUser(sessionData?.session?.user);

        if (sbUser) {
          localStorage.removeItem(LOCAL_SESSION_KEY);
          callback(sbUser, { passwordRecovery: passwordRecoveryMode });
        } else if (!localSession) {
          callback(null, { passwordRecovery: false });
        }

        const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
          if (event === 'PASSWORD_RECOVERY') {
            passwordRecoveryMode = true;
            callback(mapSupabaseUser(session?.user), { passwordRecovery: true });
            return;
          }
          if (event === 'SIGNED_OUT') {
            passwordRecoveryMode = false;
            const demoNow = readLocalDemoSession();
            callback(demoNow, { passwordRecovery: false });
            return;
          }
          if (session?.user) {
            localStorage.removeItem(LOCAL_SESSION_KEY);
            callback(mapSupabaseUser(session.user), { passwordRecovery: passwordRecoveryMode });
          }
        });

        return () => {
          listeners.delete(callback);
          sub?.subscription?.unsubscribe();
        };
      } catch (err) {
        console.warn('Supabase auth initialization failed; local demo remains available:', err);
        if (!localSession) {
          callback(null, { passwordRecovery: false, initError: 'Could not reach Supabase Auth.' });
        }
        return () => listeners.delete(callback);
      }
    }

    // Pure Local Mode (when Supabase credentials are not configured)
    loadLocalAccounts();
    if (!localSession) {
      queueMicrotask(() => callback(null, { passwordRecovery: false }));
    }
    return () => listeners.delete(callback);
  },

  async login({ email, password }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!validateEmail(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!password || password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    if (isSupabaseConfigured()) {
      const supabase = await getSupabaseClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error) {
        throw new Error(friendlySupabaseAuthError(error));
      }
      localStorage.removeItem(LOCAL_SESSION_KEY);
      return mapSupabaseUser(data.user);
    }

    // Local Demo fallback
    const accounts = loadLocalAccounts();
    const match = accounts.find((a) => a.email === normalizedEmail);
    if (!match || match.passwordHash !== simpleHash(password)) {
      throw new Error(`Invalid email or password. Try demo: ${DEMO_EMAIL} / demo1234`);
    }
    const sessionUser = {
      uid: match.uid,
      email: match.email,
      displayName: match.displayName,
      currency: match.currency || 'SGD',
      isDemo: Boolean(match.isDemo),
    };
    writeLocalDemoSession(sessionUser);
    return sessionUser;
  },

  async signUp({ displayName, email, password, currency = 'SGD' }) {
    const cleanName = String(displayName || '').trim();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (cleanName.length < 2 || cleanName.length > 80) {
      throw new Error('Please enter your name (2–80 characters).');
    }
    if (!validateEmail(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!password || password.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    if (isSupabaseConfigured()) {
      const supabase = await getSupabaseClient();
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo: getEmailRedirectUrl(),
          data: {
            display_name: cleanName,
            currency,
          },
        },
      });
      if (error) {
        throw new Error(friendlySupabaseAuthError(error));
      }

      // With email confirmation links enabled, Supabase returns a user with session === null
      const needsEmailConfirmation = !data.session;
      return {
        user: mapSupabaseUser(data.user),
        needsEmailConfirmation,
        email: normalizedEmail,
      };
    }

    // Local fallback
    const accounts = loadLocalAccounts();
    if (accounts.some((a) => a.email === normalizedEmail)) {
      throw new Error('An account with this email already exists.');
    }
    const newAccount = {
      uid: generateId('usr'),
      email: normalizedEmail,
      displayName: cleanName,
      passwordHash: simpleHash(password),
      currency,
      isDemo: false,
      createdAt: new Date().toISOString(),
    };
    accounts.push(newAccount);
    saveLocalAccounts(accounts);

    const sessionUser = {
      uid: newAccount.uid,
      email: newAccount.email,
      displayName: newAccount.displayName,
      currency,
      isDemo: true, // local browser storage
    };
    writeLocalDemoSession(sessionUser);
    return { user: sessionUser, needsEmailConfirmation: false, email: normalizedEmail };
  },

  async resendConfirmationEmail(email) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!validateEmail(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!isSupabaseConfigured()) {
      return { message: 'Local Demo Mode does not require email confirmation.' };
    }
    const supabase = await getSupabaseClient();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: normalizedEmail,
      options: {
        emailRedirectTo: getEmailRedirectUrl(),
      },
    });
    if (error) throw new Error(friendlySupabaseAuthError(error));
    return { message: `Verification link re-sent to ${normalizedEmail}. Please check your inbox and spam folder.` };
  },

  async resetPassword(email) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!validateEmail(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    if (isSupabaseConfigured()) {
      const supabase = await getSupabaseClient();
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: getEmailRedirectUrl(),
      });
      if (error) throw new Error(friendlySupabaseAuthError(error));
      return {
        message: `Password reset link sent to ${normalizedEmail}. Open the link in your email to choose a new password.`,
      };
    }

    return {
      message: `Local Demo Mode: Password reset flow verified for ${normalizedEmail}.`,
    };
  },

  async updateRecoveredPassword(newPassword) {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.');
    }
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(friendlySupabaseAuthError(error));
    passwordRecoveryMode = false;
    const mapped = mapSupabaseUser(data.user);
    notifyListeners(mapped);
    return mapped;
  },

  async enterDemoAccount() {
    const accounts = loadLocalAccounts();
    const demo = accounts.find((a) => a.uid === DEMO_USER_ID) || accounts[0];
    const sessionUser = {
      uid: demo.uid,
      email: demo.email,
      displayName: demo.displayName,
      currency: demo.currency || 'SGD',
      isDemo: true,
    };
    writeLocalDemoSession(sessionUser);
    return sessionUser;
  },

  async logout() {
    passwordRecoveryMode = false;
    const hadLocal = Boolean(readLocalDemoSession());
    localStorage.removeItem(LOCAL_SESSION_KEY);

    if (isSupabaseConfigured() && !hadLocal) {
      const supabase = await getSupabaseClient();
      await supabase.auth.signOut();
    }
    notifyListeners(null);
  },
};
