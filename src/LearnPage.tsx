import { useEffect, useState } from 'react'
import { BookOpen, Bot, Check, Database, FileText, KeyRound, Play, Workflow, Wrench } from 'lucide-react'

const guides = [
  { number: '01', title: 'Build a workflow', icon: Workflow, intro: 'A workflow is a visual path that moves data through steps. Start with a trigger, add actions, connect them, then save and activate a version.', steps: ['Open Workflows and choose Create workflow.', 'Add a trigger, then choose actions such as an agent, knowledge search, condition, or API request.', 'Connect the steps, select each one to configure it, and save your draft.', 'Activate the version when it is ready. Run it and inspect each step’s input and output.'], visual: 'trigger → agent → result' },
  { number: '02', title: 'Create an agent', icon: Bot, intro: 'An agent uses instructions and a model to handle a focused task. You decide which tools it can access.', steps: ['Open Agents and create an agent profile.', 'Give it a clear name, purpose, and instructions describing the task.', 'Select only the Gateway tools it needs, then save and activate the profile.', 'Run a sample task. Review its answer and any tool calls before adding it to a workflow.'], visual: 'instructions + tools → agent' },
  { number: '03', title: 'Add a knowledge base', icon: Database, intro: 'Knowledge search finds relevant passages in your own documents and gives an agent or workflow useful context.', steps: ['Connect Pinecone or Qdrant in Settings.', 'Open Knowledge and upload a TXT, Markdown, or CSV file, or paste text.', 'Give the document a useful name and choose Index document.', 'Search with a question and check the returned source passages.'], visual: 'document → chunks → search' },
  { number: '04', title: 'Import a Skill', icon: BookOpen, intro: 'A Skill is reusable Markdown instruction that you can attach to more than one agent.', steps: ['Prepare a SKILL.md with a name, description, and clear instructions.', 'Open Skills and upload the file or paste its contents.', 'Preview the imported instructions in your Skill library.', 'Select the Skill in an agent profile so the agent can use those instructions.'], visual: 'SKILL.md → agent instructions' },
  { number: '05', title: 'Connect an API tool', icon: Wrench, intro: 'Gateway lets an agent call an approved external HTTP API while keeping credentials on the server.', steps: ['Open Gateway and choose Add custom tool.', 'Enter the HTTPS endpoint, method, description, and JSON input fields.', 'Add credentials in the server-managed credential field when the API needs them.', 'Save the tool, then explicitly enable it on the agent profile that needs access.'], visual: 'agent → Gateway → API' },
  { number: '06', title: 'Give workflows durable execution', icon: KeyRound, intro: 'Temporal keeps workflow state and history so long-running processes can continue through worker restarts and retry eligible activities.', steps: ['Create and activate a workflow version before starting a run.', 'Start the workflow from the console or its API.', 'Use Usage to inspect the execution and step results.', 'Edit by creating a draft version. An in-progress run continues with the version it started on.'], visual: 'version → Temporal → run history' },
]

function GuideVisual({ text, icon: Icon }: { text: string; icon: typeof Workflow }) {
  return <div className="guide-visual"><div className="guide-visual-glow"/><span className="guide-visual-mark"><Icon size={25}/></span><div className="guide-visual-flow">{text.split(' → ').map((part, index) => <span key={part}>{index > 0 && <i aria-hidden="true">→</i>}<b>{part}</b></span>)}</div><div className="guide-visual-caption"><Check size={14}/> A clear next step, every time</div></div>
}

export default function LearnPage() {
  const initialGuide = typeof window === 'undefined' ? '01' : window.location.hash.match(/^#guide-(\d{2})$/)?.[1] || '01'
  const [selectedGuide, setSelectedGuide] = useState(initialGuide)
  const [shouldScroll, setShouldScroll] = useState(() => typeof window !== 'undefined' && /^#guide-\d{2}$/.test(window.location.hash))
  const active = guides.find(guide => guide.number === selectedGuide) || guides[0]
  useEffect(() => {
    if (!shouldScroll) return
    document.getElementById(`guide-${selectedGuide}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setShouldScroll(false)
  }, [selectedGuide, shouldScroll])
  return <div className="learn-page">
    <section className="learn-hero"><div><span className="eyebrow">NORTHSTAR FIELD GUIDE</span><h2>From first step to a working agent.</h2><p>Short, practical walkthroughs for building workflows, agents, knowledge, and reusable Skills. Start with one guide and follow along in your workspace.</p></div><div className="learn-hero-art"><span><BookOpen size={30}/></span><i/><i/><i/><b>BUILD WITH CONFIDENCE</b></div></section>
    <nav className="learn-index" aria-label="Choose a guide"><span className="learn-index-label">ALL SIX GUIDES</span>{guides.map(g => <button key={g.number} type="button" className={active.number === g.number ? 'selected' : ''} aria-current={active.number === g.number ? 'step' : undefined} onClick={() => { setSelectedGuide(g.number); setShouldScroll(true); window.history.replaceState(null, '', `#guide-${g.number}`) }}><span>{g.number}</span>{g.title}</button>)}</nav>
    <div className="guide-list"><article className="guide-card" id={`guide-${active.number}`} key={active.number}><div className="guide-copy"><span className="guide-number">{active.number} <i>·</i> NORTHSTAR BASICS</span><h3><active.icon size={23}/>{active.title}</h3><p>{active.intro}</p><ol>{active.steps.map(step => <li key={step}>{step}</li>)}</ol></div><GuideVisual text={active.visual} icon={active.icon}/></article></div>
    <section className="learn-note"><FileText size={19}/><p><strong>Keep your first build small.</strong> Try one workflow with a trigger, one agent or knowledge step, and a clear result. Add more steps after you can explain what each one does.</p><Play size={17}/></section>
  </div>
}
