import { useState } from 'react'
import { Activity, Bot, Check, CircleHelp, Database, KeyRound, RefreshCw, Server, Workflow } from 'lucide-react'

type Props = {
  connections: Record<string, unknown>
  onRefresh: () => Promise<void>
  onDisconnect: () => void
}

function state(value: unknown): 'ready' | 'missing' | 'offline' {
  return value === true ? 'ready' : value === false ? 'offline' : 'missing'
}

function ServiceCard({ icon: Icon, title, detail, status, footer }: { icon: typeof Activity; title: string; detail: string; status: 'ready' | 'missing' | 'offline'; footer: string }) {
  const label = status === 'ready' ? 'Connected' : status === 'offline' ? 'Offline' : 'Needs setup'
  return <article className={`service-card ${status}`}><div className="service-card-head"><span className="service-icon"><Icon size={19}/></span><span className={`service-state ${status}`}><i/>{label}</span></div><h3>{title}</h3><p>{detail}</p><small>{footer}</small></article>
}

export default function SettingsPage({ connections, onRefresh, onDisconnect }: Props) {
  const [busy, setBusy] = useState(false)
  async function refresh() { setBusy(true); try { await onRefresh() } finally { setBusy(false) } }
  const tenant = String(connections.tenant_id || 'demo')
  const memoryKey = connections.memory_key_configured === true

  return <div className="page-stack settings-page">
    <section className="page-intro-card"><div><span className="eyebrow">PLATFORM CONTROL</span><h2>Workspace settings</h2><p>See which services are connected and where their private configuration lives.</p></div><span className="intro-icon"><Server size={26}/></span></section>
    <section className="panel settings-auth"><div className="section-heading"><div><span className="eyebrow">LOCAL ACCESS</span><h2>Development workspace</h2></div><span className="auth-mark"><KeyRound size={19}/></span></div><div className="auth-details"><div><small>Access method</small><strong>Local development key</strong><p>This is a single-tenant development gate. User accounts, sign-up and team workspaces are not implemented yet.</p></div><div><small>Current tenant</small><strong>{tenant}</strong><p>All current local resources are scoped to this tenant.</p></div></div><div className="auth-actions"><span className="token-kept"><Check size={15}/>Key held in this browser tab</span><button className="danger-outline" onClick={onDisconnect}>Disconnect this browser</button></div></section>
    <div className="settings-heading"><div><span className="eyebrow">SERVICE STATUS</span><h2>Your platform connections</h2></div><button disabled={busy} onClick={() => void refresh()}><RefreshCw size={15} className={busy ? 'spin' : ''}/>{busy ? 'Checking…' : 'Refresh status'}</button></div>
    <div className="service-grid">
      <ServiceCard icon={Workflow} title="Workflow management" status={state(connections.workflow_reachable)} detail="Stores workflow definitions, versions and run history." footer="Internal API · reached through the platform" />
      <ServiceCard icon={Database} title="Agentic Memory" status={connections.memory_reachable === true && memoryKey ? 'ready' : connections.memory_reachable === true ? 'missing' : 'offline'} detail="Stores episodes, extracted memories and retrieval results." footer={memoryKey ? 'Server-side tenant key configured' : 'Add MEMORY_API_KEY to the platform backend environment'} />
      <ServiceCard icon={Activity} title="Memory extraction worker" status={state(connections.memory_worker_reachable)} detail="Processes newly captured episodes in the background." footer="Worker metrics endpoint on port 8003" />
      <ServiceCard icon={Bot} title="Workflow chat planner" status={connections.planner_configured === true ? 'ready' : 'missing'} detail="Turns a written request into a workflow draft." footer={connections.planner_configured ? `Model · ${String(connections.planner_model)}` : 'Set STUDIO_LLM_API_KEY and STUDIO_LLM_MODEL on the server'} />
      <ServiceCard icon={Database} title="Knowledge embeddings" status={connections.embeddings_configured === true ? 'ready' : 'missing'} detail="Converts uploaded knowledge into vectors for search." footer={connections.embeddings_configured ? `Model · ${String(connections.embedding_model)}` : 'Set EMBEDDING_API_KEY and EMBEDDING_MODEL on the server'} />
      <ServiceCard icon={Database} title="Qdrant vector store" status={state(connections.qdrant_reachable)} detail="Stores knowledge-base vectors and searchable chunks." footer={String(connections.qdrant_url || 'QDRANT_URL not configured')} />
    </div>
    <section className="panel config-guide"><span className="config-guide-icon"><CircleHelp size={19}/></span><div><span className="eyebrow">SERVER-OWNED SECRETS</span><h2>Where do I configure providers?</h2><p>Credentials stay in <code>agent-platform/.env</code>, on the backend. The browser never receives provider keys. After editing that file, restart the Platform API and refresh this page.</p><div className="env-list"><code>STUDIO_LLM_API_KEY</code><code>EMBEDDING_API_KEY</code><code>QDRANT_API_KEY</code><code>MEMORY_API_KEY</code></div></div></section>
  </div>
}
