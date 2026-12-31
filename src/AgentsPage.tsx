import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Activity, Bot, ChevronDown, Pencil, Play, Plus, ShieldCheck, Trash2, X } from 'lucide-react'
import { call } from './api'
import SelectField from './SelectField'

export type AgentProfile = { id: string; name: string; config: Record<string, unknown> }
type GatewayTool = { id: string; name: string; description: string; available: boolean; requirement?: string; reason?: string | null }
type Skill = { id: string; name: string; config: { description?: string } }
type MemoryType = 'episodic' | 'semantic' | 'procedural'
const MEMORY_TYPES: MemoryType[] = ['episodic', 'semantic', 'procedural']
type AgentRun = { id: string; status: string; input: { message: string }; output: string; memory_capture?: { status: 'submitted' | 'disabled' | 'failed'; episode_id?: string | null }; trace: Array<{ agent_id: string; agent_name: string; input: string; output?: string; handoffs: Array<{ agent_id: string; agent_name: string; task: string; result: string }>; tool_calls?: Array<{ tool: string; input: unknown; output: unknown }> }>; created_at: string }

function inlineMarkdown(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    return part
  })
}

function AgentMarkdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n\s*\n/).filter(Boolean)
  return <div className="agent-markdown">{blocks.map((block, index) => {
    const lines = block.split('\n').filter(Boolean)
    if (lines.every(line => /^\s*[-*]\s+/.test(line))) return <ul key={index}>{lines.map((line, lineIndex) => <li key={lineIndex}>{inlineMarkdown(line.replace(/^\s*[-*]\s+/, ''))}</li>)}</ul>
    return <p key={index}>{lines.map((line, lineIndex) => <span key={lineIndex}>{lineIndex > 0 && <br/>}{inlineMarkdown(line)}</span>)}</p>
  })}</div>
}

type Props = { token: string; profiles: AgentProfile[]; onRefresh: () => Promise<void>; onNotice: (message: string) => void; onNavigate: (page: string) => void; onConfirm: (title: string, message: string, confirmLabel: string, action: () => void) => void }

/** Create agent profiles, run them, and inspect their tool and memory activity. */
export default function AgentsPage({ token, profiles, onRefresh, onNotice, onNavigate, onConfirm }: Props) {
  const [view, setView] = useState<'library' | 'editor' | 'runner'>('library')
  const [runnerProfileId, setRunnerProfileId] = useState('')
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
    setView('editor')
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
      await onRefresh(); reset(); setView('library'); onNotice(editing ? 'Agent profile updated.' : 'Agent profile created as a draft.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save this agent profile.') }
    finally { setBusy(false) }
  }

  async function remove(profile: AgentProfile) {
    onConfirm(`Delete ${profile.name}?`, 'This permanently deletes the draft agent profile.', 'Delete profile', () => { void (async () => {
      setBusy(true); setError('')
      try { await call<void>(`/api/v1/resources/agents/${profile.id}`, token, { method: 'DELETE' }); await onRefresh(); onNotice('Agent profile deleted.') }
      catch (e) { setError(e instanceof Error ? e.message : 'Could not delete this profile.') }
      finally { setBusy(false) }
    })() })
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

  const runnerProfile = profiles.find(profile => profile.id === runnerProfileId)
  return <div className="page-stack agents-page">
    <section className="page-intro-card"><div><span className="eyebrow">AGENT WORKSPACE</span><h2>Agent profiles</h2><p>Create specialists, give them approved tools, and run focused tasks in your workspace.</p></div><span className="intro-icon"><Bot size={27}/></span></section>
    {view === 'editor' ? <>
      <div className="agents-view-heading"><button onClick={() => { reset(); setView('library') }}>← Saved agents</button><div><span className="eyebrow">{editing ? 'EDIT PROFILE' : 'NEW PROFILE'}</span><h2>{editing ? 'Update agent' : 'Create an agent'}</h2></div></div>
      <section className="panel agent-editor">
        <p>Give it a clear role and boundaries. Keep secrets in server settings, never in the instructions.</p>
        <label>Agent name<input value={name} maxLength={200} onChange={e => setName(e.target.value)} placeholder="Support triage assistant" /></label>
        <label>What is this agent for?<input value={description} maxLength={500} onChange={e => setDescription(e.target.value)} placeholder="Sort incoming support requests and summarize them" /></label>
        <div className="agent-config-grid"><label>Model provider<SelectField ariaLabel="Model provider" value={modelProvider} onChange={setModelProvider} options={[{ value: 'workspace_default', label: 'Workspace default' }, { value: 'openrouter', label: 'OpenRouter' }, { value: 'google', label: 'Google Gemini' }]} /></label><label>Model name <small>optional</small><input value={model} maxLength={200} onChange={e => setModel(e.target.value)} placeholder="Use provider default" /></label></div>
        <section className="agent-tool-picker"><div className="tool-picker-head"><div><strong>Tools from Gateway</strong><small>Choose what this agent can use. Only checked tools are offered to its model.</small></div><button type="button" className="text-button" onClick={() => onNavigate('Gateway')}>Manage tools</button></div>{gatewayTools.length ? gatewayTools.map(tool => <label className={`tool-choice ${tool.available ? '' : 'unavailable'}`} key={tool.id}><input type="checkbox" disabled={!tool.available} checked={selectedTools.includes(tool.id)} onChange={() => { setSelectedTools(current => current.includes(tool.id) ? current.filter(id => id !== tool.id) : [...current, tool.id]); if (tool.id === 'search_memory') setMemoryEnabled(!selectedTools.includes(tool.id)) }}/><span><strong>{tool.name}</strong><small>{tool.available ? tool.description : (tool.requirement || tool.reason || tool.description)}</small></span><em>{tool.available ? 'Ready' : 'Needs setup'}</em></label>) : <p className="tool-loading">{token ? 'Gateway catalog is unavailable. Open Gateway to inspect setup.' : 'Sign in to load available tools.'}</p>}</section>
        <section className="agent-memory-settings"><label className="memory-toggle"><input type="checkbox" checked={memoryEnabled} disabled={!gatewayTools.some(tool => tool.id === 'search_memory' && tool.available)} onChange={e => { const enabled = e.target.checked; setMemoryEnabled(enabled); setSelectedTools(current => enabled ? [...new Set([...current, 'search_memory'])] : current.filter(id => id !== 'search_memory')) }}/><span><strong>Enable Agentic Memory</strong><small>When enabled, completed conversations are sent for extraction and the agent can search its saved memories.</small></span></label>{memoryEnabled && <fieldset className="memory-type-picker"><legend>Long-term memory to keep</legend><p>Choose which kinds of information this agent should retain.</p>{MEMORY_TYPES.map(type => <label key={type}><input type="checkbox" checked={memoryTypes.includes(type)} onChange={() => setMemoryTypes(current => current.includes(type) ? current.filter(item => item !== type) : [...current, type])}/><span><strong>{type === 'episodic' ? 'Events' : type === 'semantic' ? 'Facts and preferences' : 'Ways of working'}</strong><small>{type === 'episodic' ? 'Notable events and outcomes' : type === 'semantic' ? 'Stable facts, preferences, and context' : 'Reusable procedures and methods'}</small></span></label>)}</fieldset>}</section>
        <label>System instructions<textarea rows={10} value={instructions} maxLength={12000} onChange={e => setInstructions(e.target.value)} placeholder={'You are a helpful support assistant.\n\nExplain your role, the information to use, and the limits you must follow.'} /></label>
        <section className="agent-tool-picker"><div className="tool-picker-head"><div><strong>Skills</strong><small>Attach reusable task instructions. Skills do not add tools or run bundled scripts.</small></div><button type="button" className="text-button" onClick={() => onNavigate('Skills')}>Manage Skills</button></div>{skills.length ? skills.map(skill => <label className="tool-choice" key={skill.id}><input type="checkbox" checked={selectedSkillIds.includes(skill.id)} onChange={() => setSelectedSkillIds(current => current.includes(skill.id) ? current.filter(id => id !== skill.id) : [...current, skill.id])}/><span><strong>{skill.name}</strong><small>{skill.config.description || 'Imported Skill instructions'}</small></span><em>Instructions</em></label>) : <p className="tool-loading">No Skills yet. Import a SKILL.md from Skills.</p>}</section>
        {error && <div className="connection-error" role="alert">{error}</div>}
        <div className="agent-editor-actions"><button onClick={() => { reset(); setView('library') }}>Cancel</button><button className="primary" disabled={busy || !name.trim() || !instructions.trim() || (memoryEnabled && memoryTypes.length === 0)} onClick={() => void save()}><Plus size={16}/>{busy ? 'Saving…' : editing ? 'Save changes' : 'Save draft profile'}</button></div>
      </section>
    </> : view === 'runner' && runnerProfile ? <>
      <div className="agents-view-heading"><button onClick={() => setView('library')}>← Saved agents</button><div><span className="eyebrow">AGENT RUNNER</span><h2>{runnerProfile.name}</h2></div></div>
      <section className="panel agent-runner-panel"><p>{String(runnerProfile.config.description || 'Run this agent with a task and inspect its handoffs and tool activity.')}</p><div className="agent-run-box"><label htmlFor={`run-${runnerProfile.id}`}>Give this agent a task</label><textarea id={`run-${runnerProfile.id}`} rows={5} value={runInputs[runnerProfile.id] || ''} onChange={e => setRunInputs(previous => ({ ...previous, [runnerProfile.id]: e.target.value }))} placeholder="Describe the task you want the agent to complete…"/><div className="agent-run-scope"><label>User ID<input value={runUserIds[runnerProfile.id] ?? 'local-user'} onChange={e => setRunUserIds(previous => ({ ...previous, [runnerProfile.id]: e.target.value }))}/></label><label>Session ID <small>optional</small><input value={runSessionIds[runnerProfile.id] || ''} onChange={e => setRunSessionIds(previous => ({ ...previous, [runnerProfile.id]: e.target.value }))} placeholder="chat-456"/></label></div><button className="primary" disabled={runningId === runnerProfile.id || !runInputs[runnerProfile.id]?.trim() || !(runUserIds[runnerProfile.id] ?? 'local-user').trim()} onClick={() => void run(runnerProfile)}><Play size={16}/>{runningId === runnerProfile.id ? 'Running…' : 'Run agent'}</button></div>{error && <div className="connection-error" role="alert">{error}</div>}{(runs[runnerProfile.id] || []).map(result => <details className="agent-run-result" key={result.id}><summary><Activity size={15}/>Run · {new Date(result.created_at).toLocaleString()}<ChevronDown size={15}/></summary><p><strong>Result</strong></p><AgentMarkdown text={result.output || '(The agent returned no text.)'}/><p className="agent-memory-status">Memory capture · {result.memory_capture?.status || 'not reported'}</p>{result.trace.map((step, index) => <div className="agent-handoff" key={`${result.id}-${index}`}><span className="agent-avatar"><Bot size={14}/></span><div><strong>{step.agent_name}</strong><small>{step.input}</small>{step.tool_calls?.map((toolCall, callIndex) => <details className="tool-call-event" key={`${toolCall.tool}-${callIndex}`}><summary>{gatewayTools.find(tool => tool.id === toolCall.tool)?.name || toolCall.tool}</summary><div><small>Input</small><pre>{JSON.stringify(toolCall.input, null, 2)}</pre><small>Output</small><pre>{JSON.stringify(toolCall.output, null, 2)}</pre></div></details>)}{step.handoffs.map(handoff => <p key={handoff.agent_id}>Delegated to <b>{handoff.agent_name}</b>: {handoff.result}</p>)}</div></div>)}</details>)}</section>
    </> : <section className="panel agent-library"><div className="library-heading"><div><span className="eyebrow">YOUR WORKSPACE</span><h2>Saved agents <span className="count-pill">{profiles.length}</span></h2><p>Each agent keeps its own instructions, tools and memory settings.</p></div><button className="primary" onClick={() => { reset(); setView('editor') }}><Plus size={17}/>Create agent</button></div>{profiles.length === 0 ? <div className="page-empty"><div className="empty-icon"><Bot size={24}/></div><h3>No saved agents yet</h3><p>Create your first agent profile to set its purpose, instructions and tools.</p><button className="primary" onClick={() => { reset(); setView('editor') }}><Plus size={16}/>Create an agent</button></div> : <div className="agent-cards">{profiles.map(profile => {
      const active = profile.config.status === 'active'
      const toolCount = Array.isArray(profile.config.tools) ? profile.config.tools.length : 0
      const memory = profile.config.memory_enabled === true
      return <article className="agent-card" key={profile.id}><div className="agent-card-head"><span className="agent-avatar"><Bot size={22}/></span><span className={`badge ${active ? 'active' : profile.config.status === 'archived' ? 'archived' : 'draft'}`}>{active ? 'Active' : profile.config.status === 'archived' ? 'Archived' : 'Draft'}</span></div><h3>{profile.name}</h3><p>{String(profile.config.description || 'No purpose summary added.')}</p><div className="agent-meta-tags"><span>{String(profile.config.model_provider || 'Workspace default')}{profile.config.model ? ` · ${String(profile.config.model)}` : ''}</span><span>{toolCount} approved tool{toolCount === 1 ? '' : 's'}</span><span>{memory ? 'Agentic Memory on' : 'No memory'}</span></div><div className="agent-card-footer"><button onClick={() => edit(profile)}><Pencil size={15}/>Edit profile</button><div>{active && <button className="primary" onClick={() => { setRunnerProfileId(profile.id); setError(''); setView('runner') }}><Play size={15}/>Run agent</button>}<button className={active ? 'agent-deactivate' : 'agent-activate'} disabled={busy} title={active ? 'Archive agent' : 'Activate agent'} onClick={() => void setActive(profile, !active)}>{active ? <X size={15}/> : <ShieldCheck size={15}/>}<span>{active ? 'Archive' : 'Activate'}</span></button>{!active && <button className="danger-icon" aria-label={`Delete ${profile.name}`} title="Delete profile" disabled={busy} onClick={() => void remove(profile)}><Trash2 size={15}/></button>}</div></div></article>
    })}</div>}</section>}
  </div>
}
