# Testing

Point at a word, let the spider take it, edit the page, then press **Esc**. The original word and the edit should both be there. Reproduce problems on synthetic pages. Never record private content.

## Run the checks

Use Node.js 22.12+, npm, Python 3, Chromium and FFmpeg. Headed Linux checks need Xvfb. The browser checks choose free ports, so the dev server can stay open.

```sh
npm ci
npx playwright install chromium
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:extension
xvfb-run -a -s "-screen 0 1280x900x24" npm run test:popup
npm run package
```

- `npm test` runs geometry and Chromium regressions with mocked Chrome APIs. Coverage includes adjacent words, blank space, protected regions, edits, scrolling, repeated activation and reduced motion. Stress cases fill 512 marks and take 80 image samples. Only 72 visible marks use DOM elements. The rest share one canvas.
- `test:extension` loads the actual MV3 bundle, checks denial before a toolbar gesture and drives light and dark fixtures with real pointer events. It opens the popup page in a tab.
- `test:popup` exercises the native toolbar window. It checks launch acknowledgement, per-tab settings, first-use help, Pause, Restore, restricted-page retry and a demo that already has a spider.

The local server exposes `tests/fixtures/` at the root, including `/pointer.html`. These pages stay out of the website and ZIP. Use `?autostart=off` for controlled launches. Report policy blocks. Keep the manifest permissions intact. CI uploads the package, checksum and extension evidence from ignored `artifacts/`.

## Motion checks

Build once, then choose the affected interaction.

```sh
npm run build
node scripts/attack-check.mjs       # Aim, contact, interruption, settling
node scripts/idle-check.mjs         # Stillness, foot placement, interruption
node scripts/pursuit-check.mjs      # Reversal, pointer jitter, edge scrolling
xvfb-run -a -s "-screen 0 1440x1080x24" node scripts/recovery-check.mjs
xvfb-run -a -s "-screen 0 1280x900x24" node scripts/first-run-check.mjs
```

Recovery covers wheel, scrollbar, PageDown, nested scrolling and page scale. First run covers controls across ten phases per species, keyboard, touch emulation and preferences. Idle uses 26-second clips with seed 42 for Curious and 7 for Feral and Dreamy. Only the choice of gesture is seeded.

Use FFmpeg with the `setts` bitstream filter. Inspect normal-speed clips and screenshots in `artifacts/extension-evidence/`. Raw videos go in `artifacts/extension-video/` or the relevant check folder. Slow clips hold each frame three times as long without changing its pixels. Rings on fixtures mark input. Use `caret: 'initial'` for DOM comparisons.

For a desktop popup recording, set `CR4WLER_RECORD_DESKTOP=1` and `CR4WLER_DESKTOP_SIZE=1280x900` in the same IPC namespace as Xvfb. The optional `CR4WLER_CHECK_RELOAD=1` enables Developer mode in a disposable Chromium profile and checks the native popup after a runtime reload. A changed bundle needs its own update check.

Run `npm run perf:runtime` without video or screenshots. [Performance](RUNTIME-PERFORMANCE.md) explains the paired workloads and limits of the measurements.

## Check in a permitted Chrome profile

1. Load `dist/` unpacked. Open the toolbar, Summon, reopen, change settings, Pause and Resume. Repeated activation should leave one visitor. Try a fresh origin and a restricted page.
2. Scroll a nested container and the document. Resize, use browser zoom, switch tabs and return. Check fixed, sticky and transformed content. Marks should stay attached or release safely. Verify the page actually reports hidden before interpreting a background check.
3. Edit an input and page text. Enable reduced motion. Existing marks should remain and new hunts should stop. Use both Restore and Esc on separate visits. Check the edits survive with no extra page actions, requests or controls left behind.
4. Restore, update the unpacked files in place and reload the extension and tabs. Check the same ID, preferences and a fresh explicit Summon.

Touch emulation, page scale and software rendering leave physical touch, native zoom and hardware GPU behavior to check separately.

<details>
<summary>Reproduce the historical README clips</summary>

The [GIF](cr4wler-demo.gif) and [WebM](cr4wler-demo.webm) show one 25.44-second visit on a synthetic field-notes page. Feral and Curious take turns before Restore. The standalone build came from `d36583fb2beb488514b65e0027b257e5498848a3` with `playground.js` SHA-256 `45058fe51474ed95ca6b2cb16ba578e5fcda368dfc2703a1b4d72ecb56efe61c`.

The original capture used 1,412 timestamped PNGs at 1120×800. The GIF contains 424 frames and the WebM 636. Both use the original timing without interpolation. The historical review checked all output frames for corruption and verified exact article DOM restoration.

- GIF SHA-256 `1b593c09ed395b48f21a802f55e7eadb5fee175acd0152741e4ab55e40234e62`
- WebM SHA-256 `3bfc271884cdba683bd2aa1106336d7f1075a133c26eecdf8d67e4df8694ee06`

To reproduce the encodes with the retained timestamp-ordered PNG capture, put its `frames/` directory and `ordered.ffconcat` in `artifacts/readme-source/`. The original encoder was FFmpeg 7.1.5.

```sh
ffmpeg -f concat -safe 0 -i artifacts/readme-source/ordered.ffconcat \
  -vf 'fps=25,trim=end=25.44,setpts=PTS-STARTPTS' \
  -c:v libvpx-vp9 -crf 24 -b:v 0 -row-mt 1 -deadline good -cpu-used 2 \
  -an -r 25 -fps_mode cfr docs/cr4wler-demo.webm
ffmpeg -i docs/cr4wler-demo.webm \
  -filter_complex '[0:v]fps=50/3,scale=840:600:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle' \
  -loop 0 -final_delay 6 docs/cr4wler-demo.gif
```

</details>
