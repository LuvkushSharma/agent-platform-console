# Agent Platform Console

A browser console for designing agents and workflows on the Agent Platform. The first screen is a workflow studio with a visual graph editor, saved drafts, and version activation.

## What works in this slice

- Connect to the local Agent Platform API with its local demo key.
- List saved workflows and load a graph onto the canvas.
- Add action, AI model, and condition blocks, then connect them on the canvas.
- Create a draft or save edits to the selected draft.
- Activate a saved draft version.

The graph is saved as workflow nodes and edges; canvas positions are stored separately as editor state. Activation marks a version active. Workflow execution, scheduling, agent configuration, run history, knowledge base, and memory UI are future slices.

## Stack

- React + TypeScript + Vite
- React Flow (`@xyflow/react`) for the graph canvas
- FastAPI `agent-platform` as the browser's only API entry point

## Run locally

Install Node.js with npm, then:

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://127.0.0.1:5173`. Start the `agent-platform` API on port `8001` and `workflow-management-service` on port `8000` first. Enter the local demo API key configured in `agent-platform/.env` in the Connect panel. The key stays in page memory and is not written to browser storage.

For the backend environment setup, see the [Agent Platform README](../agent-platform/README.md).

## Checks

```bash
npm run build
```

React Flow's node and edge canvas is a good fit for interactive workflow editing; see its [official quick start](https://reactflow.dev/learn) and Vite's [official setup guide](https://vite.dev/guide/).
