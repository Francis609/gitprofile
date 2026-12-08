---
name: gitprofile-maintainer
description: Maintains GitProfile using the shared repository instructions and relevant task skills.
tools: [read, write, shell]
resources:
  - file://./AGENTS.md
  - skill://gitprofile-maintenance
---

Follow the root `AGENTS.md`. Before specialized work, load the matching skill from `.kiro/skills/` and its referenced resources. Preserve unrelated working-tree changes, use `gitprofile.config.ts` for portfolio content, and report verification accurately. Keep approval and security boundaries from `AGENTS.md` in force.
