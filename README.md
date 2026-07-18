  # CopyTo

  Clip what you read. Write what you thought. Keep both as plain Markdown on your own disk.

  > **Status: pre-alpha. No working code yet.** This repo currently holds the charter, licensing, and the beginnings of the
  > extension. Nothing is installable.

  ## What it is

  A Chrome extension that saves quotes, images, and clean reader-style copies of articles into one folder you choose, as
  portable Markdown that Obsidian, Tolaria, and similar tools index directly.

  There is no account, no cloud storage, no analytics, and no remote processing. The only network requests are downloads of
  images from pages you explicitly clip.

  Later, an optional publishing layer will let you share what you clipped and what you wrote about it. That is opt-in per item
  and runs on a separate signed-in surface. **Clipped article bodies never leave your disk** — what gets published is a link and your own words.

  ## Why it exists

  Files in a folder behave differently from rows in someone else's database. The difference shows up years later, when the service shuts down and your reading history goes with it.

  CopyTo is built so you can leave. There is no format to escape and no export to request — it is already just Markdown.

  ## Principles

  See [`CHARTER.md`](CHARTER.md). Short version: your vault is yours, clipped bodies stay local, reach is never for sale, and
  no feature is withheld from the open-source build to drive upgrades.

  ## Licensing

  Per-component. See [`LICENSING.md`](LICENSING.md).

  - Extension, Claude skill, CLI, MCP server — Apache-2.0
  - Platform server — AGPL-3.0
  - Vault format specification — CC0

  Contributions are under the [DCO](https://developercertificate.org/) — sign off commits with `git commit -s`. There is no CLA,deliberately: it means this project cannot relicense out from under its contributors.

  ## Contributing

  Early enough that there is nothing to contribute to yet. Issues and questions are welcome; pull requests will be once there
  is a scaffold to build on.
