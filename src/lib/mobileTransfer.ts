import { z } from 'zod';
import type { CourseFile, MobileStorageSettings } from './types';

export const QrTransferPayloadSchema = z.object({
  v: z.literal(1),
  code: z.string().regex(/^BB-[0-9]{3}-[0-9]{3}$/),
  sender: z.string().min(2),
  createdAt: z.string(),
  expiresAt: z.string(),
  fileIds: z.array(z.string()),
  packIds: z.array(z.string()),
  transport: z.literal('webrtc-dtls'),
});

export type QrTransferPayload = z.infer<typeof QrTransferPayloadSchema>;

export function generatePairingCode(): string {
  const n1 = Math.floor(100 + Math.random() * 900);
  const n2 = Math.floor(100 + Math.random() * 900);
  return `BB-${n1}-${n2}`;
}

export function buildQrTransferPayload(params: {
  senderEmail: string;
  fileIds: string[];
  packIds: string[];
  code?: string;
}): QrTransferPayload {
  const now = Date.now();
  return {
    v: 1,
    code: params.code ?? generatePairingCode(),
    sender: params.senderEmail,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 5 * 60_000).toISOString(),
    fileIds: params.fileIds,
    packIds: params.packIds,
    transport: 'webrtc-dtls',
  };
}

export function encodeTransferLink(payload: QrTransferPayload, baseUrl: string): string {
  const json = JSON.stringify(payload);
  const b64 = btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const cleanBase = baseUrl.split('#')[0];
  return `${cleanBase}#/app?receive=${b64}`;
}

export function decodeTransferToken(token: string): {
  ok: true;
  payload: QrTransferPayload;
} | {
  ok: false;
  error: string;
} {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(escape(atob(padded)));
    const parsed = QrTransferPayloadSchema.safeParse(JSON.parse(json));
    if (!parsed.success) {
      return { ok: false, error: 'Payload de transfert QR invalide.' };
    }
    return { ok: true, payload: parsed.data };
  } catch {
    return { ok: false, error: 'Impossible de lire ce code de transfert.' };
  }
}

export function parseSizeLabelToMb(sizeLabel: string): number {
  const clean = sizeLabel.replace(',', '.').trim().toLowerCase();
  const num = parseFloat(clean);
  if (!Number.isFinite(num)) return 0;
  if (clean.includes('ko') || clean.includes('kb')) return num / 1024;
  return num;
}

export function resolveMobileFileSource(
  file: CourseFile,
  storage: MobileStorageSettings
): {
  mode: 'pwa' | 'onedrive' | 'qr' | 'boostcamp';
  label: string;
} {
  if (storage.qrReceivedFileIds.includes(file.id)) {
    return { mode: 'qr', label: 'Reçu via QR (hors ligne)' };
  }
  if (storage.pwaCachedFileIds.includes(file.id)) {
    return { mode: 'pwa', label: 'Cache PWA hors ligne' };
  }
  const inOneDrive =
    storage.mobileShareEnabled &&
    (storage.oneDriveScope === 'all' || storage.oneDriveSubjectIds.includes(file.subjectId));
  if (inOneDrive) {
    return { mode: 'onedrive', label: 'OneDrive ECE (1 To)' };
  }
  return { mode: 'boostcamp', label: 'Lien direct Boostcamp' };
}
