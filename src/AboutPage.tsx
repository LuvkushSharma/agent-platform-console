import { useEffect, useState } from 'react'
import { Activity, ArrowRight, Bot, Check, Database, FileText, Layers, Pause, Play, Plug, Workflow } from 'lucide-react'

export default function AboutPage({ onWorkflows, onLearn }: { onWorkflows?: () => void; onLearn?: () => void }) {
  const [playing, setPlaying] = useState(true)
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setStep(current => (current + 1) % 4), 2100)
    return () => window.clearInterval(timer)
  }, [playing])
  return <section className="about-page landing-about-page page-stack" id="about">
    <header className="about-hero">
      <span className="eyebrow">ABOUT NORTHSTAR</span>
      <h2>Build a system that knows what to do next.</h2>
      <p>Create workflows that connect triggers, agents, tools, and your knowledge base. Then inspect each run to see what happened and what came back.</p>
      {onWorkflows && <button className="primary" onClick={onWorkflows}>Explore workflows <ArrowRight size={16}/></button>}
      {onLearn && <button className="about-learn-button" onClick={onLearn}>Open beginner guide <FileText size={16}/></button>}
    </header>
    <section id="workflow" className={`about-watch ${playing ? 'is-playing' : 'is-paused'}`} aria-label="Animated Northstar product walkthrough">
      <div className="about-watch-copy"><span className="eyebrow">NORTHSTAR IN ACTION</span><h3>A workflow moves context into useful work.</h3><p>Follow a request as it passes through a trigger, an agent, a knowledge search, and a recorded result.</p><div className="about-watch-actions"><button className="primary" onClick={() => setPlaying(value => !value)}>{playing ? <Pause size={16}/> : <Play size={16}/>} {playing ? 'Pause walkthrough' : 'Play walkthrough'}</button><small>{playing ? 'Playing the product walkthrough' : 'Walkthrough paused'}</small></div></div>
      <div className="about-watch-screen"><div className="about-watch-screen-head"><span><i/> Northstar workflow</span><small>Interactive preview · 00:30</small></div><div className="about-watch-path">{[{title:'Request',icon:Workflow},{title:'Agent',icon:Bot},{title:'Knowledge',icon:Database},{title:'Result',icon:Check}].map((item,index)=><div className="about-watch-step-wrap" key={item.title}><article className={step===index?'active':''}><span><item.icon size={18}/></span><small>STEP 0{index+1}</small><strong>{item.title}</strong></article>{index<3&&<i className={step>index?'passed':''}/>}</div>)}</div><div className="about-watch-progress"><i style={{transform:`scaleX(${(step+1)/4})`}}/></div></div>
    </section>
    <section className="about-flow-section" id="runs">
      <div className="about-section-heading"><span className="eyebrow">HOW IT COMES TOGETHER</span><h3>From incoming request to finished work</h3><p>Each part has a clear role, and the path stays visible.</p></div>
      <div className="about-flow" aria-label="Workflow connects a trigger, agent, knowledge base, tools, and a run result">
        <article><span className="about-flow-icon"><Workflow size={21}/></span><small>01 · START</small><strong>Trigger</strong><p>Manual, scheduled, or event driven</p></article>
        <span className="about-flow-link" aria-hidden="true"><ArrowRight/></span>
        <article id="agents"><span className="about-flow-icon agent"><Bot size={21}/></span><small>02 · REASON</small><strong>Agent</strong><p>Focused instructions and approved tools</p></article>
        <span className="about-flow-link" aria-hidden="true"><ArrowRight/></span>
        <article id="knowledge"><span className="about-flow-icon knowledge"><Database size={21}/></span><small>03 · CONTEXT</small><strong>Knowledge base</strong><p>Ground answers in your documents</p></article>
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
