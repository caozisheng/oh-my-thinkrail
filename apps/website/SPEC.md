---
id: module-website
type: module-design
status: active
title: Project website (thinkrail.ai)
parent: architecture
tags: [website, marketing]
depends-on: [module-website-analytics]
references: [module-ci-release, module-thinkrail-extensions, module-extension-sdk, module-extension-examples, submodule-server-extensions-installed]
---

## Responsibility

ThinkRail does not collect product telemetry, report errors to remote analytics services, or link website visits to installations. Local diagnostics remain local. Analytics preferences, consent prompts, remote surveys, installation identifiers and acquisition claims are removed.

The project's public website at `thinkrail.ai`: the IDE-shell landing, its blog, the Docs section, the
extensions showcase with the extension catalog it publishes, and the audience-specific
vibecoding experience at `/vibecoding/` (also served, with per-route hero titles and copy variants
and a canonical back to `/vibecoding/`, at `/agentic-development/` and `/agentic-ide/`). The IDE-shell routes' creative conceit is that **the site IS
the IDE**: a faithful HTML/CSS recreation of the ThinkRail shell (title bar, project rail, tab strip,
files rail, terminal, status bar) whose center "editor" is the normally-scrolling page content. Each
landing section poses as a file of a `website` workspace (`README.md`, `why.md`, `features/*.md`,
`INSTALL.md`, `CONTRIBUTING.md`). The **file tree is the source of truth for the page's navigation
structure**, and its selection reacts to scroll (scroll-spy) like the editor is switching files. The
top editor **tab strip is derived from that file-tree navigation** — not a hand-maintained list — and
is interactive: the active tab **follows the currently visible section via the same scroll-spy**, and
**clicking a tab scrolls to its section**. The strip holds **exactly one navigational tab per unique
section target**: the tree may stay hierarchical and repeat a target across rows, but duplicate
targets collapse to a single tab, so scroll-spy always activates exactly one tab per section. The
strip **scrolls** (`overflow-x: auto`, scrollbar hidden) — the tabs overflow below ~1500px and every one
must stay reachable. Its bottom divider is drawn **per tab**, not on the strip: a strip border sits
outside the scrollport, where the active tab cannot paint over it to merge into the content. The
status bar is a plain copyright footer, not a live line counter.

`/vibecoding/` deliberately uses a separate visual grammar: [[submodule-website-vibecoding]] owns the
animated product story and install experience as a route-local React island with route-local Tailwind.
It shares the website origin, artifact, SEO outputs, and deployment—not the
IDE-shell presentation.

Not part of the product: nothing in the app depends on the public website, and it never ships in the
binary.

## Boundary

- **Independently deployed leaf.** It has no workspace runtime dependencies and never imports contracts, server, shared or web. The historical analytics-spec reference records the removed package only.
- **One static Astro artifact with a route-local framework exception.** The landing, blog, docs and extensions retain vanilla TypeScript and CSS. React and Tailwind remain inside the vibecoding experience.

The parent owns the route-composition edges; the vibecoding leaf has no sibling dependency:

```text
src/pages/{vibecoding,agentic-development,agentic-ide}/index.astro ──▶ src/vibecoding (through index.ts)
src/pages/{vibecoding,agentic-development,agentic-ide}/index.astro ──▶ src/components/Analytics.astro
landing + ShellLayout (blog, docs, extensions)                     ──▶ src/components/Analytics.astro
src/pages/extensions/**, src/validateBuild.ts                      ──▶ src/extensionCatalog*.ts, src/extensionDenylist.ts, src/extensionManifest.ts
src/main.ts, src/vibecoding                                        ──▶ src/installLinkShare.ts, src/installCommands.ts, src/installPlatform.ts, src/githubStars.ts, src/repository.ts
```

`src/installLinkShare.ts` is the one framework-free phone "send link" helper both route families use: phone/tablet
detection (Android, iPhone/iPad/iPod, or a touch Mac), the share URL, and native-share-then-clipboard delivery.
`src/installCommands.ts` owns the install commands and `installCommandFor`, the title-bar command for a detected
OS (PowerShell on Windows, `install.sh` otherwise). `src/githubStars.ts` fetches the repository's star count from
the GitHub API and formats it (thousands as `1.2k`) for the title bar, the hero, and the promo header; nothing
shows until it returns. `src/repository.ts` owns the site's GitHub addresses: a copy of the slug in
`packages/contracts`, held equal by `scripts/repositoryAddress.test.ts`. All of them import at most
`repository.ts`, so the vibecoding island can reuse them without reaching the
IDE shell.

- **Fonts are self-hosted; the site makes no external font request.** Packages and stacks are copied
  from the app's `typography.json`, not imported — and `src/fonts.test.ts` reads that JSON at test time
  and fails on drift, which is what makes copying safe. `--font-display` mirrors the app's `brand`
  family — **Orbitron** (`@fontsource-variable/orbitron`, self-hosted), a distinct display face for the
  brand elements (wordmark + hero heading), falling back to `--font-sans`; section headings and the
  tagline are the interface face (`--font-sans`), matching the app.
- **Brand values are copied, not imported.** Theme palettes are lifted at authoring time from
  `apps/web/src/themes/bundled/*.theme.json` (dark = default, darcula, light, gruvbox) into the site's
  own CSS custom properties under `[data-theme]`; the site never reaches into `apps/web` at build time
  (the app's tokens assume the theme engine's runtime swap).
- **IDE-shell page chrome is single-sourced in components.** `src/components/BaseHead.astro` is the one
  head the IDE-shell routes use: charset/viewport, favicon, their global stylesheet (which bundles the
  fonts), and the pre-paint theme guard. `src/components/Analytics.astro` is presentation-free and is
  included once by every route family. `src/components/IdeShell.astro` is the one IDE shell the landing,
  blog, docs and extensions pages render through — icon sprite, skip link, title bar (workspace name
  parameterized: `website` on the landing, `blog`, `docs` or `extensions` elsewhere, each with the matching
  `workspace/<name> · from main` branch label, then GitHub (stars) · Discord · install launcher · theme toggle,
  plus the right-rail drawer toggle below 1180px), the one install popover, the left project rail, the right files rail +
  terminal, the status bar, the post-download thank-you dialog (`DownloadThanks.astro`), and the
  `main.ts` script import; the center column is its default slot
  and the right rail's Files rows its `filetree` slot. The left rail carries the site's real
  navigation as child rows of the `website` workspace, all links — **Landing** (`/`), **Blog**
  (`/blog/`, selected on the index and on every article), **Docs** (`/docs/`, selected on the index and
  on every doc page) and **Extensions** (`/extensions/`) — while the remaining mock rows keep the
  `data-mock-hint` treatment; the selected row wears the same accent-tinted grammar as the right
  rail's active file row (one grouped CSS rule). Every page except the landing renders through
  `src/layouts/ShellLayout.astro` — head meta (description, canonical, OG), the shell, a `.page-main`
  editor container with the landing sections' geometry, and the right rail's Files rows from a
  `files` list (the current one active); `BlogLayout` and `DocsLayout` only supply that list.
  `src/components/Copyright.astro` is the one
  copyright line (shell statusbar). The dark/light theme model lives in
  `src/theme.ts` (explicit choice in `localStorage` → `prefers-color-scheme` fallback, live
  system-follow, legacy `darcula`/`gruvbox` values normalize to dark); the inline FOUC guard in
  BaseHead is its declared twin — a behavior change updates both.
- **A colour with a contrast floor gets a `:root` token, never the region-inherited `--accent`.**
  A region may re-point `--accent` (the light theme's kicker pill does; the hero once did), so
  descendants reading it can inherit a value chosen for another surface. `--link` and `--focus-ring`
  are declared once on `:root` as `var(--accent)`, which resolves against the *root* accent —
  per-theme, but out of reach of a region override.
- **The primary button (and the hero's brand accents) are per-theme, not a brand constant** (decision
  reversed 2026-08 on review — the light theme kept the dark theme's bright green): the
  `--control-primary-*` tokens mirror the app's semantic mapping (`bg = accent`, `hovered =
  accentHover`, `text = onAccent`, per `apps/web/src/styles/colors.json`), declared on `:root` via the
  root-token mechanism above, with `--accent-hover` copied per theme from the app's palettes. The hero
  title follows the theme accent like every other accent-coloured element; `palette.test.ts` pins the
  hovered-fill label contrast.
- All marketing copy is static DOM text; JS only *enhances* (scroll-spy, the derived editor-tab strip
  and its scroll-spy/click navigation, terminal typing, chat streaming replay, theme switcher, copy
  buttons, star count, install-platform selection). The page must read complete with JS disabled (the
  editor tabs are a JS-built navigation affordance over content that is already reachable by scrolling
  and via the file tree), and animations are skipped under `prefers-reduced-motion`.
- **Enhancement behaviors owned by `main.ts`** (the code carries no rationale — this is it):
  - *Extensions page* (`src/extensionsPage.ts`, inert elsewhere): reveals the search box (hidden in
    markup, since it does nothing without JS), filters cards on every whitespace-separated term over
    title, name, description and author, and keeps the live count and the no-match line in step.
  - *Terminal replay*: the Install section's command tabs keep the launcher command in static markup;
    that command is the single source of truth for the terminal,
    which subscribes and types it before the short install transcript. A generation counter invalidates an
    in-flight sequence when the selected command changes; clicking the
    *finished* terminal (or its keyboard-reachable `Replay logo` button, revealed only then) replays
    the ASCII logo + a GitHub CTA — never the install. The logo banner's characters are never
    altered; only its font size is fitted to the rail width (re-fitted on resize).
  - *Worktree note* (left rail): starts visible in markup (reads with JS disabled); an inline script
    hides it pre-paint and `main.ts` reveals it after 5s — once per session (`sessionStorage`),
    never again after Understood (`localStorage`), with a 10s inline-script fallback if `main.ts`
    fails to load. Storage access is fully guarded (retrieving the storage object itself can throw).
  - *Mock-callout tooltips*: `data-mock-hint` regions (right-rail tabs, the left rail's remaining
    mock rows) open a click-persistent callout with a GitHub CTA — click-outside/Escape closes,
    Escape restores focus. A11y contract: the trigger becomes `role="button"` with `aria-label`
    (from `data-mock-label`), `aria-expanded` + `aria-describedby` on open — no `aria-haspopup`
    (a `tooltip` is not an allowed popup value). The `.rail-tabs` callout anchors to the panel's
    live edge; others place beside the trigger, clamped to the viewport and repositioned on resize.
- The hero install control is three actions in a row: **Download**, **View on GitHub** (the existing
  star count fills in beside the label), and **Join our Discord**. Download starts the file for
  the detected desktop: the Intel DMG on macOS when a browser hint explicitly says x64, otherwise
  the Apple Silicon DMG; the Windows x64 ZIP on Windows; and a Linux
  archive. Linux uses the ARM64 archive only when a browser hint explicitly says ARM; otherwise the
  button downloads the x64 archive. When the desktop is unknown, including with JavaScript off,
  Download scrolls to `#install` instead of choosing a file. **Other platforms & CLI** sits under that button
  and also scrolls to `#install`. It does not open a menu. JS sets the label and file URL when a
  desktop is detected, and marks that row in the Install section. Versionless GitHub
  `releases/latest/download` URLs name the public aliases owned by [[module-ci-release]]; the website
  carries no release version, updater payload name, or private artifact knowledge. Browser hints
  choose that file and the initial command tab; they never hide alternatives, treat `MacIntel` as an
  Intel build, or claim to detect an ambiguous mobile platform.
- The `INSTALL.md` section is the download surface: one compact platform-row matrix (macOS Apple
  Silicon and Intel DMGs, Windows x64 ZIP, Linux x64 and ARM64 archives), then **Browser UI via command line**
  always visible. Those commands use the same tab chrome as the blog picker, with three tabs —
  **macOS / Linux / WSL**, **Windows CMD**, **Windows PowerShell**. PowerShell runs
  `irm …/install.ps1 | iex`, Command Prompt launches `powershell -c "irm …/install.ps1 | iex"`, and
  macOS, Linux, and WSL share `install.sh`. Every command stays in the static DOM; JS turns that
  fallback into tabs. Nightly/version examples live in release documentation rather than the marketing page.
- **An install control is always at hand.** `src/components/InstallLauncher.astro` is a command chip
  (`InstallCommand.astro`: `$ <command>` + a `data-copy` button) followed by an accent **Install ▾** button. It
  renders compact in every title bar and wide as the last item of every post's `.blog-post-header`, one line
  above the divider, where the command ellipsizes and the button stays on the line. The title-bar chip
  narrows below 1280px and leaves below 1080px so it never meets the breadcrumb; below 420px the title-bar
  Install shows only its icons (the label stays its accessible name) so a 320px title bar fits. The static chip carries the
  `install.sh` command; `main.ts` swaps in `installCommandFor` the detected OS. Every Install button is a
  `popovertarget` invoker of IdeShell's single native `popover` (`#install-popover`, marked
  `data-install-popover`, inside the title bar `<header>`): `InstallPicker idPrefix="header"` plus "Star on
  GitHub" and "Questions? Join Discord". It opens without JS at the browser's default (centred) placement; with
  JS, `main.ts` records the invoker that was clicked and, on `beforetoggle`, places the panel right-aligned
  under it, kept within the viewport horizontally and re-placed on resize and scroll; once that invoker
  scrolls out of the editor's visible area, the panel closes. Escape and outside clicks close
  it natively; browsers without the Popover API keep it hidden. One panel rather than one per invoker keeps
  element IDs and download links single per page; CSS anchor positioning alone cannot serve two invokers with
  one popover across today's browsers. `validateBuild.ts` requires unique element IDs on every page and, on
  every page except the analytics-free ones, exactly one `data-install-popover` inside the first `<header>`
  offering each desktop download once; on every post, the `data-install-launcher="post"` row inside `.blog-post-header`
  and the end picker with its command-line option. Per-page download-link counts (landing, the introducing
  post, the promo routes) and the promo routes' no-CLI check apply outside that header.
- **Phone visitors get a "Send link to my computer" action** above the hero actions. It is in the static DOM
  but `hidden`, and `main.ts` reveals it only on a detected phone or tablet (the download link stays visible
  below it; no platform is hidden). Activation opens the native share sheet with the current page URL, its
  query replaced by `utm_source=send_to_computer&utm_medium=share` and its fragment by the hero anchor, so
  the later desktop visit records a tagged first touch. Without Web Share, or when sharing fails for any
  reason except the visitor dismissing the sheet, it copies the link and briefly shows "Link copied". The
  control carries `data-share-install-link` for its share control. The same device check
  (not viewport width — a narrow desktop window keeps the panel) hides the launchers' chips and Install buttons
  (`data-install-desktop`) and reveals their `data-send-link` share button instead: an icon in the title bar,
  labelled in the post row; its link carries no fragment.

## Privacy

The website loads no analytics, tag manager, consent manager or tracking scripts. Downloads are direct GitHub links. The local download-thanks dialog offers community links without a questionnaire or persistent visitor identity. There are no attribution pages, claim APIs, D1 bindings or migrations. Builds require no telemetry key. Output validation rejects tracking loaders in every generated page and its scripts.

## Deploy

Website deployment is owned by the upstream ThinkRail repository. This fork keeps the website source
and local build tooling but has no website deployment, PR preview, or preview-cleanup workflows.
The hosting and workflow descriptions below document upstream infrastructure only; references to
`site.yml` and `site-preview.yml` do not name workflows present in this fork.

The site is built and validated locally; deployment remains a separate upstream concern. This fork contains no claim Functions, database bindings or telemetry configuration.

## Blog

The `/blog` subsite is a typed Astro content collection over Markdown posts in `content/blog/`
(each post: a folder with `index.md` + optional `images/`), rendered by `src/pages/blog/` through
`src/layouts/BlogLayout.astro`. Published posts that carry live installation guidance follow the
current desktop-first hierarchy rather than freezing obsolete CLI-only instructions.

- **Schema is the gate** (`src/content.config.ts`, zod): required `title`/`slug`/`date`/`author`,
  optional `excerpt`/`draft`/`tags`. A malformed or reserved slug, a missing field, an unknown
  `author` key, or two posts sharing a slug **fails the build** — no silent green deploys. Drafts
  render in `astro dev` (author preview, hot reload) and are excluded from production builds (`src/blogCollection.ts`, the one
  query — newest-first, draft-filtered — that the index, post pages, and RSS all share).
- **URLs are directory-style** (`/blog/<slug>/`), decided while the blog was unpublished so nothing
  broke; RSS at `/blog/rss.xml` (`@astrojs/rss`). Post pages carry meta description (the excerpt),
  canonical, OG/article tags.
- **Code blocks**: Astro's built-in Shiki, dual `github-light`/`github-dark` themes emitted as
  `--shiki-light`/`--shiki-dark` CSS vars (`defaultColor: false`) so the site's `[data-theme]`
  switch — not a media query — picks the palette. Styled under `.astro-code` in `src/styles.css`.
- **YouTube embeds must be cookieless**: authors write plain iframes; the Sätteri HAST plugin
  `src/youTubeEmbeds.ts` (Astro 7's native Markdown processor — the unified/rehype pipeline is a
  separate legacy package we don't carry) rewrites `youtube.com/embed` → `youtube-nocookie.com` and
  adds `title` + `loading="lazy"` when omitted. This keeps the no-consent-banner stance intact.
- **Original post images are published as-is**: Astro rewrites only `img` sources to fingerprinted
  WebP assets, so a Markdown link to `./images/<file>` would otherwise 404.
  `src/pages/blog/[slug]/images/[file].ts` emits every image in a published post's `images/` folder
  byte-for-byte at `/blog/<slug>/images/<file>`. It walks `publishedPosts()`, so draft images never ship.
  The folder resolves from the Astro root (not the working directory); a post without `images/` has
  none, but any other read failure fails the build, and `validateBuild` fails when a relative link on a
  post has no built file — a silently empty route would otherwise ship 404 links.
- **Table images are thumbnails**: a linked image's cell takes two thirds of its row and the image fills its
  width at its own aspect ratio — no height cap, since a capped, letterboxed thumbnail left the cell's
  width unused. The width stays definite so lazy images reserve their box before loading — a
  `width: auto` box-fit was rejected because unloaded images collapse to 0×0, shift the layout and all
  load at once. Below 520px of *content* width
  (a container query: the blog pane's width does not follow the viewport) the cells stack. An all-empty
  header row is hidden, so a post can lay rows out as header-less tables (e.g. alternating image sides).
  Thumbnails are still Astro's full-resolution WebP, lazy-loaded; true downscaled thumbnails are deferred.
  When the image is wrapped in a link, `src/imageZoom.ts` turns a plain primary click (or Enter on the
  link) into a modal `<dialog>`, named by the image's alt, showing the link target; modified or
  non-primary clicks and no-JS visits follow the link instead.
- **Chrome: blog pages live inside the IDE shell**, not a separate page frame (decision, 2026-08 —
  the prior standalone blog header/footer is deleted). `BlogLayout.astro` renders through
  `ShellLayout.astro` and `IdeShell.astro`: the content sits in the same scrolling editor pane as the
  landing sections, in a `.page-main` container sharing their exact geometry (one grouped
  `.file-section, .page-main` CSS rule — deliberately *not* the `.file-section` class, whose typography cascade would fight the blog
  content styles). Opening an article replaces the index in that same central area. **No tab strip on
  blog pages** (the landing keeps its section tabs; page-level Landing/Blog tabs were explicitly
  rejected for now). The right rail's Files list shows the published articles (current one
  active); the terminal keeps its static install transcript — `main.ts` guards make every
  landing-only enhancement inert (no sections → no scroll-spy; only the landing command tabs drive the
  terminal replay).
- **A post may have hand-authored sub-pages** at `src/pages/blog/<slug>/<page>.astro` (e.g.
  `/blog/the-chat/languages/`, the list of highlighted languages linked from that post). They render
  through `BlogLayout` but are not posts: no collection entry, no index/RSS/Files-list row, no post-row
  launcher or end-of-post picker (the shell's title bar still carries its own). Their data is copied, not
  imported — the site never depends on `apps/web`.
- **Every article opens with the install row and ends with the install picker.** The wide
  `InstallLauncher` (command chip + **Install ▾**, opening the shell's popover) is the last item of
  `.blog-post-header`, so its chip copies and phone shares report `post_header`.
  `src/components/InstallPicker.astro` is the picker markup (OS tabs, desktop downloads, **Browser UI via
  command line** disclosure with Windows shell tabs); its `idPrefix` prop (`blog` after the post body,
  `header` in the popover) keeps each instance's tab and panel IDs unique. `src/pages/blog/[slug].astro`
  renders the end picker in a `.blog-post-install` section after the post body, inside `.blog-post`, so its
  downloads, copies, and disclosure opens report `blog_post`, and outside `.blog-post-content`, so the prose
  cascade never restyles it. `main.ts` drives every picker on the page independently with the same detected
  OS, scoping tab selection, keyboard navigation, and Windows shell selection to its instance. Posts keep
  their own prose install guidance but no "go to the landing page to install" detours.
  Post cards are whole-card links that signal hover on the border alone (no underline, no movement)
  and share the landing feature cards' surface, which keeps the `--elevated` tag chips visible on
  them. Theming: BaseHead (theme guard and fonts) + the `src/theme.ts` toggle via the
  shell's `main.ts` — same behavior as the landing page, one implementation.
- **Authors are a shared entity, not a per-post string.** A second collection (`authors`) loads
  `content/authors.json` through Astro's `file()` loader — one object keyed by author key, schema
  `name` required + `url` optional (present ⇒ the byline name renders as a link). Posts carry
  `author: reference("authors")`, **required**, so referential integrity is the framework's check:
  a misspelled key is a build failure, and a renamed author or a new link updates every post at once.
  Resolution is centralized as `postAuthor()` in `src/blogCollection.ts`; no page inlines the lookup.
  Avatar/role fields are deliberately absent — a schema field with no renderer is dead surface;
  both are additive later.
  - *Byline placement (decision, 2026-08):* the **post header only**, as the first item of the
    `.blog-post-meta` row (`author · date · reading time`), sharing the date's hint colour, size, and
    one grouped `·` separator rule. Index cards, RSS items, OG/`article:author` meta, an end-of-post
    author card, and `/blog/authors/<key>/` pages were each considered and declined for now — the
    shared entity keeps every one of them a cheap follow-up.
- **Author guide**: `content/blog/BLOG.md` documents the frontmatter schema, the author profiles,
  Markdown features, embeds, and the local preview loop (`bun run dev` hot-reloads posts).
- **Deployment**: alongside the main site via the same `site.yml` workflow; changes to
  `apps/website/content/blog/**` trigger a rebuild.

## Docs

`/docs/` is a typed content collection over Markdown pages in `content/docs/<folder>/index.md`, rendered by
`src/pages/docs/` through `src/layouts/DocsLayout.astro` — the blog's pattern, minus dates and authors.
`content/docs/DOCS.md` is the author guide.

The extension authoring guide also has a stable documentation identity in the workspace spec graph.
Its identity metadata is separate from the website's title, slug, description and ordering fields;
the guarded code examples remain exact copies of their source files.

- **Schema is the gate** (`src/content.config.ts`): required `title`, `slug` (the blog's slug rule and
  reserved names), `description` (the lead under the title, the index card and the meta description) and
  an integer `order`; optional `draft`. `src/docsCollection.ts` is the one query — draft-filtered in
  production, sorted by `order` then title, failing on a duplicate slug — shared by the index, the pages
  and the Files rail.
- **Chrome and styles:** inside the IDE shell with the blog's geometry, no tab strip; the Docs rail row is
  selected on the index and every page, and the Files rail lists the docs. Pages reuse the blog's index,
  card and prose classes (Shiki code blocks included) rather than a parallel set. They are not wrapped in
  `.blog-post`, so an install link in a doc never reports the `blog_post` location; they carry no install
  picker. Relative links on a doc page must resolve to a built file (`validateBuild`). Doc images are
  not supported yet: there is no `images/` route for docs.
- **The extension docs are two pages**: the authoring guide (`/docs/build-an-extension/`, the entry URL
  the app and the showcase link to) walks through the published sample, and the reference
  (`/docs/extension-reference/`) lists the manifest, both descriptors, the shared modules, the build
  command and the install states. *Why two:* the walkthrough stays readable while every rule has one
  findable place; the guide links into the reference's sections rather than repeating its tables.
- **Their source of truth is the sample and the SDK as built, not the contract's prose.** The guide
  walks through `extension-examples/palette` (`@thinkrail/example-extension-palette`,
  [[module-extension-examples]]) and states what [[module-extension-sdk]] and the host
  ([[module-thinkrail-extensions]] § Installed extensions, [[submodule-server-extensions-installed]]) do.
  Code is shown, never paraphrased: every fenced block carries a `<!-- guard: … -->` comment (emitted as
  an HTML comment, invisible), and `src/docsGuide.test.ts` reads the sources by relative path at test
  time — the `fonts.test.ts` pattern, never an import — and fails on drift:
  - `file` blocks equal a whole sample or SDK file; `excerpt` blocks are a contiguous, dedented slice of
    one; the `package-json` block is the sample's whole `package.json` made portable — every field in
    file order and formatting, except that each `catalog:` range is the root catalog's pin, the one
    `workspace:` range (the SDK) is `~<API>.0` (the SDK's major.minor is the API; its own version is a
    placeholder until the first release) and `publishConfig` has no `provenance` (npm refuses it outside
    a trusted CI) — so an outside author can `npm install` it as shown; accepted by `extensionManifest.ts`;
  - the `tree` lists every non-test source under the sample's `server/` and `web/` and the manifest's
    built files; `shell` commands use the sample's scripts and packages, and every
    `thinkrail-extension build` option either page names exists in the SDK's `src/cli.ts`;
  - the reference's tables and lists match the SDK's `MANIFEST_KEYS`, the CLI's options, default
    entries and exit codes, and — for everything an author builds against — the **frozen API snapshot**
    `packages/extension-sdk/api/<API>.api.md` ([[module-extension-sdk]]): `ServerExtension`,
    `ExtensionSessionServices`, `ToolRenderProps`, `ToolRegistrationOptions`, `WebExtension`, and its
    runtime exports (every module in order with every name, also checked equal to
    `assets/shared-modules.json`). The snapshot, not the in-repo `extension-api` source, is the source
    of truth because it is the surface the SDK release promises; its `manifest-cases` block uses
    `manifestCases.json`'s shape and holds under the site's validator;
  - the reserved package names (the `thinkrail-extensions/` folders, each checked against its
    descriptor's `name`, plus the host's `HOST_BUILTIN_EXTENSION_NAMES`) on both pages, the host-owned
    tool names the guide quotes, which card draws a call (the app's tool registry and web loader), the
    descriptor fields an installed server half may not declare and the loader's descriptor messages, the
    order in which subagents load `childExtensions`, the install details (`PI_OFFLINE`, the npm command,
    relative folders, pinned updates), the SDK as a dev dependency with a type-only server import, the
    load timeout and its message, the `~<API>.0` SDK range, the tool,
    setting and utility classes it quotes, the SDK's Node floor and the API version are read from their
    sources; a manifest `image` may be mentioned only where the manifest fields are described; and every
    `#fragment` link resolves to a heading.

  The author guide `content/docs/DOCS.md` lists the guard kinds. A change to the sample, the SDK or the
  contract updates these pages in the same change; the failing test names the block.
- `catalogKeyword` (`src/extensionCatalog.ts`) is a copy of `EXTENSION_KEYWORD`; `extensionCatalog.test.ts`
  reads `packages/extension-api/src/manifest.ts` at test time and fails when they differ.
- **Doc styles beyond the blog's:** inline code on doc pages may break anywhere (long package names and
  specifiers would widen a phone layout), tables scroll horizontally inside their own box, and code
  blocks use a tab size of 2, because the sample's files are indented with tabs.

## Extensions page and catalog

`/extensions/` showcases installable ThinkRail extensions, and the site publishes the catalog behind it
— `https://thinkrail.ai/extensions/catalog.json`, the file the app's Discover tab also reads. The schema and the
listing rule (every npm package whose latest `package.json` carries the `thinkrail-extension` keyword
and a valid manifest; nothing reviewed, hidden or marked) are owned by [[module-thinkrail-extensions]]
§ Installed extensions; this module owns how the file is built and shown.

- **Catalog builder** (`src/extensionCatalog.ts`): npm registry search for `keywords:thinkrail-extension`,
  250 per page while below the total, never at or past offset 5000 (the registry stops paging there;
  beyond it the build logs and lists the first 5000), deduplicated by name; then each candidate's
  `/<name>/latest` document, eight at a time. A candidate is listed only when that document still names
  the keyword and has a valid manifest. `publishedAt` is the search hit's `date`: the full packument
  would give the exact version's time but can be megabytes per package. `author` is the package
  `author`'s name (email and URL stripped) or else its first maintainer; `repository` is normalised from
  npm's string, shorthand and object forms (`git+`, `git://`, `ssh://`, `git@host:`, `github:` /
  `gitlab:` / `bitbucket:`, bare `user/repo`) to an `https:` URL or dropped. A manifest's `image` is
  never copied (see *No third-party images* below). Text is whitespace-collapsed and capped (title and
  author 100, description 400 characters) so one package cannot bloat a file every app downloads; the name
  (at most 214 characters) and the version (semver, at most 256) carry npm's own bounds, so a candidate
  outside them is not listed. The builder produces every URL-shaped field from validated parts —
  `install` is `npm:<name>`, `npm` is `https://www.npmjs.com/package/<name>`, `repository` an `https:` URL
  without credentials — and `catalogErrors` enforces the same shapes and bounds on the built file.
  Entries are sorted by name; optional fields are omitted, never null.
- **Delisting is a commit to `extension-denylist.json`** (`{ "packages": [{ "name", "reason"?, "date"? }] }`,
  parsed strictly by `src/extensionDenylist.ts`: an exact package name, an optional non-empty reason and
  a `YYYY-MM-DD` date, no other keys, no duplicates — a malformed file fails the build). The builder drops
  a listed name before fetching its `package.json`, for the npm and the sample source alike; the npm
  build logs it as `not listed: <name>: on the site's denylist (<reason>)`, so the delisting is visible
  in the run log;
  the push of the commit deploys the shorter catalog at once. Any maintainer with merge rights edits it
  through an ordinary PR that says why (in `reason` or the PR). *It is not a review:* every other package
  is still listed unchecked, and a denylisted package stays on npm and installable by its `npm:` source.
  It is for a package reported as malicious, abusive or impersonating after it was listed; an author who
  wants to be removed publishes a version without the keyword. Exact names only — a scope or pattern rule
  was rejected until a real case needs one.
- **Manifest rules are copied, not imported** (`src/extensionManifest.ts`): the site must not depend on the
  app, so it keeps its own copy of the host's rules ([[module-extension-api]] `./installed`), reading a
  whole `package.json` as the host does. Its tests run the host's table of manifest cases, read at test
  time from `packages/extension-api/src/manifestCases.json` by relative path (the way `fonts.test.ts`
  reads the app's typography), so a divergence fails here; the host's validator is the authority.
- **Failure policy — the first build-time external fetch.** `EXTENSION_CATALOG_SOURCE` selects the
  source (`src/extensionCatalogSource.ts`, memoised so the page and the JSON endpoint share one fetch):
  - `npm` (production `site.yml` only): any registry failure — a network error, a non-404 error status
    after three attempts on 5xx/429, an unexpected search body — throws inside `astro build`. The job
    fails before deploying, Cloudflare keeps serving the previous deployment, and the run shows as
    failed. A 404 for one package is an unpublish between search and fetch, not a failure. `site.yml`
    also fails a build whose page does not say `data-catalog-source="npm"`, so production can never ship
    sample data.
  - unset or `sample` (local dev, tests, CI and PR previews): the builder replays recorded registry
    responses (`src/fixtures/npmRegistry.json`) through the same code, so nothing depends on the network.
    The page then shows a **Sample data** banner and the preview comment labels the link, so a fixture is
    never mistaken for the live list. Rejected: an empty catalog for previews — it would leave the
    card UI unreviewable.
  - *Why a fetch at build time and not in the browser:* the page reads complete without JavaScript and
    the app and the page see one validated list; the app never queries npm itself.
- **Hourly rebuild.** `site.yml` runs on `17 * * * *` so a new package is listed within about an hour. A
  scheduled run deploys only when the commit or the catalog differs from what is live, and never while
  a rollback is in effect (§ Scheduled runs and rollback). The check compares the live deployment's
  commit as well as its catalog because a scheduled run can replace a pending push run in the shared,
  non-cancelling `site-deploy` group, and must then deploy that push's commit.
  `/extensions/catalog.json` is served `Access-Control-Allow-Origin: *` with a five-minute cache
  (`public/_headers`).
- **Showcase page** (`src/pages/extensions/index.astro`), rendered statically from the catalog: a card per
  entry with title (or name), name and version, description (clamped), author, `Agent tools` for a server
  half and `Chat cards` for a web half — halves, not tool names, which live in code the site cannot run —,
  the `npm:<name>` install source with the site's `data-copy` button, and npm and repository links (the
  repository with `rel="ugc nofollow"`, since it is unreviewed). One hint line says to install from
  Settings → Extensions → Discover, or to paste the source into Install from a link… there (into Add
  extension on an older app without Discover). The page
  always states that listings are automatic, unreviewed and subject to delisting, and links the guide; an
  empty catalog shows an empty state inviting the first extension. The Files rail shows `README.md` (the
  page) and `catalog.json`. The page cannot know a visitor's ThinkRail version, so it does not mark
  listings built for a newer extension API; the app's Discover tab does.
- **First-party output checks never read catalog-supplied text; catalog text is validated by its own
  rules.** `validateBuild`'s text checks — the forbidden artifact markers (`lovable`, the Google Fonts
  hosts, …), the absence of tracking loaders, the header install panel, the React-island ban, local-link
  existence — exist to catch the site's own regressions. Listings are unreviewed, so if those checks read
  card text, anyone could publish a package whose description says `Lovable integration` and block every
  push, manual and hourly deploy until a maintainer edits the denylist. Rules:
  - The showcase marks its catalog-supplied region as the element `<div class="ext-grid"
    data-catalog-entries>`; it encloses exactly the rendered cards, which are the only place an entry's
    fields are interpolated (text, `data-extension-search`, the Copy button's `data-copy` and
    `aria-label`, the links). The marker cannot be forged: Astro escapes `"` in text and attributes alike
    (and `<` in text, though not inside attribute values), so the quoted start tag cannot come from author
    text. `validateBuild` finds the region's end by tokenizing it as markup — quoted attribute values are
    consumed whole, so a `</div>` inside `data-extension-search` closes nothing — and removes the region
    from `extensions/index.html` before every owned-content check; `extensions/catalog.json` is wholly
    catalog-supplied and gets only `catalogErrors`. A region that does not tokenize, or a second region,
    fails the build and nothing is removed.
  - The region is validated separately (`validateExtensionsPage`): one card per entry on the whole page
    and none outside the region; only the template's elements and attributes (no `<script>`, `<img>`,
    `<iframe>`, `<link>`, `<style>`, event handlers or ids — which also proves escaping held); every
    `href` an entry's `npm` or `repository` URL or an `#i-…` sprite reference, every `data-copy` an
    entry's `install`.
  - Author text added anywhere else (for example the `<head>`) is outside the region, so the owned checks
    read it. The recorded sample (`src/fixtures/npmRegistry.json`) keeps a hostile entry,
    `thinkrail-ext-lovable.fonts.googleapis.com`, whose fields carry every trigger — the reviewer's
    `Lovable integration for ThinkRail` description, the loader attributes, `<astro-island>`, an `<img>`,
    local `src`/`href`, forged region tags — so every sample build proves the rule end to end and fails if
    a template change lets catalog text out of the region. Preview pages show it under the Sample data
    banner.
- **No third-party images** (decision reversed on the #1433 review): an author-chosen image URL makes
  every visitor's browser — and, in Discover, every app — request a host the author picks, exposing their
  address. The catalog carries no `image` (`catalogErrors` rejects the field, so `validateBuild` fails a
  build that emits one), the page renders none, and `validateBuild` fails an extensions page with an
  `<img>` from another origin outside the catalog region and any `<img>` inside it. Rehosting images at build time was rejected: the site would serve
  unreviewed third-party content from its own origin. No third-party script is ever loaded.

## Discovery and assets

One apex `robots.txt` allows the public site and points crawlers at Astro's generated sitemap. The
sitemap derives from the same static route build and therefore covers `/`, the blog index and published
posts, the docs index and published docs, `/extensions/`, and `/vibecoding/`; `/agentic-development/` and `/agentic-ide/` are filtered out of the
sitemap because they canonicalize to `/vibecoding/` (see [[submodule-website-vibecoding]]). Previews keep production
canonical URLs and do not become a second search identity.

`public/_redirects` maps `/discord` to the community server invite, so `thinkrail.ai/discord` is the one
Discord link the site, blog posts, README, and app use — a rotated invite is a one-line site deploy, never
an app release. `validateBuild` fails a build that drops it. Discord links are ordinary navigation.

`public/favicon.svg` is the IDE-shell landing/blog tab icon: a rounded tile in the brand primary green carrying the
**header wordmark's TR mark** (same `viewBox` + paths, not redrawn) in black, centred with balanced
padding for legibility at tab sizes. `BaseHead` wires it via `<link rel="icon" type="image/svg+xml">`,
next to two raster fallbacks for clients that skip SVG icons (Safari 18 and earlier, tools and feed
readers that only fetch `/favicon.ico`):
- `favicon.ico` (48/32/16);
- a 180 px `apple-touch-icon.png` filled with the tile green, because iOS masks its own corners.

`scripts/generate-favicons.ts` (`favicons:generate`) renders both from `favicon.svg`. They are committed
rather than built, since rasterizer output is not byte-stable across platforms. The RSS channel names
the touch icon as its `<image>`. The build check fails when either file or the landing/blog links go
missing.

`public/og.png` is a capture of the site's own hero inside the IDE shell (dark theme, Landing
selected, terminal install transcript finished, worktree note visible). The transcript in the
`features/agent-chat.md` section is from a real `pi` session captured in the app while it worked on
this repo. Re-capture: `astro preview` the built site, view it at a 1200×630 viewport with
deviceScaleFactor 2 (dark theme), wait for the terminal replay + the rail note (~7s), screenshot the
viewport, and downscale the 2400×1260 capture to 1200×630.

`public/vibecoding/` owns that route's distinct favicon, 1200×630 Open Graph image, and gradient
wordmark. Their public URLs remain under `/vibecoding/`, while Vite-generated chunks stay under the
site-wide `/_astro/` root because one Astro base serves all route families.
