import { useEffect, useState } from 'react'
import { Activity, ArrowLeft, ArrowRight, Brain, Clock3, Database, Eye, RefreshCw, Search, Trash2, Upload, X } from 'lucide-react'
import { call } from './api'
import SelectField from './SelectField'

type Scope = { user_id?: string; agent_id?: string; session_id?: string }
type MemoryType = 'episodic' | 'semantic' | 'procedural'
type MemoryItem = { id: string; content: string; memory_type: MemoryType; confidence: number | null; score: number; scope: Scope; created_at: string; metadata: Record<string, unknown> }
type Operation = { id: string; episode_id: string; status: string; created_at: string; finished_at?: string | null; error_summary?: string | null; attempt_count: number }
type Episode = { id: string; source: string; content: string; scope: Scope; occurred_at: string; created_at: string; expires_at: string | null; metadata: Record<string, unknown> }
type Props = { token: string; serviceReady: boolean; onNotice: (message: string) => void }

const statusName = (status: string) => status.charAt(0).toUpperCase() + status.slice(1)

/** A friendly console for the existing Agentic Memory API. */
export default function MemoryPage({ token, serviceReady, onNotice }: Props) {
  const [userId, setUserId] = useState('local-user')
  const [agentId, setAgentId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [eventText, setEventText] = useState('')
  const [source, setSource] = useState('conversation')
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<'hybrid' | 'semantic' | 'lexical'>('hybrid')
  const [types, setTypes] = useState<MemoryType[]>(['episodic', 'semantic', 'procedural'])
  const [memories, setMemories] = useState<MemoryItem[]>([])
  const [operations, setOperations] = useState<Operation[]>([])
  const [operationCursor, setOperationCursor] = useState<string | null>(null)
  const [operationNextCursor, setOperationNextCursor] = useState<string | null>(null)
  const [operationHistory, setOperationHistory] = useState<Array<string | null>>([])
  const [episode, setEpisode] = useState<Episode | null>(null)
  const [loadingEpisodeId, setLoadingEpisodeId] = useState('')
  const [capturing, setCapturing] = useState(false)
  const [searching, setSearching] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const scope = (): Scope => ({ user_id: userId.trim() || undefined, agent_id: agentId.trim() || undefined, session_id: sessionId.trim() || undefined })
  async function refreshOperations(cursor: string | null = null) {
    const query = new URLSearchParams({ limit: '12' })
    if (cursor) query.set('cursor', cursor)
    const response = await call<{ items: Operation[]; next_cursor: string | null }>(`/api/v1/memory/operations?${query.toString()}`, token)
    setOperations(response.items)
    setOperationCursor(cursor)
    setOperationNextCursor(response.next_cursor)
  }

  useEffect(() => { if (serviceReady) void refreshOperations().catch(e => setError(e instanceof Error ? e.message : 'Could not load memory activity.')) }, [serviceReady, token])

  async function capture() {
    setCapturing(true); setError('')
    try {
      const submitted = await call<{ episode_id: string; operation_id: string; status: string }>('/api/v1/memory/episodes', token, {
        method: 'POST', body: JSON.stringify({ scope: scope(), source, content: eventText.trim() }),
      })
      setEventText('')
      onNotice(`Event accepted. Memory extraction is ${submitted.status}.`)
      setOperationHistory([])
      await refreshOperations()
      for (let attempt = 0; attempt < 8; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 900))
        const operation = await call<Operation>(`/api/v1/memory/operations/${submitted.operation_id}`, token)
        await refreshOperations()
        if (['succeeded', 'failed', 'cancelled'].includes(operation.status)) {
          onNotice(operation.status === 'succeeded' ? 'Event processed. Search to see its extracted memories.' : `Memory processing ${operation.status}${operation.error_summary ? `: ${operation.error_summary}` : '.'}`)
          return
        }
      }
      onNotice('The event is still queued. You can follow its progress in Recent processing.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not send this event to memory.') }
    finally { setCapturing(false) }
  }

  async function searchMemories() {
    setSearching(true); setError('')
    try {
      const result = await call<{ results: MemoryItem[] }>('/api/v1/memory/search', token, {
        method: 'POST', body: JSON.stringify({ query: query.trim(), scope: scope(), mode, memory_types: types.length === 3 ? null : types, limit: 20 }),
      })
      setMemories(result.results)
    } catch (e) { setError(e instanceof Error ? e.message : 'Memory search failed.') }
    finally { setSearching(false) }
  }

  async function remove(memory: MemoryItem) {
    if (!window.confirm('Delete this saved memory? This removes it from future searches.')) return
    setBusy(true); setError('')
    try {
      const params = new URLSearchParams(Object.entries(memory.scope).filter((entry): entry is [string, string] => !!entry[1]))
      await call<void>(`/api/v1/memory/memories/${memory.id}?${params.toString()}`, token, { method: 'DELETE' })
      setMemories(items => items.filter(item => item.id !== memory.id)); onNotice('Memory deleted.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete this memory.') }
    finally { setBusy(false) }
  }

  function toggleType(type: MemoryType) { setTypes(current => current.includes(type) ? current.filter(item => item !== type) : [...current, type]) }

  async function inspectEpisode(episodeId: string) {
    setLoadingEpisodeId(episodeId); setError('')
    try { setEpisode(await call<Episode>(`/api/v1/memory/episodes/${episodeId}`, token)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load the source event.') }
    finally { setLoadingEpisodeId('') }
  }

  return <div className="page-stack memory-page">
    <section className="page-intro-card"><div><span className="eyebrow">LONG-TERM CONTEXT</span><h2>Agentic memory</h2><p>Send an interaction as an episode, let the worker extract useful memories, then search by meaning or exact words.</p></div><div className={`service-pill ${serviceReady ? 'ready' : 'offline'}`}><span/>{serviceReady ? 'Memory service ready' : 'Memory service offline'}</div></section>
    {!serviceReady && <div className="setup-callout"><strong>Memory service connection needed</strong><p>Start the Agentic Memory API and worker, and configure its tenant key in the platform backend. Check Settings for the connection status.</p></div>}
    {error && <div className="connection-error" role="alert">{error}</div>}
    <section className="memory-scope panel"><div className="section-heading"><div><span className="eyebrow">WHOSE MEMORY?</span><h2>Choose a scope</h2></div><span className="scope-lock"><Database size={18}/>Tenant safe</span></div><p>Memory is isolated by tenant, then optionally narrowed to a user, agent or conversation.</p><div className="scope-fields"><label>User ID<input value={userId} onChange={e => setUserId(e.target.value)} placeholder="user-123" /></label><label>Agent ID <small>optional</small><input value={agentId} onChange={e => setAgentId(e.target.value)} placeholder="support-agent" /></label><label>Session ID <small>optional</small><input value={sessionId} onChange={e => setSessionId(e.target.value)} placeholder="chat-456" /></label></div></section>
    <div className="memory-columns">
      <section className="panel memory-capture"><div className="section-heading"><div><span className="eyebrow">EPISODE INTAKE</span><h2>Remember an interaction</h2></div><span className="memory-icon"><Upload size={20}/></span></div><p>Episodes are the raw events. A background worker turns useful details into searchable long-term memories.</p><label>Event source<SelectField ariaLabel="Event source" value={source} onChange={setSource} options={[{ value: 'conversation', label: 'Conversation' }, { value: 'workflow', label: 'Workflow' }, { value: 'tool', label: 'Tool result' }, { value: 'user_note', label: 'User note' }]} /></label><label>What happened?<textarea rows={7} value={eventText} onChange={e => setEventText(e.target.value)} placeholder="Paste a conversation or summarize what the agent and user discussed." /></label><button className="primary" disabled={!serviceReady || busy || capturing || searching || !eventText.trim() || !userId.trim()} onClick={() => void capture()}><Upload size={16}/>{capturing ? 'Sending / processing…' : 'Send for memory extraction'}</button><div className="memory-hint"><Brain size={16}/><span>When Agentic Memory is enabled on an agent, each completed conversation is sent here for extraction automatically. You can still save an interaction manually.</span></div></section>
      <section className="panel memory-search"><div className="section-heading"><div><span className="eyebrow">RETRIEVAL</span><h2>Search memories</h2></div><span className="memory-icon"><Search size={20}/></span></div><p>Hybrid search combines meaning-based vector matches with keyword matches.</p><label>Question or phrase<input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !capturing && !searching) void searchMemories() }} placeholder="What communication style does this user prefer?" /></label><div className="search-options"><label>Search method<SelectField ariaLabel="Search method" value={mode} onChange={value => setMode(value as typeof mode)} options={[{ value: 'hybrid', label: 'Hybrid · meaning + words' }, { value: 'semantic', label: 'Semantic · meaning' }, { value: 'lexical', label: 'Lexical · exact terms' }]} /></label><div className="type-filters"><span>Memory kinds</span>{(['episodic', 'semantic', 'procedural'] as MemoryType[]).map(type => <label key={type}><input type="checkbox" checked={types.includes(type)} onChange={() => toggleType(type)}/>{type}</label>)}</div></div><button disabled={!serviceReady || busy || capturing || searching || !query.trim() || types.length === 0} onClick={() => void searchMemories()}><Search size={16}/>{searching ? 'Searching…' : 'Search memories'}</button><div className="memory-results">{memories.length === 0 ? <div className="search-empty"><Brain size={20}/><span>Search results will appear here.</span></div> : memories.map(memory => <article className="memory-result" key={memory.id}><div className="memory-result-head"><span className={`memory-type ${memory.memory_type}`}>{memory.memory_type}</span><span className="result-score">score {Number(memory.score).toFixed(3)}</span><button title="Delete memory" aria-label="Delete memory" disabled={busy} onClick={() => void remove(memory)}><Trash2 size={14}/></button></div><p>{memory.content}</p><small>{memory.scope.agent_id ? `Agent ${memory.scope.agent_id} · ` : ''}{new Date(memory.created_at).toLocaleString()}</small></article>)}</div></section>
    </div>
    <section className="panel operation-panel"><div className="section-heading"><div><span className="eyebrow">BACKGROUND WORKER</span><h2>Recent processing</h2></div><button onClick={() => void refreshOperations(operationCursor).catch(e => setError(e instanceof Error ? e.message : 'Could not refresh activity.'))}><RefreshCw size={15}/>Refresh</button></div><p>Each accepted episode becomes a durable job. The worker retries temporary model or embedding errors.</p>{operations.length === 0 ? <div className="page-empty compact"><Clock3 size={22}/><span>No episode processing recorded yet.</span></div> : <><div className="operation-list">{operations.map(operation => <article key={operation.id}><span className={`operation-mark ${operation.status}`}><Activity size={15}/></span><div className="operation-copy"><strong>Episode {operation.episode_id.slice(0, 8)}</strong><small>{new Date(operation.created_at).toLocaleString()}{operation.attempt_count ? ` · ${operation.attempt_count} attempts` : ''}</small>{operation.error_summary && <p>{operation.error_summary}</p>}</div><span className={`badge ${operation.status}`}>{statusName(operation.status)}</span><button className="inspect-episode" disabled={loadingEpisodeId === operation.episode_id} onClick={() => void inspectEpisode(operation.episode_id)}><Eye size={14}/>{loadingEpisodeId === operation.episode_id ? 'Loading…' : 'View event'}</button></article>)}</div><div className="operation-pagination"><span>Page {operationHistory.length + 1}</span><div><button disabled={!operationHistory.length} onClick={() => { const previous = operationHistory.at(-1) ?? null; setOperationHistory(items => items.slice(0, -1)); void refreshOperations(previous).catch(e => setError(e instanceof Error ? e.message : 'Could not load earlier activity.')) }}><ArrowLeft size={15}/>Previous</button><button disabled={!operationNextCursor} onClick={() => { if (!operationNextCursor) return; setOperationHistory(items => [...items, operationCursor]); void refreshOperations(operationNextCursor).catch(e => setError(e instanceof Error ? e.message : 'Could not load more activity.')) }}>Next<ArrowRight size={15}/></button></div></div></>}{episode && <div className="episode-detail"><div className="episode-detail-head"><div><span className="eyebrow">SOURCE EVENT</span><h3>{episode.source.replaceAll('_', ' ')}</h3></div><button aria-label="Close event" onClick={() => setEpisode(null)}><X size={16}/></button></div><p>{episode.content}</p><div><span>Episode {episode.id}</span><span>{new Date(episode.occurred_at).toLocaleString()}</span>{episode.scope.agent_id && <span>Agent · {episode.scope.agent_id}</span>}</div></div>}</section>
  </div>
}
