import { useEffect, useRef, useState } from 'react'
import { BookOpen, CircleAlert, FileUp, Trash2 } from 'lucide-react'
import { api, call, type GraphNode, type GraphEdge } from './api'

type Skill = { id: string; name: string; config: { description?: string; instructions?: string } }

export default function SkillsPage({ token, onNotice }: { token: string; onNotice: (message: string) => void }) {
  const [skills, setSkills] = useState<Skill[]>([])
  const [markdown, setMarkdown] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  async function refresh() {
    if (!token) return
    try { setSkills(await call<Skill[]>('/api/v1/skills', token)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load Skills.') }
  }
  useEffect(() => { void refresh() }, [token])

  async function readFile(file?: File) {
    if (!file) return
    setError('')
    if (file.size > 100_000) { setError('SKILL.md must be no larger than 100 KB.'); return }
    try { setMarkdown(await file.text()) }
    catch { setError('Could not read that file as text.') }
  }

  async function addSkill() {
    setBusy(true); setError('')
    try {
      const created = await call<Skill>('/api/v1/skills', token, { method: 'POST', body: JSON.stringify({ markdown }) })
      setMarkdown(''); if (fileInput.current) fileInput.current.value = ''
      await refresh(); onNotice(`Added Skill “${created.name}”. Attach it to an agent profile to use it.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not import this Skill.') }
    finally { setBusy(false) }
  }

  async function removeSkill(skill: Skill) {
    if (!window.confirm(`Delete Skill “${skill.name}”? Agent profiles that reference it will no longer load its instructions.`)) return
    try { await call<void>(`/api/v1/skills/${skill.id}`, token, { method: 'DELETE' }); await refresh(); onNotice(`Removed Skill “${skill.name}”.`) }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not delete this Skill.') }
  }

  async function createAgentDraft(skill: Skill) {
    setBusy(true); setError('')
    try {
      const instructions = `Use the attached “${skill.name}” Skill when it applies. Follow its task guidance while respecting this agent’s selected tools and platform policies.`
      const agent = await call<{ name: string }>('/api/v1/resources/agents', token, { method: 'POST', body: JSON.stringify({ name: skill.name.replaceAll('-', ' ').replace(/\b\w/g, letter => letter.toUpperCase()), config: { description: skill.config.description || '', system_prompt: instructions, status: 'draft', model_provider: 'workspace_default', tools: [], skill_ids: [skill.id] } }) })
      onNotice(`Created draft agent “${agent.name}” from Skill “${skill.name}”. Review it in Agents before activation.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create an agent draft from this Skill.') }
    finally { setBusy(false) }
  }

  async function createWorkflowDraft(skill: Skill) {
    setBusy(true); setError('')
    try {
      const planned = await call<{ workflow: { name: string; definition: { nodes: GraphNode[]; edges: GraphEdge[] } }; questions: string[] }>('/api/v1/planner', token, { method: 'POST', body: JSON.stringify({ prompt: `Create a workflow draft based on this Skill. Treat the Skill as procedural guidance, use only the available workflow actions, and keep the workflow safe for review. Skill name: ${skill.name}\nDescription: ${skill.config.description || ''}\nInstructions:\n${skill.config.instructions || ''}` }) })
      await api.create(token, planned.workflow.name, planned.workflow.definition.nodes, planned.workflow.definition.edges, {})
      onNotice(`Created workflow draft “${planned.workflow.name}” from Skill “${skill.name}”. Open Workflows to review it before activation.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create a workflow draft. Check that the workflow planner is configured.') }
    finally { setBusy(false) }
  }

  return <div className="page-stack skills-page">
    <section className="page-intro-card"><div><span className="eyebrow">REUSABLE AGENT INSTRUCTIONS</span><h2>Skills</h2><p>Import a Skill from a SKILL.md file, then attach it to any agent profile. Northstar stores and loads its instructions; bundled scripts are not run.</p></div><span className="intro-icon"><BookOpen size={27}/></span></section>
    {error && <div className="connection-error" role="alert"><CircleAlert size={17}/>{error}</div>}
    <section className="panel skill-import">
      <div className="section-heading"><div><span className="eyebrow">ADD A SKILL</span><h2>Import SKILL.md</h2><p>Northstar reads the Skill name, description, and instructions from the Markdown file.</p></div></div>
      <input ref={fileInput} className="upload-input" type="file" accept=".md,text/markdown,text/plain" onChange={e => void readFile(e.target.files?.[0])}/>
      <button className="upload-dropzone" type="button" onClick={() => fileInput.current?.click()}><span className="upload-drop-icon"><FileUp size={19}/></span><span><strong>{fileInput.current?.files?.[0]?.name || 'Choose a SKILL.md file'}</strong><small>Markdown file · up to 100 KB</small></span><span className="upload-browse">Browse files</span></button>
      <label>Or paste the file contents<textarea rows={12} spellCheck={false} value={markdown} onChange={e => setMarkdown(e.target.value)} placeholder={'---\nname: support-triage\ndescription: Classify incoming support requests and prepare a concise summary.\n---\n\n# Instructions\n\nExplain the steps this Skill should follow.'}/></label>
      <div className="custom-tool-actions"><span>Skill instructions are treated as reference guidance. No bundled code is executed.</span><button className="primary" disabled={busy || !markdown.trim()} onClick={() => void addSkill()}>{busy ? 'Importing…' : 'Import Skill'}</button></div>
    </section>
    <section className="panel skill-library"><div className="section-heading"><div><span className="eyebrow">YOUR LIBRARY</span><h2>Imported Skills</h2><p>Choose Skills from an agent profile to include their instructions in agent runs.</p></div><span className="document-count">{skills.length} {skills.length === 1 ? 'Skill' : 'Skills'}</span></div>
      {skills.length ? <div className="gateway-tool-grid">{skills.map(skill => <article className="gateway-tool-card" key={skill.id}><div className="gateway-tool-top"><span className="catalog-icon ready"><BookOpen size={18}/></span><span className="badge active">Instructions</span></div><h3>{skill.name}</h3><p>{skill.config.description}</p><details><summary>Preview instructions</summary><pre>{skill.config.instructions}</pre></details><div className="custom-tool-actions"><button className="primary" disabled={busy} onClick={() => void createAgentDraft(skill)}>Create agent draft</button><button disabled={busy} onClick={() => void createWorkflowDraft(skill)}>Create workflow draft</button><button className="danger-icon" aria-label={`Delete ${skill.name}`} title="Delete Skill" onClick={() => void removeSkill(skill)}><Trash2 size={15}/></button></div></article>)}</div> : <div className="page-empty"><div className="empty-icon"><BookOpen size={24}/></div><h3>No Skills imported</h3><p>Import a SKILL.md to make reusable instructions available in agent profiles.</p></div>}
    </section>
  </div>
}
