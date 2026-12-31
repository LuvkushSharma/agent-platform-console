export type GraphNode = {
  id: string
  type: string
  config: Record<string, unknown>
}

export type GraphEdge = {
  id: string
  source: string
  target: string
  source_handle?: string | null
  target_handle?: string | null
}

export type Version = {
  id: string
  version_number: number
  status: 'draft' | 'active' | 'shadow' | 'archived'
  definition: { schema_version: 1; nodes: GraphNode[]; edges: GraphEdge[] }
  editor_state: { positions?: Record<string, { x: number; y: number }> }
}

export type Workflow = {
  id: string
  name: string
  description: string | null
  updated_at: string
  versions: Version[]
}

export type AuthUser = { email: string; tenant_id: string }
export type LoginResponse = { access_token: string; token_type: 'bearer'; expires_in: number; user: AuthUser }

export const baseUrl = import.meta.env.VITE_PLATFORM_API_URL || 'http://127.0.0.1:8001'

export async function checkApiHealth(): Promise<void> {
  const response = await fetch(`${baseUrl}/health`)
  if (!response.ok) throw new Error(`Platform API health check failed (${response.status}).`)
}

export const login = (email: string, password: string) =>
  call<LoginResponse>('/api/v1/auth/login', '', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })

export const signup = (email: string, password: string) =>
  call<LoginResponse>('/api/v1/auth/signup', '', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })

export const googleLogin = (credential: string) =>
  call<LoginResponse>('/api/v1/auth/google', '', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  })

export const currentUser = (token: string) => call<AuthUser>('/api/v1/auth/me', token)

export async function call<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 20000)
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    })
  } catch (error) {
    if (controller.signal.aborted) throw new Error('The Platform API took too long to respond. Check the service and try again.')
    throw new Error(`Could not reach the Platform API at ${baseUrl}. Check that the service is running and reachable.`)
  } finally {
    window.clearTimeout(timeout)
  }
  if (!response.ok) {
    let detail = `Request failed (${response.status})`
    try {
      const body = await response.json() as unknown
      const message = readableError(body)
      if (message) detail = message
    } catch { /* The API may return a non-JSON proxy error. */ }
    throw new Error(detail)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

function readableError(value: unknown): string | null {
  if (typeof value === 'string') return value.trim() || null
  if (Array.isArray(value)) {
    const messages = value.map(readableError).filter((item): item is string => Boolean(item))
    return messages.length ? messages.join('; ') : null
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    for (const key of ['detail', 'message', 'error']) {
      const message = readableError(record[key])
      if (message) return message
    }
    if (typeof record.msg === 'string') {
      const location = Array.isArray(record.loc) ? record.loc.filter(part => typeof part === 'string' || typeof part === 'number').join('.') : ''
      return location ? `${location}: ${record.msg}` : record.msg
    }
  }
  return null
}

export const api = {
  list: (token: string) => call<Workflow[]>('/api/v1/workflows', token),
  create: (token: string, name: string, nodes: GraphNode[], edges: GraphEdge[], positions: Record<string, { x: number; y: number }>) =>
    call<Workflow>('/api/v1/workflows', token, {
      method: 'POST',
      body: JSON.stringify({
        name,
        description: 'Created in Agent Platform Console',
        definition: { schema_version: 1, nodes, edges },
        editor_state: { positions },
      }),
    }),
  createVersion: (token: string, workflowId: string, source?: { definition: Version['definition']; editor_state: Version['editor_state'] }) =>
    call<Version>(`/api/v1/workflows/${workflowId}/versions`, token, {
      method: 'POST',
      body: JSON.stringify(source || {}),
    }),
  update: (token: string, workflowId: string, version: Version, nodes: GraphNode[], edges: GraphEdge[], positions: Record<string, { x: number; y: number }>) =>
    call<Version>(`/api/v1/workflows/${workflowId}/versions/${version.version_number}`, token, {
      method: 'PUT',
      body: JSON.stringify({ definition: { schema_version: 1, nodes, edges }, editor_state: { positions } }),
    }),
  transition: (token: string, workflowId: string, versionNumber: number, target_status: 'active' | 'shadow' | 'archived') =>
    call<Version>(`/api/v1/workflows/${workflowId}/versions/${versionNumber}/transitions`, token, {
      method: 'POST',
      body: JSON.stringify({ target_status }),
    }),
  delete: (token: string, workflowId: string) =>
    call<void>(`/api/v1/workflows/${workflowId}`, token, { method: 'DELETE' }),
}
