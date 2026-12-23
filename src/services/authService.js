import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient.js';
import { validateEmail } from '../utils/format.js';

let passwordRecoveryMode = false;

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
    return 'Too many requests in a short window. Please wait a minute and try again.';
  }
  return msg || 'Authentication failed. Please try again.';
}

function getEmailRedirectUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

export const authService = {
  isConfigured() {
    return isSupabaseConfigured();
  },

  async subscribe(callback) {
    if (!isSupabaseConfigured()) {
      callback(null, {
        passwordRecovery: false,
        configError:
          'Supabase environment variables are missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
      });
      return () => {};
    }

    const supabase = getSupabaseClient();
    const { data: sessionData } = await supabase.auth.getSession();
    callback(mapSupabaseUser(sessionData?.session?.user), {
      passwordRecovery: passwordRecoveryMode,
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        passwordRecoveryMode = true;
        callback(mapSupabaseUser(session?.user), { passwordRecovery: true });
        return;
      }
      if (event === 'SIGNED_OUT') {
        passwordRecoveryMode = false;
        callback(null, { passwordRecovery: false });
        return;
      }
      callback(mapSupabaseUser(session?.user), { passwordRecovery: passwordRecoveryMode });
    });

    return () => {
      sub?.subscription?.unsubscribe();
    };
  },

  async login({ email, password }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!validateEmail(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!password || password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (error) throw new Error(friendlySupabaseAuthError(error));
    return mapSupabaseUser(data.user);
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

    const supabase = getSupabaseClient();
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
    if (error) throw new Error(friendlySupabaseAuthError(error));

    return {
      user: mapSupabaseUser(data.user),
      needsEmailConfirmation: !data.session,
      email: normalizedEmail,
    };
  },

  async resendConfirmationEmail(email) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!validateEmail(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: normalizedEmail,
      options: {
        emailRedirectTo: getEmailRedirectUrl(),
      },
    });
    if (error) throw new Error(friendlySupabaseAuthError(error));
    return {
      message: `Verification link re-sent to ${normalizedEmail}. Please check your inbox and spam folder.`,
    };
  },

  async resetPassword(email) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!validateEmail(normalizedEmail)) {
      throw new Error('Please enter a valid email address.');
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo: getEmailRedirectUrl(),
    });
    if (error) throw new Error(friendlySupabaseAuthError(error));
    return {
      message: `Password reset link sent to ${normalizedEmail}. Open the link in your email to choose a new password.`,
    };
  },

  async updateRecoveredPassword(newPassword) {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters long.');
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(friendlySupabaseAuthError(error));
    passwordRecoveryMode = false;
    return mapSupabaseUser(data.user);
  },

  async logout() {
    passwordRecoveryMode = false;
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
  },
};
