const BASE = (import.meta.env.VITE_API_BASE ?? '/api').replace(/\/$/, '')
// 写操作令牌，与后端 RTL_TOKEN 配同一值（默认值见 backend/src/config/index.ts），
// 正式部署用 .env 的 VITE_RTL_KEY 覆盖。GET 不附头（后端对 GET 不设门）。
const WRITE_TOKEN = import.meta.env.VITE_RTL_KEY ?? 'reliq-2026'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const method = init?.method ?? 'GET'
  const extra = (init?.headers ?? {}) as Record<string, string>
  const headers: Record<string, string> = { ...extra }
  // Content-Type 仅在确有 body 时设置——DELETE 等"空 body + json Content-Type"
  // 的请求会被 Fastify 以 FST_ERR_CTP_EMPTY_JSON_BODY 拒成 400（前端删除功能曾因此全灭）
  if (init?.body != null) headers['Content-Type'] = 'application/json'
  if (method !== 'GET' && method !== 'HEAD') headers['x-rtl-key'] = WRITE_TOKEN
  const { headers: _omit, ...rest } = init ?? {}
  const res = await fetch(`${BASE}${path}`, { ...rest, headers })
  if (!res.ok) {
    let detail = ''
    try {
      const body = (await res.json()) as { error?: unknown }
      if (typeof body.error === 'string') detail = body.error
    } catch {
      // 非 JSON 错误响应仍保留下面的 HTTP 状态提示。
    }
    throw new Error(detail || `API ${res.status}: ${res.statusText}`)
  }
  return (await res.json()) as T
}

export interface TermHistoryChange {
  field: string
  label: string
  from: string
  to: string
}

export interface TermHistoryItem {
  id: number
  at: string
  action: 'create' | 'update' | 'delete'
  target: 'term_entry' | 'term_section'
  targetId: number | null
  targetName: string
  sectionTitle: string
  changes: TermHistoryChange[]
}

export const api = {
  health: () => request<{ ok: boolean }>('/health'),
  overview: () => request<import('@rtl/shared').OverviewStats>('/overview'),
  backupStatus: () => request<{ lastBackupAt: string | null; version: number; dirty: boolean }>('/backup/status'),
  // 手动快照同步（词典页管理员面板）：SQLite → db-snapshot.json，即时生效。
  syncSnapshot: () =>
    request<{ generatedAt: string; version: number; tables: number; rows: number; syncedAt: string }>(
      '/backup/sync',
      { method: 'POST' },
    ),
  // 术语字典修改历史（默认近 48 小时）。
  termHistory: (hours = 48) =>
    request<{ windowHours: number; items: TermHistoryItem[] }>(`/term-history?hours=${hours}`),
  list: <T>(resource: string) => request<T[]>(`/${resource}`),
  get: <T>(resource: string, id: number | string) => request<T>(`/${resource}/${id}`),
  // 藏书阁总览页轻量计数（pvz_plants 条目数等派生统计，避免整表拉取）
  armariumOverviewCounts: () => request<{ plants: number }>('/armarium/overview/counts'),
  create: <T>(resource: string, body: unknown) =>
    request<T>(`/${resource}`, { method: 'POST', body: JSON.stringify(body) }),
  update: <T>(resource: string, id: number | string, body: unknown) =>
    request<T>(`/${resource}/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (resource: string, id: number | string) =>
    request<void>(`/${resource}/${id}`, { method: 'DELETE' }),
  // 批量拖拽排序：单请求单事务，禁止前端循环发 N 次 PUT（CONVENTIONS §2.2）。
  reorder: <T>(resource: string, items: Array<{ id: number | string; sortOrder: number }>) =>
    request<T>(`/${resource}/reorder`, { method: 'POST', body: JSON.stringify(items) }),
  // 域外书架（features/launcher/）：开馆（拉起启动脚本）/ 在馆探测 / 启动路径校验。
  // launch 与 validate 是 POST，自动过 x-rtl-key 门；status 是 GET 不设防。
  launcherLaunch: (id: number | string) =>
    request<{ ok: boolean; name: string }>(`/launcher/launch/${id}`, { method: 'POST' }),
  launcherStatus: (id: number | string) =>
    request<import('@rtl/shared').LauncherStatus>(`/launcher/status/${id}`),
  launcherValidate: (path: string) =>
    request<{ exists: boolean }>('/launcher/validate', { method: 'POST', body: JSON.stringify({ path }) }),
  uploadImage: async (
    file: File,
    kind: 'portrait' | 'preview' | 'floor',
  ): Promise<{ url: string }> => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch(`${BASE}/turris/upload?kind=${kind}`, {
      method: 'POST',
      headers: { 'x-rtl-key': WRITE_TOKEN },
      body: fd,
    })
    if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`)
    return (await res.json()) as { url: string }
  },
  generateArt: (prompt: string, kind: 'portrait' | 'floor') =>
    request<{ url: string; raw?: string; model?: string }>(`/turris/art/generate?kind=${kind}`, {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }),
  uploadAnomalyImage: async (file: File, code: string): Promise<{ url: string }> => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch(`${BASE}/armarium/anomaly-image?code=${encodeURIComponent(code)}`, {
      method: 'POST',
      headers: { 'x-rtl-key': WRITE_TOKEN },
      body: fd,
    })
    if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`)
    return (await res.json()) as { url: string }
  },
  removeAnomalyImage: (url: string) =>
    request<{ ok: boolean }>(`/armarium/anomaly-image?url=${encodeURIComponent(url)}`, {
      method: 'DELETE',
    }),
  uploadSpaceImage: async (file: File, code: string): Promise<{ url: string }> => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch(`${BASE}/armarium/space-image?code=${encodeURIComponent(code)}`, {
      method: 'POST',
      headers: { 'x-rtl-key': WRITE_TOKEN },
      body: fd,
    })
    if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`)
    return (await res.json()) as { url: string }
  },
  removeSpaceImage: (url: string) =>
    request<{ ok: boolean }>(`/armarium/space-image?url=${encodeURIComponent(url)}`, {
      method: 'DELETE',
    }),
  // 服务端 PDF 导出（双段式①）：同步阻塞至 PDF 就绪，返回暂存 id + 下载地址（双段式②）
  exportAnomalyReport: async (id: number | string): Promise<{ id: string; filename: string; fileUrl: string }> => {
    const res = await request<{ id: string; filename: string }>(
      `/armarium/export/anomaly/${id}`,
      { method: 'POST' },
    )
    return { ...res, fileUrl: `${BASE}/armarium/export/anomaly/file/${res.id}` }
  },
  // 超自然空间报告单导出（与 anomaly 双段式同构）
  exportSpaceReport: async (id: number | string): Promise<{ id: string; filename: string; fileUrl: string }> => {
    const res = await request<{ id: string; filename: string }>(
      `/armarium/export/space/${id}`,
      { method: 'POST' },
    )
    return { ...res, fileUrl: `${BASE}/armarium/export/space/file/${res.id}` }
  },
}
