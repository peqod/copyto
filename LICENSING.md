  # CopyTo: licensing

  ## Intent

  Permissive by default, because **the moat is not the code**.

  CopyTo deliberately has no lock-in: files on the user's disk, readable without us, no format to escape. The pitch is that you
  can leave. A fork therefore takes almost nothing — not the vault, not the profile graph, not the payment relationships, not
  the charter. Meanwhile a restrictive licence would damage the trust that is the actual differentiator.

  Permissive is not a concession here. It is the position consistent with everything else.

  Corollary: the hosted-clone fear largely does not apply. Mastodon is AGPL and self-hostable; most people still use hosted
  instances, because self-hosting a social platform of one is worthless. The network effects live in the graph, not the binary.

  ## Per-component

  Different components have different exposure. One licence for everything is the common mistake.

  | Component | Licence | Why |
  | --- | --- | --- |
  | Chrome extension | Apache-2.0 | The funnel. Has no business model of its own; a fork grows the format |
  | Claude skill, CLI, MCP server | Apache-2.0 | Wants to be embedded in other people's agentic tooling. Copyleft would block exactly the adoption that makes it valuable |
  | Platform server | AGPL-3.0 | The only component where hosted competition is conceivable. Network copyleft means a modified host must publish source |
  | Vault format spec | CC0 | "We don't own your data", made literal rather than rhetorical |

  **Apache-2.0 rather than MIT.** MIT is silent on patents; Apache-2.0 carries an explicit patent grant and a retaliation
  clause. Practically identical permissiveness, strictly better protection, and it matters more once payment flows and a
  foundation are involved.

  **AGPL costs little here.** Corporates avoid AGPL, but corporates are not the customer. GitLab, Grafana, Mastodon, and
  Nextcloud all sit in this position.

  **CC0 on the format is underrated.** A vault format that spreads is pure upside — it makes the portability claim credible and
  could become a de facto standard for clipped Markdown.

  ## Contributions: DCO, not CLA

  A CLA would let us relicense and dual-license later. A DCO — a sign-off line, no rights assignment — does not.

  Take the DCO, and take it *because* of what it forecloses. It means CopyTo cannot relicense out from under contributors. That
  is charter point 15 expressed as process instead of prose, and a CLA would say the opposite thing about our intentions at
  precisely the moment people are deciding whether to believe the charter at all.

  Posture: open source as a trust signal first. Publish under DCO, accept pull requests, invest nothing in contributor
  onboarding until people actually show up.

  ## Source-available licences: ruled out

  BUSL, FSL, and the Elastic License convert to open after two to four years and do protect against hosted clones. They are
  ruled out on strategy rather than merit: they read as extractive-adjacent, which is the exact position the charter exists to
  repudiate.

  ## Trademark

  The code is open. The name is not.

  "CopyTo" is a trademark of the project. Forks and derivative works are welcome under the licences above but must not use the
  CopyTo name or logo in a way that suggests they are the official project. This is how Mozilla, WordPress, and Docker stay
  maximally open while retaining control, and it is fully compatible with the charter.

  ## What we will and will not monetise

  Committed, so that the licence choice cannot quietly be walked back:

  - **Yes:** hosted platform, storage tiers, a published take rate on creator payouts, team accounts.
  - **No open core.** No feature is withheld from the open-source build to drive upgrades. Whatever ships, ships for everyone.

  See `CHARTER.md` for the durable version of this commitment.
