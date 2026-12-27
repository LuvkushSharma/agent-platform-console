import { ArrowRight, Bot, Database, Workflow } from 'lucide-react'

export default function AboutPage({ onWorkflows }: { onWorkflows?: () => void }) {
  return <section className="about-page page-stack">
    <header className="about-hero">
      <span className="eyebrow">ABOUT NORTHSTAR</span>
      <h2>Thoughtful automation, from idea to outcome.</h2>
      <p>Northstar Studio brings workflows, focused agents, knowledge, and memory into one workspace. You can see how work moves, what each step returned, and where useful context came from.</p>
      {onWorkflows && <button className="primary" onClick={onWorkflows}>Explore workflows <ArrowRight size={16}/></button>}
    </header>
    <div className="about-pillars">
      <article><span><Workflow size={20}/></span><h3>Make the process clear</h3><p>Build visual workflows from small, inspectable steps. Follow each run and its recorded inputs and outputs.</p></article>
      <article><span><Bot size={20}/></span><h3>Give agents a purpose</h3><p>Create specialists with focused instructions and only the tools they need for their work.</p></article>
      <article><span><Database size={20}/></span><h3>Keep the right context close</h3><p>Search your workspace knowledge and preserve useful memories across interactions.</p></article>
    </div>
    <section className="about-principles"><span className="eyebrow">HOW WE BUILD</span><h3>Useful, understandable, and in your control.</h3><p>Northstar is designed so automation stays inspectable. Workflows are versioned, runs keep their history, agents use explicit tool access, and workspace data stays scoped to your account.</p></section>
  </section>
}
