import { useEffect, useState } from 'react'
import { ArrowRight, Check, CircleAlert, Plug, Plus, RefreshCw, Shield, Trash2, X } from 'lucide-react'
import { call } from './api'
import SelectField from './SelectField'

type Tool = { id: string; name: string; description: string; available: boolean; requirement?: string; reason?: string | null; custom?: boolean; method?: string; url?: string; credential_configured?: boolean }
const emptySchema = '{\n  "type": "object",\n  "properties": {\n    "query": { "type": "string", "description": "What to look up" }\n  },\n  "required": ["query"]\n}'
type Props = { token: string }

/** The gateway page explains which server-side tools agents can request. */
export default function GatewayPage({ token }: Props) {
  const [tools, setTools] = useState<Tool[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [method, setMethod] = useState('POST')
  const [url, setUrl] = useState('https://api.example.com/search')
  const [schemaText, setSchemaText] = useState(emptySchema)
  const [authHeader, setAuthHeader] = useState('Authorization')
  const [authSecret, setAuthSecret] = useState('')
  const [authPrefix, setAuthPrefix] = useState('Bearer ')

  async function refresh() {
    if (!token) return
    setLoading(true); setError('')
    try { setTools(await call<Tool[]>('/api/v1/gateway/tools', token)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Gateway catalog could not be loaded.') }
    finally { setLoading(false) }
  }

  async function createTool() {
    setSaving(true); setError('')
    try {
      const input_schema = JSON.parse(schemaText)
      await call<Tool>('/api/v1/gateway/tools', token, { method: 'POST', body: JSON.stringify({ name: name.trim(), description: description.trim(), method, url: url.trim(), input_schema, auth_header: authHeader.trim(), auth_secret: authSecret || null, auth_prefix: authPrefix }) })
      setName(''); setDescription(''); setAuthSecret(''); setShowForm(false); await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save this tool. Check that the input schema is valid JSON.') }
    finally { setSaving(false) }
  }

  async function removeTool(tool: Tool) {
    if (!window.confirm(`Remove the custom tool “${tool.name}”? Agent profiles that selected it will no longer have access.`)) return
    setError('')
    try { await call<void>(`/api/v1/gateway/tools/${tool.id}`, token, { method: 'DELETE' }); await refresh() }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not remove this tool.') }
  }

  useEffect(() => { void refresh() }, [token])

  return <div className="page-stack gateway-page">
    <section className="page-intro-card"><div><span className="eyebrow">TOOL ACCESS</span><h2>Gateway</h2><p>One controlled place where agents discover and request approved tools. Choose tools on each agent profile; credentials stay on the server.</p></div><span className="intro-icon"><Plug size={27}/></span></section>
    {error && <div className="connection-error" role="alert"><CircleAlert size={17}/>{error}</div>}
    <section className="panel gateway-catalog">
      <div className="section-heading"><div><span className="eyebrow">AVAILABLE ACTIONS</span><h2>Tool catalog</h2><p>Built-in tools and your custom API tools. Choose ready tools from any agent profile.</p></div><div className="gateway-actions"><button className="secondary-button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={16}/>{loading ? 'Refreshing…' : 'Refresh'}</button><button className="primary" onClick={() => { setShowForm(value => !value); setError('') }} disabled={!token}>{showForm ? <X size={16}/> : <Plus size={16}/>} {showForm ? 'Close' : 'Add custom tool'}</button></div></div>
      {error && <div className="connection-error" role="alert">{error}</div>}
      {showForm && <section className="custom-tool-form"><div><span className="eyebrow">CUSTOM HTTP TOOL</span><h3>Connect an API action</h3><p>Describe the action and its inputs. The gateway sends the model’s arguments to this endpoint.</p></div><div className="custom-tool-fields"><label>Tool name<input value={name} onChange={e => setName(e.target.value)} placeholder="Search shipments" maxLength={80}/></label><label>What does it do?<input value={description} onChange={e => setDescription(e.target.value)} placeholder="Find shipments using a reference number" maxLength={1000}/></label><label>HTTP method<SelectField ariaLabel="HTTP method" value={method} onChange={setMethod} options={['GET','POST','PUT','PATCH','DELETE'].map(value => ({ value, label: value }))}/></label><label className="tool-url-field">API endpoint<input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://api.example.com/shipments/search"/></label><label className="tool-schema-field">Inputs the agent may send <small>JSON Schema object</small><textarea rows={9} spellCheck={false} value={schemaText} onChange={e => setSchemaText(e.target.value)}/></label><div className="tool-auth-config"><strong>Optional API authentication</strong><p>Paste the API credential here. The platform encrypts it before saving and adds it to requests from the backend. It is never returned to the browser after saving.</p><div><label>Header name<input value={authHeader} onChange={e => setAuthHeader(e.target.value)} placeholder="Authorization"/></label><label>API credential<input type="password" autoComplete="new-password" value={authSecret} onChange={e => setAuthSecret(e.target.value)} placeholder="Paste the API key or token" maxLength={4096}/></label><label>Authorization prefix<SelectField ariaLabel="Authorization prefix" value={authPrefix} onChange={setAuthPrefix} options={[{value: 'Bearer ',label: 'Bearer'},{value: 'Token ',label: 'Token'},{value: 'ApiKey ',label: 'ApiKey'},{value: 'Basic ',label: 'Basic'},{value: '',label: 'No prefix'}]}/></label></div><small className="auth-secret-note">Encrypted with the platform’s server-only credential key. Leave blank for a public endpoint.</small></div></div><div className="custom-tool-actions"><span>HTTPS required · localhost HTTP is allowed for local development</span><button className="primary" disabled={saving || !name.trim() || description.trim().length < 8 || !url.trim()} onClick={() => void createTool()}>{saving ? 'Saving…' : 'Save tool'} <ArrowRight size={16}/></button></div></section>}
      {!token ? <div className="page-empty"><div className="empty-icon"><Shield size={24}/></div><h3>Sign in to inspect the gateway</h3><p>After sign-in, this catalog shows the tools configured by your platform API.</p></div> : tools.length === 0 && !loading && !error ? <div className="page-empty"><div className="empty-icon"><Plug size={24}/></div><h3>No tools registered yet</h3><p>The platform API will list built-in tools here as they are enabled.</p></div> : <div className="gateway-tool-grid">{tools.map(tool => <article className="gateway-tool-card" key={tool.id}><div className="gateway-tool-top"><span className={`catalog-icon ${tool.available ? 'ready' : 'planned'}`}>{tool.available ? <Check size={18}/> : <CircleAlert size={18}/>}</span><span className={`badge ${tool.available ? 'active' : 'draft'}`}>{tool.available ? 'Ready' : 'Needs setup'}</span></div><h3>{tool.name}</h3><p>{tool.description}</p>{!tool.available && (tool.requirement || tool.reason) && <div className="gateway-requirement">{tool.requirement || tool.reason}</div>}<div className="gateway-tool-foot"><code>{tool.custom ? `${tool.method} · ${tool.id}` : tool.id}</code>{tool.custom && <button className="danger-icon" aria-label={`Remove ${tool.name}`} title="Remove custom tool" onClick={() => void removeTool(tool)}><Trash2 size={15}/></button>}</div>{tool.custom && <small className="gateway-tool-endpoint">{tool.url}{tool.credential_configured ? ' · credential saved securely' : ' · no credential required'}</small>}</article>)}</div>}
    </section>
    <section className="gateway-how"><span className="gateway-how-icon"><ArrowRight size={18}/></span><div><strong>How it works</strong><p>Choose tools in an agent profile → activate the profile → the agent can request only those tools while it runs. Each call should appear in its run trace.</p></div></section>
    <p className="gateway-footnote">Tool access is enforced by the platform API. Custom credentials are encrypted by the backend and never included in tool listings, agent instructions, or run traces.</p>
  </div>
}
