# Runtime performance

Measure the cost of a visit against the same page with no visitor. Run the [installed extension checks](TESTING.md) separately. The timing script injects the shared engine and instruments its work.

## Compare builds

Run without video or screenshots. Alternate old and new source directories on the same machine, browser, fixture and harness. The example compares the current build with the revision before 0.5.0.

```sh
npm run build
mkdir -p artifacts/baseline
git archive 7f9ef37 src | tar -x -C artifacts/baseline
RUNTIME_SOURCE=./artifacts/baseline/src node scripts/runtime-performance.mjs artifacts/before.json
npm run perf:runtime -- artifacts/after.json
```

Each run uses seed 42 and separate host and active pages. Each of two cycles includes eight seconds of hunting, five pointer visits, scrolling, appended text, resizing, page scale, Pause and Restore. Check the recorded source and harness hashes, work counts, effects and quality before comparing times.

- Compare the time spent in the frame callback with the time between displayed frames. The latter can include layout, paint and other browser work. Check the slowest frames as well as the 95th percentile.
- Input timing starts with the latest received event and ends when drawing returns. It excludes hardware input and GPU presentation. Text measurements include bounds and line rectangles.
- After Restore, check for zero owned roots, scheduled frames, scans, marks, targets, surfaces and detached controls. Check that the edit survived. Heap checkpoints alone cannot establish a leak or indefinite stability.

For longer runs set `CYCLES` and `HUNT_MS`. Use `TRACE=1` for separate diagnostic profiles, `HEADED=1` on a desktop or `URL` for a public, non-sensitive fixture with autostart disabled. Keep generated reports under `artifacts/`.

## Why keep the short-lived surface cache?

In the historical comparison of `7cc709a` and `2377324`, measuring shared paint properties once per refresh cut surface measurement time by 35–43%. Median measurement time during pointer following fell from 4.14 to 2.66 ms across six cycles per version. The slowest mixed frames still took about 100 ms on Chromium’s software renderer. These figures describe that experiment only. The [original report](https://github.com/funsaized/cr4wler/blob/23773248ace4c46a12b8a694b06ced31212d463a/docs/RUNTIME-PERFORMANCE.md) and [per-case data](https://github.com/funsaized/cr4wler/blob/23773248ace4c46a12b8a694b06ced31212d463a/docs/runtime-performance.json) include the environment and memory findings.
