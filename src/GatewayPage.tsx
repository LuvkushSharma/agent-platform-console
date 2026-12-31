import { useEffect, useState } from 'react'
import { ArrowRight, Check, CircleAlert, Plug, Plus, RefreshCw, Shield, Trash2, X } from 'lucide-react'
import { call } from './api'
import SelectField from './SelectField'

type Tool = { id: string; name: string; description: string; available: boolean; requirement?: string; reason?: string | null; custom?: boolean; mcp?: boolean; method?: string; url?: string; credential_configured?: boolean }
type McpServer = { id: string; name: string; url: string; credential_configured: boolean; tools: Array<{ id: string; name: string; description: string }> }
const emptySchema = '{\n  "type": "object",\n  "properties": {\n    "query": { "type": "string", "description": "What to look up" }\n  },\n  "required": ["query"]\n}'
type Props = { token: string; onNotice?: (message: string) => void }

/** The gateway page explains which server-side tools agents can request. */
export default function GatewayPage({ token, onNotice = () => {} }: Props) {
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
  const [mcpServers, setMcpServers] = useState<McpServer[]>([])
  const [mcpName, setMcpName] = useState('')
  const [mcpUrl, setMcpUrl] = useState('https://example.com/mcp')
  const [mcpSecret, setMcpSecret] = useState('')
  const [showMcpForm, setShowMcpForm] = useState(false)

  async function refresh() {
    if (!token) return
    setLoading(true); setError('')
    try { const [catalog, servers] = await Promise.all([call<Tool[]>('/api/v1/gateway/tools', token), call<McpServer[]>('/api/v1/gateway/mcp-servers', token)]); setTools(catalog); setMcpServers(servers) }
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

  async function createMcpServer() {
    setSaving(true); setError('')
    try {
      const server = await call<McpServer>('/api/v1/gateway/mcp-servers', token, { method: 'POST', body: JSON.stringify({ name: mcpName.trim(), url: mcpUrl.trim(), auth_secret: mcpSecret || null }) })
      setMcpName(''); setMcpSecret(''); setShowMcpForm(false); await refresh()
      onNotice(`Connected MCP server “${server.name}” and discovered ${server.tools.length} tool${server.tools.length === 1 ? '' : 's'}.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not connect to this MCP server.') }
    finally { setSaving(false) }
  }

  async function removeMcpServer(server: McpServer) {
    if (!window.confirm(`Remove MCP server “${server.name}”? Agents that selected its tools will lose access.`)) return
    try { await call<void>(`/api/v1/gateway/mcp-servers/${server.id}`, token, { method: 'DELETE' }); await refresh(); onNotice(`Removed MCP server “${server.name}”.`) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not remove this MCP server.') }
  }

  useEffect(() => { void refresh() }, [token])

  return <div className="page-stack gateway-page">
    <section className="page-intro-card"><div><span className="eyebrow">TOOL ACCESS</span><h2>Agent tool access</h2><p>One controlled place where agents discover and request approved tools. Choose tools on each agent profile; credentials stay on the server.</p></div><span className="intro-icon"><Plug size={27}/></span></section>
    {error && <div className="connection-error" role="alert"><CircleAlert size={17}/>{error}</div>}
    <section className="panel gateway-catalog">
      <div className="section-heading"><div><span className="eyebrow">AVAILABLE ACTIONS</span><h2>Tool catalog</h2><p>Built-in tools and your custom API tools. Choose ready tools from any agent profile.</p></div><div className="gateway-actions"><button className="secondary-button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={16}/>{loading ? 'Refreshing…' : 'Refresh'}</button><button className="primary" onClick={() => { setShowForm(value => !value); setError('') }} disabled={!token}>{showForm ? <X size={16}/> : <Plus size={16}/>} {showForm ? 'Close' : 'Add custom tool'}</button></div></div>
      {error && <div className="connection-error" role="alert">{error}</div>}
      {showForm && <section className="custom-tool-form"><div><span className="eyebrow">CUSTOM HTTP TOOL</span><h3>Connect an API action</h3><p>Describe the action and its inputs. The gateway sends the model’s arguments to this endpoint.</p></div><div className="custom-tool-fields"><label>Tool name<input value={name} onChange={e => setName(e.target.value)} placeholder="Search shipments" maxLength={80}/></label><label>What does it do?<input value={description} onChange={e => setDescription(e.target.value)} placeholder="Find shipments using a reference number" maxLength={1000}/></label><label>HTTP method<SelectField ariaLabel="HTTP method" value={method} onChange={setMethod} options={['GET','POST','PUT','PATCH','DELETE'].map(value => ({ value, label: value }))}/></label><label className="tool-url-field">API endpoint<input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://api.example.com/shipments/search"/></label><label className="tool-schema-field">Inputs the agent may send <small>JSON Schema object</small><textarea rows={9} spellCheck={false} value={schemaText} onChange={e => setSchemaText(e.target.value)}/></label><div className="tool-auth-config"><strong>Optional API authentication</strong><p>Paste the API credential here. The platform encrypts it before saving and adds it to requests from the backend. It is never returned to the browser after saving.</p><div><label>Header name<input value={authHeader} onChange={e => setAuthHeader(e.target.value)} placeholder="Authorization"/></label><label>API credential<input type="password" autoComplete="new-password" value={authSecret} onChange={e => setAuthSecret(e.target.value)} placeholder="Paste the API key or token" maxLength={4096}/></label><label>Authorization prefix<SelectField ariaLabel="Authorization prefix" value={authPrefix} onChange={setAuthPrefix} options={[{value: 'Bearer ',label: 'Bearer'},{value: 'Token ',label: 'Token'},{value: 'ApiKey ',label: 'ApiKey'},{value: 'Basic ',label: 'Basic'},{value: '',label: 'No prefix'}]}/></label></div><small className="auth-secret-note">Encrypted with the platform’s server-only credential key. Leave blank for a public endpoint.</small></div></div><div className="custom-tool-actions"><span>HTTPS required · localhost HTTP is allowed for local development</span><button className="primary" disabled={saving || !name.trim() || description.trim().length < 8 || !url.trim()} onClick={() => void createTool()}>{saving ? 'Saving…' : 'Save tool'} <ArrowRight size={16}/></button></div></section>}
      {!token ? <div className="page-empty"><div className="empty-icon"><Shield size={24}/></div><h3>Sign in to inspect the gateway</h3><p>After sign-in, this catalog shows the tools configured by your platform API.</p></div> : tools.length === 0 && !loading && !error ? <div className="page-empty"><div className="empty-icon"><Plug size={24}/></div><h3>No tools registered yet</h3><p>The platform API will list built-in tools here as they are enabled.</p></div> : <div className="gateway-tool-grid">{tools.map(tool => <article className="gateway-tool-card" key={tool.id}><div className="gateway-tool-top"><span className={`catalog-icon ${tool.available ? 'ready' : 'planned'}`}>{tool.available ? <Check size={18}/> : <CircleAlert size={18}/>}</span><span className={`badge ${tool.available ? 'active' : 'draft'}`}>{tool.available ? 'Ready' : 'Needs setup'}</span></div><h3>{tool.name}</h3><p>{tool.description}</p>{!tool.available && (tool.requirement || tool.reason) && <div className="gateway-requirement">{tool.requirement || tool.reason}</div>}<div className="gateway-tool-foot"><code>{tool.mcp ? `MCP · ${tool.id}` : tool.custom ? `${tool.method} · ${tool.id}` : tool.id}</code>{tool.custom && !tool.mcp && <button className="danger-icon" aria-label={`Remove ${tool.name}`} title="Remove custom tool" onClick={() => void removeTool(tool)}><Trash2 size={15}/></button>}</div>{tool.custom && !tool.mcp && <small className="gateway-tool-endpoint">{tool.url}{tool.credential_configured ? ' · credential saved securely' : ' · no credential required'}</small>}</article>)}</div>}
    </section>
    <section className="panel mcp-connections"><div className="section-heading"><div><span className="eyebrow">STANDARD TOOL CONNECTIONS</span><h2>MCP servers</h2><p>Connect a remote MCP server over HTTPS. Northstar discovers its tools and lists them above for explicit agent selection.</p></div><button className="primary" onClick={() => setShowMcpForm(value => !value)}>{showMcpForm ? <X size={16}/> : <Plus size={16}/>} {showMcpForm ? 'Close' : 'Connect MCP server'}</button></div>
      {showMcpForm && <div className="custom-tool-form"><div><h3>Connect a remote server</h3><p>Enter the server’s Streamable HTTP endpoint. Northstar stores the optional bearer token encrypted on the platform backend.</p></div><div className="custom-tool-fields"><label>Server name<input value={mcpName} onChange={e => setMcpName(e.target.value)} placeholder="Issue tracker" maxLength={80}/></label><label className="tool-url-field">MCP endpoint URL<input type="url" value={mcpUrl} onChange={e => setMcpUrl(e.target.value)} placeholder="https://service.example.com/mcp"/></label><label>Bearer token <small>optional</small><input type="password" autoComplete="new-password" value={mcpSecret} onChange={e => setMcpSecret(e.target.value)} placeholder="Paste token" maxLength={4096}/></label></div><div className="custom-tool-actions"><span>HTTPS only · local or private network addresses are blocked</span><button className="primary" disabled={saving || mcpName.trim().length < 2 || !mcpUrl.trim()} onClick={() => void createMcpServer()}>{saving ? 'Connecting…' : 'Discover tools'} <ArrowRight size={16}/></button></div></div>}
      {mcpServers.length ? <div className="gateway-tool-grid">{mcpServers.map(server => <article className="gateway-tool-card" key={server.id}><div className="gateway-tool-top"><span className="catalog-icon ready"><Plug size={18}/></span><button className="danger-icon" aria-label={`Remove ${server.name}`} title="Remove MCP server" onClick={() => void removeMcpServer(server)}><Trash2 size={15}/></button></div><h3>{server.name}</h3><p>{server.url}</p><div className="gateway-tool-foot"><code>{server.tools.length} discovered tools</code></div><small className="gateway-tool-endpoint">{server.credential_configured ? 'Bearer token stored securely' : 'No token configured'}</small></article>)}</div> : <div className="page-empty"><div className="empty-icon"><Plug size={24}/></div><h3>No MCP servers connected</h3><p>Connect a remote HTTPS MCP endpoint to add its discovered tools to Gateway.</p></div>}
    </section>
    <section className="gateway-how"><span className="gateway-how-icon"><ArrowRight size={18}/></span><div><strong>How it works</strong><p>Choose tools in an agent profile → activate the profile → the agent can request only those tools while it runs. Each call should appear in its run trace.</p></div></section>
    <p className="gateway-footnote">Tool access is enforced by the platform API. Custom credentials are encrypted by the backend and never included in tool listings, agent instructions, or run traces.</p>
  </div>
}
