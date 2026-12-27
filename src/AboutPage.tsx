import { Activity, ArrowRight, Bot, Database, FileText, Layers, Plug, Workflow } from 'lucide-react'

export default function AboutPage({ onWorkflows }: { onWorkflows?: () => void }) {
  return <section className="about-page page-stack">
    <header className="about-hero">
      <span className="eyebrow">ABOUT NORTHSTAR</span>
      <h2>Build a system that knows what to do next.</h2>
      <p>Create workflows that connect triggers, agents, tools, and your knowledge base. Then inspect each run to see what happened and what came back.</p>
      {onWorkflows && <button className="primary" onClick={onWorkflows}>Explore workflows <ArrowRight size={16}/></button>}
    </header>
    <section className="about-flow-section">
      <div className="about-section-heading"><span className="eyebrow">HOW IT COMES TOGETHER</span><h3>From incoming request to finished work</h3><p>Each part has a clear role, and the path stays visible.</p></div>
      <div className="about-flow" aria-label="Workflow connects a trigger, agent, knowledge base, tools, and a run result">
        <article><span className="about-flow-icon"><Workflow size={21}/></span><small>01 · START</small><strong>Trigger</strong><p>Manual, scheduled, or event driven</p></article>
        <span className="about-flow-link" aria-hidden="true"><ArrowRight/></span>
        <article><span className="about-flow-icon agent"><Bot size={21}/></span><small>02 · REASON</small><strong>Agent</strong><p>Focused instructions and approved tools</p></article>
        <span className="about-flow-link" aria-hidden="true"><ArrowRight/></span>
        <article><span className="about-flow-icon knowledge"><Database size={21}/></span><small>03 · CONTEXT</small><strong>Knowledge base</strong><p>Ground answers in your documents</p></article>
        <span className="about-flow-link" aria-hidden="true"><ArrowRight/></span>
        <article><span className="about-flow-icon outcome"><Activity size={21}/></span><small>04 · INSPECT</small><strong>Run history</strong><p>Review status, inputs, and outputs</p></article>
      </div>
    </section>
    <div className="about-pillars">
      <article><span><Workflow size={20}/></span><small>WORKFLOWS</small><h3>Design the process</h3><p>Compose triggers, conditions, agent calls, transforms, and actions into reusable flows. Save versions and see every step in run history.</p></article>
      <article><span className="agent"><Bot size={20}/></span><small>AGENTS</small><h3>Create focused helpers</h3><p>Give each agent a clear role, model, instructions, and selected tools. Use specialists for support, research, triage, or review.</p></article>
      <article><span className="knowledge"><Database size={20}/></span><small>KNOWLEDGE BASES</small><h3>Make documents useful</h3><p>Add reference material, organize it into a searchable library, and let workflows retrieve grounded context.</p></article>
      <article><span className="memory"><Layers size={20}/></span><small>MEMORY</small><h3>Keep durable context</h3><p>Capture useful interaction details and search memories across sessions, with background extraction and processing.</p></article>
      <article><span className="tools"><Plug size={20}/></span><small>TOOLS & INTEGRATIONS</small><h3>Connect the work</h3><p>Expose approved APIs and services to agents, then keep credentials on the server.</p></article>
      <article><span className="runs"><FileText size={20}/></span><small>RUNS & HISTORY</small><h3>Know what happened</h3><p>Track execution status and inspect recorded inputs, outputs, and failures to improve the next run.</p></article>
    </div>
    <section className="about-principles"><span className="eyebrow">DESIGNED FOR REAL WORK</span><h3>Useful, understandable, and in your control.</h3><p>Workflows are versioned, runs keep their history, agents use explicit tool access, and workspace data stays scoped to your account.</p></section>
  </section>
}
