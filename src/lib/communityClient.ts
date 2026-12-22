/**
 * BetterBoostcamp v6 — Supabase Client for Forum (Promo QCM, Q&A, Campus Alerts) & Dev-only Feedbacks
 * Gracefully degrades to local browser storage when offline or not yet signed in.
 */
import { supabase } from './supabaseClient';
import type {
  CampusAlertCategory,
  CampusAlertItem,
  CampusBuilding,
  ForumPostItem,
  PromoLevel,
  PromoQcmItem,
  QcmPack,
  UserFeedbackEntry,
} from './types';

export const PROMO_LEVELS: PromoLevel[] = ['ING1', 'ING2', 'ING3', 'ING4', 'ING5'];
export const CAMPUS_BUILDINGS: CampusBuilding[] = [
  'Eiffel 1',
  'Eiffel 2',
  'Eiffel 3',
  'Eiffel 4',
  'Coeur Defense',
];

export function formatCampusLabel(c: CampusBuilding): string {
  return c === 'Coeur Defense' ? 'Cœur Défense' : c;
}

export function detectPromoLevel(rawPromo?: string): PromoLevel {
  const m = String(rawPromo || '').toUpperCase().match(/\b(ING[1-5])\b/);
  return (m?.[1] as PromoLevel | undefined) ?? 'ING1';
}

// ============================================================================
// FORUM Q&A POSTS & REPLIES
// ============================================================================

export async function fetchForumPostsCloud(promo: PromoLevel): Promise<ForumPostItem[]> {
  if (!supabase) return [];
  const { data: posts, error } = await supabase
    .from('forum_posts')
    .select('id, author_id, author_name, promo, subject_name, title, body, resolved, upvotes, created_at')
    .eq('promo', promo)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error || !posts) return [];

  const postIds = posts.map((p) => p.id as string);
  let repliesByPost = new Map<string, ForumPostItem['replies']>();
  if (postIds.length > 0) {
    const { data: replies } = await supabase
      .from('forum_replies')
      .select('id, post_id, author_name, body, upvotes, created_at')
      .in('post_id', postIds)
      .order('created_at', { ascending: true });
    if (replies) {
      for (const r of replies) {
        const pid = r.post_id as string;
        const arr = repliesByPost.get(pid) ?? [];
        arr.push({
          id: r.id as string,
          postId: pid,
          authorName: r.author_name as string,
          body: r.body as string,
          upvotes: Number(r.upvotes ?? 0),
          createdAt: r.created_at as string,
        });
        repliesByPost.set(pid, arr);
      }
    }
  }

  return posts.map((p) => ({
    id: p.id as string,
    authorId: p.author_id as string,
    authorName: p.author_name as string,
    promo: p.promo as PromoLevel,
    subjectName: p.subject_name as string,
    title: p.title as string,
    body: p.body as string,
    resolved: Boolean(p.resolved),
    upvotes: Number(p.upvotes ?? 0),
    createdAt: p.created_at as string,
    replies: repliesByPost.get(p.id as string) ?? [],
  }));
}

export async function createForumPostCloud(params: {
  authorId: string;
  authorName: string;
  promo: PromoLevel;
  subjectName: string;
  title: string;
  body: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré.' };
  const { error } = await supabase.from('forum_posts').insert({
    author_id: params.authorId,
    author_name: params.authorName,
    promo: params.promo,
    subject_name: params.subjectName.trim().slice(0, 80),
    title: params.title.trim().slice(0, 140),
    body: params.body.trim().slice(0, 1200),
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function createForumReplyCloud(params: {
  postId: string;
  authorId: string;
  authorName: string;
  body: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré.' };
  const { error } = await supabase.from('forum_replies').insert({
    post_id: params.postId,
    author_id: params.authorId,
    author_name: params.authorName,
    body: params.body.trim().slice(0, 1000),
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function toggleForumPostResolvedCloud(postId: string, resolved: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('forum_posts').update({ resolved }).eq('id', postId);
  return !error;
}

// ============================================================================
// CAMPUS ALERTS (3h auto-expiration: free rooms, study crowd, dining crowd, gear loan)
// ============================================================================

export async function fetchCampusAlertsCloud(): Promise<CampusAlertItem[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('campus_alerts')
    .select('id, author_name, category, campus, location_label, crowd_level, details, status, confirmations, expires_at, created_at')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(40);
  if (error || !data) return [];
  return data.map((a) => ({
    id: a.id as string,
    authorName: a.author_name as string,
    category: a.category as CampusAlertCategory,
    campus: a.campus as CampusBuilding,
    locationLabel: (a.location_label as string) || '',
    crowdLevel: (a.crowd_level as string) || '',
    details: a.details as string,
    status: a.status as CampusAlertItem['status'],
    confirmations: Number(a.confirmations ?? 1),
    expiresAt: a.expires_at as string,
    createdAt: a.created_at as string,
  }));
}

export async function createCampusAlertCloud(params: {
  authorId: string;
  authorName: string;
  category: CampusAlertCategory;
  campus: CampusBuilding;
  locationLabel: string;
  crowdLevel: string;
  details: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré.' };
  const { error } = await supabase.from('campus_alerts').insert({
    author_id: params.authorId,
    author_name: params.authorName,
    category: params.category,
    campus: params.campus,
    location_label: params.locationLabel.trim().slice(0, 60),
    crowd_level: params.crowdLevel.trim().slice(0, 40),
    details: params.details.trim().slice(0, 280),
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function updateCampusAlertStatusCloud(
  alertId: string,
  patch: { status?: CampusAlertItem['status']; confirmations?: number }
): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('campus_alerts').update(patch).eq('id', alertId);
  return !error;
}

// ============================================================================
// PROMO QCM PACKS
// ============================================================================

export async function fetchPromoQcmPacksCloud(promo: PromoLevel): Promise<PromoQcmItem[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('promo_qcm_packs')
    .select('id, author_name, promo, subject_name, title, question_count, pack_json, downloads, created_at')
    .eq('promo', promo)
    .order('created_at', { ascending: false })
    .limit(40);
  if (error || !data) return [];
  return data.map((row) => ({
    id: row.id as string,
    authorName: row.author_name as string,
    promo: row.promo as PromoLevel,
    subjectName: row.subject_name as string,
    title: row.title as string,
    questionCount: Number(row.question_count ?? 0),
    pack: row.pack_json as QcmPack,
    downloads: Number(row.downloads ?? 0),
    createdAt: row.created_at as string,
  }));
}

export async function publishPromoQcmPackCloud(params: {
  authorId: string;
  authorName: string;
  promo: PromoLevel;
  subjectName: string;
  pack: QcmPack;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré.' };
  const { error } = await supabase.from('promo_qcm_packs').insert({
    author_id: params.authorId,
    author_name: params.authorName,
    promo: params.promo,
    subject_name: params.subjectName.trim().slice(0, 80),
    title: params.pack.title.trim().slice(0, 140),
    question_count: params.pack.questions.length,
    pack_json: params.pack,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

// ============================================================================
// USER FEEDBACKS (Insert by any student, SELECT strictly DEV via RLS)
// ============================================================================

export async function submitUserFeedbackCloud(params: {
  userId: string;
  promo: string;
  q1Feeling: string;
  q2Sync: string;
  q3Useful: string;
  q4Missing: string;
  q5Comment: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase non configuré.' };
  const { error } = await supabase.from('user_feedbacks').insert({
    user_id: params.userId,
    promo: params.promo,
    q1_feeling: params.q1Feeling,
    q2_sync: params.q2Sync,
    q3_useful: params.q3Useful,
    q4_missing: params.q4Missing,
    q5_comment: params.q5Comment.trim().slice(0, 800),
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function fetchUserFeedbacksDevCloud(): Promise<UserFeedbackEntry[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('user_feedbacks')
    .select('id, promo, q1_feeling, q2_sync, q3_useful, q4_missing, q5_comment, created_at')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id as string,
    promo: (r.promo as string) || 'ECE',
    q1Feeling: r.q1_feeling as string,
    q2Sync: r.q2_sync as string,
    q3Useful: r.q3_useful as string,
    q4Missing: r.q4_missing as string,
    q5Comment: (r.q5_comment as string) || '',
    createdAt: r.created_at as string,
  }));
}
