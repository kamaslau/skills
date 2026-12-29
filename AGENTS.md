**This file is a pointer, not the contract.** It exists only to route agents
working in current repository to the actual workspace agent instructions:
[`.agents/agents.md`](.agents/agents.md), laid out per
[the .agents Protocol](https://dotagentsprotocol.com/). That file is the only
source of truth for project rules — do not add custom notes here.

Read these before touching code:

| What                                                    | Where                                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| Full workspace contract (layout, rules, memory, checks) | [.agents/agents.md](.agents/agents.md)                                   |
| Repository memory (single file, pruned on write)        | [.agents/memories/project-memory.md](.agents/memories/project-memory.md) |
| Project-scoped procedures                               | `.agents/skills/`                |

Human-facing documentation — architecture, design, and the public feature set —
lives in [`docs/`](docs/README.md). Brief, setup, environment variables, and
deployment notes are in the [README](README.md).
