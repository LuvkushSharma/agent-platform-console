import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import SelectField from './SelectField'
import { Conditions, type Rule } from './Conditions'
import { ReactFlow, Background, Controls, Handle, Position, addEdge, useNodesState, useEdgesState, type Node, type Edge, type NodeProps } from '@xyflow/react'
import { Sparkles, Workflow as FlowIcon, Bot, Database, Layers, Activity, Plug, Settings, Plus, Play, Save, Pause, Send, X, Code, GitBranch, ArrowRight, Pencil, Check, CircleHelp, Upload, Trash2, BookOpen, Info, FileText, CircleUserRound, GraduationCap, ChevronDown, KeyRound } from 'lucide-react'
import { api, baseUrl, call, checkApiHealth, currentUser, googleLogin, login, signup, type AuthUser, type LoginResponse, type Workflow, type GraphNode, type GraphEdge } from './api'
import AgentsPage, { type AgentProfile } from './AgentsPage'
import MemoryPage from './MemoryPage'
import SettingsPage from './SettingsPage'
import GatewayPage from './GatewayPage'
import SkillsPage from './SkillsPage'
import AboutPage from './AboutPage'
import UsagePage from './UsagePage'
import LearnPage from './LearnPage'

type Item = { id: string; name: string; config: Record<string, unknown> }
type Plan = { workflow: { name: string; definition: { nodes: GraphNode[]; edges: GraphEdge[] } }; missing_actions: string[]; questions: string[]; explanation: string }
type ActionInfo = { id: string; name: string; available: boolean; reason?: string }
type WorkflowAgent = { id: string; name: string; config: Record<string, unknown> }
type GoogleIdentity = { accounts: { id: { initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void; renderButton: (element: HTMLElement, options: Record<string, unknown>) => void } } }
declare global { interface Window { google?: GoogleIdentity } }
const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

function GoogleSignInButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const target = useRef<HTMLDivElement>(null)
  const credentialHandler = useRef(onCredential)
  credentialHandler.current = onCredential
  useEffect(() => {
    if (!googleClientId || !target.current) return
    let cancelled = false
    const render = () => {
      if (cancelled || !target.current || !window.google) return
      window.google.accounts.id.initialize({ client_id: googleClientId, callback: response => { if (response.credential) credentialHandler.current(response.credential) } })
      window.google.accounts.id.renderButton(target.current, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', width: 360, logo_alignment: 'left' })
    }
    if (window.google) render()
    else {
      let script = document.querySelector<HTMLScriptElement>('script[data-google-identity]')
      if (!script) {
        script = document.createElement('script')
        script.src = 'https://accounts.google.com/gsi/client'
        script.async = true
        script.defer = true
        script.dataset.googleIdentity = 'true'
        document.head.appendChild(script)
      }
      script.addEventListener('load', render)
    }
    return () => { cancelled = true }
  }, [])
  return googleClientId ? <div className="google-signin" ref={target} /> : <div className="oauth-unconfigured">Google sign-in appears here after <code>VITE_GOOGLE_CLIENT_ID</code> is set for the console build.</div>
}
const tabs = [{ name: 'Workflows', icon: FlowIcon }, { name: 'Agents', icon: Bot }, { name: 'Skills', icon: BookOpen }, { name: 'Gateway', icon: Plug }, { name: 'Knowledge', icon: Database }, { name: 'Memory', icon: Layers }, { name: 'Usage', icon: Activity }, { name: 'Integrations', icon: Plug }, { name: 'Settings', icon: Settings }, { name: 'Learn', icon: GraduationCap }, { name: 'About', icon: Info }]
const initial: Node[] = [
  { id: 'start', type: 'step', position: { x: 70, y: 150 }, data: { kind: 'manual_trigger', label: 'Manual trigger', config: {} } },
  { id: 'set', type: 'step', position: { x: 390, y: 150 }, data: { kind: 'transform', label: 'Set fields', config: { set: { message: 'Hello from Northstar' } } } },
  { id: 'end', type: 'step', position: { x: 710, y: 150 }, data: { kind: 'end', label: 'Finish', config: {} } },
]
const initialEdges = [{ id: 'a', source: 'start', target: 'set' }, { id: 'b', source: 'set', target: 'end' }]
function Step({ data, selected }: NodeProps) {
  const kind = String(data.kind)
  return <div className={`flow-step ${selected ? 'selected' : ''}`}><div className={`step-symbol ${kind}`}>{kind === 'condition' ? <GitBranch /> : kind === 'custom_code' ? <Code /> : kind === 'llm' ? <Sparkles /> : kind === 'agent' ? <Bot /> : kind === 'knowledge_search' ? <Database /> : <FlowIcon />}</div><div><small>{kind.replaceAll('_', ' ')}</small><strong>{String(data.label)}</strong></div>{kind !== 'manual_trigger' && <Handle type="target" position={Position.Left} />}{kind !== 'end' && (kind === 'condition' ? <><Handle type="source" position={Position.Right} id="true" style={{ top: '30%' }} /><Handle type="source" position={Position.Right} id="false" style={{ top: '75%' }} /><span className="branch-label">Yes / No</span></> : <Handle type="source" position={Position.Right} />)}</div>
}
const nodeTypes = { step: Step }
const kinds = ['transform', 'condition', 'child_workflow', 'agent', 'knowledge_search', 'custom_code', 'llm', 'http', 'end']

function knowledgeChunks(text: string): string[] {
  const normalized = text.trim()
  return normalized ? Array.from({ length: Math.ceil(normalized.length / 1000) }, (_, index) => normalized.slice(index * 1000, index * 1000 + 1200)) : []
}

function LandingWorkflowPreview() {
  const [positions, setPositions] = useState(() => {
    const width = window.innerWidth
    if (width >= 1120) return [{ x: Math.min(760, width * .51), y: 48 }, { x: Math.min(1010, width * .68), y: 190 }, { x: Math.min(760, width * .51), y: 350 }, { x: Math.min(1010, width * .68), y: 510 }]
    return [{ x: 0, y: 12 }, { x: Math.max(118, width - 250), y: 12 }, { x: 0, y: 120 }, { x: Math.max(118, width - 250), y: 120 }]
  })
  const [messageIndex, setMessageIndex] = useState(0)
  const [activeNode, setActiveNode] = useState(0)
  const [playing, setPlaying] = useState(true)
  const drag = useRef<{ index: number; x: number; y: number } | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const messages = ['I found the key details.', 'Checking the request now…', 'I found the matching knowledge.', 'Everything looks ready.']
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setMessageIndex(index => (index + 1) % messages.length), 2600)
    const workflowTimer = window.setInterval(() => setActiveNode(index => (index + 1) % 4), 1850)
    return () => { window.clearInterval(timer); window.clearInterval(workflowTimer) }
  }, [playing])
  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || !stage.current) return
    const { index, x, y } = drag.current
    const bounds = stage.current.getBoundingClientRect()
    const nodeWidth = window.innerWidth < 560 ? 174 : 220
    setPositions(current => current.map((point, i) => i === index ? {
      x: Math.max(0, Math.min(bounds.width - nodeWidth, point.x + event.clientX - x)),
      y: Math.max(0, Math.min(bounds.height - 76, point.y + event.clientY - y)),
    } : point))
    drag.current = { index, x: event.clientX, y: event.clientY }
  }
  const links = [[0, 1], [1, 2], [2, 3]] as const
  return <div className="signed-out-preview" aria-label="Interactive workflow preview. Drag the workflow nodes to move them.">
    <div className="preview-window-head"><span><i/> Animated product tour</span><span>Northstar Studio · 00:30</span></div>
    <div className="preview-stage" ref={stage} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
      <svg className="preview-connections" aria-hidden="true">
        {links.map(([from, to]) => {
          const a = positions[from], b = positions[to]
          const sx = a.x + (window.innerWidth < 560 ? 162 : 208), sy = a.y + 36, ex = b.x, ey = b.y + 36, bend = Math.max(32, Math.abs(ex - sx) * .42)
          const pathId = `preview-link-${from}-${to}`
          return <g key={`${from}-${to}`}><path id={pathId} d={`M ${sx} ${sy} C ${sx + bend} ${sy}, ${ex - bend} ${ey}, ${ex} ${ey}`} /><circle className="preview-signal" r="4"><animateMotion dur="1.55s" repeatCount="indefinite" begin={`${from * .45}s`}><mpath href={`#${pathId}`} /></animateMotion></circle></g>
        })}
      </svg>
      {[
        { label: 'TRIGGER', title: 'New request', icon: <FlowIcon size={17}/> },
        { label: 'AGENT', title: 'Review details', icon: <Bot size={17}/> },
        { label: 'KNOWLEDGE', title: 'Find useful context', icon: <Database size={17}/> },
        { label: 'OUTCOME', title: 'Ready to send', icon: <Check size={17}/> },
      ].map((node, index) => <div key={node.label} className={`preview-node preview-node-${index} ${activeNode === index ? 'is-active' : ''}`} style={{ left: positions[index].x, top: positions[index].y, zIndex: activeNode === index ? 4 : 2, visibility: 'visible', opacity: 1 }} role="button" tabIndex={0} aria-label={`Drag ${node.label.toLowerCase()} node`} onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); drag.current = { index, x: event.clientX, y: event.clientY } }}>
        <span>{node.icon}</span><div><small>{node.label}</small><strong>{node.title}</strong></div><span className="preview-node-grip" aria-hidden="true">⠿</span>
      </div>)}
    </div>
    <div className="preview-agent-chat"><span className="preview-chat-avatar"><Bot size={15}/></span><div><strong>Review agent</strong><small key={messageIndex} className="preview-chat-message">{messages[messageIndex]}</small></div><span className="preview-speaking" aria-hidden="true"><i/><i/><i/></span></div>
    <div className="preview-bottom"><span className="preview-pulse"/><div><strong>A clear view of every step</strong><small>Drag nodes around the canvas.</small></div><button className="preview-playback" aria-label={playing ? 'Pause product walkthrough' : 'Play product walkthrough'} onClick={() => setPlaying(value => !value)}>{playing ? <Pause size={15}/> : <Play size={15}/>}</button><ArrowRight size={17}/><span className="preview-progress"><i style={{ transform: `scaleX(${(messageIndex + 1) / messages.length})` }}/></span></div>
  </div>
}

export default function App() {
  const [tab, setTab] = useState('Workflows')
  const [usageView, setUsageView] = useState<'overview' | 'monitoring' | 'runs'>('overview')
  const [workflowView, setWorkflowView] = useState<'library' | 'builder' | 'actions'>('library')
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Draft' | 'Running' | 'Archived'>('All')
  const [token, setToken] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [connected, setConnected] = useState(false)
  const [sessionRestoring, setSessionRestoring] = useState(true)
  const [sessionRestoreError, setSessionRestoreError] = useState('')
  const [showConnection, setShowConnection] = useState(false)
  const [connectionError, setConnectionError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; confirmLabel: string; onConfirm: () => void } | null>(null)
  const [busy, setBusy] = useState(false)
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedVersionNumber, setSelectedVersionNumber] = useState<number | null>(null)
  const [name, setName] = useState('My first workflow')
  const [nodes, setNodes, onNodesChange] = useNodesState(initial)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges)
  const [nodeId, setNodeId] = useState<string | null>(null)
  const [configText, setConfigText] = useState('{}')
  const [chat, setChat] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [clarification, setClarification] = useState('')
  const [plan, setPlan] = useState<Plan | null>(null)
  const [resources, setResources] = useState<Item[]>([])
  const [resourceName, setResourceName] = useState('')
  const [resourceText, setResourceText] = useState('')
  const [query, setQuery] = useState('')
  const [topK, setTopK] = useState(5)
  const uploadInput = useRef<HTMLInputElement>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const [hits, setHits] = useState<Array<{ score: number; payload: { text: string; source: string; chunk: number } }>>([])
  const [runs, setRuns] = useState<Array<{ id: string; workflow_id: string; status: string; started_at?: string; closed_at?: string; result?: { steps?: Array<{ node_id: string; type: string; branch?: string | null; input: unknown; output: unknown }> }; error?: string }>>([])
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null)
  const [schedule, setSchedule] = useState<{ exists?: boolean; paused?: boolean }>({})
  const [minutes, setMinutes] = useState(60)
  const [workflowRunUserId, setWorkflowRunUserId] = useState('local-user')
  const [workflowRunSessionId, setWorkflowRunSessionId] = useState('')
  const [workflowRunInput, setWorkflowRunInput] = useState('{}')
  const [connections, setConnections] = useState<Record<string, unknown>>({})
  const [actionCatalog, setActionCatalog] = useState<ActionInfo[]>([])
  const [agentsForWorkflows, setAgentsForWorkflows] = useState<WorkflowAgent[]>([])
  const selected = workflows.find(w => w.id === selectedId)
  const version = selected ? selected.versions.find(v => v.version_number === selectedVersionNumber) || [...selected.versions].sort((a, b) => b.version_number - a.version_number)[0] : undefined
  const selectedNode = nodes.find(n => n.id === nodeId)
  async function task(action: () => Promise<void>) { setBusy(true); setNotice(''); try { await action() } catch (e) { setNotice(e instanceof Error ? e.message : 'Something went wrong') } finally { setBusy(false) } }
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 6000)
    return () => window.clearTimeout(timer)
  }, [notice])
  async function request<T>(path: string, body?: unknown, init?: RequestInit) { return call<T>('/api/v1' + path, token, init || (body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) })) }
  async function refreshWorkflowRuns() {
    const latestWorkflows = await api.list(token)
    setWorkflows(latestWorkflows)
    const groups = await Promise.all(latestWorkflows.map(w => request<Array<{ id: string; workflow_id: string; status: string; started_at?: string; closed_at?: string }>>(`/workflows/${w.id}/runs`)))
    setRuns(groups.flat())
  }
  async function restoreSession(sessionToken: string, workspaceNotice: string, persist = false) {
    const signedInUser = await currentUser(sessionToken)
    if (persist) sessionStorage.setItem('northstar.session_token', sessionToken)
    setToken(sessionToken)
    setUser(signedInUser)
    setPassword('')
    setConnected(true)
    setShowConnection(false)
    setConfirmPassword('')
    const sessionRequest = <T,>(path: string) => call<T>('/api/v1' + path, sessionToken)
    const [rowsResult, connectionsResult, actionsResult, agentsResult] = await Promise.allSettled([
      api.list(sessionToken), sessionRequest('/connections'), sessionRequest<ActionInfo[]>('/actions'), sessionRequest<Item[]>('/resources/agents'),
    ])
    const rows = rowsResult.status === 'fulfilled' ? rowsResult.value : []
    setWorkflows(rows)
    const histories = await Promise.all(rows.map(w => sessionRequest<Array<{ id: string; workflow_id: string; status: string; started_at?: string; closed_at?: string }>>(`/workflows/${w.id}/runs`).catch(() => [])))
    setRuns(histories.flat())
    if (connectionsResult.status === 'fulfilled') setConnections(connectionsResult.value as Record<string, unknown>)
    if (actionsResult.status === 'fulfilled') setActionCatalog(actionsResult.value as ActionInfo[])
    if (agentsResult.status === 'fulfilled') setAgentsForWorkflows(agentsResult.value as Item[])
    if (rowsResult.status === 'rejected') setNotice(`${workspaceNotice ? `${workspaceNotice} ` : ''}Workflow service is unavailable; workflow features will reconnect when it is running.`)
    else if (workspaceNotice) setNotice(workspaceNotice)
  }
  async function finishSession(session: LoginResponse, workspaceNotice: string) {
    await restoreSession(session.access_token, workspaceNotice, true)
  }
  async function restoreSavedSession(sessionToken: string) {
    setSessionRestoring(true)
    setSessionRestoreError('')
    try {
      await restoreSession(sessionToken, '')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not restore the workspace session.'
      if (/\b401\b|expired|invalid|revoked/i.test(message)) {
        sessionStorage.removeItem('northstar.session_token')
        signOut()
      } else {
        setSessionRestoreError(message)
      }
    } finally {
      setSessionRestoring(false)
    }
  }
  useEffect(() => {
    const savedToken = sessionStorage.getItem('northstar.session_token')
    if (!savedToken) { setSessionRestoring(false); return }
    void restoreSavedSession(savedToken)
  }, [])
  useEffect(() => {
    if (!profileOpen) return
    const dismissOutside = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target)) setProfileOpen(false)
    }
    const dismissEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setProfileOpen(false) }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('keydown', dismissEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('keydown', dismissEscape)
    }
  }, [profileOpen])
  async function connect() {
    setBusy(true)
    setConnectionError('')
    try {
      await checkApiHealth()
      if (authMode === 'signup') {
        const session = await signup(email.trim(), password)
        await finishSession(session, 'Your account and private workspace are ready.')
      } else {
        const session = await login(email.trim(), password)
        await finishSession(session, 'Welcome back. Your workspace is connected.')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Connection failed.'
      if (message.includes('Failed to fetch') || message.includes('NetworkError')) {
        setConnectionError(`The Platform API is not responding at ${baseUrl}. Start the platform API, then try again.`)
      } else if (message.includes('401')) {
        setConnectionError('Email or password was not accepted. Check the details and try again.')
      } else if (authMode === 'signup' && message.includes('409')) {
        setConnectionError('An account already uses that email. Sign in instead or choose another email.')
      } else if (message.includes('502') || message.includes('503')) {
        setConnectionError(`The platform responded, but a required service may be unavailable: ${message}`)
      } else {
        setConnectionError(message)
      }
    } finally {
      setBusy(false)
    }
  }
  async function connectGoogle(credential: string) {
    setBusy(true)
    setConnectionError('')
    try {
      await checkApiHealth()
      await finishSession(await googleLogin(credential), 'Your Google account and private workspace are connected.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Google sign-in failed.'
      setConnectionError(message.includes('401') ? 'Google could not verify this account. Try again or use email and password.' : message)
    } finally { setBusy(false) }
  }
  async function navigate(next: string) { setTab(next); setResources([]); if (next === 'Usage') setUsageView('overview'); if (!connected) return; await task(async () => { const kind = ({ Agents: 'agents', Knowledge: 'documents', Integrations: 'tickets' } as Record<string, string>)[next]; if (kind) setResources(await request('/resources/' + kind)); if (next === 'Settings' || next === 'Memory' || next === 'Knowledge') { try { setConnections(await request('/connections')) } catch { /* Connection health is supplementary to the page data. */ } } if (next === 'Workflows' || next === 'Usage') await refreshWorkflowRuns(); if (next === 'Workflows') { setActionCatalog(await request('/actions')); setAgentsForWorkflows(await request('/resources/agents')) } }) }
  function loadGraph(graph: { nodes: GraphNode[]; edges: GraphEdge[] }, positions: Record<string, { x: number; y: number }> = {}) {
    setNodes(graph.nodes.map((n, i) => ({ id: n.id, type: 'step', position: positions[n.id] || { x: 70 + i * 320, y: 150 }, data: { kind: n.type, label: n.config.label || n.type.replaceAll('_', ' '), config: n.config } })))
    setEdges(graph.edges.map(e => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.source_handle, targetHandle: e.target_handle })))
    setNodeId(null)
  }
  async function choose(w: Workflow) {
    const latest = [...w.versions].sort((a, b) => b.version_number - a.version_number)[0]
    if (!latest) return
    let editable = latest
    if (latest.status === 'active') {
      await task(async () => {
        editable = await api.createVersion(token, w.id, { definition: latest.definition, editor_state: latest.editor_state })
        setWorkflows(await api.list(token))
        setNotice(`Draft v${editable.version_number} created. Current runs will continue on v${latest.version_number}.`)
      })
      if (editable.status !== 'draft') return
    }
    setSelectedId(w.id); setWorkflowView('builder'); setName(w.name); setSelectedVersionNumber(editable.version_number); loadGraph(editable.definition, editable.editor_state.positions); setSchedule({})
    if (latest.status === 'active') await task(async () => setSchedule(await request(`/workflows/${w.id}/schedule`)))
  }
  function viewVersion(v: Workflow['versions'][number]) { setSelectedVersionNumber(v.version_number); loadGraph(v.definition, v.editor_state.positions) }
  async function restoreVersion(v: Workflow['versions'][number]) { if (!selected) return; await task(async () => { const draft = await api.createVersion(token, selected.id, { definition: v.definition, editor_state: v.editor_state }); setWorkflows(await api.list(token)); setSelectedVersionNumber(draft.version_number); loadGraph(draft.definition, draft.editor_state.positions); setNotice(`Version ${v.version_number} restored as draft v${draft.version_number}.`) }) }
  function removeWorkflow(workflow: Workflow) {
    setConfirmation({ title: `Delete ${workflow.name}?`, message: 'This permanently deletes the workflow, all saved versions, and its schedule. Existing Temporal run history is retained.', confirmLabel: 'Delete workflow', onConfirm: () => { void task(async () => {
      await api.delete(token, workflow.id)
      setWorkflows(items => items.filter(item => item.id !== workflow.id))
      setRuns(items => items.filter(item => item.workflow_id !== workflow.id))
      if (selectedId === workflow.id) {
        setSelectedId(null)
        setSelectedVersionNumber(null)
        setWorkflowView('library')
      }
      setNotice(`Deleted “${workflow.name}”.`)
    }) } })
  }
  async function inspectRun(workflowId: string, runId: string) {
    const detail = await request<{ id: string; workflow_id: string; status: string; started_at?: string; closed_at?: string; result?: { steps?: Array<{ node_id: string; type: string; branch?: string | null; input: unknown; output: unknown }> }; error?: string }>(`/workflows/${workflowId}/runs/${runId}`)
    setRuns(old => [detail, ...old.filter(run => run.id !== runId)])
    setNotice('')
    setTab('Usage')
    setUsageView('runs')
    setWorkflowView('library')
    setExpandedRunId(runId)
  }
  async function runWorkflow() {
    if (!selectedId || !workflowRunUserId.trim()) return
    let payload: Record<string, unknown>
    try {
      const parsed: unknown = JSON.parse(workflowRunInput)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected an object')
      payload = parsed as Record<string, unknown>
    } catch {
      setNotice('Workflow input must be a valid JSON object.')
      return
    }
    const input = {
      ...payload,
      user_id: workflowRunUserId.trim(),
      ...(workflowRunSessionId.trim() ? { session_id: workflowRunSessionId.trim() } : {}),
    }
    const run = await request<{ id: string; status: string }>(`/workflows/${selectedId}/runs`, { input })
    setNotice('Temporal accepted the run. Loading its live result…')
    for (let attempt = 0; attempt < 20; attempt++) {
      const detail = await request<{ status: string }>(`/workflows/${selectedId}/runs/${run.id}`)
      if (['completed', 'failed', 'canceled', 'terminated', 'timed_out'].includes(detail.status)) {
        await inspectRun(selectedId, run.id)
        return
      }
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    await inspectRun(selectedId, run.id)
  }
  async function save() {
    const graphNodes = nodes.map(n => ({ id: n.id, type: String(n.data.kind), config: { ...(n.data.config as Record<string, unknown>), label: String(n.data.label) } }))
    const graphEdges = edges.map(e => ({ id: e.id, source: e.source, target: e.target, source_handle: e.sourceHandle, target_handle: e.targetHandle }))
    const positions = Object.fromEntries(nodes.map(n => [n.id, n.position]))
    if (selected && version) { const draft = version.status === 'draft' ? version : await api.createVersion(token, selected.id, { definition: version.definition, editor_state: version.editor_state }); await api.update(token, selected.id, draft, graphNodes, graphEdges, positions); setSelectedVersionNumber(draft.version_number) }
    else { const w = await api.create(token, name, graphNodes, graphEdges, positions); setSelectedId(w.id); setSelectedVersionNumber(w.versions[0]?.version_number ?? 1) }
    setWorkflows(await api.list(token)); setNotice('Draft saved successfully.')
  }
  function add(kind: string) { const id = crypto.randomUUID(); const config = kind === 'condition' ? { operator: 'AND', rules: [{ field: 'status', operator: 'equals', value: 'late' }] } : kind === 'custom_code' ? { language: 'python', code: 'def handler(inputs):\n    return {"result": inputs}\n', output_key: 'code_output' } : kind === 'transform' ? { set: {} } : kind === 'agent' ? { agent_id: '', message_template: 'Complete this task using the workflow data below:\n{{input}}', output_key: 'agent_output' } : kind === 'knowledge_search' ? { query_template: 'Find relevant information about: {{input}}', limit: 5, output_key: 'knowledge_results' } : kind === 'llm' ? { system_prompt: 'Use the workflow input to complete the task. Input: {{input}}', output_key: 'ai_output' } : kind === 'http' ? { method: 'POST', url: '', output_key: 'http_output' } : {}; setNodes(old => [...old, { id, type: 'step', position: { x: 280, y: 300 + old.length * 35 }, data: { kind, label: kind === 'knowledge_search' ? 'Search knowledge base' : kind.replaceAll('_', ' '), config } }]); setNodeId(id); setConfigText(JSON.stringify(config, null, 2)) }
  async function createTicket(missing: string) { await request('/resources/tickets', { name: missing, config: { status: 'requested', origin: 'workflow-chat', description: prompt } }); setNotice('Action request saved to the local developer board. No external ticket was sent.') }
  async function readKnowledgeFile(file?: File) {
    if (!file) return
    if (!/\.(txt|md|csv)$/i.test(file.name)) { setNotice('Knowledge accepts .txt, .md, or .csv files. PDF files are not supported yet.'); return }
    if (file.size > 200000) { setNotice('Please choose a file under 200 KB.'); return }
    setResourceName(file.name)
    try { setResourceText(await file.text()) } catch { setNotice('That file could not be read as text. Try a UTF-8 text or Markdown file.') }
  }
  function signOut() {
    sessionStorage.removeItem('northstar.session_token')
    setSessionRestoreError('')
    setConnected(false); setToken(''); setUser(null); setPassword(''); setConfirmPassword(''); setConnections({}); setResources([]); setWorkflows([]); setRuns([]); setActionCatalog([]); setAgentsForWorkflows([]); setSelectedId(null); setShowConnection(false); setWorkflowView('library'); setTab('Workflows'); setNotice('')
  }
  const label = tabs.find(t => t.name === tab)
  const paletteActions: ActionInfo[] = [...(actionCatalog.length ? actionCatalog : kinds.map(k => ({ id: k, name: k.replaceAll('_', ' '), available: k !== 'custom_code' && k !== 'llm' && k !== 'http' }))), ...(actionCatalog.some(action => action.id === 'child_workflow') ? [] : [{ id: 'child_workflow', name: 'Call workflow', available: true }])]
  const paletteGroups = [
    { title: 'Flow control', detail: 'Shape the path', ids: ['transform', 'condition', 'child_workflow', 'end'] },
    { title: 'AI & agents', detail: 'Add reasoning', ids: ['agent', 'llm'] },
    { title: 'Knowledge', detail: 'Ground answers in your documents', ids: ['knowledge_search'] },
    { title: 'Integrations', detail: 'Connect services', ids: ['http', 'custom_code'] },
  ].map(group => ({ ...group, actions: group.ids.map(id => paletteActions.find(action => action.id === id)).filter((action): action is ActionInfo => !!action) }))
  return <>{sessionRestoring ? <main className="session-restore-shell" aria-busy="true"><section className="restore-card"><div className="restore-visual" aria-hidden="true"><div className="restore-orbit"><i/><i/><i/></div><span className="restore-mark"><Sparkles size={27}/></span><div className="restore-flow"><span/><i/><span/><i/><span/></div></div><div className="restore-copy"><span className="eyebrow">NORTHSTAR WORKSPACE</span><h1>Picking up where you left off.</h1><p>Restoring your workspace…</p><div className="restore-status"><span className="restore-spinner"/><small>Connecting securely to Northstar</small></div></div></section></main> : sessionRestoreError ? <main className="session-restore-shell restore-error"><span className="restore-mark"><Activity size={24}/></span><span className="eyebrow">WORKSPACE CONNECTION</span><h1>We couldn’t reconnect just yet.</h1><p>{sessionRestoreError}</p><div className="restore-actions"><button className="primary" onClick={() => { const savedToken = sessionStorage.getItem('northstar.session_token'); if (savedToken) void restoreSavedSession(savedToken); else setSessionRestoreError('Your saved session is no longer available. Sign in again to continue.') }}>Try again</button><button onClick={signOut}>Continue signed out</button></div></main> : connected ? <div className={`app-shell ${tab === 'Workflows' ? 'workflow-mode' : ''}`}>
    <aside className="sidebar"><div className="brand"><span><Sparkles /></span>northstar<small>STUDIO</small></div><div className="workspace"><span className="avatar">LS</span><div><strong>Your workspace</strong><small>Build something remarkable</small></div></div><span className="nav-caption">WORKSPACE</span><nav>{tabs.map(t => <button key={t.name} className={tab === t.name ? 'active' : ''} onClick={() => void navigate(t.name)}><t.icon size={20} />{t.name}{t.name === 'Workflows' && workflows.length > 0 && <small>{workflows.length}</small>}</button>)}</nav><div className="sidebar-foot"><span className={`dot ${connected ? 'online' : ''}`} />{connected ? 'Workspace connected' : 'Connect to get started'}<p>Ideas become actions.</p></div></aside>
    <main><header className="topbar"><span>{tab === 'Workflows' ? <button className="back-workspace" onClick={() => workflowView !== 'library' ? setWorkflowView('library') : setTab('Agents')}>{workflowView === 'builder' ? '← All workflows' : workflowView === 'actions' ? '← Workflows' : '← Workspace'}</button> : <>Workspace <span className="slash">/</span> {tab}</>}</span><div className="topbar-account"><span className="environment">LOCAL WORKSPACE</span><div className="profile-menu-wrap" ref={profileMenuRef}><button className="profile-trigger" aria-expanded={profileOpen} aria-label="Open account menu" onClick={() => setProfileOpen(value => !value)}><span className="avatar">{user?.email?.slice(0, 2).toUpperCase() || 'LS'}</span><ChevronDown size={15}/></button>{profileOpen && <div className="profile-menu"><span className="eyebrow">ACCOUNT</span><strong>{user?.email || 'Workspace member'}</strong><small>Private Northstar workspace</small><button onClick={() => { setProfileOpen(false); void navigate('Settings') }}><CircleUserRound size={16}/>Account & settings</button><button onClick={() => { setProfileOpen(false); signOut() }}><ArrowRight size={16}/>Sign out</button></div>}</div></div></header><div className="content">{tab !== 'Usage' && !(tab === 'Workflows' && workflowView !== 'builder') && <div className="page-title"><div><span className="eyebrow">{tab === 'Workflows' ? 'WORKFLOW STUDIO' : 'YOUR AUTOMATION WORKSPACE'}</span><h1>{tab === 'Workflows' ? (workflowView === 'builder' ? (selected?.name || 'Workflow builder') : workflowView === 'actions' ? 'Action catalog' : 'Workflow studio') : tab}</h1><p>{tab === 'Workflows' ? 'Design steps, inspect every run and manage schedules in one focused workspace.' : 'Configure, explore and manage your workspace.'}</p></div>{label && <label.icon className="hero-icon" size={42} />}</div>}
      {tab === 'Workflows' && (workflowView === 'actions' ? <section className="workflow-library actions-library"><div className="library-heading"><div><span className="eyebrow">BUILDING BLOCKS</span><h2>Action catalog</h2><p>See what a workflow can run today and what needs a runtime integration.</p></div><button onClick={() => setWorkflowView('library')}>Back to workflows</button></div><div className="action-catalog-grid">{actionCatalog.map(action => <article className="catalog-card" key={action.id}><div className="catalog-card-top"><span className={action.available ? 'catalog-icon ready' : 'catalog-icon planned'}>{action.available ? <Check size={19}/> : <CircleHelp size={19}/>}</span><span className={`badge ${action.available ? 'active' : 'draft'}`}>{action.available ? 'Available' : 'Planned'}</span></div><h3>{action.name}</h3><p>{action.available ? 'This action can be added to a workflow and executed by the current runtime.' : (action.reason || 'A runtime integration is needed before this action can execute.')}</p><code>{action.id}</code></article>)}</div></section> : workflowView === 'library' ? <section className="workflow-library"><div className="library-heading"><div><span className="eyebrow">YOUR AUTOMATIONS</span><h2>Workflows</h2><p>Explore what is running, keep drafts moving and return to any version.</p></div><div className="library-actions"><button className="catalog-open" onClick={() => setWorkflowView('actions')}><Code size={16}/>Action catalog</button><button className="primary create-workflow" disabled={!connected} onClick={() => { setSelectedId(null); setSelectedVersionNumber(null); setName('Untitled workflow'); setNodes(initial); setEdges(initialEdges); setWorkflowView('builder') }}><Plus size={18}/>Create workflow</button></div></div><div className="library-tabs">{(['All','Active','Draft','Running','Archived'] as const).map(item => <button key={item} className={statusFilter === item ? 'selected' : ''} onClick={() => setStatusFilter(item)}>{item}<span>{workflows.filter(w => item === 'All' || (item === 'Running' ? runs.some(r => r.workflow_id === w.id && r.status === 'running') : [...w.versions].sort((a,b)=>b.version_number-a.version_number)[0]?.status.toLowerCase() === item.toLowerCase())).length}</span></button>)}</div>{!connected && <div className="library-connect"><span>Connect once to load and manage your workflows.</span><button onClick={() => setShowConnection(true)}>Connect workspace</button></div>}<div className="workflow-cards">{workflows.filter(w => statusFilter === 'All' || (statusFilter === 'Running' ? runs.some(r => r.workflow_id === w.id && r.status === 'running') : [...w.versions].sort((a,b)=>b.version_number-a.version_number)[0]?.status.toLowerCase() === statusFilter.toLowerCase())).map(w => { const latest = [...w.versions].sort((a,b)=>b.version_number-a.version_number)[0]; const activeRuns = runs.filter(r => r.workflow_id === w.id); const running = activeRuns.some(r => r.status === 'running'); const lastRun = activeRuns[0]; return <article className="workflow-card" key={w.id}><div className="workflow-card-head"><span className="card-symbol"><FlowIcon size={21}/></span><span className={`badge card-status ${running ? 'running' : latest.status}`}>{running ? 'Running' : latest.status}</span></div><h3>{w.name}</h3><p>{w.description || 'Workflow automation'}</p><div className="card-meta"><span>Version {latest.version_number}</span><span>{w.versions.length} saved version{w.versions.length === 1 ? '' : 's'}</span></div><div className="card-foot"><span>{lastRun ? `Last run · ${lastRun.status}` : 'No runs yet'}</span><div className="workflow-card-actions">{running && <button className="edit-workflow" onClick={() => { const liveRun = activeRuns.find(r => r.status.toLowerCase() === 'running'); if (liveRun) void inspectRun(w.id, liveRun.id) }}><Activity size={14}/>Inspect run</button>}<button className="edit-workflow" onClick={() => void choose(w)}><Pencil size={14}/>Edit workflow</button><button className="delete-workflow" aria-label={`Delete ${w.name}`} title={`Delete ${w.name}`} disabled={busy} onClick={() => removeWorkflow(w)}><Trash2 size={15}/><span>Delete</span></button></div></div></article>})}{connected && workflows.length === 0 && <div className="library-empty"><div className="empty-icon"><FlowIcon size={28}/></div><h3>Your workflow library is ready</h3><p>Create your first workflow to see its versions, runs and schedule here.</p><button className="primary" onClick={() => setWorkflowView('builder')}><Plus size={17}/>Create workflow</button></div>}{connected && workflows.length > 0 && workflows.filter(w => statusFilter === 'All' || (statusFilter === 'Running' ? runs.some(r => r.workflow_id === w.id && r.status === 'running') : [...w.versions].sort((a,b)=>b.version_number-a.version_number)[0]?.status.toLowerCase() === statusFilter.toLowerCase())).length === 0 && <div className="library-empty"><h3>No {statusFilter.toLowerCase()} workflows</h3><p>Try another status tab or create a workflow.</p></div>}</div></section> : <><div className="workflow-toolbar"><SelectField ariaLabel="Saved workflow" value={selectedId || ''} onChange={id => { const w = workflows.find(w => w.id === id); if (w) void choose(w) }} options={[{ value: '', label: 'New workflow' }, ...workflows.map(w => ({ value: w.id, label: w.name }))]} /><button onClick={() => { setSelectedId(null); setNodes(initial); setEdges(initialEdges); setSchedule({}); setName('Untitled workflow') }}><Plus size={17} />New</button><button className="magic" onClick={() => setChat(!chat)}><Sparkles size={17} />Build with chat</button></div>
      <div className="studio-layout"><section className="canvas-card"><div className="canvas-header"><input aria-label="Workflow name" value={name} disabled={!!selected} onChange={e => setName(e.target.value)} /><span className="badge">{version?.status || 'draft'} {version && `· v${version.version_number}`}</span><button disabled={busy || !connected} onClick={() => void task(save)}><Save size={16} />Save</button>{selected && <button onClick={() => { void navigate('Usage').then(() => setUsageView('runs')) }}><Activity size={16} />Run history</button>}{version?.status === 'draft' && <button disabled={busy} className="primary" onClick={() => void task(async () => { await save(); await api.transition(token, selectedId!, version.version_number, 'active'); setWorkflows(await api.list(token)); setNotice('Version activated. Configure a schedule or run it now.') })}>Activate</button>}{version?.status === 'active' && <button className="primary" disabled={busy || !workflowRunUserId.trim()} onClick={() => void task(runWorkflow)}><Play size={16} />{busy ? 'Starting…' : 'Run workflow'}</button>}</div><div className="canvas"><ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={c => setEdges(es => addEdge(c, es))} onNodeClick={(_, n) => { setNodeId(n.id); setConfigText(JSON.stringify(n.data.config || {}, null, 2)) }} fitView fitViewOptions={{ minZoom: 0.7, maxZoom: 1, padding: 0.2 }} minZoom={0.5} maxZoom={1.5}><Background gap={24} color="#dae0ef" /><Controls /></ReactFlow></div><div className="palette"><div className="palette-heading"><strong>Add a step</strong><span>Choose an action to add it to your workflow</span></div><div className="palette-groups">{paletteGroups.map(group => <section className="palette-group" key={group.title}><div><strong>{group.title}</strong><small>{group.detail}</small></div><div className="palette-group-actions">{group.actions.map(action => <button key={action.id} disabled={!action.available} title={action.available ? `Add ${action.name}` : (action.reason || 'Planned')} onClick={() => add(action.id)}><Plus size={14}/>{action.name}</button>)}</div></section>)}</div></div></section>
      <aside className="inspector">{chat ? <><span className="eyebrow">AI WORKFLOW DESIGNER</span><h2>What would you like to build?</h2><p>Describe your goal. The model will check our action catalog and highlight anything missing.</p><textarea rows={6} value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="When a shipment is late, ask the carrier for an updated ETA…" /><button className="primary wide" disabled={busy || !connected} onClick={() => void task(async () => { setPlan(null); setPlan(await request('/planner', { prompt: prompt + (clarification ? '\n\nUser clarification: ' + clarification : '') })) })}><Send size={16} />{busy ? 'Reviewing your request…' : 'Generate a draft'}</button>{plan && <><p className="plan-summary">{plan.explanation}</p>{plan.questions?.length > 0 && <div className="clarify-box"><strong>A few details would help</strong>{plan.questions.map((question, index) => <p key={index}>• {question}</p>)}<textarea rows={3} value={clarification} onChange={e => setClarification(e.target.value)} placeholder="Answer here, then generate again…" /></div>}{plan.missing_actions.map(a => <button className="ticket" key={a} onClick={() => void task(() => createTicket(a))}><Plus size={16} />Request: {a}</button>)}<button className="wide" onClick={() => { setSelectedId(null); setName(plan.workflow.name); loadGraph(plan.workflow.definition); setChat(false); setNotice('Review the proposed draft before saving. Missing actions require implementation.') }}>Use this draft</button></>}</> : selectedNode ? <><span className="eyebrow">STEP SETTINGS</span><h2>{String(selectedNode.data.label)}</h2><label>Step name<input value={String(selectedNode.data.label)} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, label: e.target.value } } : n))} /></label>{selectedNode.data.kind === 'child_workflow' ? <><p>Call another active workflow and pass this step’s input into it. The child’s result becomes this step’s output.</p><label>Active workflow<SelectField ariaLabel="Child workflow" value={String((selectedNode.data.config as Record<string, unknown>).workflow_id || '')} onChange={workflow_id => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), workflow_id } } } : n))} options={[{ value: '', label: 'Choose an active workflow' }, ...workflows.filter(w => w.id !== selectedId && [...w.versions].sort((a, b) => b.version_number - a.version_number)[0]?.status === 'active').map(w => ({ value: w.id, label: w.name }))]} /></label>{workflows.filter(w => w.id !== selectedId && [...w.versions].sort((a, b) => b.version_number - a.version_number)[0]?.status === 'active').length === 0 && <p className="hint">Activate a different workflow first, then it will appear here.</p>}</> : selectedNode.data.kind === 'agent' ? <><p>This step sends the workflow data to an active agent. The agent result is saved under the output key for later steps.</p><label>Active agent<SelectField ariaLabel="Workflow agent" value={String((selectedNode.data.config as Record<string, unknown>).agent_id || '')} onChange={agent_id => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), agent_id } } } : n))} options={[{ value: '', label: 'Choose an active agent' }, ...agentsForWorkflows.filter(agent => agent.config.status === 'active').map(agent => ({ value: agent.id, label: agent.name }))]} /></label>{agentsForWorkflows.filter(agent => agent.config.status === 'active').length === 0 && <p className="hint">Activate an agent profile first, then it will appear here.</p>}<label>Task message template<textarea rows={5} value={String((selectedNode.data.config as Record<string, unknown>).message_template || '')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), message_template: e.target.value } } } : n))} /><small>Use {'{{input}}'} to include the current workflow data.</small></label><label>Output field name<input value={String((selectedNode.data.config as Record<string, unknown>).output_key || 'agent_output')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), output_key: e.target.value } } } : n))} placeholder="agent_output" /></label></> : selectedNode.data.kind === 'knowledge_search' ? <><p>Search the indexed documents in this workspace. Results are added to the workflow data for later steps.</p><label>Search query template<textarea rows={5} value={String((selectedNode.data.config as Record<string, unknown>).query_template || '')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), query_template: e.target.value } } } : n))} /><small>Use {'{{input}}'} to include the current workflow data.</small></label><label>Number of results<input type="number" min={1} max={20} value={Number((selectedNode.data.config as Record<string, unknown>).limit || 5)} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), limit: Math.max(1, Math.min(20, Number(e.target.value) || 1)) } } } : n))} /></label><label>Output field name<input value={String((selectedNode.data.config as Record<string, unknown>).output_key || 'knowledge_results')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), output_key: e.target.value } } } : n))} /></label></> : selectedNode.data.kind === 'custom_code' ? <><label>Language<SelectField ariaLabel="Code language" value={String((selectedNode.data.config as Record<string, unknown>).language || 'python')} onChange={language => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), language } } } : n))} options={[{ value: 'python', label: 'Python' }, { value: 'node', label: 'Node.js' }]} /></label><textarea className="code-editor" rows={12} value={String((selectedNode.data.config as Record<string, unknown>).code || '')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), code: e.target.value } } } : n))} spellCheck={false} /><p className="hint">Runs in the trusted local workflow worker with a 12 second limit. Use only code you trust; this is not a hardened sandbox.</p><label>Output field name<input value={String((selectedNode.data.config as Record<string, unknown>).output_key || 'code_output')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), output_key: e.target.value } } } : n))} /></label></> : selectedNode.data.kind === 'llm' ? <><p>Uses the workspace default model configured on the platform server.</p><label>System instructions<textarea rows={7} value={String((selectedNode.data.config as Record<string, unknown>).system_prompt || '')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), system_prompt: e.target.value } } } : n))} /><small>Use {'{{input}}'} to include the workflow data.</small></label><label>Output field name<input value={String((selectedNode.data.config as Record<string, unknown>).output_key || 'ai_output')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), output_key: e.target.value } } } : n))} /></label></> : selectedNode.data.kind === 'http' ? <><p>Sends current workflow data as JSON (or query parameters for GET). Credentials are read from the workflow worker environment.</p><label>Method<SelectField ariaLabel="HTTP method" value={String((selectedNode.data.config as Record<string, unknown>).method || 'POST')} onChange={method => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), method } } } : n))} options={['GET','POST','PUT','PATCH','DELETE'].map(value => ({ value, label: value }))} /></label><label>HTTPS endpoint URL<input type="url" placeholder="https://api.example.com/action" value={String((selectedNode.data.config as Record<string, unknown>).url || '')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), url: e.target.value } } } : n))} /></label><label>Auth secret environment variable (optional)<input placeholder="SERVICE_API_TOKEN" value={String((selectedNode.data.config as Record<string, unknown>).auth_env_var || '')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), auth_env_var: e.target.value } } } : n))} /></label><label>Output field name<input value={String((selectedNode.data.config as Record<string, unknown>).output_key || 'http_output')} onChange={e => setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config: { ...(n.data.config as object), output_key: e.target.value } } } : n))} /></label></> : <>{selectedNode.data.kind === 'condition' && <><p>Combine rules with AND / OR. Connect both Yes and No handles.</p><Conditions value={selectedNode.data.config as Rule} onChange={config => { setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config } } : n)); setConfigText(JSON.stringify(config, null, 2)) }} /></>}<label>Configuration<textarea className="code-editor" rows={12} value={configText} onChange={e => setConfigText(e.target.value)} spellCheck={false} /></label><button className="wide" onClick={() => { try { const config = JSON.parse(configText); if (!config || Array.isArray(config) || typeof config !== 'object') throw Error(); setNodes(ns => ns.map(n => n.id === nodeId ? { ...n, data: { ...n.data, config } } : n)); setNotice('Step configuration applied.') } catch { setNotice('Enter a valid JSON object.') } }}>Apply configuration</button></>}<button className="danger wide" onClick={() => { setNodes(ns => ns.filter(n => n.id !== nodeId)); setEdges(es => es.filter(e => e.source !== nodeId && e.target !== nodeId)); setNodeId(null) }}>Remove step</button></> : <><div className="inspector-art"><FlowIcon size={38} /></div><h2>Make each step count.</h2><p>Select a step to edit its settings, add code, or build a branching rule.</p><div className="tip">Start with a trigger, connect your actions, then finish with an outcome.</div></>}{selected && <section className="version-history"><div className="version-heading"><h3>Version history</h3><span>{selected.versions.length} versions</span></div>{[...selected.versions].sort((a,b)=>b.version_number-a.version_number).map(v => <div className={`version-row ${version?.version_number === v.version_number ? 'current' : ''}`} key={v.id}><button className="version-pick" onClick={() => viewVersion(v)}><strong>v{v.version_number}</strong><span className={`badge ${v.status}`}>{v.status}</span><small>Open version</small></button>{v.status !== 'draft' && <button className="restore-version" disabled={busy} title="Restore this version as a new draft" onClick={() => void restoreVersion(v)}>Restore</button>}</div>)}</section>}{version?.status === 'active' && <><section className="workflow-run-settings"><h3>Run as a user</h3><p>These IDs are passed to the agent step for session-scoped memory.</p><label>User ID<input value={workflowRunUserId} onChange={e => setWorkflowRunUserId(e.target.value)} placeholder="local-user" /></label><label>Session ID <small>optional</small><input value={workflowRunSessionId} onChange={e => setWorkflowRunSessionId(e.target.value)} placeholder="chat-456" /></label><label>Workflow input (JSON)<textarea rows={5} value={workflowRunInput} onChange={e => setWorkflowRunInput(e.target.value)} spellCheck={false} placeholder={'{ "question": "..." }'} /></label><small>Available to workflow steps as <code>{'{{input}}'}</code>.</small></section><div className="schedule"><h3>Schedule</h3><p>Pausing stops future runs. In-progress runs continue.</p>{!schedule.exists ? <><label>Every (minutes)<input type="number" min={1} value={minutes} onChange={e => setMinutes(Number(e.target.value))} /></label><button className="wide" onClick={() => void task(async () => { await request(`/workflows/${selectedId}/schedule`, { every_minutes: minutes }); setSchedule({ exists: true, paused: false }) })}>Create schedule</button></> : <button className="wide" onClick={() => void task(async () => setSchedule(await request(`/workflows/${selectedId}/schedule/${schedule.paused ? 'resume' : 'pause'}`, {})))}>{schedule.paused ? <Play size={17} /> : <Pause size={17} />}{schedule.paused ? 'Resume schedule' : 'Pause schedule'}</button>}</div></>}</aside></div></>)}
      {tab === 'Agents' && <AgentsPage token={token} profiles={resources as AgentProfile[]} onRefresh={async () => setResources(await request('/resources/agents'))} onNotice={setNotice} onNavigate={next => void navigate(next)} onConfirm={(title, message, confirmLabel, action) => setConfirmation({ title, message, confirmLabel, onConfirm: action })} />}
      {tab === 'Gateway' && <GatewayPage token={token} onNotice={setNotice} />}
      {tab === 'Skills' && <SkillsPage token={token} onNotice={setNotice} />}
      {tab === 'Knowledge' && <div className="two-column knowledge-page"><section className="panel knowledge-ingest"><h2>Give your AI the right context.</h2><p>Upload a UTF-8 text, Markdown or CSV file, or paste text below. Northstar splits it into searchable sections and indexes those sections in your private Knowledge database.</p><div className={`knowledge-health ${connections.embeddings_configured === true && (connections.vector_store as Record<string, unknown> | undefined)?.connected === true ? 'ready' : 'setup'}`}><span className="knowledge-health-dot"/><div><strong>{connections.embeddings_configured === true && (connections.vector_store as Record<string, unknown> | undefined)?.connected === true ? 'Knowledge search is ready' : 'Finish knowledge setup'}</strong><small>{connections.embeddings_configured !== true ? 'Connect Pinecone with integrated embedding in Settings, or configure EMBEDDING_API_KEY and EMBEDDING_MODEL in agent-platform/.env.' : (connections.vector_store as Record<string, unknown> | undefined)?.connected !== true ? 'Choose and connect Pinecone or Qdrant in Settings.' : 'Documents are private to this workspace and can be removed from the library below.'}</small></div></div><input ref={uploadInput} className="upload-input" type="file" accept=".txt,.md,.csv,text/plain,text/markdown,text/csv" onChange={e => void readKnowledgeFile(e.target.files?.[0])} /><button type="button" className="upload-dropzone" onClick={() => uploadInput.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void readKnowledgeFile(e.dataTransfer.files[0]) }}><span className="upload-drop-icon"><Upload size={19}/></span><span><strong>{resourceName || 'Choose a document'}</strong><small>TXT, Markdown or CSV · up to 200 KB</small></span><span className="upload-browse">Browse files</span></button><div className="knowledge-format-note"><strong>Supported files: .txt, .md, .csv</strong><span>PDF files aren’t supported yet. Paste extracted PDF text below instead.</span></div><label>Document name<input value={resourceName} onChange={e => setResourceName(e.target.value)} /></label><textarea rows={7} placeholder="Or paste your content here…" value={resourceText} onChange={e => setResourceText(e.target.value)} />{resourceText.trim() && <details className="knowledge-preview"><summary>Preview the {knowledgeChunks(resourceText).length} sections that will be indexed</summary><div className="knowledge-preview-list">{knowledgeChunks(resourceText).map((chunk, index) => <section key={index}><strong>Section {index + 1}</strong><pre>{chunk}</pre></section>)}</div></details>}<button className="primary" disabled={busy || !connected || !resourceName.trim() || !resourceText.trim()} onClick={() => void task(async () => { await request('/knowledge/documents', { name: resourceName.trim(), text: resourceText.trim() }); setResources(await request('/resources/documents')); setNotice('Document indexed in the connected vector store.') })}>Index document</button>{resources.length > 0 && <div className="knowledge-documents"><div className="knowledge-documents-heading"><div><span className="eyebrow">YOUR LIBRARY</span><h3>Indexed documents</h3></div><span className="document-count">{resources.length} {resources.length === 1 ? 'document' : 'documents'}</span></div>{resources.map(r => <article className="knowledge-document" key={r.id}><span className="document-mark"><Database size={17}/></span><div className="grow"><strong>{r.name}</strong><p>{String(r.config.chunks || 0)} searchable sections · {String(r.config.embedding_model || 'embedding model')}</p>{typeof r.config.text === 'string' && <details className="knowledge-preview"><summary>Preview indexed sections</summary><div className="knowledge-preview-list">{knowledgeChunks(r.config.text).map((chunk, index) => <section key={index}><strong>Section {index + 1}</strong><pre>{chunk}</pre></section>)}</div></details>}</div><button className="remove-document" title={`Remove ${r.name}`} aria-label={`Remove ${r.name}`} disabled={busy} onClick={() => setConfirmation({ title: `Remove ${r.name}?`, message: 'This removes the document and all of its indexed sections from this workspace.', confirmLabel: 'Remove document', onConfirm: () => { void task(async () => { await request(`/knowledge/documents/${r.id}`, undefined, { method: 'DELETE' }); setResources(items => items.filter(item => item.id !== r.id)); setNotice(`Removed ${r.name} from Knowledge.`) }) } })}><Trash2 size={15}/></button></article>)}</div>}</section><section className="panel"><h2>Search your knowledge</h2><p>Ask a question to retrieve relevant passages and their sources.</p><input value={query} onChange={e => { setQuery(e.target.value); setHits([]); setNotice('') }} placeholder="What does our policy say about…" /><div className="knowledge-search-controls"><label>Top K passages<input aria-label="Top K passages" type="number" min={1} max={20} value={topK} onChange={e => setTopK(Math.min(20, Math.max(1, Number(e.target.value) || 1)))}/></label><small>Sorted by similarity, highest first · 1–20 passages</small></div><button disabled={busy || !connected || !query.trim()} onClick={() => void task(async () => { setHits([]); setHits(await request('/knowledge/search', { query: query.trim(), top_k: topK })) })}>Search</button>{hits.map((hit, i) => <article className="search-result" key={i}><strong>Result {i + 1} · {hit.payload.source} · section {hit.payload.chunk + 1}</strong><p>{hit.payload.text}</p><small>Similarity {hit.score.toFixed(3)}</small></article>)}</section></div>}
      {tab === 'Usage' && <UsagePage workflows={workflows} runs={runs} openRunId={expandedRunId} view={usageView} onViewChange={setUsageView} onInspect={inspectRun} onRefresh={() => void task(refreshWorkflowRuns)} />}
      {tab === 'Integrations' && <><div className="feature-grid">{[{ title: 'Temporal', text: 'Durable workflow execution and schedules', badge: 'Runtime adapter added' }, { title: 'Knowledge database', text: 'Stores searchable document sections', badge: 'Pinecone or Qdrant' }, { title: 'Model provider', text: 'Generate workflows from your instructions', badge: 'Configure server credentials' }].map(x => <section className="panel" key={x.title}><Plug /><h2>{x.title}</h2><p>{x.text}</p><span className="badge">{x.badge}</span></section>)}</div><section className="panel"><h2>Developer action board</h2><p>Local placeholders for missing actions. External board integration is not connected.</p>{resources.length ? resources.map(r => <article key={r.id}><Code /><div><strong>{r.name}</strong><p>{String(r.config.description || '')}</p><span className="badge">requested</span></div></article>) : <p>No requests yet. Use Build with chat to request a missing action.</p>}</section><section className="panel public-api-guide"><div className="section-heading"><div><span className="eyebrow">APPLICATION INTEGRATION</span><h2>Call Northstar from your app</h2><p>Use a scoped token from Settings to start workflows, run agents, search Knowledge, or work with Agentic Memory.</p></div><span className="auth-mark"><KeyRound size={19}/></span></div><div className="public-api-endpoints">{[{method:'POST',path:'/api/v1/workflows/{workflow_id}/runs',scope:'workflows:run',desc:'Start a workflow execution.'},{method:'POST',path:'/api/v1/agents/{agent_id}/runs',scope:'agents:run',desc:'Run an active agent profile.'},{method:'POST',path:'/api/v1/knowledge/search',scope:'knowledge:search',desc:'Retrieve relevant indexed passages.'},{method:'POST',path:'/api/v1/memory/search',scope:'memory:read',desc:'Retrieve scoped agent memories.'},{method:'POST',path:'/api/v1/memory/episodes',scope:'memory:write',desc:'Capture an interaction for memory processing.'}].map(item=><article key={item.path}><span className="api-method">{item.method}</span><code>{item.path}</code><p>{item.desc}</p><small>Requires <b>{item.scope}</b></small></article>)}</div><pre className="public-api-example">{`curl -X POST https://agent-platform-console.onrender.com/api/v1/knowledge/search \
  -H "Authorization: Bearer $NORTHSTAR_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query":"How do refunds work?","top_k":5}'`}</pre><button className="primary" onClick={() => void navigate('Settings')}><KeyRound size={16}/>Manage API tokens</button></section></>}
      {tab === 'Memory'  && <MemoryPage token={token} serviceReady={connections.memory_reachable === true && connections.memory_key_configured === true} onNotice={setNotice} />}
      {tab === 'Settings' && <SettingsPage user={user} token={token} connections={connections} onRefresh={async () => setConnections(await request('/connections'))} />}
      {tab === 'Learn' && <LearnPage />}
      {tab === 'About' && <AboutPage onWorkflows={() => void navigate('Workflows')} onLearn={() => void navigate('Learn')} />}
      <footer>Northstar Studio <span>Designed for thoughtful automation.</span></footer>
    </div></main></div>  : <main className="signed-out-shell"><header className="topbar public-topbar" id="top"><div className="brand"><span><Sparkles /></span>northstar<small>STUDIO</small></div><nav className="public-links"><a href="#about">About</a><button onClick={() => { setAuthMode('signin'); setShowConnection(true) }}>Sign in</button></nav></header><section className="signed-out-card" onPointerMove={event => { const bounds = event.currentTarget.getBoundingClientRect(); event.currentTarget.style.setProperty('--spot-x', `${event.clientX - bounds.left}px`); event.currentTarget.style.setProperty('--spot-y', `${event.clientY - bounds.top}px`) }}><div className="signed-out-copy"><span className="eyebrow">YOUR PRIVATE AUTOMATION WORKSPACE</span><h1>Make your ideas work for you.</h1><p>Build workflows, give agents the right tools, and put your team’s knowledge to work in one focused workspace.</p><div className="signed-out-features"><span><FlowIcon size={16}/>Visual workflows</span><span><Bot size={16}/>Helpful agents</span><span><Database size={16}/>Your knowledge</span></div><button className="primary" onClick={() => { setAuthMode('signup'); setShowConnection(true) }}>Create your workspace <ArrowRight size={17}/></button></div><LandingWorkflowPreview /></section><section className="landing-details"><div className="landing-details-heading"><span className="eyebrow">FROM FIRST STEP TO FINISHED WORK</span><h2>Everything works together.</h2><p>Give each workflow a clear path, the right agent, and the context it needs to finish well.</p></div><div className="landing-detail-grid"><article><span className="landing-detail-icon"><FlowIcon size={21}/></span><small>01 · DESIGN</small><h3>Build the path</h3><p>Connect triggers, decisions, agents, and actions in a workflow you can understand at a glance.</p><span className="detail-line"/></article><article><span className="landing-detail-icon agent"><Bot size={21}/></span><small>02 · DELEGATE</small><h3>Bring in an agent</h3><p>Give focused specialists the tools and instructions they need, then inspect every handoff.</p><span className="detail-line"/></article><article><span className="landing-detail-icon knowledge"><Database size={21}/></span><small>03 · REMEMBER</small><h3>Keep useful context</h3><p>Find the right knowledge and memory when a workflow needs more than its current input.</p><span className="detail-line"/></article></div></section><section className="landing-about" id="about"><div className="landing-about-heading"><span className="eyebrow">ABOUT NORTHSTAR</span><h2>Everything you need to make automation useful.</h2><p>Build an end-to-end system: design the workflow, give it a specialist agent, add a knowledge base, connect tools, and inspect the run.</p></div><div className="landing-about-flow"><article id="workflow"><span><FlowIcon size={20}/></span><small>DESIGN</small><strong>Workflow</strong><p>Triggers, decisions, and actions</p></article><i aria-hidden="true">→</i><article id="agents"><span><Bot size={20}/></span><small>REASON</small><strong>Agent</strong><p>Instructions and approved tools</p></article><i aria-hidden="true">→</i><article id="knowledge"><span><Database size={20}/></span><small>GROUND</small><strong>Knowledge base</strong><p>Searchable docs and context</p></article><i aria-hidden="true">→</i><article id="runs"><span><Activity size={20}/></span><small>INSPECT</small><strong>Run history</strong><p>Inputs, outputs, and status</p></article></div><div className="landing-about-extras"><span><Layers size={17}/>Memory across interactions</span><span><Plug size={17}/>Integrations and custom tools</span><span><FileText size={17}/>Versioned workflows</span></div></section><footer className="public-footer"><section className="public-footer-cta"><div><span className="eyebrow">MAKE SOMETHING USEFUL</span><h2>Ready to put your ideas to work?</h2><p>Start with one workflow. Add agents, tools, and knowledge as you need them.</p></div><button className="primary" onClick={() => { setAuthMode('signup'); setShowConnection(true) }}>Create your workspace <ArrowRight size={17}/></button><div className="footer-flow" aria-hidden="true"><span/><i/><span/><i/><span/><i/><span/></div></section><div className="public-footer-main"><div className="public-footer-brand-block"><a className="public-footer-brand" href="#top"><span><Sparkles size={19}/></span><strong>northstar</strong><small>STUDIO</small></a><p>Thoughtful automation, built around your work.</p><small>© {new Date().getFullYear()} Northstar Studio</small></div><nav className="public-footer-column" aria-label="Explore Northstar"><strong>Explore</strong><a href="#about">About Northstar</a><a href="#workflow">Workflows</a><a href="#agents">Agents</a></nav><nav className="public-footer-column" aria-label="Platform"><strong>Platform</strong><a href="#knowledge">Knowledge</a><a href="#runs">Run history</a><a href="#top">Back to top ↑</a></nav><div className="public-footer-signin"><small>Already have a workspace?</small><button onClick={() => { setAuthMode('signin'); setShowConnection(true) }}>Sign in <ArrowRight size={15}/></button></div></div></footer></main>}{notice && createPortal(<div className="notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={17} /></button></div>, document.body)}{confirmation && createPortal(
      <div className="modal-backdrop confirm-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setConfirmation(null) }}>
        <section className="connect-dialog confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message">
          <span className="eyebrow">CONFIRM ACTION</span>
          <h2 id="confirm-title">{confirmation.title}</h2>
          <p id="confirm-message">{confirmation.message}</p>
          <div className="confirm-actions"><button onClick={() => setConfirmation(null)}>Cancel</button><button className="danger" onClick={() => { const action = confirmation.onConfirm; setConfirmation(null); action() }}>{confirmation.confirmLabel}</button></div>
        </section>
      </div>, document.body,
    )}{showConnection && !connected && createPortal(
      <div className="modal-backdrop" onClick={() => setShowConnection(false)}>
        <section className="connect-dialog login-dialog" onClick={e => e.stopPropagation()}>
          <button className="dialog-close" onClick={() => setShowConnection(false)} aria-label="Close">×</button>
          <span className="eyebrow">NORTHSTAR WORKSPACE</span>
          <h2>{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</h2>
          <p>{authMode === 'signup' ? 'Create an account and open your private workspace.' : 'Sign in to open your private workspace.'}</p>
          {googleClientId && <><GoogleSignInButton onCredential={credential => void connectGoogle(credential)} /><div className="auth-divider"><span>or continue with email</span></div></>}
          <label className="access-key-label">Email<input type="email" autoComplete={authMode === 'signup' ? 'email' : 'username'} placeholder="you@example.com" value={email} onChange={e => { setEmail(e.target.value); setConnectionError('') }} /></label>
          <label className="access-key-label">Password<input type="password" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} placeholder={authMode === 'signup' ? 'At least 10 characters' : 'Your password'} value={password} onChange={e => { setPassword(e.target.value); setConnectionError('') }} /></label>
          {authMode === 'signup' && <label className="access-key-label">Confirm password<input type="password" autoComplete="new-password" placeholder="Enter your password again" value={confirmPassword} onChange={e => { setConfirmPassword(e.target.value); setConnectionError('') }} /></label>}
          {connectionError && <div className="connection-error" role="alert">{connectionError}</div>}
          <button className="primary wide" disabled={busy || !email.trim() || !password || (authMode === 'signup' && (password.length < 10 || password !== confirmPassword))} onClick={() => void connect()}>{busy ? 'Working…' : authMode === 'signup' ? 'Create account' : 'Sign in'} <ArrowRight size={17} /></button>
          <p className="auth-switch">{authMode === 'signup' ? 'Already have an account?' : 'New to Northstar?'} <button type="button" onClick={() => { setAuthMode(authMode === 'signup' ? 'signin' : 'signup'); setConnectionError(''); setConfirmPassword('') }}>{authMode === 'signup' ? 'Sign in' : 'Create account'}</button></p>
        </section>
      </div>, document.body
    )}</>
}
