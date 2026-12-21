/**
 * BetterBoostcamp v6 — Lot 3 Extension <-> Web App Bridge Client
 * Works transparently in BOTH environments:
 *   1. Extension page (`chrome-extension://.../index.html#/app`) -> chrome.runtime.sendMessage
 *   2. Web App (`https://beauyolego.github.io/betterboostcamp/` or localhost) -> window.postMessage <-> content-bridge.js
 * Allows the Web App to ingest Boostcamp courses, TD group, announcements, Outlook Web mails,
 * Planning Omnes iCal feeds, and binary PDFs into IndexedDB so courses remain available offline
 * even when the extension is closed.
 */
import type { BoostcampSyncPayload, ExtensionBridgeStatus } from './types';

export const EMPTY_BRIDGE_STATUS: ExtensionBridgeStatus = {
  connected: false,
  mode: 'none',
  version: '',
  cachedCoursesCount: 0,
  cachedFilesCount: 0,
  cachedAnnouncementsCount: 0,
  detectedTdGroup: null,
  legacyV5CoursesCount: 0,
  lastBoostcampSyncAt: null,
};

interface ChromeRuntimeLike {
  id?: string;
  sendMessage: (message: unknown, callback?: (response: unknown) => void) => void;
  onMessage?: {
    addListener: (cb: (message: unknown) => void) => void;
    removeListener: (cb: (message: unknown) => void) => void;
  };
}

function getChromeRuntime(): ChromeRuntimeLike | null {
  if (typeof window === 'undefined') return null;
  const ch = (window as unknown as { chrome?: { runtime?: ChromeRuntimeLike } }).chrome;
  if (ch?.runtime?.id && typeof ch.runtime.sendMessage === 'function') {
    return ch.runtime;
  }
  return null;
}

export function isRunningInsideExtension(): boolean {
  return typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:' && Boolean(getChromeRuntime());
}

interface PendingBridgeCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pendingCalls = new Map<string, PendingBridgeCall>();
type BridgeEventListener = (event: { type: string; payload?: unknown }) => void;
const eventListeners = new Set<BridgeEventListener>();
let bridgeListenerInstalled = false;

function ensureWindowBridgeListener() {
  if (bridgeListenerInstalled || typeof window === 'undefined') return;
  bridgeListenerInstalled = true;

  window.addEventListener('message', (ev: MessageEvent) => {
    if (ev.source !== window) return;
    const data = ev.data as
      | { source?: string; requestId?: string; type?: string; payload?: unknown; error?: string }
      | undefined;
    if (!data || data.source !== 'bb-ext') return;

    if (data.requestId && pendingCalls.has(data.requestId)) {
      const pending = pendingCalls.get(data.requestId)!;
      pendingCalls.delete(data.requestId);
      clearTimeout(pending.timer);
      if (data.error) {
        pending.reject(new Error(data.error));
      } else {
        pending.resolve(data.payload);
      }
      return;
    }

    if (data.type) {
      for (const listener of eventListeners) {
        listener({ type: data.type, payload: data.payload });
      }
    }
  });
}

async function callExtension<T>(type: string, payload?: unknown, timeoutMs = 4000): Promise<T> {
  const runtime = getChromeRuntime();
  if (runtime && isRunningInsideExtension()) {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Délai dépassé sur le service worker extension.')), timeoutMs);
      try {
        runtime.sendMessage({ type, ...(payload && typeof payload === 'object' ? (payload as object) : {}) }, (resp) => {
          clearTimeout(timer);
          resolve(resp as T);
        });
      } catch (err) {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  if (typeof window === 'undefined') {
    throw new Error('Bridge indisponible hors navigateur.');
  }

  ensureWindowBridgeListener();
  const requestId = `bbreq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingCalls.delete(requestId);
      reject(new Error('Extension Chrome BetterBoostcamp non détectée sur cette page.'));
    }, timeoutMs);

    pendingCalls.set(requestId, {
      resolve: (val) => resolve(val as T),
      reject,
      timer,
    });

    window.postMessage(
      {
        source: 'bb-web',
        requestId,
        type,
        payload,
      },
      window.location.origin
    );
  });
}

export function subscribeExtensionBridgeEvents(listener: BridgeEventListener): () => void {
  ensureWindowBridgeListener();
  eventListeners.add(listener);

  const runtime = getChromeRuntime();
  const onRuntimeMsg = (msg: unknown) => {
    const m = msg as { type?: string; payload?: unknown } | undefined;
    if (m?.type && m.type.startsWith('BB_BRIDGE_')) {
      listener({ type: m.type, payload: m.payload });
    }
  };
  if (runtime?.onMessage) {
    runtime.onMessage.addListener(onRuntimeMsg);
  }

  return () => {
    eventListeners.delete(listener);
    if (runtime?.onMessage) {
      runtime.onMessage.removeListener(onRuntimeMsg);
    }
  };
}

export async function pingExtensionBridge(): Promise<ExtensionBridgeStatus> {
  try {
    const res = await callExtension<{
      ok?: boolean;
      version?: string;
      cachedCoursesCount?: number;
      cachedFilesCount?: number;
      cachedAnnouncementsCount?: number;
      detectedTdGroup?: string | null;
      legacyV5CoursesCount?: number;
      lastBoostcampSyncAt?: string | null;
    }>('BB_BRIDGE_PING', undefined, 1400);

    if (!res?.ok) return EMPTY_BRIDGE_STATUS;

    return {
      connected: true,
      mode: isRunningInsideExtension() ? 'extension-page' : 'web-bridge',
      version: res.version || '6.0.0',
      cachedCoursesCount: Number(res.cachedCoursesCount || 0),
      cachedFilesCount: Number(res.cachedFilesCount || 0),
      cachedAnnouncementsCount: Number(res.cachedAnnouncementsCount || 0),
      detectedTdGroup: res.detectedTdGroup || null,
      legacyV5CoursesCount: Number(res.legacyV5CoursesCount || 0),
      lastBoostcampSyncAt: res.lastBoostcampSyncAt || null,
    };
  } catch {
    return EMPTY_BRIDGE_STATUS;
  }
}

export async function pullExtensionSnapshot(): Promise<{
  ok: boolean;
  payload?: BoostcampSyncPayload;
  error?: string;
}> {
  try {
    const res = await callExtension<{ ok?: boolean; payload?: BoostcampSyncPayload; error?: string }>(
      'BB_BRIDGE_PULL_SNAPSHOT',
      undefined,
      6000
    );
    if (!res?.ok || !res.payload) {
      return { ok: false, error: res?.error || 'Aucune donnée Boostcamp enregistrée dans l’extension.' };
    }
    return { ok: true, payload: res.payload };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function requestBoostcampSyncViaBridge(options?: {
  openTabIfMissing?: boolean;
}): Promise<{
  ok: boolean;
  payload?: BoostcampSyncPayload;
  openedTab?: boolean;
  error?: string;
}> {
  try {
    const res = await callExtension<{
      ok?: boolean;
      payload?: BoostcampSyncPayload;
      openedTab?: boolean;
      error?: string;
    }>('BB_BRIDGE_SYNC_BOOSTCAMP', { openTabIfMissing: options?.openTabIfMissing ?? true }, 120000);
    return {
      ok: Boolean(res?.ok),
      payload: res?.payload,
      openedTab: res?.openedTab,
      error: res?.error,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function fetchBoostcampBinaryViaBridge(url: string): Promise<{
  ok: boolean;
  blob?: Blob;
  fileName?: string;
  mimeType?: string;
  isPdf?: boolean;
  error?: string;
}> {
  try {
    const res = await callExtension<{
      ok?: boolean;
      base64?: string;
      fileName?: string;
      mimeType?: string;
      isPdf?: boolean;
      error?: string;
    }>('BB_BRIDGE_FETCH_FILE', { url }, 60000);

    if (!res?.ok || !res.base64) {
      return { ok: false, error: res?.error || 'Impossible de récupérer le fichier depuis Boostcamp.' };
    }

    const binaryStr = atob(res.base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    const mimeType = res.mimeType || (res.isPdf ? 'application/pdf' : 'application/octet-stream');
    return {
      ok: true,
      blob: new Blob([bytes], { type: mimeType }),
      fileName: res.fileName || 'Document.pdf',
      mimeType,
      isPdf: Boolean(res.isPdf),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function fetchPlanningIcsViaBridge(url: string): Promise<{
  ok: boolean;
  icsText?: string;
  error?: string;
}> {
  try {
    const res = await callExtension<{ ok?: boolean; icsText?: string; error?: string }>(
      'BB_BRIDGE_SYNC_PLANNING',
      { url },
      20000
    );
    if (!res?.ok || !res.icsText) {
      return { ok: false, error: res?.error || 'Flux iCal introuvable sur cette URL Planning Omnes.' };
    }
    return { ok: true, icsText: res.icsText };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
