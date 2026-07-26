  # CopyTo: Platform

  ## Status

  Nothing here ships with the MVP. This document exists so the MVP's schema has a target to aim at. The only MVP-visible consequences are the inert fields listed in `Local Web Clipper MVP.md` and the requirement that handles and collection slugs are validated in v1.

  ## Premise

  The clipper makes a private, well-organised reading vault. The platform exposes a curated slice of it publicly at copyto.now, with paid subscriptions per collection as an option.

  The product is taste, not archiving. What a subscriber pays for is *what you chose to read and what you said about it* — not copies of other people's articles.

  ## Positioning

  **The clipper is the input method, not the product.** What this design describes is a publishing platform with an unusual
  on-ramp: text stream, Markdown rendering, images, collections, a reply graph, subscriptions.

  The decisive metric is therefore **publish rate** — the fraction of clips that ever become something public. A clipper nobody
  publishes from is a free tool with a hosting bill.

  Three positions are available on the same architecture. They are not equal:

  - **Curation blog — this is the business, and it leads.** "Publish what you read and what you thought about it." Per-collection
    subscriptions, taste-as-moat, stubs, and replies all fit it without modification. Comparables: Are.na and Pinboard — both
    small, subscription-funded, and still running, which is both the proof and the ceiling.
  - **AI-native vault — this is the wedge, not the pitch.** A Claude skill, a CLI, and an MCP server bring people who will use a
    Markdown clipper daily without being asked, and who disproportionately go on to publish. It earns credibility; it does not
    carry the revenue model.
  - **Data accumulator — a use case, never a position.** Skills, courses, and reference material are just collections. Shipping
    it as the pitch would put CopyTo in an undifferentiated category with no monetization edge.

  Positioning is a copy decision, not an architectural one. All three run unchanged on Markdown plus a graph; only the homepage
  sentence has to choose.

  ### The tension to manage

  Publishing wants sharing easy and encouraged. Agentic memory wants everything private, local, and unseen. The schema and the
  charter both default to private — correct, and unchanged — but that means the path from private clip to public post needs
  deliberate design or nobody crosses it and the business half never happens.

  Resolution: **prompt at commentary time.** Writing commentary is the natural moment to offer publishing, the default stays
  private, and it reuses a field already shipping in v1. No digests, no notification-driven nudges — those would be the
  engagement-optimising behaviour the charter positions against.

  ## Product invariant

  Clipped article bodies never leave the user's disk.

  This is not a privacy setting a user can flip. It is a structural property of the system: the publish pipeline accepts stubs
  and notes, and has no representation for a clipped body. The reasoning is both legal and strategic.

  - Legal: republishing extracted article text is infringement, and paywalling it is the clearest possible case of monetising someone else's work. One wave of takedown notices ends the platform. This invariant is doing real legal work, not just product work — see Legal operations.
  - Strategic: forcing every public artifact through the user's own words is what makes the profile worth subscribing to.

  A public stub is the title, canonical source URL, source domain, the user's excerpt or commentary, and the capture date. No clipped body text and no rehosted image — a thumbnail of someone else's hero image is still their image.

  ### What fills the excerpt slot — settled

  The MVP's daily-note preview auto-extracts the article's first meaningful paragraph. That text is the source author's words,
  so it is **never a publish candidate**. It stays local, always.

  The published excerpt is the user's `commentary` field and nothing else. Commentary is optional at capture and **required
  before publish** — nothing reaches a public profile without the user having written something.

  Intent: this is what makes the paywall defensible on both fronts at once. Legally, the only text sold is text the seller wrote.
  Strategically, forcing every public artifact through the user's own words is the entire reason a profile is worth subscribing
  to. The alternative — publishing 280 characters of someone else's paragraph as a search-style snippet — would have been lower
  friction and would have made public profiles partly a feed of other people's sentences.

  ## URL scheme

  `copyto.now/@user/<collection-slug>` is canonical. `user.copyto.now` is an alias rendering the same content with
  `rel=canonical` pointing back at the path form.

  - `copyto.user.now` is not buildable. It would require registering a `<user>.now` domain per signup.
  - The path form pools SEO authority on one origin instead of splitting it across per-user subdomains.
  - Wildcard DNS plus a wildcard TLS certificate covers the alias.
  - Submit copyto.now to the Public Suffix List so subdomains are cookie-isolated. Set auth cookies on the apex host only,
    never on `.copyto.now`.
  - Custom domains by CNAME are a paid-tier feature, deferred.

  Handle and slug rules — character set, length, case folding, confusable characters, reserved words — must be settled in the
  MVP. Local collection slugs created before the platform exists have to survive contact with it.

  ## Publish pipeline

  Explicit user action in the extension, per artifact. Never a background sync.

  - Markdown blobs to object storage (R2 or S3). Index, profiles, and subscriptions in Postgres.
  - The local vault stays the durable source of truth. Publish is a push; the platform holds a derived copy.
  - `contentHash` makes republishing idempotent and detects edits without diffing bodies.
  - `authorId` binds a pre-existing local vault to an account created later.

  ## Rendering and paywall

  Server-side rendering at the edge. Paywalled Markdown is never sent to the client and is gated by a render-time entitlement
  check — not a CSS overlay or a client-side route guard.

  ## Payments — two rails

  Two rails, never touching, never exchangeable in either direction. Full reasoning in `Copyto.now.tokenization.md`.

  ### Money rail

  Stripe Connect Express. Per-collection recurring subscriptions, platform fee on top, creator payouts and reporting delegated
  to Stripe. Subscriber pays, profile owner gets paid. No crypto rail: wallet onboarding kills mainstream signup and a
  transferable token invites securities questions the product does not need.

  The platform is **merchant of record**, with Stripe Tax enabled from the first sale. EU cross-border digital services owe VAT
  at the customer's rate; the alternative — each creator VAT-registering themselves — collapses the model under admin.

  ### Credit rail (RSP)

  Earnable only, never purchasable, never redeemable, never transferable. Spends inside CopyTo on storage tiers, features, and
  subscription time. Those three properties are what keep it a loyalty program rather than a regulated instrument, and each one
  is load-bearing.

  Surplus beyond running costs is distributed to contributors **as RSP credit, never as cash** — cash to contributors is a
  dividend, and a dividend makes RSP a security.

  Implementation: double-entry append-only journal in Postgres, hash-chained, Merkle roots published on a schedule. Balances are
  derived views; entries are never mutated. No blockchain — a chain cannot bind fiat that moves through Stripe, so it would be
  decorative. Anchoring the roots on-chain later is additive against an unchanged data model.

  RSP accrues only from money paid by identified subscribers, never from activity volume. If clipping earns, bots clip.

  ## Microblogging

  The `note` artifact type — original Markdown, no source URL — is the microblog. Notes are the only artifacts publishable in
  full, because they are the only ones the user wrote.

  Per-collection RSS and JSON feeds. ActivityPub deferred.

  ## Response graph

  A reply is an ordinary `note` in the responder's own vault, published to their own profile, carrying `inReplyTo` pointing at
  the artifact it answers.

  ```
  @ana/ai-infra → artifact#c04e9f   "my take on local-first"
                       ▲ 3 responses (indexed backlinks, opt-in display)

  @bob/notes  → note#8812
                  inReplyTo: copyto.now/@ana/ai-infra#c04e9f
                  lives in Bob's vault, on Bob's profile
  ```

  Intent — each of these is why the shape was chosen over hosted threads:

  - Local-first survives untouched. No vault ever contains another user's text.
  - **Moderation becomes display-choice, not deletion.** Ana cannot remove Bob's reply; it is Bob's note on Bob's profile. Ana
    controls only whether it appears under hers. An argument can never occupy someone else's page, which addresses flame wars
    structurally rather than by throttling speech.
  - Stays ActivityPub-shaped. Hosted threads would have foreclosed it.
  - A reply is itself an artifact with a URL, so replies nest with no new primitive.

  Backlinks are indexed in Postgres. Display preferences are platform-side state and need no vault schema.

  ### Eligibility

  **Uniform rule: the target's subject must already be in the responder's vault.**

  - Target is an article, quote, or image stub → the subject is the underlying source; match on `sourceCanonical`. You must have
    clipped, and therefore read, the original.
  - Target is a `note` → the subject is the note's own CopyTo URL. Published notes are clippable like any page, so the rule
    applies with no special case.

  The uniformity matters because notes are the microblog — opinions, the most argument-prone content. A rule exempting them
  would leave the widest gap exactly where it hurts most.

  Clipping another user's published note to private disk is consistent with the product invariant, which governs *publishing*,
  not clipping. Creator terms grant a clip licence on publish.

  Reference validation on every reply: target exists and resolves; target is not private; target is a repliable type;
  `inReplyTo` is a well-formed canonical CopyTo URL, never a collection or profile or dangling pointer; and the responder's
  matching artifact is verified server-side by `sourceCanonical` and `contentHash`.

  ### Backlink control, and the vocabulary problem

  Display is **opt-in per profile**. Once enabled, two tools:

  - **Hide** — removes one backlink from your page. The reply still exists on the responder's profile.
  - **Mute** — no future backlink from that account surfaces under any of your artifacts.

  Neither is deletion, and the interface must say so in those words: *"This removes it from your page. It remains on their
  profile."* Calling it delete would set an expectation the architecture cannot honour, and the first user to discover the gap
  stops believing everything else the product claims.

  Deletion propagates from the owner's side only: when a responder unpublishes their note, the backlink index invalidates.

  ### No rate limiting

  No action points, no purchasable action points, no RSP sink. Reach is not for sale.

  The clip prerequisite is the de facto rate limit — you can only reply as fast as you actually read, which is a limit that
  justifies itself rather than an arbitrary budget. It is a speed bump rather than a wall, and that is an accepted trade.
  `replyDepth` ships inert in v1 as the insurance: a cooldown or depth cost can be added later as a server-side rule with no
  vault migration.

  ### Notifications

  Platform-side only. The dashboard shows responses when a signed-in user opens it. The extension never polls and never gains a
  background network path — that guarantee predates the response graph and is not weakened by it.

  ## Agentic surface

  The wedge. Three deliverables at very different costs:

  **Claude skill — ships with the MVP.** A `SKILL.md` teaching Claude the vault layout, frontmatter schema, and markers. No
  server, no auth, no hosting, no protocol: the vault is local files and the agent already has file tools. This is the cheapest
  thing in the entire roadmap and it is available at Stage 0.

  What it does: query the vault ("what did I clip about X"), write `note` artifacts, add commentary to existing artifacts, and —
  most valuably — **draft a roundup from a period of clips**. That last one is a publish-funnel tool. Agentic use directly
  generating publishable curation is the link between the wedge and the business.

  It is also a distribution channel. Claude Code users finding CopyTo through a skill is a real acquisition path that costs
  nothing to operate.

  **CLI — Stage 2.** Scriptable vault operations for people who live in a terminal.

  **MCP server — Stage 2.** Only becomes necessary when vaults are hosted rather than local. Until then the skill covers the
  same ground at a fraction of the cost.

  Licensing note: these are Apache-2.0 precisely so they can be embedded in other people's agentic tooling. See `LICENSING.md`.

  ## Tokenization loop

  Settled at the level of shape, deferred at the level of detail. See `Copyto.now.tokenization.md` for the staged roadmap and
  `../../CHARTER.md` for the public commitments.

  What the MVP already records and the loop will consume:

  - The local event log (captured, opened, collectionAssigned) is the behavioural history any accrual scheme needs. History not
    recorded at v1 is gone.
  - The existing approximate token counts make token-priced context packs and the AI/CLI surface possible without new
    measurement work.

  Accrual rules stay unset until real usage exists. Building a reputation economy before anyone has clipped anything gets the
  incentives wrong at the point where they are hardest to change.

  ## Legal operations

  EU/EEA entity. Obligations attach in stages; nothing here is required before there is revenue to fund it.

  **Copyright.** A DSA Article 16 notice-and-action mechanism with a published point of contact, plus a repeat-infringer policy.
  US DMCA agent registration only becomes relevant if a US entity is later established. The product invariant pays off here:
  because only stubs and user-authored notes are published and clipped bodies never leave local disk, CDSM Article 17 largely
  does not bite — there is no large-scale hosting of user-uploaded protected works to license.

  **Platform-to-business.** Once creators earn money they are business users under the P2B Regulation: published terms,
  ranking-criteria disclosure, and a complaint-handling process.

  **Data protection.** Published profiles carry personal data, so GDPR applies to the platform layer, with processor agreements
  needed for Stripe, Cloudflare, and object storage. The local-first architecture is a GDPR asset rather than a burden — most
  user data never reaches the platform, so data minimisation is structural. Erasure obligations extend only to published
  content.

  **Tax.** EU digital VAT from the first sale; see Payments.

  **Creator terms.** Ownership of published notes stays with the author; the platform takes a licence to display, revocable on
  unpublish.

  None of this is legal advice. Each regime needs verification with counsel before the stage that triggers it.
