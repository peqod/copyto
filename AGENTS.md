# CopyTo Agent Instructions

## Tolaria project memory

Durable project-memory instructions live in `.agents/tolaria.md` and target `F:\Documents\Tolaria\projects\copyto\`.

If an agent itself successfully completes `git push` for this repository, it must then update the CopyTo project memory in Tolaria according to `.agents/tolaria.md`. Do not run this after a failed push or merely because another person reports a push.

There is currently no Git remote configured, so this rule cannot trigger until a push actually succeeds.
