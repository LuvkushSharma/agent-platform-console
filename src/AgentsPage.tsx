import { useEffect, useState } from 'react'
import { Activity, Bot, ChevronDown, Pencil, Play, Plus, ShieldCheck, Trash2, X } from 'lucide-react'
import { call } from './api'
import SelectField from './SelectField'

export type AgentProfile = { id: string; name: string; config: Record<string, unknown> }
type GatewayTool = { id: string; name: string; description: string; available: boolean; requirement?: string; reason?: string | null }
type Skill = { id: string; name: string; config: { description?: string } }
type MemoryType = 'episodic' | 'semantic' | 'procedural'
const MEMORY_TYPES: MemoryType[] = ['episodic', 'semantic', 'procedural']
type AgentRun = { id: string; status: string; input: { message: string }; output: string; memory_capture?: { status: 'submitted' | 'disabled' | 'failed'; episode_id?: string | null }; trace: Array<{ agent_id: string; agent_name: string; input: string; output?: string; handoffs: Array<{ agent_id: string; agent_name: string; task: string; result: string }>; tool_calls?: Array<{ tool: string; input: unknown; output: unknown }> }>; created_at: string }

type Props = { token: string; profiles: AgentProfile[]; onRefresh: () => Promise<void>; onNotice: (message: string) => void; onNavigate: (page: string) => void }

/** Create agent profiles, run them, and inspect their tool and memory activity. */
export default function AgentsPage({ token, profiles, onRefresh, onNotice, onNavigate }: Props) {
  const [editing, setEditing] = useState<AgentProfile | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [instructions, setInstructions] = useState('')
  const [modelProvider, setModelProvider] = useState('workspace_default')
  const [model, setModel] = useState('')
  const [memoryEnabled, setMemoryEnabled] = useState(false)
  const [memoryTypes, setMemoryTypes] = useState<MemoryType[]>([])
  const [selectedTools, setSelectedTools] = useState<string[]>(['delegate_to_agent'])
  const [skills, setSkills] = useState<Skill[]>([])
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([])
  const [gatewayTools, setGatewayTools] = useState<GatewayTool[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [runInputs, setRunInputs] = useState<Record<string, string>>({})
  const [runUserIds, setRunUserIds] = useState<Record<string, string>>({})
  const [runSessionIds, setRunSessionIds] = useState<Record<string, string>>({})
  const [runs, setRuns] = useState<Record<string, AgentRun[]>>({})
  const [runningId, setRunningId] = useState('')

  useEffect(() => {
    if (!token) { setGatewayTools([]); return }
    void call<GatewayTool[]>('/api/v1/gateway/tools', token).then(setGatewayTools).catch(() => setGatewayTools([]))
    void call<Skill[]>('/api/v1/skills', token).then(setSkills).catch(() => setSkills([]))
  }, [token])

  function reset() {
    setEditing(null); setName(''); setDescription(''); setInstructions(''); setModelProvider('workspace_default'); setModel(''); setMemoryEnabled(false); setMemoryTypes([]); setSelectedTools(['delegate_to_agent']); setSelectedSkillIds([]); setError('')
  }

  function edit(profile: AgentProfile) {
    setEditing(profile)
    setName(profile.name)
    setDescription(String(profile.config.description || ''))
    setInstructions(String(profile.config.system_prompt || ''))
    setModelProvider(String(profile.config.model_provider || 'workspace_default'))
    setModel(String(profile.config.model || ''))
    const memoryIsEnabled = profile.config.memory_enabled === true
    setMemoryEnabled(memoryIsEnabled)
    setMemoryTypes(Array.isArray(profile.config.memory_types) ? profile.config.memory_types.filter((type): type is MemoryType => MEMORY_TYPES.includes(type as MemoryType)) : [])
    setSelectedTools(Array.isArray(profile.config.tools) ? profile.config.tools.filter((tool): tool is string => typeof tool === 'string' && (tool !== 'search_memory' || memoryIsEnabled)) : ['delegate_to_agent'])
    setSelectedSkillIds(Array.isArray(profile.config.skill_ids) ? profile.config.skill_ids.filter((id): id is string => typeof id === 'string') : [])
    setError('')
  }

  async function save() {
    setBusy(true); setError('')
    try {
      const payload = { name: name.trim(), config: { description: description.trim(), system_prompt: instructions.trim(), status: 'draft', model_provider: modelProvider, model: model.trim(), memory_enabled: memoryEnabled, memory_types: memoryTypes, tools: selectedTools, skill_ids: selectedSkillIds } }
      await call(editing ? `/api/v1/resources/agents/${editing.id}` : '/api/v1/resources/agents', token, {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload),
      })
      await onRefresh(); reset(); onNotice(editing ? 'Agent profile updated.' : 'Agent profile created as a draft.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save this agent profile.') }
    finally { setBusy(false) }
  }

  async function remove(profile: AgentProfile) {
    if (!window.confirm(`Delete the draft profile “${profile.name}”?`)) return
    setBusy(true); setError('')
    try {
      await call<void>(`/api/v1/resources/agents/${profile.id}`, token, { method: 'DELETE' })
      await onRefresh(); if (editing?.id === profile.id) reset(); onNotice('Agent profile deleted.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete this profile.') }
    finally { setBusy(false) }
  }

  async function setActive(profile: AgentProfile, active: boolean) {
    setBusy(true); setError('')
    try {
      await call(`/api/v1/agents/${profile.id}/${active ? 'activate' : 'archive'}`, token, { method: 'POST' })
      await onRefresh()
      onNotice(active ? `${profile.name} is active and can be called by other active agents.` : `${profile.name} is archived.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not change this agent status.') }
    finally { setBusy(false) }
  }

  async function run(profile: AgentProfile) {
    const message = (runInputs[profile.id] || '').trim()
    if (!message) return
    setRunningId(profile.id); setError('')
    try {
      const userId = (runUserIds[profile.id] || 'local-user').trim()
      const sessionId = (runSessionIds[profile.id] || '').trim()
      const result = await call<AgentRun>(`/api/v1/agents/${profile.id}/runs`, token, { method: 'POST', body: JSON.stringify({ message, user_id: userId, ...(sessionId ? { session_id: sessionId } : {}) }) })
      setRuns(previous => ({ ...previous, [profile.id]: [result, ...(previous[profile.id] || [])] }))
      const captureNotice = result.memory_capture?.status === 'submitted' ? ' Conversation sent for memory extraction.' : result.memory_capture?.status === 'failed' ? ' The run succeeded, but memory capture could not be submitted.' : ''
      onNotice(`${profile.name} completed a run${result.trace.length > 1 ? ` with ${result.trace.length - 1} delegated agent${result.trace.length > 2 ? 's' : ''}` : ''}.${captureNotice}`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Agent run failed.') }
    finally { setRunningId('') }
  }

  return <div className="page-stack agents-page">
    <section className="page-intro-card"><div><span className="eyebrow">AGENT WORKSPACE</span><h2>Agent profiles</h2><p>Create agents, run conversations, and choose whether they use Agentic Memory.</p></div><span className="intro-icon"><Bot size={27}/></span></section>
    <div className="agents-layout">
      <section className="panel agent-editor">
        <div className="section-heading"><div><span className="eyebrow">{editing ? 'EDIT PROFILE' : 'NEW PROFILE'}</span><h2>{editing ? 'Update agent' : 'Create an agent'}</h2></div>{editing && <button aria-label="Stop editing" onClick={reset}><X size={17}/></button>}</div>
        <p>Give it a clear role and boundaries. Keep secrets in server settings, never in the instructions.</p>
        <label>Agent name<input value={name} maxLength={200} onChange={e => setName(e.target.value)} placeholder="Support triage assistant" /></label>
        <label>What is this agent for?<input value={description} maxLength={500} onChange={e => setDescription(e.target.value)} placeholder="Sort incoming support requests and summarize them" /></label>
        <div className="agent-config-grid"><label>Model provider<SelectField ariaLabel="Model provider" value={modelProvider} onChange={setModelProvider} options={[{ value: 'workspace_default', label: 'Workspace default' }, { value: 'openrouter', label: 'OpenRouter' }, { value: 'google', label: 'Google Gemini' }]} /></label><label>Model name <small>optional</small><input value={model} maxLength={200} onChange={e => setModel(e.target.value)} placeholder="Use provider default" /></label></div>
        <section className="agent-tool-picker"><div className="tool-picker-head"><div><strong>Tools from Gateway</strong><small>Choose what this agent can use. Only checked tools are offered to its model.</small></div><button type="button" className="text-button" onClick={() => onNavigate('Gateway')}>Manage tools</button></div>{gatewayTools.length ? gatewayTools.map(tool => <label className={`tool-choice ${tool.available ? '' : 'unavailable'}`} key={tool.id}><input type="checkbox" disabled={!tool.available} checked={selectedTools.includes(tool.id)} onChange={() => { setSelectedTools(current => current.includes(tool.id) ? current.filter(id => id !== tool.id) : [...current, tool.id]); if (tool.id === 'search_memory') setMemoryEnabled(!selectedTools.includes(tool.id)) }}/><span><strong>{tool.name}</strong><small>{tool.available ? tool.description : (tool.requirement || tool.reason || tool.description)}</small></span><em>{tool.available ? 'Ready' : 'Needs setup'}</em></label>) : <p className="tool-loading">{token ? 'Gateway catalog is unavailable. Open Gateway to inspect setup.' : 'Sign in to load available tools.'}</p>}</section>
        <section className="agent-memory-settings"><label className="memory-toggle"><input type="checkbox" checked={memoryEnabled} disabled={!gatewayTools.some(tool => tool.id === 'search_memory' && tool.available)} onChange={e => { const enabled = e.target.checked; setMemoryEnabled(enabled); setSelectedTools(current => enabled ? [...new Set([...current, 'search_memory'])] : current.filter(id => id !== 'search_memory')) }}/><span><strong>Enable Agentic Memory</strong><small>When enabled, completed conversations are sent for extraction and the agent can search its saved memories.</small></span></label>{memoryEnabled && <fieldset className="memory-type-picker"><legend>Long-term memory to keep</legend><p>Choose which kinds of information this agent should retain.</p>{MEMORY_TYPES.map(type => <label key={type}><input type="checkbox" checked={memoryTypes.includes(type)} onChange={() => setMemoryTypes(current => current.includes(type) ? current.filter(item => item !== type) : [...current, type])}/><span><strong>{type === 'episodic' ? 'Events' : type === 'semantic' ? 'Facts and preferences' : 'Ways of working'}</strong><small>{type === 'episodic' ? 'Notable events and outcomes' : type === 'semantic' ? 'Stable facts, preferences, and context' : 'Reusable procedures and methods'}</small></span></label>)}</fieldset>}</section>
        <label>System instructions<textarea rows={10} value={instructions} maxLength={12000} onChange={e => setInstructions(e.target.value)} placeholder={'You are a helpful support assistant.\n\nExplain your role, the information to use, and the limits you must follow.'} /></label>
        <section className="agent-tool-picker"><div className="tool-picker-head"><div><strong>Skills</strong><small>Attach reusable task instructions. Skills do not add tools or run bundled scripts.</small></div><button type="button" className="text-button" onClick={() => onNavigate('Skills')}>Manage Skills</button></div>{skills.length ? skills.map(skill => <label className="tool-choice" key={skill.id}><input type="checkbox" checked={selectedSkillIds.includes(skill.id)} onChange={() => setSelectedSkillIds(current => current.includes(skill.id) ? current.filter(id => id !== skill.id) : [...current, skill.id])}/><span><strong>{skill.name}</strong><small>{skill.config.description || 'Imported Skill instructions'}</small></span><em>Instructions</em></label>) : <p className="tool-loading">No Skills yet. Import a SKILL.md from Skills.</p>}</section>
        {error && <div className="connection-error" role="alert">{error}</div>}
        <button className="primary" disabled={busy || !name.trim() || !instructions.trim() || (memoryEnabled && memoryTypes.length === 0)} onClick={() => void save()}><Plus size={16}/>{busy ? 'Saving…' : editing ? 'Save changes' : 'Save draft profile'}</button>
      </section>
      <section className="panel agent-list-panel">
        <div className="section-heading"><div><span className="eyebrow">YOUR WORKSPACE</span><h2>Saved profiles <span className="count-pill">{profiles.length}</span></h2></div></div>
        <div className="runtime-note"><span className="runtime-dot"/><div><strong>Run an agent or let it delegate</strong><p>Active agents can call other active agents in this workspace. Handoffs are bounded and visible in the run trace.</p></div></div>
        {error && <div className="connection-error" role="alert">{error}</div>}
        {profiles.length === 0 ? <div className="page-empty"><div className="empty-icon"><Bot size={24}/></div><h3>No agent profiles yet</h3><p>Create a profile to store an agent’s name, purpose and system instructions.</p></div> : <div className="agent-cards">{profiles.map(profile => {
          const active = profile.config.status === 'active'
          const profileRuns = runs[profile.id] || []
          return <article className="agent-card" key={profile.id}><span className="agent-avatar"><Bot size={19}/></span><div className="agent-card-main"><div className="agent-card-title"><h3>{profile.name}</h3><span className={`badge ${active ? 'active' : profile.config.status === 'archived' ? 'archived' : 'draft'}`}>{active ? 'Active' : profile.config.status === 'archived' ? 'Archived' : 'Draft'}</span></div><p>{String(profile.config.description || 'No purpose summary added.')}</p><div className="agent-meta-tags"><span>Agent ID · {profile.id}</span><span>{String(profile.config.model_provider || 'workspace_default')}{profile.config.model ? ` · ${String(profile.config.model)}` : ''}</span>{Array.isArray(profile.config.tools) && profile.config.tools.map(tool => <span key={String(tool)}>{gatewayTools.find(item => item.id === tool)?.name || String(tool)}</span>)}</div><details><summary>View system instructions</summary><pre>{String(profile.config.system_prompt || '')}</pre></details>{active && <div className="agent-run-box"><label htmlFor={`run-${profile.id}`}>Try this agent</label><textarea id={`run-${profile.id}`} rows={2} value={runInputs[profile.id] || ''} onChange={e => setRunInputs(previous => ({ ...previous, [profile.id]: e.target.value }))} placeholder="Give it a task to complete…" /><div className="agent-run-scope"><label>User ID<input value={runUserIds[profile.id] ?? 'local-user'} onChange={e => setRunUserIds(previous => ({ ...previous, [profile.id]: e.target.value }))}/></label><label>Session ID <small>optional</small><input value={runSessionIds[profile.id] || ''} onChange={e => setRunSessionIds(previous => ({ ...previous, [profile.id]: e.target.value }))} placeholder="chat-456"/></label></div><button className="primary" disabled={runningId === profile.id || !runInputs[profile.id]?.trim() || !(runUserIds[profile.id] ?? 'local-user').trim()} onClick={() => void run(profile)}><Play size={14}/>{runningId === profile.id ? 'Running…' : 'Run agent'}</button></div>}{profileRuns.map(result => <details className="agent-run-result" key={result.id}><summary><Activity size={14}/>Run · {new Date(result.created_at).toLocaleString()}<ChevronDown size={14}/></summary><p><strong>Result</strong></p><pre>{result.output || '(The agent returned no text.)'}</pre><p className="agent-memory-status">Memory capture · {result.memory_capture?.status || 'not reported'}</p>{result.trace.map((step, index) => <div className="agent-handoff" key={`${result.id}-${index}`}><span className="agent-avatar"><Bot size={14}/></span><div><strong>{step.agent_name}</strong><small>{step.input}</small>{step.tool_calls?.map((call, callIndex) => <details className="tool-call-event" key={`${call.tool}-${callIndex}`}><summary>{gatewayTools.find(tool => tool.id === call.tool)?.name || call.tool}</summary><div><small>Input</small><pre>{JSON.stringify(call.input, null, 2)}</pre><small>Output</small><pre>{JSON.stringify(call.output, null, 2)}</pre></div></details>)}{step.handoffs.map(handoff => <p key={handoff.agent_id}>Delegated to <b>{handoff.agent_name}</b>: {handoff.result}</p>)}</div></div>)}</details>)}</div><div className="agent-card-actions"><button className={active ? 'agent-deactivate' : 'agent-activate'} disabled={busy || runningId === profile.id} title={active ? 'Archive agent' : 'Activate agent'} onClick={() => void setActive(profile, !active)}>{active ? <X size={15}/> : <ShieldCheck size={15}/>}</button><button aria-label={`Edit ${profile.name}`} title="Edit profile" onClick={() => edit(profile)}><Pencil size={15}/></button>{!active && <button className="danger-icon" aria-label={`Delete ${profile.name}`} title="Delete profile" disabled={busy} onClick={() => void remove(profile)}><Trash2 size={15}/></button>}</div></article>
        })}</div>}
      </section>
    </div>
  </div>
}
