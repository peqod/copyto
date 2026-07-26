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

  ## Where the protection actually lives: trademark

  Code forks. The name does not. An EU trade mark at EUIPO covers all 27 member states for roughly €850 for one class filed
  online — verify current fees. This is how Mozilla, WordPress, and Docker stay maximally open while retaining control. Cheap,
  effective, and fully compatible with the charter.

  **Two warnings.**

  Owning `copyto.now` confers no trademark rights whatsoever. Domain and mark are unrelated.

  "CopyTo" is descriptive, close to generic. EUIPO can refuse marks lacking distinctive character, and a descriptive mark is
  weak even when granted. A stylised figurative mark or a more distinctive word combination may be necessary. Check before
  spending.

  This connects to a positioning problem noted in `PLATFORM.md`: if the product leads on publishing, "CopyTo" names the input
  method — the least interesting part. The naming weakness and the trademark weakness share a root and may share a fix.

  ## Business models, ranked

  Compatible, in order of relevance:

  1. **Hosted platform.** Already the plan. Open source does not threaten it.
  2. **Storage tiers.** Selling bytes and bandwidth. Licence-irrelevant.
  3. **Take rate on creator payouts.** Nobody forks a Stripe Connect relationship.
  4. **Team and managed accounts.** Later, compatible.

  Ruled out:

  - **Open core.** Conflicts with the charter and buys a permanent "is the free version crippled?" conversation. The trust
    story cannot afford it.
  - **Support and consulting.** Poor fit — consumer tool, low deal size, does not scale, and it quietly converts a product
    business into a services business.

  ## Why this unlocks the only compatible funding

  Grants are the only money that does not take equity, and therefore the only funding compatible with charter point 15.

  Open source is a **precondition** for most of them. NLnet / NGI is EU-wide and Dutch-administered, so a Polish entity is
  eligible, and the funding thesis — local-first, privacy-preserving, decentralised, open source — fits this project almost too
  well. Verify current open calls; programme structures shift year to year.

  Domestically: PARP, FENG (Ścieżka SMART), and regional voivodeship programmes. NCBR skews larger and more bureaucratic than
  suits this stage. **Skip the Prototype Fund** despite the perfect thematic fit — it is German federal money, German entities
  only.

  So the licence choice is not merely harmless. It is what makes the only non-dilutive money reachable.
