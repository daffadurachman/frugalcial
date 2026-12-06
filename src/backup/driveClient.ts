import { z } from 'zod';

export const DRIVE_APPDATA_SCOPE =
  'https://www.googleapis.com/auth/drive.appdata';
export const BACKUP_FILENAME = 'frugalcial-backup.frugalcial';

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>;

export class DriveAuthError extends Error {
  constructor(message = 'Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export class DriveQuotaError extends Error {
  constructor(message = 'Google Drive storage quota exceeded.') {
    super(message);
    this.name = 'DriveQuotaError';
  }
}

export interface OAuthRedirectParams {
  readonly clientId: string;
  readonly redirectUri: string;
  readonly state: string;
}

/** Full-page OAuth 2.0 redirect URL compatible with COOP: same-origin (no popups). */
export function buildOAuthRedirectUrl(params: OAuthRedirectParams): string {
  const query = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'token',
    scope: DRIVE_APPDATA_SCOPE,
    include_granted_scopes: 'true',
    state: params.state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`;
}

export function parseOAuthRedirectFragment(
  urlOrHash: string
): { readonly accessToken: string; readonly state: string | null } | null {
  const hashIndex = urlOrHash.indexOf('#');
  const fragment = hashIndex >= 0 ? urlOrHash.slice(hashIndex + 1) : urlOrHash;
  const params = new URLSearchParams(fragment);
  const accessToken = params.get('access_token');
  if (!accessToken) return null;
  return {
    accessToken,
    state: params.get('state'),
  };
}

const DriveListSchema = z.object({
  files: z.array(
    z.object({
      id: z.string().min(1),
      modifiedTime: z.string().optional(),
    })
  ),
});

const DriveFileResourceSchema = z.object({
  id: z.string().min(1),
  modifiedTime: z.string().optional(),
});

export interface DriveSyncClient {
  findLatestBackupFile(
    accessToken: string
  ): Promise<{ readonly fileId: string; readonly modifiedTime: string | null } | null>;
  uploadEncryptedBackup(
    accessToken: string,
    blob: Uint8Array,
    existingFileId: string | null
  ): Promise<{ readonly fileId: string; readonly modifiedTime: string | null }>;
  downloadEncryptedBackup(
    accessToken: string,
    fileId: string
  ): Promise<Uint8Array>;
}

function assertDriveOk(res: Response): void {
  if (res.status === 401) throw new DriveAuthError();
  if (res.status === 403) throw new DriveQuotaError();
  if (!res.ok) {
    throw new Error(`Google Drive API error (${res.status})`);
  }
}

export function createDriveSyncClient(
  fetchFn: FetchLike = fetch
): DriveSyncClient {
  return {
    async findLatestBackupFile(accessToken: string) {
      const q = encodeURIComponent(`name='${BACKUP_FILENAME}' and trashed=false`);
      const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime%20desc&pageSize=1`;
      const res = await fetchFn(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assertDriveOk(res);
      const parsed = DriveListSchema.parse(await res.json());
      const first = parsed.files[0];
      return first
        ? { fileId: first.id, modifiedTime: first.modifiedTime ?? null }
        : null;
    },

    async uploadEncryptedBackup(
      accessToken: string,
      blob: Uint8Array,
      existingFileId: string | null
    ) {
      if (existingFileId) {
        const url = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=media&fields=id,modifiedTime`;
        const res = await fetchFn(url, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/octet-stream',
          },
          body: blob as unknown as BodyInit,
        });
        assertDriveOk(res);
        const parsed = DriveFileResourceSchema.parse(await res.json());
        return {
          fileId: parsed.id,
          modifiedTime: parsed.modifiedTime ?? null,
        };
      }

      const boundary = 'frugalcial_boundary_v1';
      const metadataPart =
        `--${boundary}\r\n` +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify({ name: BACKUP_FILENAME, parents: ['appDataFolder'] }) +
        '\r\n';
      const mediaHeader =
        `--${boundary}\r\n` +
        'Content-Type: application/octet-stream\r\n\r\n';
      const closing = `\r\n--${boundary}--`;

      const enc = new TextEncoder();
      const headBytes = enc.encode(metadataPart + mediaHeader);
      const tailBytes = enc.encode(closing);
      const body = new Uint8Array(
        headBytes.byteLength + blob.byteLength + tailBytes.byteLength
      );
      body.set(headBytes, 0);
      body.set(blob, headBytes.byteLength);
      body.set(tailBytes, headBytes.byteLength + blob.byteLength);

      const url =
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime';
      const res = await fetchFn(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: body as unknown as BodyInit,
      });
      assertDriveOk(res);
      const parsed = DriveFileResourceSchema.parse(await res.json());
      return {
        fileId: parsed.id,
        modifiedTime: parsed.modifiedTime ?? null,
      };
    },

    async downloadEncryptedBackup(accessToken: string, fileId: string) {
      const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
      const res = await fetchFn(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.status === 404) {
        throw new Error('No cloud backup exists yet.');
      }
      assertDriveOk(res);
      return new Uint8Array(await res.arrayBuffer());
    },
  };
}
