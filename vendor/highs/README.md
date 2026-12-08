# HiGHS WebAssembly

Vendored from the `highs` npm package, pinned to **1.16.0**.

- Upstream: https://github.com/ERGO-Code/highs-js
- Solver: https://github.com/ERGO-Code/HiGHS
- MIT licenses are included next to the runtime.
- Loaded only in the durability planning Worker after the user requests a proposal.
- The WASM and loader are served locally and content-versioned by the release build.
