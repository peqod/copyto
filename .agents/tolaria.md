# CopyTo -> Tolaria memory

Target: `F:\Documents\Tolaria\projects\copyto\`

After an agent itself successfully pushes this repository, update the CopyTo notes in the target folder with a factual account of the pushed state. Record:

- the pushed branch and commit hash;
- verification commands actually run and their results;
- remaining local working-tree changes, clearly separated from pushed content;
- decisions established by the pushed change;
- concrete next steps and known blockers.

Use Tolaria-compatible Markdown and preserve existing user-authored notes, frontmatter, and relationships. Re-read Git state after the push. Update only facts supported by the repository, command results, and the successful push. Never describe local, staged, uncommitted, untracked, unpushed, or failed-push work as pushed.

This is an agent instruction, not a Git hook. Do nothing under this rule when no push succeeds. At present this repository has no configured remote, so the after-push update cannot trigger.
