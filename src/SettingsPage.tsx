import { useEffect, useState } from 'react'
import { Activity, Bot, Check, CircleHelp, Copy, Database, KeyRound, RefreshCw, Server, ShieldCheck, Trash2, Workflow } from 'lucide-react'
import { call, type AuthUser } from './api'
import SelectField from './SelectField'

type Props = {
  user: AuthUser | null
  token: string
  connections: Record<string, unknown>
  onRefresh: () => Promise<void>
  onConfirm: (title: string, message: string, confirmLabel: string, action: () => void) => void
}

function state(value: unknown): 'ready' | 'missing' | 'offline' {
  return value === true ? 'ready' : value === false ? 'offline' : 'missing'
}

function ServiceCard({ icon: Icon, title, detail, status, footer }: { icon: typeof Activity; title: string; detail: string; status: 'ready' | 'missing' | 'offline'; footer: string }) {
  const label = status === 'ready' ? 'Connected' : status === 'offline' ? 'Offline' : 'Needs setup'
  return <article className={`service-card ${status}`}><div className="service-card-head"><span className="service-icon"><Icon size={19}/></span><span className={`service-state ${status}`}><i/>{label}</span></div><h3>{title}</h3><p>{detail}</p><small>{footer}</small></article>
}

export default function SettingsPage({ user, token, connections, onRefresh, onConfirm }: Props) {
  const hosted = import.meta.env.VITE_APP_ENV === 'production'
  const [busy, setBusy] = useState(false)
  const initialStore = connections.vector_store as Record<string, unknown> | undefined
  const [provider, setProvider] = useState(hosted ? 'pinecone' : String(initialStore?.provider || 'pinecone'))
  const [endpoint, setEndpoint] = useState(String(initialStore?.endpoint || ''))
  const [index, setIndex] = useState(String(initialStore?.index || ''))
  const [apiKey, setApiKey] = useState('')
  const [storeMessage, setStoreMessage] = useState('')
  const [apiTokens, setApiTokens] = useState<Array<{id:string;name:string;created_at:string;expires_at:string;revoked_at?:string;scopes:string[];status:string}>>([])
  const [tokenName, setTokenName] = useState('My application')
  const [tokenExpiry, setTokenExpiry] = useState('30')
  const [tokenScopes, setTokenScopes] = useState<string[]>(['workflows:run','agents:run','knowledge:search','memory:read'])
  const [issuedToken, setIssuedToken] = useState('')
  const [tokenMessage, setTokenMessage] = useState('')
  async function refresh() { setBusy(true); try { await onRefresh() } finally { setBusy(false) } }
  const tenant = String(connections.tenant_id || 'demo')
  const memoryKey = connections.memory_key_configured === true
  const vectorStore = connections.vector_store as Record<string, unknown> | undefined
  const canReindex = vectorStore?.connected === true && vectorStore.provider === provider && vectorStore.endpoint === endpoint && vectorStore.index === index && !apiKey

  async function refreshApiTokens() {
    try { setApiTokens(await call('/api/v1/developer/api-tokens', token)) }
    catch (error) { setTokenMessage(error instanceof Error ? error.message : 'Could not load API tokens.') }
  }
  useEffect(() => { if (token) void refreshApiTokens() }, [token])

  async function createApiToken() {
    setBusy(true); setTokenMessage(''); setIssuedToken('')
    try {
      const result = await call<{token:string;id:string;name:string;created_at:string;expires_at:string;scopes:string[];status:string}>('/api/v1/developer/api-tokens', token, { method:'POST', body:JSON.stringify({ name:tokenName.trim(), expires_in_days:Number(tokenExpiry), scopes:tokenScopes }) })
      setIssuedToken(result.token); setApiTokens(items => [result, ...items]); setTokenMessage('Copy this token now. Northstar will not show it again.')
    } catch (error) { setTokenMessage(error instanceof Error ? error.message : 'Could not create API token.') }
    finally { setBusy(false) }
  }

  async function revokeApiToken(item: {id:string;name:string}) {
    onConfirm(`Revoke “${item.name}”?`, 'Any application using this token will lose access immediately. This action cannot be undone.', 'Revoke token', () => { void finishTokenRevocation(item) })
  }

  async function finishTokenRevocation(item: {id:string;name:string}) {
    setBusy(true); setTokenMessage('')
    try { await call(`/api/v1/developer/api-tokens/${item.id}`, token, { method:'DELETE' }); setApiTokens(items => items.map(row => row.id === item.id ? {...row,status:'revoked',revoked_at:new Date().toISOString()} : row)); setTokenMessage(`“${item.name}” is revoked.`) }
    catch (error) { setTokenMessage(error instanceof Error ? error.message : 'Could not revoke API token.') }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (!vectorStore) return
    setProvider(hosted ? 'pinecone' : String(vectorStore.provider || 'pinecone'))
    setEndpoint(String(vectorStore.endpoint || ''))
    setIndex(String(vectorStore.index || ''))
  }, [vectorStore?.provider, vectorStore?.endpoint, vectorStore?.index])

  async function saveVectorStore() {
    setBusy(true); setStoreMessage('')
    try {
      await call('/api/v1/vector-store', token, { method: 'PUT', body: JSON.stringify({ provider, endpoint, index, ...(apiKey.trim() ? { api_key: apiKey.trim() } : {}) }) })
      setApiKey('')
      setStoreMessage('Connected. New Knowledge uploads and searches will use this database. Re-index saved documents if you changed providers.')
      await onRefresh()
    } catch (error) {
      setStoreMessage(error instanceof Error ? error.message : 'Could not connect this Knowledge database.')
    } finally { setBusy(false) }
  }

  async function reindexDocuments() {
    setBusy(true); setStoreMessage('')
    try {
      const result = await call<{ reindexed: number }>('/api/v1/knowledge/reindex', token, { method: 'POST' })
      setStoreMessage(`Re-indexed ${result.reindexed} ${result.reindexed === 1 ? 'document' : 'documents'} in the connected database.`)
    } catch (error) {
      setStoreMessage(error instanceof Error ? error.message : 'Could not re-index documents.')
    } finally { setBusy(false) }
  }

  return <div className="page-stack settings-page">
    <section className="page-intro-card"><div><span className="eyebrow">PLATFORM CONTROL</span><h2>Workspace settings</h2><p>See which services are connected and where their private configuration lives.</p></div><span className="intro-icon"><Server size={26}/></span></section>
    <section className="panel settings-auth"><div className="section-heading"><div><span className="eyebrow">SIGNED-IN ACCOUNT</span><h2>Development workspace</h2></div><span className="auth-mark"><KeyRound size={19}/></span></div><div className="auth-details"><div><small>Signed in as</small><strong>{user?.email}</strong><p>This account is for the local development workspace.</p></div><div><small>Current tenant</small><strong>{user?.tenant_id || tenant}</strong><p>Resources and workflow data are isolated by this tenant.</p></div></div><div className="auth-actions"><span className="token-kept"><Check size={15}/>Session token kept in browser memory</span></div></section>
    <section className="panel api-access-panel"><div className="section-heading"><div><span className="eyebrow">DEVELOPER ACCESS</span><h2>Workspace API tokens</h2><p>Create scoped credentials for applications that call Northstar. Tokens expire automatically and can be revoked here.</p></div><span className="auth-mark"><ShieldCheck size={19}/></span></div><div className="api-token-form"><label>Token name<input value={tokenName} maxLength={80} onChange={event => setTokenName(event.target.value)} /></label><label>Expires after<SelectField ariaLabel="API token expiry" value={tokenExpiry} onChange={setTokenExpiry} options={[{value:'30',label:'30 days'},{value:'60',label:'60 days'},{value:'90',label:'90 days'}]} /></label></div><fieldset className="api-scope-picker"><legend>Allow these actions</legend>{[['workflows:read','Read workflow definitions and run results'],['workflows:run','Start workflow executions'],['agents:read','Read agent profiles and runs'],['agents:run','Run an active agent'],['knowledge:search','Search the workspace knowledge base'],['memory:read','Search and inspect agent memory'],['memory:write','Capture episodes and create memories']].map(([scope,label]) => <label key={scope}><input type="checkbox" checked={tokenScopes.includes(scope)} onChange={event => setTokenScopes(items => event.target.checked ? [...items,scope] : items.filter(item => item !== scope))}/><span><strong>{label}</strong><code>{scope}</code></span></label>)}</fieldset><button className="primary" disabled={busy || !tokenName.trim() || !tokenScopes.length} onClick={() => void createApiToken()}><KeyRound size={16}/>{busy ? 'Creating…' : 'Create API token'}</button>{issuedToken && <div className="issued-token"><div><strong>Copy this token now</strong><small>It is only displayed once. Store it in your application’s secret manager.</small></div><code>{issuedToken}</code><button onClick={() => void navigator.clipboard.writeText(issuedToken).then(() => setTokenMessage('Token copied. Store it safely; it will not be shown again.')).catch(() => setTokenMessage('Clipboard access was unavailable. Select and copy the token above.'))}><Copy size={15}/>Copy token</button></div>}{tokenMessage && <p className="api-token-message" role="status">{tokenMessage}</p>}<div className="api-token-list"><h3>Issued tokens</h3>{apiTokens.length ? apiTokens.map(item => <article key={item.id}><div><strong>{item.name}</strong><span className={`badge ${item.status === 'active' ? 'active' : 'draft'}`}>{item.status}</span><small>Expires {new Date(item.expires_at).toLocaleDateString()} · {item.scopes.join(', ')}</small></div>{item.status === 'active' && <button className="danger-icon" disabled={busy} aria-label={`Revoke ${item.name}`} onClick={() => void revokeApiToken(item)}><Trash2 size={16}/>Revoke</button>}</article>) : <p>No API tokens created yet.</p>}</div><p className="api-security-note">Only a SHA-256 hash is stored. Every request checks token expiry, revocation, and the requested scope on the server.</p></section>
    <div className="settings-heading"><div><span className="eyebrow">SERVICE STATUS</span><h2>Your platform connections</h2></div><button disabled={busy} onClick={() => void refresh()}><RefreshCw size={15} className={busy ? 'spin' : ''}/>{busy ? 'Checking…' : 'Refresh status'}</button></div>
    <div className="service-grid">
      <ServiceCard icon={Workflow} title="Workflow management" status={state(connections.workflow_reachable)} detail="Stores workflow definitions, versions and run history." footer="Internal API · reached through the platform" />
      <ServiceCard icon={Database} title="Agentic Memory" status={connections.memory_reachable === true && memoryKey ? 'ready' : connections.memory_reachable === true ? 'missing' : 'offline'} detail="Stores episodes, extracted memories and retrieval results." footer={memoryKey ? 'Server-side tenant key configured' : 'Add MEMORY_API_KEY to the platform backend environment'} />
      <ServiceCard icon={Activity} title="Memory extraction worker" status={state(connections.memory_worker_reachable)} detail="Processes newly captured episodes in the background." footer="Worker metrics endpoint on port 8003" />
      <ServiceCard icon={Bot} title="Workflow chat planner" status={connections.planner_configured === true ? 'ready' : 'missing'} detail="Turns a written request into a workflow draft." footer={connections.planner_configured ? `Model · ${String(connections.planner_model)}` : 'Set STUDIO_LLM_API_KEY and STUDIO_LLM_MODEL on the server'} />
      <ServiceCard icon={Database} title="Knowledge embeddings" status={connections.embeddings_configured === true ? 'ready' : 'missing'} detail="Converts uploaded knowledge into vectors for search." footer={connections.embeddings_configured ? `Model · ${String(connections.embedding_model)}` : 'Connect Pinecone integrated embedding, or set EMBEDDING_API_KEY and EMBEDDING_MODEL on the server'} />
      <ServiceCard icon={Database} title="Knowledge database" status={vectorStore?.connected === true && (!hosted || vectorStore.provider === 'pinecone') ? 'ready' : vectorStore?.configured === true ? 'offline' : 'missing'} detail="Keeps searchable sections from your uploaded documents." footer={vectorStore?.configured ? `${String(vectorStore.provider)} · ${String(vectorStore.index)}` : hosted ? 'Configure a Pinecone index below' : 'Choose Pinecone or Qdrant below'} />
    </div>
    <section className="panel vector-store-setup">
      <div className="section-heading"><div><span className="eyebrow">KNOWLEDGE STORAGE</span><h2>Choose where Knowledge is stored</h2></div><span className="auth-mark"><Database size={19}/></span></div>
      <p>{hosted ? 'Hosted Northstar stores searchable document sections in Pinecone.' : 'Select Pinecone or Qdrant for local development.'} Your API key is encrypted on the platform server and never sent back to the browser.</p>
      <div className="vector-store-fields">
        {!hosted && <label>Database provider<SelectField ariaLabel="Knowledge database provider" value={provider} onChange={setProvider} options={[{ value: 'pinecone', label: 'Pinecone' }, { value: 'qdrant', label: 'Qdrant' }]} /></label>}
        <label>{provider === 'pinecone' ? 'Index host URL' : 'Qdrant URL'}<input type="url" value={endpoint} onChange={event => setEndpoint(event.target.value)} placeholder={provider === 'pinecone' ? 'https://your-index-….svc….pinecone.io' : 'https://your-cluster.example.com'} /></label>
        <label>{provider === 'pinecone' ? 'Index name' : 'Collection name'}<input value={index} onChange={event => setIndex(event.target.value)} placeholder={provider === 'pinecone' ? 'northstar-knowledge' : 'platform_knowledge'} /></label>
        <label>API key<input type="password" autoComplete="new-password" value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder={provider === 'pinecone' ? 'Paste Pinecone API key, or leave blank to use PINECONE_API_KEY' : 'Paste Qdrant API key (if required)'} /></label>
      </div>
      <div className="vector-store-actions"><small>{provider === 'pinecone' ? 'Create a dense vector index first. Its dimension must match your embedding model.' : 'For local development, http://127.0.0.1:6333 is allowed. HTTPS is required for remote stores.'}</small><div><button disabled={busy || !canReindex} onClick={() => void reindexDocuments()}>Re-index saved documents</button><button className="primary" disabled={busy || !endpoint.trim() || !index.trim()} onClick={() => void saveVectorStore()}>{busy ? 'Connecting…' : 'Test and save connection'}</button></div></div>
      {storeMessage && <div className={`notice ${storeMessage.startsWith('Connected') ? 'success' : ''}`}>{storeMessage}</div>}
    </section>
    <section className="panel config-guide"><span className="config-guide-icon"><CircleHelp size={19}/></span><div><span className="eyebrow">SERVER-OWNED SECRETS</span><h2>Where do other provider keys go?</h2><p>Knowledge database keys are saved in the form above and encrypted by the backend. Model, embedding, and memory service keys stay in <code>agent-platform/.env</code>, on the backend. The browser never receives saved keys.</p><div className="env-list"><code>STUDIO_LLM_API_KEY</code><code>EMBEDDING_API_KEY</code><code>MEMORY_API_KEY</code></div></div></section>
  </div>
}
