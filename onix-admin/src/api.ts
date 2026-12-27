export type Role = 'client' | 'operator' | 'admin';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed' | 'canceled';
export type ReportStatus = 'open' | 'resolved' | 'rejected';
export interface User {
    id: string;
    role: Role;
    email: string;
    name: string;
    avatarUri?: string;
    age?: number;
    gender?: string;
    about?: string;
    createdAt: number;
    balance?: number;
    blockedAt?: number;
    blockedReason?: string;
    category?: string;
    education?: string;
    experienceYears?: number;
    online?: boolean;
    pricePerMinute?: number;
    rating?: number;
    reviewsCount?: number;
    earned?: number;
    verificationStatus?: 'draft' | 'pending' | 'approved' | 'rejected';
    verificationNote?: string;
    acceptsCalls?: boolean;
    acceptsChat?: boolean;
    pricePerMessage?: number;
}
export interface Call {
    id: string;
    channel: string;
    clientId: string;
    clientName: string;
    operatorId: string;
    operatorName: string;
    kind: 'audio' | 'video';
    status: CallStatus;
    pricePerMinute: number;
    billedSeconds: number;
    total: number;
    operatorShare: number;
    refunded: number;
    endReason?: string;
    reviewed: boolean;
    createdAt: number;
    startedAt?: number;
    endedAt?: number;
}
export interface CallEvent {
    id: number;
    at: number;
    source: 'server' | 'client' | 'operator' | 'admin';
    type: string;
    details: Record<string, unknown>;
}
export interface Report {
    id: string;
    callId: string;
    reporterId: string;
    reporterName: string;
    reporterRole: Role;
    reportedId: string;
    reportedName: string;
    reason: string;
    comment?: string;
    status: ReportStatus;
    resolution?: string;
    refundAmount: number;
    createdAt: number;
    resolvedAt?: number;
    callTotal: number;
    callSeconds: number;
    callRefunded: number;
}
export interface Transaction {
    id: string;
    type: string;
    amount: number;
    title: string;
    createdAt: number;
}
export interface AuditEntry {
    id: number;
    at: number;
    actorId?: string;
    actorName?: string;
    action: string;
    targetId?: string;
    details: Record<string, unknown>;
}
export interface Stats {
    clients: number;
    operators: number;
    operatorsOnline: number;
    callsLive: number;
    callsToday: number;
    revenueToday: number;
    feeToday: number;
    revenueTotal: number;
    feeTotal: number;
    topUpsToday: number;
    openReports: number;
    blockedUsers: number;
}
export interface Lesson {
    id: string;
    title: string;
    author: string;
    category: string;
    durationMin: number;
    videoUrl: string;
    cover: [
        string,
        string
    ];
    description: string;
}
export interface Page<T> {
    items: T[];
    total: number;
}
export class ApiError extends Error {
    code: string;
    status: number;
    constructor(message: string, code: string, status: number) {
        super(message);
        this.code = code;
        this.status = status;
    }
}
const TOKEN_KEY = 'onix.admin.token';
let onLogout: (() => void) | null = null;
export function setLogoutHandler(fn: (() => void) | null) {
    onLogout = fn;
}
export function getToken() {
    return sessionStorage.getItem(TOKEN_KEY);
}
export function setToken(t: string | null) {
    if (t)
        sessionStorage.setItem(TOKEN_KEY, t);
    else
        sessionStorage.removeItem(TOKEN_KEY);
}
async function http<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = getToken();
    let res: Response;
    try {
        res = await fetch(`/v1${path}`, {
            method,
            headers: {
                ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    }
    catch {
        throw new ApiError('Сервер недоступен', 'network', 0);
    }
    if (res.status === 204)
        return undefined as T;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
        if ((res.status === 401 || (res.status === 403 && data?.error?.code === 'blocked')) && token)
            onLogout?.();
        throw new ApiError(data?.error?.message ?? 'Ошибка сервера', data?.error?.code ?? 'unknown', res.status);
    }
    return data as T;
}
const qs = (params: Record<string, string | number | boolean | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
        if (v !== undefined && v !== '' && v !== false)
            q.set(k, String(v));
    const s = q.toString();
    return s ? `?${s}` : '';
};
export const api = {
    analyticsDefinitions: () => http<AnalyticsDefinition[]>('GET', '/admin/analytics'),
    analytics: (kind: string, parameters: AnalyticsParameters) => http<AnalyticsDocument>('GET', `/admin/analytics/${kind}${qs(parameters)}`),
    backups: () => http<BackupStatus>('GET', '/admin/backups'),
    createBackup: () => http<BackupStatus>('POST', '/admin/backups', {}),
    importLessons: (lessons: Lesson[]) => http<ImportResult>('POST', '/admin/lessons/import', { lessons }),
    login: (email: string, password: string) => http<{
        token: string;
        user: User;
    }>('POST', '/auth/login', { email, password }),
    me: () => http<User>('GET', '/me'),
    stats: () => http<Stats>('GET', '/admin/stats'),
    users: (p: {
        q?: string;
        role?: string;
        blocked?: boolean;
        limit?: number;
        offset?: number;
    }) => http<Page<User>>('GET', `/admin/users${qs(p)}`),
    user: (id: string) => http<{
        user: User;
        calls: Call[];
        transactions: Transaction[];
        audit: AuditEntry[];
        connected: boolean;
    }>('GET', `/admin/users/${id}`),
    block: (id: string, reason: string) => http<unknown>('POST', `/admin/users/${id}/block`, { reason }),
    unblock: (id: string) => http<unknown>('POST', `/admin/users/${id}/unblock`, {}),
    adjustBalance: (id: string, amount: number, comment: string) => http<{
        balance: number;
    }>('POST', `/admin/users/${id}/balance`, { amount, comment }),
    takeOffline: (id: string) => http<{
        changed: boolean;
    }>('POST', `/admin/users/${id}/offline`, {}),
    calls: (p: {
        status?: string;
        userId?: string;
        limit?: number;
        offset?: number;
    }) => http<Page<Call>>('GET', `/admin/calls${qs(p)}`),
    call: (id: string) => http<{
        call: Call;
        events: CallEvent[];
        reports: Report[];
    }>('GET', `/admin/calls/${id}`),
    endCall: (id: string, note: string) => http<Call>('POST', `/admin/calls/${id}/end`, { note }),
    refundCall: (id: string, amount: number, comment: string) => http<unknown>('POST', `/admin/calls/${id}/refund`, { amount, comment }),
    reports: (status?: ReportStatus) => http<Report[]>('GET', `/admin/reports${qs({ status })}`),
    resolveReport: (id: string, body: {
        status: 'resolved' | 'rejected';
        resolution: string;
        refund: number;
        blockReported: boolean;
    }) => http<Report>('POST', `/admin/reports/${id}/resolve`, body),
    audit: () => http<AuditEntry[]>('GET', '/admin/audit'),
    lessons: () => http<Lesson[]>('GET', '/lessons'),
    createLesson: (l: Omit<Lesson, 'id'> & {
        id?: string;
    }) => http<Lesson>('POST', '/admin/lessons', l),
    deleteLesson: (id: string) => http<void>('DELETE', `/admin/lessons/${id}`),
};
export { http as workflowHTTP };
export interface AnalyticsDefinition {
    id: string;
    title: string;
    columns: string[];
}
export type AnalyticsParameters = {
    from: string;
    until: string;
    category: string;
};
export interface AnalyticsDocument {
    title: string;
    parameters: AnalyticsParameters;
    generatedAt: string;
    generatedBy: string;
    columns: string[];
    rows: Record<string, unknown>[];
    truncated: boolean;
}
export interface BackupEntry {
    at: string;
    status: string;
    filename?: string;
    bytes?: number;
    error?: string;
    remoteVerified?: boolean;
}
export interface BackupStatus {
    enabled: boolean;
    entries: BackupEntry[];
}
export interface ImportResult {
    imported: number;
    rejected: {
        row: number;
        reason: string;
    }[];
}
export async function downloadAnalytics(kind: string, parameters: AnalyticsParameters, format: 'json' | 'csv') {
    const response = await fetch(`/v1/admin/analytics/${kind}${qs({ ...parameters, format })}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!response.ok)
        throw new Error('Не удалось выгрузить отчёт. Проверьте период и войдите повторно при необходимости.');
    const address = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = address;
    link.download = `fenix-${kind}-${parameters.from}.${format}`;
    link.click();
    URL.revokeObjectURL(address);
}
