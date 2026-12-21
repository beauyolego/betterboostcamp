import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AuditLogEntry,
  FeatureFlags,
  GlobalAnnouncement,
  ManagedUser,
  SupportSignature,
  UserProfile,
  UserRole,
} from './types';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured = Boolean(
  rawUrl &&
    rawKey &&
    rawUrl.startsWith('https://') &&
    !rawUrl.includes('VOTRE-PROJET') &&
    !rawKey.includes('VOTRE-CLE')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function isValidEceEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  return /^[a-z0-9._%+-]+@(edu\.ece\.fr|ece\.fr)$/.test(clean);
}

export function getAuthRedirectUrl(): string {
  if (typeof window === 'undefined') return 'https://beauyolego.github.io/betterboostcamp/';
  return `${window.location.origin}${window.location.pathname}`;
}

export async function signInWithMicrosoftEntraId(includeOneDriveScope = false): Promise<{ error?: string }> {
  if (!supabase) {
    return { error: 'Supabase non encore configuré sur ce déploiement (suis le guide Lot 2).' };
  }
  const scopes = includeOneDriveScope
    ? 'openid profile email User.Read Files.ReadWrite'
    : 'openid profile email User.Read';

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'azure',
    options: {
      scopes,
      redirectTo: getAuthRedirectUrl(),
    },
  });
  return error ? { error: error.message } : {};
}

export async function sendEceEmailOtp(email: string): Promise<{ error?: string }> {
  if (!supabase) {
    return { error: 'Supabase non encore configuré sur ce déploiement.' };
  }
  const clean = email.trim().toLowerCase();
  if (!isValidEceEmail(clean)) {
    return { error: 'Utilise ton adresse étudiante @edu.ece.fr.' };
  }
  const { error } = await supabase.auth.signInWithOtp({
    email: clean,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: getAuthRedirectUrl(),
    },
  });
  return error ? { error: error.message } : {};
}

export async function verifyEceEmailOtp(email: string, token: string): Promise<{ session?: Session | null; error?: string }> {
  if (!supabase) return { error: 'Supabase non configuré.' };
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: 'email',
  });
  if (error) return { error: error.message };
  return { session: data.session };
}

export async function signOutCloud(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export interface ServerProfileRow {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  pseudo: string;
  promo: string;
  semester: string;
  td_group: string;
  td_verified: boolean;
  td_locked: boolean;
  role: UserRole;
  bio: string;
  banner_id: string;
  ring_id: string;
  promo_badges: string[];
  dev_passkey_required: boolean;
}

export async function fetchServerProfile(userId: string): Promise<ServerProfileRow | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as ServerProfileRow;
}

export async function updateServerProfile(userId: string, patch: Partial<UserProfile> & { devPasskeyRequired?: boolean }): Promise<void> {
  if (!supabase) return;
  const row: Record<string, unknown> = {};
  if (patch.pseudo !== undefined) row.pseudo = patch.pseudo;
  if (patch.promo !== undefined) row.promo = patch.promo;
  if (patch.semester !== undefined) row.semester = patch.semester;
  if (patch.bio !== undefined) row.bio = patch.bio;
  if (patch.bannerId !== undefined) row.banner_id = patch.bannerId;
  if (patch.ringId !== undefined) row.ring_id = patch.ringId;
  if (patch.promoBadges !== undefined) row.promo_badges = patch.promoBadges;
  if (patch.devPasskeyRequired !== undefined) row.dev_passkey_required = patch.devPasskeyRequired;
  if (Object.keys(row).length === 0) return;

  await supabase.from('profiles').update(row).eq('id', userId);
}

export async function pullCloudWorkspace<T>(userId: string): Promise<{ academicYear: string; payload: T; updatedAt: string } | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('user_workspace')
    .select('academic_year, payload, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    academicYear: data.academic_year as string,
    payload: data.payload as T,
    updatedAt: data.updated_at as string,
  };
}

export async function pushCloudWorkspace(userId: string, academicYear: string, payload: unknown): Promise<void> {
  if (!supabase) return;
  await supabase.from('user_workspace').upsert(
    {
      user_id: userId,
      academic_year: academicYear,
      payload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
}

export async function fetchCloudSupportSignatures(): Promise<SupportSignature[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('support_signatures')
    .select('*')
    .order('created_at', { ascending: true });
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id as string,
    emailHash: r.email_hash as string,
    displayLabel: r.display_label as string,
    promo: r.promo as string,
    anonymous: Boolean(r.anonymous),
    timestamp: r.created_at as string,
    prevHash: r.prev_hash as string,
    chainHash: r.chain_hash as string,
    receiptCode: r.receipt_code as string,
  }));
}

export async function insertCloudSupportSignature(userId: string, sig: SupportSignature): Promise<{ error?: string }> {
  if (!supabase) return {};
  const { error } = await supabase.from('support_signatures').insert({
    user_id: userId,
    email_hash: sig.emailHash,
    display_label: sig.displayLabel,
    promo: sig.promo,
    anonymous: sig.anonymous,
    prev_hash: sig.prevHash,
    chain_hash: sig.chainHash,
    receipt_code: sig.receiptCode,
  });
  return error ? { error: error.message } : {};
}

export async function deleteCloudSupportSignature(userId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('support_signatures').delete().eq('user_id', userId);
}

export async function fetchGlobalConfig(): Promise<{
  announcement?: GlobalAnnouncement;
  flags?: FeatureFlags;
  remoteSelectors?: string;
}> {
  if (!supabase) return {};
  const { data, error } = await supabase.from('global_config').select('key, value');
  if (error || !data) return {};
  const out: { announcement?: GlobalAnnouncement; flags?: FeatureFlags; remoteSelectors?: string } = {};
  for (const row of data) {
    if (row.key === 'announcement') out.announcement = row.value as GlobalAnnouncement;
    if (row.key === 'feature_flags') out.flags = row.value as FeatureFlags;
    if (row.key === 'remote_selectors') {
      out.remoteSelectors = typeof row.value === 'string' ? row.value : JSON.stringify(row.value, null, 2);
    }
  }
  return out;
}

export async function saveGlobalConfig(key: 'announcement' | 'feature_flags' | 'remote_selectors', value: unknown, updatedBy: string): Promise<{ error?: string }> {
  if (!supabase) return {};
  const { error } = await supabase.from('global_config').upsert(
    {
      key,
      value,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  return error ? { error: error.message } : {};
}

export async function fetchManagedUsersCloud(): Promise<ManagedUser[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, email, td_group, role')
    .order('created_at', { ascending: true })
    .limit(100);
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id as string,
    name: `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || (r.email as string),
    email: r.email as string,
    tdGroup: (r.td_group as string) || 'Non vérifié',
    role: r.role as UserRole,
  }));
}

export async function setUserRoleCloud(targetUserId: string, newRole: UserRole): Promise<{ error?: string }> {
  if (!supabase) return {};
  const { error } = await supabase.rpc('set_user_role', {
    target_user_id: targetUserId,
    new_role: newRole,
  });
  return error ? { error: error.message } : {};
}

export async function lockVerifiedTdCloud(verifiedTd: string): Promise<{ error?: string }> {
  if (!supabase) return {};
  const { error } = await supabase.rpc('lock_verified_td', {
    verified_td: verifiedTd,
  });
  return error ? { error: error.message } : {};
}

export async function fetchAuditLogCloud(): Promise<AuditLogEntry[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('audit_log')
    .select('id, created_at, actor_email, action, target')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id as string,
    at: new Date(r.created_at as string).toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }),
    actor: r.actor_email as string,
    action: r.target ? `${r.action as string} → ${r.target as string}` : (r.action as string),
  }));
}
