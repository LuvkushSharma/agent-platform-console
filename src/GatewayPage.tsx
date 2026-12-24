import { useEffect, useState } from 'react'
import { ArrowRight, Check, CircleAlert, Plug, RefreshCw, Shield } from 'lucide-react'
import { call } from './api'

type Tool = { id: string; name: string; description: string; available: boolean; requirement?: string; reason?: string | null }
type Props = { token: string }

/** The gateway page explains which server-side tools agents can request. */
export default function GatewayPage({ token }: Props) {
  const [tools, setTools] = useState<Tool[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function refresh() {
    if (!token) return
    setLoading(true); setError('')
    try { setTools(await call<Tool[]>('/api/v1/gateway/tools', token)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Gateway catalog could not be loaded.') }
    finally { setLoading(false) }
  }

  useEffect(() => { void refresh() }, [token])

  return <div className="page-stack gateway-page">
    <section className="page-intro-card"><div><span className="eyebrow">TOOL ACCESS</span><h2>Gateway</h2><p>One controlled place where agents discover and request approved tools. Choose tools on each agent profile; credentials stay on the server.</p></div><span className="intro-icon"><Plug size={27}/></span></section>
    {error && <div className="connection-error" role="alert"><CircleAlert size={17}/>{error}</div>}
    <section className="panel gateway-catalog">
      <div className="section-heading"><div><span className="eyebrow">AVAILABLE ACTIONS</span><h2>Tool catalog</h2><p>Ready tools can be selected from the agent editor. Setup-needed tools explain what is missing.</p></div><button className="secondary-button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={16}/>{loading ? 'Refreshing…' : 'Refresh'}</button></div>
      {!token ? <div className="page-empty"><div className="empty-icon"><Shield size={24}/></div><h3>Sign in to inspect the gateway</h3><p>After sign-in, this catalog shows the tools configured by your platform API.</p></div> : tools.length === 0 && !loading && !error ? <div className="page-empty"><div className="empty-icon"><Plug size={24}/></div><h3>No tools registered yet</h3><p>The platform API will list built-in tools here as they are enabled.</p></div> : <div className="gateway-tool-grid">{tools.map(tool => <article className="gateway-tool-card" key={tool.id}><div className="gateway-tool-top"><span className={`catalog-icon ${tool.available ? 'ready' : 'planned'}`}>{tool.available ? <Check size={18}/> : <CircleAlert size={18}/>}</span><span className={`badge ${tool.available ? 'active' : 'draft'}`}>{tool.available ? 'Ready' : 'Needs setup'}</span></div><h3>{tool.name}</h3><p>{tool.description}</p>{!tool.available && (tool.requirement || tool.reason) && <div className="gateway-requirement">{tool.requirement || tool.reason}</div>}<code>{tool.id}</code></article>)}</div>}
    </section>
    <section className="gateway-how"><span className="gateway-how-icon"><ArrowRight size={18}/></span><div><strong>How it works</strong><p>Choose tools in an agent profile → activate the profile → the agent can request only those tools while it runs. Each call should appear in its run trace.</p></div></section>
    <p className="gateway-footnote">Tool access is enforced by the platform API. Provider keys and integration credentials belong in local server configuration, never in browser fields or agent instructions.</p>
  </div>
}
