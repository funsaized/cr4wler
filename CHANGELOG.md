# Changelog

## 0.5.0 — Point at a word

- The playground starts on a letter the spider can eat, even on a small screen. Both demo pages share Settings, Pause and Restore. Summon stays in reach deep in the archive.
- Follow my cursor takes the word under the pointer. It leaves gaps and old bites alone. A wrapped word can yield just the character you point at.
- The spider skips transparent text and live announcements. A mark follows its word through hiding and resizing. Editing a marked source frees a slot even at the 512-mark limit.
- The popup recognizes an existing playground visitor. It closes once the page confirms a launch, including on ordinary HTTP pages and sites that require Trusted Types.
- The extension runs without a background script. Four test pages now live only on the local dev server.

## Chrome Web Store publication

cr4wler is now available on the [Chrome Web Store](https://chromewebstore.google.com/detail/cr4wler-%E2%80%94-a-little-web-mi/bnocpddjakljegjfehmjcpjbbilonmnf). Store installation is the recommended path; the GitHub release ZIP remains available for manual installation. See [Install and upgrade](README.md#install).

## 0.4.1 — first public preview

Experimental GitHub prerelease. The existing package, lockfile and Chrome manifest all use `0.4.1`; this first tag preserves that version. Install the release ZIP unpacked in a permitted Chrome profile. See [Install and upgrade](README.md#install).

- Three procedural spider species, typography hunts and reversible text, image, card and rule treatments.
- Toolbar activation, per-tab settings, cursor guidance, bounded edge scrolling, Pause/Resume and Restore/Escape.
- First-use guidance, origin-local preferences, keyboard controls and reduced-motion behavior.
- Bounded discovery, geometry reuse, persistent marks and cleanup that preserves page/user edits.
- Bundled playground and synthetic fixtures; automated browser, installed-extension and native-popup checks.
- Inline animated README demo, original normal-speed video, deterministic installable ZIP and SHA-256 checksum.

The extension uses only `activeTab` and `scripting`, with no permanent host permissions, runtime network services or saved site content. See [Privacy](PRIVACY.md).

### Known limits

Dense mixed scroll/resize/zoom workloads still have roughly 100ms frame tails on the tested SwiftShader executor, despite 35–43% less measured surface CPU work. This is not steady 60 FPS or representative-GPU certification.

Native background suspension, same-ID changed-bundle updates, physical touch devices, representative GPUs and full-cap/indefinite active-session memory remain unverified. Native 100%→110% zoom was checked locally; the five-minute, 129-mark retention check supports bounded cleanup stabilization only. See [Testing](docs/TESTING.md) and [Performance](docs/RUNTIME-PERFORMANCE.md) for evidence and manual checks.

The initial GitHub preview shipped as an unpacked ZIP; Chrome Web Store availability is noted above. Browser policy can block unpacked extensions, and restricted pages cannot host the effect.
