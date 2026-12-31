# Northstar Studio Console — AI Agent and Workflow Builder

![Northstar Studio visual workflow builder for AI agents, knowledge, and automation](public/northstar-share.svg)

**Northstar Studio Console** is the React and TypeScript web app for building AI agents and durable workflow automations. Design workflows visually, give agents approved tools and private knowledge, then inspect runs and step-by-step results in one workspace.

The browser sends authenticated requests only to the customer-facing [Agent Platform API](https://github.com/LuvkushSharma/agent-platform). Provider credentials and internal service tokens stay on the backend.

[Agent Platform API](https://github.com/LuvkushSharma/agent-platform) · [Workflow Management Service](https://github.com/LuvkushSharma/workflow-management-service) · [Agentic Memory](https://github.com/LuvkushSharma/agentic-memory)

## What you can build

- Visual, versioned workflows with triggers, conditions, transformations, child workflows, agents, model calls, HTTP actions, and run inspection.
- Specialist AI agents with explicit tool permissions, reusable Skills, and optional long-term memory.
- A tenant-scoped knowledge base that indexes text, Markdown, and CSV and returns source passages.
- Custom Gateway tools with JSON Schema inputs and backend-managed credentials.
- Durable workflow runs and schedules backed by Temporal.

## Product areas

- **Workflows:** browse active and draft versions, create and edit workflows, restore older versions, activate them, inspect runs and manage schedules.
- **Workflow builder:** React Flow canvas with action groups for flow control, AI and agents, and integrations. Supported nodes include transforms, conditions, child workflows, agent calls, model calls, HTTPS requests and Python/Node handlers.
- **Agents:** create and activate profiles, select allowed Gateway tools, run agents, and review agent handoff traces.
- **Gateway:** inspect built-in action readiness and configure tenant-scoped custom HTTP tools with JSON Schema input definitions and server-side secret references.
- **Knowledge:** upload or paste text, Markdown and CSV, search tenant-scoped indexed passages, and remove documents with their indexed chunks.
- **Memory:** record episodes, inspect extraction jobs, search scoped memories and delete stored memories.
- **Runs:** inspect step input and output recorded by Temporal, with a link to the Temporal UI.
- **Settings:** view service readiness and local workspace details.

## Architecture

```mermaid
flowchart LR
  C[Northstar Console :5173] -->|Signed session| A[Agent Platform API :8001]
  A -->|Workflow facade| W[Workflow Management API :8000]
  W -->|Start/read run| T[Temporal]
  Worker[Temporal worker] -->|Poll and execute activities| T
  Worker --> A
  A --> Q[Selected knowledge database<br/>Pinecone or Qdrant]
  A --> M[Agentic Memory API :8002]
  M --> MDB[(Memory records · SQLite or MongoDB Atlas)]
  MemoryWorker[Memory extraction worker] --> MDB
  MemoryWorker --> Providers[Model and embedding APIs]
  A --> Providers
```

The platform API resolves tenant identity and orchestrates internal calls. Knowledge uses a provider adapter selected per workspace; Agentic Memory stores records in SQLite locally or MongoDB Atlas when hosted, and uses Pinecone for hosted semantic vectors. `workflow-management-service` and `agentic-memory` are not browser-facing services.

## Run locally

Start Temporal, the workflow API and worker, Agentic Memory API and worker, and Agent Platform first. Then choose and connect a knowledge database under Settings. See the [Agent Platform setup guide](https://github.com/LuvkushSharma/agent-platform#local-setup) for the complete local sequence and environment variables.

```bash
npm install
cp -n .env.example .env.local
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173), then use **Sign up** to create a local tenant or sign in to an existing local account. The API base URL can be set in `.env.local`; the default points to the Agent Platform API on port `8001`.

## Knowledge Base behavior

The Knowledge page accepts UTF-8 text, Markdown and CSV files up to 200 KB or pasted text. The platform API chunks and embeds the text, then writes tenant-tagged vectors and source text to the selected Pinecone or Qdrant database. Search shows ranked source passages. Removing a document deletes its tenant-scoped points and local document entry. Knowledge requires a connected database and an OpenAI-compatible embedding endpoint configured on the platform server.

## Workflow action picker

Actions are grouped by purpose so the builder stays readable on narrower screens. Selecting an action adds a node to the canvas; click the node to edit its inputs. A workflow must be saved and activated before it can run. Agent and child-workflow steps require an active target. HTTP actions use worker-side credentials by environment-variable name. Custom code runs in a time-limited local child process and is not an isolated security sandbox, so code steps are for trusted local developers only.

## Checks

```bash
npm run build
```
