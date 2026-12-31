import { useMemo, useState } from 'react'
import { Activity, ArrowDownRight, ArrowUpRight, CheckCircle2, CircleAlert, Clock3, Workflow as WorkflowIcon } from 'lucide-react'
import type { Workflow } from './api'

export type UsageRun = {
  id: string
  workflow_id: string
  status: string
  started_at?: string
  closed_at?: string
  result?: { steps?: Array<{ node_id: string; type: string; branch?: string | null; input: unknown; output: unknown }> }
  error?: string
}

type View = 'overview' | 'monitoring' | 'runs'

function shortId(id: string) { return id.length > 12 ? id.slice(-10) : id }
function formatDate(value?: string) { return value ? new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Just started' }
function duration(run: UsageRun) {
  if (!run.started_at) return '—'
  const seconds = Math.max(0, Math.round(((run.closed_at ? Date.parse(run.closed_at) : Date.now()) - Date.parse(run.started_at)) / 1000))
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}
function statusKind(status: string) {
  if (status === 'completed') return 'success'
  if (['failed', 'timed_out'].includes(status)) return 'failure'
  if (['running', 'submitted'].includes(status)) return 'running'
  return 'neutral'
}
function stepLabel(workflow: Workflow | undefined, id: string, type: string) {
  const version = workflow?.versions.find(item => item.status === 'active') || workflow?.versions[0]
  const node = version?.definition.nodes.find(item => item.id === id)
  return String(node?.config.label || (type === 'manual_trigger' ? 'Start' : type === 'end' ? 'Finish' : type.replaceAll('_', ' ')))
}
function safePreview(value: unknown) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text ? text.slice(0, 150) : 'No output data'
}

export default function UsagePage({ workflows, runs, openRunId, view, onViewChange, onInspect, onRefresh }: {
  workflows: Workflow[]
  runs: UsageRun[]
  openRunId: string | null
  view: View
  onViewChange: (view: View) => void
  onInspect: (workflowId: string, runId: string) => void
  onRefresh: () => void
}) {
  const [filter, setFilter] = useState('all')
  const sortedRuns = useMemo(() => [...runs].sort((a, b) => Date.parse(b.started_at || '') - Date.parse(a.started_at || '')), [runs])
  const active = runs.filter(run => ['running', 'submitted'].includes(run.status)).length
  const completed = runs.filter(run => run.status === 'completed').length
  const failed = runs.filter(run => ['failed', 'timed_out'].includes(run.status)).length
  const finished = completed + failed + runs.filter(run => run.status === 'canceled').length
  const successRate = finished ? Math.round(completed / finished * 100) : 0
  const chart = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - (6 - index))
    const key = date.toDateString()
    const dayRuns = runs.filter(run => run.started_at && new Date(run.started_at).toDateString() === key)
    return { label: date.toLocaleDateString([], { weekday: 'short' }), completed: dayRuns.filter(run => run.status === 'completed').length, failed: dayRuns.filter(run => ['failed', 'timed_out'].includes(run.status)).length, active: dayRuns.filter(run => ['running', 'submitted'].includes(run.status)).length }
  }), [runs])
  const maxChart = Math.max(1, ...chart.map(day => day.completed + day.failed + day.active))
  const workflowRows = workflows.map(workflow => {
    const history = sortedRuns.filter(run => run.workflow_id === workflow.id)
    const latest = history[0]
    const good = history.filter(run => run.status === 'completed').length
    return { workflow, history, latest, good }
  }).sort((a, b) => (b.latest?.started_at || '').localeCompare(a.latest?.started_at || ''))
  const filteredRuns = filter === 'all' ? sortedRuns : sortedRuns.filter(run => statusKind(run.status) === filter)
  const selectedRun = filteredRuns.find(run => run.id === openRunId) || filteredRuns[0]
  const selectedWorkflow = workflows.find(workflow => workflow.id === selectedRun?.workflow_id)

  return <section className="usage-page">
    <div className="usage-heading"><div><span className="eyebrow">WORKFLOW OPERATIONS</span><h2>Usage</h2><p>Monitor execution health, activity, and step-by-step results across your workspace.</p></div><button className="usage-refresh" onClick={onRefresh}><Activity size={16}/>Refresh</button></div>
    <div className="usage-tabs" role="tablist" aria-label="Usage views">
      {([{ id: 'overview', label: 'Overview' }, { id: 'monitoring', label: 'Workflow monitoring' }, { id: 'runs', label: 'Runs' }] as const).map(item => <button role="tab" aria-selected={view === item.id} className={view === item.id ? 'selected' : ''} key={item.id} onClick={() => onViewChange(item.id)}>{item.label}{item.id === 'runs' && <span>{runs.length}</span>}</button>)}
    </div>

    {view === 'overview' && <>
      <div className="usage-metrics">
        <article><span className="metric-icon"><Activity size={18}/></span><small>Total executions</small><strong>{runs.length}</strong><span className="metric-note">Across all workflows</span></article>
        <article><span className="metric-icon live"><Clock3 size={18}/></span><small>In progress</small><strong>{active}</strong><span className="metric-note">Running now</span></article>
        <article><span className="metric-icon good"><CheckCircle2 size={18}/></span><small>Successful</small><strong>{successRate}%</strong><span className="metric-note">Completion rate</span></article>
        <article><span className="metric-icon bad"><CircleAlert size={18}/></span><small>Failed</small><strong>{failed}</strong><span className="metric-note">Needs attention</span></article>
      </div>
      <div className="usage-overview-grid">
        <section className="usage-card activity-chart"><div className="usage-card-heading"><div><span className="eyebrow">LAST 7 DAYS</span><h3>Execution activity</h3></div><span className="chart-total">{runs.length} total</span></div>
          <div className="bar-chart" role="img" aria-label="Workflow runs over the last seven days, split by status">{chart.map((day, index) => <div className="chart-day" key={`${day.label}-${index}`}><div className="bar-track"><div className="bar-stack" title={`${day.completed + day.failed + day.active} executions · ${day.completed} completed · ${day.failed} failed · ${day.active} running`} style={{ height: `${Math.max(4, (day.completed + day.failed + day.active) / maxChart * 100)}%`, animationDelay: `${index * 75}ms` }}><i className="bar-completed" style={{ flex: day.completed || 0.001 }}/><i className="bar-failed" style={{ flex: day.failed || 0.001 }}/><i className="bar-active" style={{ flex: day.active || 0.001 }}/></div></div><small>{day.label}</small></div>)}</div>
          <div className="chart-legend"><span><i className="bar-completed"/>Completed</span><span><i className="bar-failed"/>Failed</span><span><i className="bar-active"/>Running</span></div>
        </section>
        <section className="usage-card latest-runs"><div className="usage-card-heading"><div><span className="eyebrow">LIVE FEED</span><h3>Recent executions</h3></div><button className="text-action" onClick={() => onViewChange('runs')}>All runs <ArrowUpRight size={15}/></button></div>
          {sortedRuns.slice(0, 4).map(run => <button className="latest-run-row" key={run.id} onClick={() => { onViewChange('runs'); onInspect(run.workflow_id, run.id) }}><span className={`status-dot ${statusKind(run.status)}`}/><span className="latest-run-copy"><strong>{workflows.find(item => item.id === run.workflow_id)?.name || 'Workflow'}</strong><small>{formatDate(run.started_at)}</small></span><span className={`status-pill ${statusKind(run.status)}`}>{run.status.replaceAll('_', ' ')}</span><ArrowDownRight size={15}/></button>)}
          {sortedRuns.length === 0 && <div className="usage-empty">Your workflow executions will appear here.</div>}
        </section>
      </div>
      <WorkflowTable rows={workflowRows} onInspect={onInspect} onMonitor={() => onViewChange('monitoring')} />
    </>}

    {view === 'monitoring' && <>
      <div className="monitoring-intro"><div><span className="eyebrow">WORKFLOW HEALTH</span><h3>Monitor each workflow</h3><p>See which workflows are active, what ran most recently, and where errors need attention.</p></div><div className="monitoring-summary"><span className="status-dot running"/> {active} running <span className="summary-divider"/> {workflows.length} workflows</div></div>
      <WorkflowTable rows={workflowRows} onInspect={onInspect} onMonitor={() => onViewChange('runs')} detailed />
      <section className="usage-card monitor-chart-card"><div className="usage-card-heading"><div><span className="eyebrow">EXECUTION TREND</span><h3>Runs by day</h3></div></div><div className="monitor-bars">{chart.map((day, index) => <div className="monitor-bar-day" key={`${day.label}-${index}`}><div className="monitor-bar-column"><span className="bar-count">{day.completed + day.failed + day.active || ''}</span><div className="monitor-bar" style={{ height: `${Math.max(4, (day.completed + day.failed + day.active) / maxChart * 150)}px`, animationDelay: `${index * 75}ms` }}><i className="bar-completed" style={{ flex: day.completed || 0.001 }}/><i className="bar-failed" style={{ flex: day.failed || 0.001 }}/><i className="bar-active" style={{ flex: day.active || 0.001 }}/></div></div><small>{day.label}</small></div>)}</div></section>
    </>}

    {view === 'runs' && <>
      <div className="runs-toolbar"><div><span className="eyebrow">EXECUTION HISTORY</span><h3>All runs</h3><p>Select a run to inspect its workflow path and step results.</p></div><div className="run-filters">{['all', 'running', 'success', 'failure'].map(item => <button key={item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>{item === 'all' ? 'All' : item === 'success' ? 'Completed' : item === 'failure' ? 'Failed' : 'Running'}</button>)}</div></div>
      <div className="runs-workspace"><section className="run-list">{filteredRuns.map(run => <button className={`run-list-item ${selectedRun?.id === run.id ? 'selected' : ''}`} key={run.id} onClick={() => onInspect(run.workflow_id, run.id)}><span className={`status-dot ${statusKind(run.status)}`}/><span className="run-list-copy"><strong>{workflows.find(item => item.id === run.workflow_id)?.name || 'Workflow'}</strong><small>{formatDate(run.started_at)} · {shortId(run.id)}</small></span><span className={`status-pill ${statusKind(run.status)}`}>{run.status.replaceAll('_', ' ')}</span></button>)}{filteredRuns.length === 0 && <div className="usage-empty">No runs match this filter.<button className="text-action" onClick={() => setFilter('all')}>Clear filter</button></div>}</section>
        <section className="run-detail-panel">{selectedRun ? <><div className="run-detail-heading"><div><span className="eyebrow">EXECUTION TRACE</span><h3>{selectedWorkflow?.name || 'Workflow run'}</h3><p>{formatDate(selectedRun.started_at)} · {duration(selectedRun)} · Run {shortId(selectedRun.id)}</p></div><span className={`status-pill ${statusKind(selectedRun.status)}`}>{selectedRun.status.replaceAll('_', ' ')}</span></div>{selectedRun.error && <div className="run-error">{selectedRun.error}</div>}
          <div className="execution-path-heading"><span>Execution path</span><small>{selectedRun.result?.steps?.length || 0} steps · scroll to follow</small></div><div className="execution-path">{(selectedRun.result?.steps || []).map((step, index) => <div className="execution-step-wrap" key={`${selectedRun.id}-${step.node_id}-${index}`}><article className="execution-step"><div className="execution-step-top"><span className="step-number">{String(index + 1).padStart(2, '0')}</span><span className={`execution-step-icon ${step.type}`}>{step.type === 'agent' ? '✦' : step.type === 'knowledge_search' ? '⌕' : step.type === 'end' ? '✓' : '↳'}</span><span className="status-pill success">Completed</span></div><small>{step.type.replaceAll('_', ' ')}</small><h4>{stepLabel(selectedWorkflow, step.node_id, step.type)}</h4>{step.branch && <span className="branch-chip">Path: {step.branch}</span>}<p>{safePreview(step.output)}</p><details><summary>Step data <span>Input & output</span></summary><div className="execution-io"><div><strong>Input</strong><pre>{JSON.stringify(step.input, null, 2)}</pre></div><div><strong>Output</strong><pre>{JSON.stringify(step.output, null, 2)}</pre></div></div></details></article>{index < (selectedRun.result?.steps?.length || 0) - 1 && <span className={`path-connector ${['running', 'submitted'].includes(selectedRun.status) ? 'running' : ''}`} aria-hidden="true"/>}</div>)}{['running', 'submitted'].includes(selectedRun.status) && <div className="execution-pending"><span className="status-dot running"/><div><strong>Execution in progress</strong><small>New step results will appear after refresh.</small></div></div>}{!selectedRun.result?.steps?.length && !['running', 'submitted'].includes(selectedRun.status) && <div className="run-trace-empty"><span className="empty-icon"><Activity size={21}/></span><strong>No step results were recorded</strong><small>{selectedRun.error ? 'This run stopped before it could save a step trace.' : 'This execution did not return a step trace.'}</small></div>}</div>
          </> : <div className="run-detail-empty"><span><WorkflowIcon size={25}/></span><h3>Choose an execution</h3><p>The execution path and step results will appear here.</p></div>}</section></div>
    </>}
  </section>
}

function WorkflowTable({ rows, onInspect, onMonitor, detailed = false }: {
  rows: Array<{ workflow: Workflow; history: UsageRun[]; latest?: UsageRun; good: number }>
  onInspect: (workflowId: string, runId: string) => void
  onMonitor: () => void
  detailed?: boolean
}) {
  return <section className="usage-card workflow-monitor-table"><div className="usage-card-heading"><div><span className="eyebrow">{detailed ? 'WORKFLOW STATUS' : 'MONITORING'}</span><h3>{detailed ? 'Workflow status' : 'Workflows at a glance'}</h3></div>{!detailed && <button className="text-action" onClick={onMonitor}>Monitoring <ArrowUpRight size={15}/></button>}</div>
    {rows.map(({ workflow, history, latest, good }) => <article className="workflow-health-row" key={workflow.id}><span className="workflow-health-icon"><WorkflowIcon size={18}/></span><div className="workflow-health-name"><strong>{workflow.name}</strong><small>{history.length} execution{history.length === 1 ? '' : 's'} · {good} completed</small></div><div className="health-meter" aria-label={`${good} of ${history.length} runs completed`}><span style={{ width: `${history.length ? Math.round(good / history.length * 100) : 0}%` }}/></div><div className="workflow-latest"><small>Latest</small><span className={`status-pill ${latest ? statusKind(latest.status) : 'neutral'}`}>{latest?.status.replaceAll('_', ' ') || 'No runs'}</span></div>{latest && <button className="row-open" onClick={() => onInspect(workflow.id, latest.id)}>Inspect <ArrowUpRight size={14}/></button>}</article>)}
    {rows.length === 0 && <div className="usage-empty">Create a workflow to start monitoring executions.</div>}
  </section>
}
