  # RSP: economics and staged roadmap

  ## Status

  Long-horizon. Nothing here ships with the MVP. Stage 0 is the only active stage, and Stage 0 costs nothing and builds
  nothing.

  This document replaces an earlier sketch that proposed an on-chain fee-split contract and an eventual IPO converting RSP to
  equity. Both are dropped, for reasons recorded below. Every original idea is preserved in the appendix with the stage it
  landed in.

  ## The two rails

  The central design decision. Two rails, never touching, never exchangeable in either direction.

  ### Money rail — fiat, real, Substack-shaped

  Subscriber pays → Stripe → platform fee → profile owner's payout. Stripe Connect Express, per-collection subscriptions.

  This is the actual ambition: profile owners get money. It needs no token to work, and shipping it early is what proves
  anyone wants the product at all.

  ### Credit rail — RSP, closed loop

  RSP is earnable only, never purchasable, never redeemable, never transferable. It spends inside CopyTo on storage tiers,
  features, and subscription time.

  Three properties, each load-bearing:

  - **Earnable only.** Money buys subscriptions through Stripe directly; RSP is never sold. No investment of money, so the
    first prong of the US Howey test fails. Howey matters despite the EU entity because US securities law follows US
    *customers*, not the issuer's address — and a web platform will have US customers.
  - **Non-redeemable.** No path to fiat or stablecoin. Not e-money, not stored value.
  - **Non-transferable.** No user-to-user sends, no secondary market. No trading venue, so no CASP authorization.

  Hold all three and RSP is a loyalty-points program with a public ledger. Break any one and a licensing regime attaches —
  under MiCA, CASP authorization means an EU legal entity, capital requirements, months of process, six figures.

  ### Why they must never touch

  Surplus paid to contributors as cash is a dividend, and a dividend makes RSP a security. Surplus paid as RSP credit is a
  rebate. The intent is identical; the legal position is not. **This substitution is what makes the rest of the document
  shippable.**

  ### Sybil discipline

  RSP accrues only from money paid by identified subscribers. Never from activity volume. If clipping earns, bots clip — not
  a risk to monitor, a property to design out.

  ## Why no blockchain

  A chain cannot bind fiat.

  Revenue arrives through Stripe. Content sits in object storage. Identity is off-chain. An immutable contract governing
  off-chain money still needs a trusted operator to move the funds — reintroducing exactly the trusted party the chain was
  meant to remove. The contract would be decorative.

  What was actually wanted from the chain is **credible commitment**: provable non-extraction. Obtainable without one:

  - Double-entry, append-only journal in Postgres. Balances are derived views; entries are never mutated.
  - The journal is hash-chained, and Merkle roots are published on a schedule.
  - Anyone can verify history has not been rewritten.

  Anchoring those roots to a public chain later is a small additive change against an unchanged data model. The option stays
  open and costs nothing to hold.

  ## Staged roadmap

  ### Stage 0 — now. €0.

  MVP ships local-only. No entity, no money, no RSP.

  Publish `../../CHARTER.md`. Legally non-binding, reputationally binding, and the cheapest commitment device available.

  Ship the Claude skill (see `PLATFORM.md`, Agentic surface). It needs no server and no entity, and it is a free acquisition
  channel from day one.

  ### Stage 1 — first revenue. Poland specifics.

  Start as **JDG** (sole proprietorship). Free to register through CEIDG, and *ulga na start* exempts social contributions for
  the first six months, then preferential ZUS for twenty-four. Cheapest legal way to take storage-tier revenue. Constraints:
  unlimited personal liability, and no shares — so no steward-ownership structure is possible from a JDG. Acceptable while the
  only money moving is your own.

  **Begin IP Box records immediately.** The 5% rate on qualified software-copyright income requires contemporaneous R&D
  records (ewidencja). Start them late and the benefit is lost for the undocumented period — the same backfill problem as the
  vault schema fields, and the same answer: it costs almost nothing to start now and cannot be recovered later. Check whether
  ulga B+R stacks or substitutes.

  Also Stage 1:

  - Storage tiers. Free: 5 MB per artifact, 50 MB total. Paid above. Boring, legal, immediate.
  - Platform is merchant of record, Stripe Tax on from the first sale. Polish domestic VAT threshold is 200,000 PLN, but
    cross-border B2C digital services hit the €10,000 EU-wide threshold far sooner, after which destination rates apply through
    **OSS (procedura unijna)**. Ask an accountant about the newer EU cross-border SME exemption scheme before registering.
  - Public health bar live with the first euro: funds in, bills out, runway.

  ### Stage 1b — sp. z o.o., before creator payouts

  Convert before Stage 2, when you start holding other people's money and liability stops being theoretical.

  **The S24 trap.** The online S24 portal registers an sp. z o.o. in about a day for roughly 350 PLN, but it uses a fixed
  template deed — *wzorzec umowy* — **which cannot be modified**. No mission clause, no share-transfer restrictions, no golden
  share. The fast cheap path forecloses the exact protection this roadmap depends on.

  Use **notarial incorporation** instead: custom articles, low thousands of PLN, weeks rather than days. Amending S24 articles
  afterwards requires a notarial deed anyway, so the money is spent either way — with added delay and a window where the
  protections do not exist. Minimum share capital 5,000 PLN is capital you own inside the company, not a fee, plus 0.5% PCC.

  **Estonian CIT** (*ryczałt od dochodów spółek*) taxes nothing until profits are distributed, which rewards precisely the
  behaviour the charter commits to — surplus going back into infrastructure and contributors rather than out to owners. There
  are employment conditions with relaxations for new small companies; verify eligibility rather than discovering it late.

  None of the Polish tax detail here is advice. A doradca podatkowy will confirm all of it in one sitting for a few hundred
  złoty, and should, before the entity exists.

  - Storage tiers. Free: 5 MB per artifact, 50 MB total. Paid above. Boring, legal, immediate.
  - Platform is merchant of record. Stripe Tax on from the first sale — EU cross-border digital VAT is owed at the customer's
    rate and is not a later cleanup. The alternative is every creator needing their own VAT registration, which collapses the
    model under admin.
  - Public health bar live with the first euro: funds in, bills out, runway.

  ### Stage 2 — creator payouts.

  Stripe Connect Express. Per-collection subscriptions, revenue share to profile owners.

  Compliance attaches here, because creators become business users:

  - EU P2B Regulation: published terms, ranking-criteria disclosure, complaint handling.
  - DSA notice-and-action mechanism with a published point of contact.

  Also Stage 2: **CLI and MCP server**. The Claude skill already shipped at Stage 0; these extend the same surface to terminal
  workflows and to hosted vaults, which is the point at which a protocol becomes necessary at all. Strongest commercial idea in
  the original sketch, involves no token whatsoever, and it makes the approximate token counts already in the MVP schema
  load-bearing.

  ### Dropped at this stage: action points

  A daily-renewing action-point budget was considered as a flame-war control, with RSP purchasable to buy more.

  Dropped for two reasons, and the second is the one that decided it:

  - **Legal.** Buying RSP breaks its earnable-only property. Money in satisfies Howey's first prong and RSP becomes a security
    again — one feature undoing the entire two-rail structure.
  - **Strategic.** Selling extra speech makes the loudest voice the richest, turns "taste is the moat" into "money is the
    moat", and ties platform revenue to conflict volume. The mechanism meant to reduce flame wars would have profited from
    them.

  Replaced by structural moderation instead: replies live on their author's profile, display is opt-in, and the clip
  prerequisite means you can only reply as fast as you actually read. See `PLATFORM.md`, Response graph.

  ### Stage 3 — RSP credit rail.

  The ledger described above. Maintenance pool: platform cut funds hosting, moderation, and loss, sized against actual bills.
  When the pool is satisfied, surplus distributes to contributing users **as RSP credit**.

  Founder take is a capped percentage, published, living in the corporate structure — not hardcoded into any contract.
  Hardcoded founder economics become the problem at precisely the moment a handoff matters, which is the scenario the charter
  exists to protect.

  ### Stage 4 — real scale only.

  - Purpose trust or golden share. €10–30k. Enforceable in court, unlike a DAO.
  - Foundation and governance handoff.
  - Trickle-down to source authors: opt-in **before** accrual begins, ~€25 payout threshold (card rails make a penny payout
    cost many pennies), domain-level attribution, self-clip exclusion, and unclaimed accruals expiring back to the pool rather
    than sitting as an escheatment liability.
  - Merch, print-on-demand only, no inventory risk.

  ### Deliberately never

  Transferable RSP. Fiat redemption. IPO.

  Not "not yet" — never, absent a deliberate and publicly announced pivot. Contributors accrue RSP under stated terms, and
  reversing these later is where the lawsuits live.

  ## Preserving the steward-ownership option for free

  Ranked. Costs nothing now; without it, Stage 4 becomes impossible rather than merely expensive.

  1. **Take no outside equity.** VC money forecloses steward ownership permanently. Single most important item here.
  2. Mission clause and share-transfer restriction in the articles at incorporation — which in Poland means notarial
     incorporation, not S24. See Stage 1b.
  3. `../../CHARTER.md` published early. Reputational lock-in is cheap and unexpectedly durable.
  4. Cap table stays 100% founder until Stage 4 is decided.

  ## Appendix: original sketch, mapped

  | Original idea | Landed |
  | --- | --- |
  | Platform cut → maintenance pool, sized on real costs | Stage 3 |
  | Excess distributed to contributing users | Stage 3, **as RSP credit, not cash** |
  | RSP as token of exchange, liquidity kept shut | Stage 3, as closed-loop non-transferable credit |
  | MiCA compliance via internal infra with Stripe/PayPal endpoints | Stage 1–3; the closed loop avoids MiCA rather than complying with it |
  | Global immutable on-chain contract | **Dropped.** A chain cannot bind fiat. Replaced by hash-chained ledger with published Merkle roots |
  | Hard 3% of excess to owner | Stage 3, as a published cap in the corporate structure, not in a contract |
  | Trickle-down to source authors | Stage 4, opt-in before accrual |
  | Foundation, governance, handoff promise | Stage 4, with free option-preservation from Stage 0 |
  | DAO / community voting dashboard | **Deferred.** Sub-5% turnout, whale capture, decision latency. Advisory polls with published rationale until there is a community to govern |
  | AI/CLI native for agentic workflows | **Promoted to Stage 2** |
  | Storage packages (5 MB / 50 MB caps) | Stage 1, first monetization |
  | Merch for donations | Stage 4, print-on-demand |
  | Public health bar: funds and bills | Stage 1 |
  | IPO, RSP holders own equity | **Dropped.** Makes RSP a security under Howey; under EU law a token that is a financial instrument falls out of MiCA into MiFID II, which is heavier. Also incompatible with the foundation promise — steward-owned companies do not IPO |
  | Action points, purchasable with RSP | **Dropped.** Breaks earnable-only, and selling reach ties revenue to conflict. Replaced by structural moderation |

  ## Caveat

  This is a design position, not legal advice. Every regime named — MiCA, MiFID II, P2B, DSA, GDPR, EU digital VAT — needs
  verification with counsel before the stage that triggers it. The staging exists so no legal spend is required before there
  is revenue to fund it.
