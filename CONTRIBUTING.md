# Contributing

Keep the spider playful and the page usable. A visit should end with the reader’s edits intact.

1. Work on a focused branch. Use Node.js 22.12+, `npm ci` and `npm run dev`. The demo and extension share one engine.
2. Reproduce the behavior on a synthetic page. Add a regression that checks what the reader sees or can do.
3. Follow [Testing](docs/TESTING.md) for checks, installation and packaging. Format only the files you changed.
4. Describe the visible change, why it matters and what passed or failed. Include a short recording for motion changes. Keep private content out of issues and recordings.

Keep the toolbar permission boundary and [privacy guarantees](PRIVACY.md). Copy text into the overlay only. Bound discovery, geometry reads and rendering. Preserve keyboard controls, manual scrolling, reduced motion and reliable restoration.

Shared wording lives in `src/vocabulary.ts`. Keep instructions literal and let the spider’s voice carry the jokes. Each activity gets a new line when the spider returns to it.

Report suspected privacy or security issues through the repository’s private reporting route if enabled, or contact the owner privately. Contributions are licensed under MIT.
