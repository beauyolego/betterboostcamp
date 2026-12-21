/**
 * Microsoft Graph OneDrive ECE (1 To) opt-in file sync helper.
 * Uses the Microsoft OAuth provider_token obtained via Azure Entra ID sign-in.
 * Zero byte stored on our servers: files go directly into /BetterBoostcamp-Cours/ in the student's own OneDrive.
 */

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
const ONEDRIVE_ROOT_FOLDER = 'BetterBoostcamp-Cours';

export interface OneDriveCourseItem {
  id: string;
  name: string;
  size: number;
  webUrl: string;
  downloadUrl?: string;
  lastModifiedDateTime: string;
}

function sanitizeSegment(raw: string): string {
  return raw.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Cours';
}

/**
 * Checks whether Microsoft Graph Files.ReadWrite scope is active on the current Azure token.
 * If the Omnes DSI blocks Files.ReadWrite, returns { ok: false, dsiBlocked: true }.
 */
export async function probeOneDriveAccess(providerToken: string): Promise<{
  ok: boolean;
  dsiBlocked?: boolean;
  quotaTotalGb?: number;
  error?: string;
}> {
  if (!providerToken) {
    return { ok: false, error: 'Reconnecte-toi via Microsoft (@edu.ece.fr) pour autoriser OneDrive.' };
  }
  try {
    const res = await fetch(`${GRAPH_BASE}/me/drive`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        dsiBlocked: true,
        error: 'Accès OneDrive refusé par le tenant Microsoft (utilise le lien Boostcamp + cache PWA ou le QR code).',
      };
    }
    if (!res.ok) {
      return { ok: false, error: `Microsoft Graph HTTP ${res.status}` };
    }
    const data = (await res.json()) as { quota?: { total?: number } };
    const totalGb = data.quota?.total ? Math.round(data.quota.total / 1_073_741_824) : undefined;
    return { ok: true, quotaTotalGb: totalGb };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Erreur réseau OneDrive.' };
  }
}

/**
 * Uploads a course file (< 4 Mo simple upload) directly into /BetterBoostcamp-Cours/<subject>/<fileName>.
 */
export async function uploadFileToOneDrive(params: {
  providerToken: string;
  subjectName: string;
  fileName: string;
  blob: Blob;
}): Promise<{ ok: true; item: OneDriveCourseItem } | { ok: false; error: string }> {
  const { providerToken, subjectName, fileName, blob } = params;
  const folder = encodeURIComponent(sanitizeSegment(subjectName));
  const safeName = encodeURIComponent(sanitizeSegment(fileName));
  const url = `${GRAPH_BASE}/me/drive/root:/${ONEDRIVE_ROOT_FOLDER}/${folder}/${safeName}:/content`;

  try {
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${providerToken}`,
        'Content-Type': blob.type || 'application/octet-stream',
      },
      body: blob,
    });
    if (!res.ok) {
      return { ok: false, error: `Upload OneDrive HTTP ${res.status}` };
    }
    const data = (await res.json()) as OneDriveCourseItem;
    return { ok: true, item: data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Échec de l’envoi OneDrive.' };
  }
}

/**
 * Lists files previously synchronized in /BetterBoostcamp-Cours/<subject>.
 */
export async function listOneDriveSubjectFiles(
  providerToken: string,
  subjectName: string
): Promise<OneDriveCourseItem[]> {
  const folder = encodeURIComponent(sanitizeSegment(subjectName));
  const url = `${GRAPH_BASE}/me/drive/root:/${ONEDRIVE_ROOT_FOLDER}/${folder}:/children`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${providerToken}` },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    value?: Array<OneDriveCourseItem & { '@microsoft.graph.downloadUrl'?: string }>;
  };
  return (data.value ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    size: item.size,
    webUrl: item.webUrl,
    downloadUrl: item['@microsoft.graph.downloadUrl'],
    lastModifiedDateTime: item.lastModifiedDateTime,
  }));
}
