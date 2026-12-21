import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  addEdge, Background, Controls, MiniMap, ReactFlow, useEdgesState, useNodesState,
  type Connection, type Edge, type Node,
} from '@xyflow/react'
import {
  Activity, ArrowDown, ArrowRight, Bot, Check, ChevronDown, CircleHelp,
  Clock3, Cloud, Command, Database, GitBranch, Layers3, LockKeyhole,
  Menu, Plus, Radio, RefreshCw, Save, Search, Settings2, ShieldCheck,
  Sparkles, Workflow as WorkflowIcon, X,
} from 'lucide-react'
import { api, type GraphEdge, type GraphNode, type Workflow } from './api'

const initialNodes: Node[] = [
  { id: 'trigger-1', type: 'input', position: { x: 80, y: 160 }, data: { label: 'When I start it' } },
  { id: 'action-1', position: { x: 360, y: 160 }, data: { label: 'Run an action' } },
  { id: 'end-1', type: 'output', position: { x: 640, y: 160 }, data: { label: 'Finish' } },
]
const initialEdges: Edge[] = [
  { id: 'edge-1', source: 'trigger-1', target: 'action-1', animated: true },
  { id: 'edge-2', source: 'action-1', target: 'end-1' },
]

function fromWorkflow(workflow: Workflow): { nodes: Node[]; edges: Edge[] } {
  const version = [...workflow.versions].sort((a, b) => b.version_number - a.version_number)[0]
  if (!version) return { nodes: initialNodes, edges: initialEdges }
  const positions = version.editor_state?.positions || {}
  return {
    nodes: version.definition.nodes.map((node, index) => ({
      id: node.id,
      type: node.type === 'manual_trigger' ? 'input' : node.type === 'end' ? 'output' : 'default',
      position: positions[node.id] || { x: 80 + index * 260, y: 150 },
      data: { label: String(node.config.label || node.type.replaceAll('_', ' ')), actionType: node.type },
    })),
    edges: version.definition.edges.map((edge) => ({ ...edge, animated: edge.source.includes('trigger') })),
  }
}

function toDefinition(nodes: Node[], edges: Edge[]): { nodes: GraphNode[]; edges: GraphEdge[]; positions: Record<string, { x: number; y: number }> } {
  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      type: String(node.data.actionType || (node.type === 'input' ? 'manual_trigger' : node.type === 'output' ? 'end' : 'action')),
      config: { label: String(node.data.label || 'Action') },
    })),
    edges: edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target })),
    positions: Object.fromEntries(nodes.map((node) => [node.id, node.position])),
  }
}

function statusFor(workflow: Workflow) {
  return [...workflow.versions].sort((a, b) => b.version_number - a.version_number)[0]?.status || 'draft'
}

export default function App() {
  const [token, setToken] = useState('')
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const [name, setName] = useState('Untitled workflow')
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const selected = workflows.find((item) => item.id === selectedId) || null
  const latest = selected ? [...selected.versions].sort((a, b) => b.version_number - a.version_number)[0] : null
  const visibleWorkflows = useMemo(() => workflows.filter((item) => item.name.toLowerCase().includes(search.toLowerCase())), [workflows, search])

  const load = useCallback(async (key = token) => {
    if (!key.trim()) {
      setMessage('Add your local platform API key to connect.')
      return
    }
    setBusy(true)
    try {
      const rows = await api.list(key)
      setWorkflows(rows)
      setMessage('Connected to your local platform.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load workflows.')
    } finally { setBusy(false) }
  }, [token])

  useEffect(() => { if (selected) setName(selected.name) }, [selected])
  const chooseWorkflow = (workflow: Workflow) => {
    const graph = fromWorkflow(workflow)
    setSelectedId(workflow.id)
    setName(workflow.name)
    setNodes(graph.nodes)
    setEdges(graph.edges)
    setMessage('')
  }
  const connect = useCallback((connection: Connection) => setEdges((current) => addEdge({ ...connection, id: `edge-${crypto.randomUUID()}` }, current)), [setEdges])

  const addNode = (type: 'action' | 'llm' | 'condition') => {
    const id = `${type}-${crypto.randomUUID().slice(0, 8)}`
    const labels = { action: 'Call a tool', llm: 'Ask an AI model', condition: 'Choose a path' }
    setNodes((current) => [...current, {
      id,
      position: { x: 330 + current.length * 35, y: 310 + (current.length % 3) * 45 },
      data: { label: labels[type], actionType: type },
    }])
    setMessage('Step added. Connect its handles on the canvas.')
  }

  const save = async () => {
    if (!token.trim()) { setMessage('Add your local platform API key first.'); return }
    if (!name.trim()) { setMessage('Give this workflow a name before saving.'); return }
    setBusy(true)
    const graph = toDefinition(nodes, edges)
    try {
      if (selected && latest?.status === 'draft') {
        await api.update(token, selected.id, latest, graph.nodes, graph.edges, graph.positions)
      } else if (selected) {
        const draft = await api.createVersion(token, selected.id)
        await api.update(token, selected.id, draft, graph.nodes, graph.edges, graph.positions)
      } else {
        const created = await api.create(token, name.trim(), graph.nodes, graph.edges, graph.positions)
        setSelectedId(created.id)
      }
      await load(token)
      setMessage(selected && latest?.status === 'draft' ? 'Draft saved.' : selected ? 'New draft version created.' : 'New workflow draft created.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save workflow.') }
    finally { setBusy(false) }
  }

  const activate = async () => {
    if (!selected || !latest || !token.trim()) return
    setBusy(true)
    try {
      if (latest.status !== 'draft') { setMessage('Activation is available for a draft version.'); return }
      const graph = toDefinition(nodes, edges)
      await api.update(token, selected.id, latest, graph.nodes, graph.edges, graph.positions)
      await api.transition(token, selected.id, latest.version_number, 'active')
      await load(token)
      setMessage('Workflow version is active. Execution is not connected yet.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not activate workflow.') }
    finally { setBusy(false) }
  }

  return <div className="shell">
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-mark"><Sparkles size={19} /></div><span>northstar</span><span className="brand-beta">PLATFORM</span></div>
      <button className="workspace"><div className="workspace-icon">L</div><div className="workspace-copy"><strong>Local workspace</strong><small>Personal sandbox</small></div><ChevronDown size={15} /></button>
      <div className="nav-label">BUILD</div>
      <button className="nav-item"><Bot size={17} /> Agents <span className="nav-count">0</span></button>
      <button className="nav-item nav-active"><WorkflowIcon size={17} /> Workflows <span className="nav-count">{workflows.length}</span></button>
      <button className="nav-item nav-muted"><Database size={17} /> Knowledge <span className="soon">SOON</span></button>
      <button className="nav-item nav-muted"><Layers3 size={17} /> Memory <span className="soon">SOON</span></button>
      <div className="nav-label nav-label-spaced">OBSERVE</div>
      <button className="nav-item nav-muted"><Activity size={17} /> Runs <span className="soon">SOON</span></button>
      <button className="nav-item nav-muted"><Radio size={17} /> Integrations <span className="soon">SOON</span></button>
      <div className="sidebar-bottom"><div className="service-health"><span className="health-dot" /><span>Local services</span><span className="health-status">ready</span></div><button className="nav-item"><Settings2 size={17} /> Settings</button><div className="profile"><div className="avatar">LS</div><div><strong>Luvkush Sharma</strong><small>Local developer</small></div><CircleHelp size={16} /></div></div>
    </aside>
    {mobileNav && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}

    <main className="main-area">
      <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)}><Menu size={19} /></button><div className="breadcrumbs"><span>Workspace</span><span>/</span><strong>Workflows</strong>{selected && <><span>/</span><strong>{selected.name}</strong></>}</div><div className="top-actions"><div className="local-pill"><span className="health-dot" /> LOCAL DEVELOPMENT</div><button className="icon-button" title="Help"><CircleHelp size={18} /></button><div className="top-avatar">LS</div></div></header>

      <section className="page-content">
        <div className="page-heading"><div><div className="eyebrow">WORKFLOW STUDIO <span>·</span> {workflows.length} SAVED</div><h1>{selected ? name : 'Workflows'}</h1><p>{selected ? 'Shape each step, connect the path, and save a version.' : 'Build repeatable AI workflows with a clear path from trigger to outcome.'}</p></div><button className="button button-primary" onClick={() => { setSelectedId(null); setName('Untitled workflow'); setNodes(initialNodes); setEdges(initialEdges); setMessage('New draft ready. Add steps and save when you are happy.') }}><Plus size={16} /> New workflow</button></div>

        <div className="studio-grid">
          <section className="builder-card">
            <div className="builder-top"><div className="builder-title"><div className="workflow-icon"><GitBranch size={18} /></div><div><label>WORKFLOW DESIGNER</label><div className="builder-subtitle">Compose your automation</div></div></div><div className="builder-controls"><span className={`status-badge status-${latest?.status || 'draft'}`}><span />{latest?.status || 'new draft'}{latest ? ` · v${latest.version_number}` : ''}</span><button className="button button-soft" onClick={save} disabled={busy}><Save size={15} /> Save draft</button><button className="button button-dark" onClick={activate} disabled={!selected || busy}><ShieldCheck size={15} /> Activate</button></div></div>
            <div className="workflow-name-row"><div className="field-label">WORKFLOW NAME</div><input className="workflow-name" value={name} onChange={(event) => setName(event.target.value)} aria-label="Workflow name" /><span className="edited-hint"><span className="health-dot" /> Changes save as a version</span></div>
            <div className="canvas-wrap"><ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={connect} fitView fitViewOptions={{ padding: 0.3 }} minZoom={0.35} maxZoom={1.5} proOptions={{ hideAttribution: true }}><Background color="#d7dbe7" gap={22} size={1} /><Controls /><MiniMap nodeStrokeWidth={3} zoomable pannable /></ReactFlow><div className="canvas-tip"><Command size={13} /> Drag nodes · connect handles</div></div>
            <div className="node-toolbar"><div><strong>ADD A STEP</strong><span>Drop a building block into your flow</span></div><button onClick={() => addNode('action')}><span className="step-icon step-action"><ArrowRight size={15} /></span><span><strong>Action</strong><small>Call a tool or API</small></span><Plus size={15} /></button><button onClick={() => addNode('llm')}><span className="step-icon step-llm"><Sparkles size={15} /></span><span><strong>AI model</strong><small>Reason or generate</small></span><Plus size={15} /></button><button onClick={() => addNode('condition')}><span className="step-icon step-condition"><GitBranch size={15} /></span><span><strong>Condition</strong><small>Choose a route</small></span><Plus size={15} /></button></div>
          </section>

          <aside className="right-rail"><section className="rail-card launch-card"><div className="rail-heading"><div><span className="rail-overline">GETTING STARTED</span><h2>Connect your workspace</h2></div><div className="connect-icon"><LockKeyhole size={18} /></div></div><p>Enter the local demo key configured in the Agent Platform API. It stays in this browser tab and is never stored.</p><label htmlFor="demo-token" className="field-label">LOCAL PLATFORM API KEY</label><div className="token-input"><input id="demo-token" type={showKey ? 'text' : 'password'} placeholder="Paste your local key" value={token} onChange={(event) => setToken(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void load() }} /><button aria-label={showKey ? 'Hide key' : 'Show key'} onClick={() => setShowKey(!showKey)}>{showKey ? <X size={15} /> : <ChevronDown size={15} />}</button></div><button className="button button-connect" onClick={() => void load()} disabled={busy}>{busy ? <RefreshCw size={15} className="spin" /> : <Cloud size={15} />}{busy ? 'Connecting…' : 'Connect to API'}<ArrowRight size={14} /></button>{message && <div className="notice" role="status">{message}</div>}<div className="security-note"><ShieldCheck size={14} /><span>Local only · use real identity before deployment</span></div></section>
            <section className="rail-card workflow-list-card"><div className="list-heading"><div><span className="rail-overline">YOUR WORKSPACE</span><h2>Saved workflows</h2></div><button className="icon-button small" title="Refresh" onClick={() => void load()}><RefreshCw size={15} /></button></div><div className="search-box"><Search size={15} /><input aria-label="Search workflows" placeholder="Find a workflow…" value={search} onChange={(event) => setSearch(event.target.value)} /></div><div className="workflow-list">{visibleWorkflows.length === 0 ? <div className="empty-list"><div className="empty-glyph"><WorkflowIcon size={20} /></div><strong>{workflows.length ? 'No matching workflows' : 'Nothing here yet'}</strong><span>{workflows.length ? 'Try a different search.' : 'Save your first draft to see it here.'}</span></div> : visibleWorkflows.map((workflow) => <button key={workflow.id} className={`workflow-row ${selectedId === workflow.id ? 'workflow-row-active' : ''}`} onClick={() => chooseWorkflow(workflow)}><div className="row-glyph"><WorkflowIcon size={16} /></div><div className="row-copy"><strong>{workflow.name}</strong><small>Updated {new Date(workflow.updated_at).toLocaleDateString()}</small></div><span className={`mini-status mini-${statusFor(workflow)}`} /><ArrowRight size={14} className="row-arrow" /></button>)}</div><div className="list-footer">{workflows.length} workflow{workflows.length === 1 ? '' : 's'} in this workspace</div></section>
          </aside>
        </div>

        <div className="bottom-strip"><div className="bottom-item"><Clock3 size={16} /><span><strong>Durable scheduling</strong><small>Temporal integration is the next build slice</small></span><ArrowDown size={14} /></div><div className="bottom-item"><Database size={16} /><span><strong>Bring your context</strong><small>Memory and knowledge connections planned</small></span><ArrowDown size={14} /></div><div className="bottom-item"><Activity size={16} /><span><strong>Understand every run</strong><small>Execution history and traces planned</small></span><ArrowDown size={14} /></div></div>
        <footer className="footer"><span>Northstar Agent Platform <span className="footer-sep">/</span> Local preview</span><span>Built for clear, explainable automation <Sparkles size={12} /></span></footer>
      </section>
    </main>
  </div>
}
