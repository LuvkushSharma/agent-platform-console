# Repository guidance

- Keep the console focused on clear, approachable workflows for non-technical users.
- Use React Flow for node and edge editing; keep execution rules in backend-owned workflow definitions.
- Call the customer-facing `agent-platform` API only. Never connect the browser directly to internal services.
- Never persist API keys in local storage, workflow graph state, or logs.
- Mark planned features as planned until their backend APIs and UI behavior exist.
- At completed milestones, review the diff and run the available build checks before a Conventional Commit and push to `main`.
