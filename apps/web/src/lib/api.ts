import type {
  ActiveDelegation,
  EffectiveRoleBadge,
  PermissionOverrides,
  QuickUpdateColor,
  SystemRole,
  TaskPriority,
  TaskStatus,
  TaskType,
  TaskVisualState,
} from '@qlcv/shared';

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

const TOKEN_KEY = 'qlcv_dcks_jwt';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
  clearApiReadCache();
}

/**
 * Resolves relative API avatar paths (`/users/:id/avatar?v=...`) against API_BASE,
 * while passing through data URIs and external HTTPS URLs unchanged.
 */
export function resolveAvatarUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('data:') || /^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/')) return `${API_BASE}${url}`;
  return url;
}

const READ_CACHE_PATHS = new Set(['/users', '/teams']);
const READ_CACHE_TTL_MS = 60_000;
const readCache = new Map<string, { expiresAt: number; data: unknown }>();
const inflightReads = new Map<string, Promise<unknown>>();

export function clearApiReadCache(prefix?: string) {
  if (!prefix) {
    readCache.clear();
    inflightReads.clear();
    return;
  }
  for (const key of readCache.keys()) {
    if (key.startsWith(prefix)) readCache.delete(key);
  }
}

export interface ApiUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phoneZalo?: string | null;
  avatarUrl?: string | null;
  officialTitle: string;
  areaSummary: string | null;
  themePref: string;
  systemRole: SystemRole;
  effectiveRole: EffectiveRoleBadge;
  ledTeamIds: string[];
  memberTeamIds: string[];
  activeDelegation: ActiveDelegation | null;
  permissionOverrides?: PermissionOverrides | null;
}

export interface StaffMember {
  id: string;
  username: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  systemRole: SystemRole;
  officialTitle: string;
  areaSummary: string | null;
  ledTeamIds: string[];
  ledTeamNames: string[];
  memberTeamIds: string[];
}

export interface TeamItem {
  id: string;
  name: string;
  type: 'REGULAR' | 'PROJECT';
  description: string | null;
  leaderId: string;
  leader: { id: string; fullName: string; officialTitle: string; systemRole: SystemRole };
  memberIds: string[];
  members: Array<{ id: string; fullName: string; officialTitle: string; systemRole: SystemRole }>;
  progressPct: number;
}

export interface TaskItem {
  id: string;
  code: string;
  title: string;
  type: TaskType;
  source: string;
  priority: TaskPriority;
  docInNo: string | null;
  oneStopCode: string | null;
  orgName: string | null;
  ownerId: string;
  coOwnerIds: string[];
  coOwners?: Array<{ id: string; fullName: string; officialTitle: string }>;
  watcherIds: string[];
  teamId: string | null;
  startDate: string;
  dueDate: string;
  status: TaskStatus;
  visualState: TaskVisualState;
  quickUpdateColor: QuickUpdateColor;
  daysRemaining?: number;
  progressPct: number;
  hasBlocker: boolean;
  blockerNote: string | null;
  lastProgressUpdatedAt: string | null;
  reportSubmittedAt: string | null;
  completedAt: string | null;
  ttNote: string | null;
  tpNote: string | null;
  qualityRating: number | null;
  returnedCount: number;
  checklist: Array<{ id: string; text: string; done: boolean }>;
  owner: {
    id: string;
    username: string;
    fullName: string;
    officialTitle: string;
    systemRole: SystemRole;
  };
  team: {
    id: string;
    name: string;
    leaderId: string;
    leader: { id: string; fullName: string; systemRole: SystemRole };
  } | null;
  resultDocs: Array<{
    id: string;
    docNo: string;
    docDate: string;
    summary: string;
    eofficeStatus: 'SUBMITTED_LDS' | 'ISSUED';
  }>;
  logs: Array<{
    id: string;
    logType: string;
    content: string;
    onBehalfOfTp: boolean;
    createdAt: string;
    actor: { id: string; fullName: string; officialTitle: string; systemRole: SystemRole };
  }>;
}

export class ApiError extends Error {
  status: number;
  regulationRef?: string;
  constructor(message: string, status: number, regulationRef?: string) {
    super(message);
    this.status = status;
    this.regulationRef = regulationRef;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isCacheableGet = method === 'GET' && READ_CACHE_PATHS.has(path) && !options.signal;

  if (isCacheableGet) {
    const cached = readCache.get(path);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const inflight = inflightReads.get(path);
    if (inflight) {
      return inflight as Promise<T>;
    }
  }

  const execute = async (): Promise<T> => {
    const token = getStoredToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });

    if (!res.ok) {
      let payload: any = {};
      try {
        payload = await res.json();
      } catch {
        // ignore non-json
      }
      if (
        res.status === 401 &&
        typeof window !== 'undefined' &&
        !path.startsWith('/auth/login') &&
        !path.startsWith('/auth/request-reset')
      ) {
        setStoredToken(null);
        if (window.location.pathname !== '/login') {
          window.location.replace('/login');
        }
      }
      const msg =
        (Array.isArray(payload?.message) ? payload.message[0] : payload?.message) ??
        `Lỗi hệ thống (HTTP ${res.status})`;
      throw new ApiError(msg, res.status, payload?.regulationRef);
    }

    const json = (await res.json()) as T;

    // Invalidate directory/team cache automatically on related writes
    if (method !== 'GET') {
      if (path.startsWith('/users') || path.startsWith('/auth/profile')) {
        clearApiReadCache('/users');
      }
      if (path.startsWith('/teams')) {
        clearApiReadCache('/teams');
      }
    } else if (isCacheableGet) {
      readCache.set(path, { expiresAt: Date.now() + READ_CACHE_TTL_MS, data: json });
    }

    return json;
  };

  if (isCacheableGet) {
    const p = execute().finally(() => inflightReads.delete(path));
    inflightReads.set(path, p);
    return p;
  }

  return execute();
}

export async function downloadExcelExport(queryString: string): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/views/tasks/export.xlsx${queryString}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new ApiError('Không thể xuất tệp Excel.', res.status);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `QLCV_Phong_DCKS_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export async function uploadEofficeFile<T>(file: File): Promise<T> {
  const token = getStoredToken();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE}/eoffice/parse`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  if (!res.ok) {
    let payload: any = {};
    try {
      payload = await res.json();
    } catch {
      // ignore
    }
    throw new ApiError(
      payload?.message ?? `Không thể đọc tệp eOffice (HTTP ${res.status})`,
      res.status,
      payload?.regulationRef,
    );
  }
  return res.json() as Promise<T>;
}

export async function downloadEofficeSample(): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/eoffice/sample.xlsx`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new ApiError('Không thể tải tệp mẫu eOffice.', res.status);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Mau_eOffice_Phong_DCKS.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export async function downloadBinaryFile(
  path: string,
  filename: string,
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new ApiError(`Không thể tải tệp (${res.status}).`, res.status);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
