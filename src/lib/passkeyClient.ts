import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { isSupabaseConfigured, supabase } from './supabaseClient';

export interface EnrolledPasskey {
  id: string;
  deviceName: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export const BB_HAS_SIGNED_IN_KEY = 'bb_has_signed_in_v1';

export function isPasskeySupported(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && browserSupportsWebAuthn();
}

export function hasDeviceSignedInBefore(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(BB_HAS_SIGNED_IN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markDeviceSignedIn(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BB_HAS_SIGNED_IN_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

/**
 * Hard rule:
 * - A student who has NEVER signed in on this device MUST NEVER see Passkey login.
 * - A student who HAS already signed in MUST ALWAYS be offered Passkey login (when supported).
 */
export function shouldOfferPasskeyLogin(
  hasSignedInBefore: boolean,
  authMode: 'signup' | 'login',
  passkeySupported: boolean
): boolean {
  return Boolean(hasSignedInBefore && authMode === 'login' && passkeySupported);
}

export function detectDefaultDeviceName(): string {
  if (typeof navigator === 'undefined') return 'Appareil ECE';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone (Face ID)';
  if (/iPad/i.test(ua)) return 'iPad (Touch ID / Face ID)';
  if (/Mac/i.test(ua)) return 'MacBook / Mac (Touch ID)';
  if (/Android/i.test(ua)) return 'Android (Empreinte)';
  if (/Windows/i.test(ua)) return 'PC Windows (Windows Hello)';
  return 'Appareil ECE';
}

export async function listMyPasskeys(userId: string): Promise<EnrolledPasskey[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('webauthn_credentials')
    .select('id, device_name, created_at, last_used_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id as string,
    deviceName: r.device_name as string,
    createdAt: r.created_at as string,
    lastUsedAt: (r.last_used_at as string | null) ?? null,
  }));
}

export async function deleteMyPasskey(credentialId: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase non configuré.' };
  const { error } = await supabase.from('webauthn_credentials').delete().eq('id', credentialId);
  return error ? { error: error.message } : {};
}

/**
 * Registers a hardware Passkey (Face ID / Touch ID / Windows Hello) for the currently signed-in student.
 */
export async function registerDevicePasskey(deviceName?: string): Promise<{ ok: true; credentialId: string } | { ok: false; error: string }> {
  if (!isPasskeySupported()) {
    return { ok: false, error: 'Face ID / Touch ID (WebAuthn) nécessite HTTPS et un navigateur compatible.' };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Configure d’abord Supabase (Lot 2) pour enregistrer une clé d’accès serveur.' };
  }

  const { data: optData, error: optErr } = await supabase.functions.invoke<{
    options?: PublicKeyCredentialCreationOptionsJSON;
    error?: string;
  }>('passkey-register', {
    body: { step: 'options' },
  });

  if (optErr || !optData?.options) {
    return { ok: false, error: optData?.error ?? optErr?.message ?? 'Impossible d’initialiser la Passkey.' };
  }

  try {
    const attestation = await startRegistration({ optionsJSON: optData.options });
    const { data: verData, error: verErr } = await supabase.functions.invoke<{
      verified?: boolean;
      credentialId?: string;
      error?: string;
    }>('passkey-register', {
      body: {
        step: 'verify',
        response: attestation,
        deviceName: deviceName?.trim() || detectDefaultDeviceName(),
      },
    });

    if (verErr || !verData?.verified || !verData.credentialId) {
      return { ok: false, error: verData?.error ?? verErr?.message ?? 'Vérification biométrique refusée.' };
    }
    return { ok: true, credentialId: verData.credentialId };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'Enregistrement biométrique annulé.',
    };
  }
}

/**
 * 1-click biometric login with Face ID / Touch ID / Windows Hello.
 */
export async function authenticateWithPasskey(email?: string): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  if (!isPasskeySupported()) {
    return { ok: false, error: 'Passkeys (Face ID / Touch ID) non supportées sur ce navigateur.' };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Configure d’abord Supabase (Lot 2) pour la connexion biométrique.' };
  }

  const { data: optData, error: optErr } = await supabase.functions.invoke<{
    options?: PublicKeyCredentialRequestOptionsJSON;
    challengeId?: string;
    error?: string;
  }>('passkey-auth', {
    body: { step: 'options', email: email?.trim().toLowerCase() || '' },
  });

  if (optErr || !optData?.options || !optData.challengeId) {
    return { ok: false, error: optData?.error ?? optErr?.message ?? 'Impossible de préparer Face ID / Touch ID.' };
  }

  try {
    const assertion = await startAuthentication({ optionsJSON: optData.options });
    const { data: verData, error: verErr } = await supabase.functions.invoke<{
      verified?: boolean;
      email?: string;
      tokenHash?: string;
      error?: string;
    }>('passkey-auth', {
      body: {
        step: 'verify',
        challengeId: optData.challengeId,
        response: assertion,
      },
    });

    if (verErr || !verData?.verified || !verData.tokenHash || !verData.email) {
      return { ok: false, error: verData?.error ?? verErr?.message ?? 'Authentification biométrique échouée.' };
    }

    const { error: otpErr } = await supabase.auth.verifyOtp({
      type: 'magiclink',
      token_hash: verData.tokenHash,
    });
    if (otpErr) {
      return { ok: false, error: otpErr.message };
    }

    return { ok: true, email: verData.email };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'Connexion biométrique annulée.',
    };
  }
}

/**
 * Step-up Touch ID / Face ID verification for sensitive Console Dev actions.
 */
export async function verifyDevStepUpPasskey(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isPasskeySupported() || !supabase) {
    return { ok: false, error: 'Passkey indisponible sur cet appareil.' };
  }
  const { data: optData, error: optErr } = await supabase.functions.invoke<{
    options?: PublicKeyCredentialRequestOptionsJSON;
    challengeId?: string;
    error?: string;
  }>('passkey-auth', {
    body: { step: 'options', email: email.trim().toLowerCase() },
  });
  if (optErr || !optData?.options || !optData.challengeId) {
    return { ok: false, error: optData?.error ?? optErr?.message ?? 'Challenge Touch ID indisponible.' };
  }
  try {
    const assertion = await startAuthentication({ optionsJSON: optData.options });
    const { data: verData, error: verErr } = await supabase.functions.invoke<{ verified?: boolean; error?: string }>(
      'passkey-auth',
      {
        body: {
          step: 'verify',
          challengeId: optData.challengeId,
          response: assertion,
          stepUpOnly: true,
        },
      }
    );
    if (verErr || !verData?.verified) {
      return { ok: false, error: verData?.error ?? verErr?.message ?? 'Vérification Touch ID refusée.' };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Vérification Touch ID annulée.' };
  }
}
