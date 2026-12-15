# Authored coverage (report only)

The reporter measures all authored application/runtime code: src/app.ts, src/model.ts, src/core.ts and server.mjs. It instruments TypeScript before transpilation and preserves counters from each isolated VM context using matching raw IDs. Generated JS, test files, developer build tools and assets are not authored app runtime. This uses real app/geometry code with explicit DOM/Canvas/storage doubles; the shipped server handler uses scoped fixture files and a synthetic HTTP boundary (no listening socket). Browser rendering, device/input fidelity and real HTTP transport are not claims of this suite.

Use Node 24.20.0: npm ci --prefix coverage-tools --ignore-scripts --no-audit --no-fund; npm run --prefix coverage-tools coverage. Existing Verify and deploy Claywell remains unchanged and independently runs the shipped model suite. The new workflow reports coverage without a threshold; it does not deploy.

The expanded suite measures 106/106 lines and 233/236 branches (98.73%).
It covers keyboard stamping and misses, orbit versus carve gestures, history
at both limits, startup and model defaults, and explicit/default/environment
preview settings. An optional raw coverage map can be saved by passing an
output filename to the reporter.

The three unhit alternatives stay in the denominator: the sculpt helper's
second no-hit check after its callers already check for a hit, a short-circuit
alternative in the keyboard stamping condition, and the preview's second
root containment check after path filtering.
