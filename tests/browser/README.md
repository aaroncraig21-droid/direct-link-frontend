# Dashboard browser checks

The CI job starts the production Next.js build on the runner. Each scenario gets a fresh Chrome context. Requests outside the loopback origin fail the test. Every API response comes from the test fixture, including write confirmations. The suite uses fictional office and constituent records. The Senate, district, statewide-only and overview JSON files are examples from the Flask test client on the combined development branch.

The suite runs at 1366, 390 and 320 CSS pixels. It exercises touch navigation, keyboard focus, historical and current counts, closed-pilot restrictions, publication retries, the constituent comparison and edits made in competing tabs. It also checks that House staff see no ranking or breakdown at four district participants, see results at five and six, and can read the roll call in all three cases. A pre-vote score and a current tally must each meet the minimum, even on old responses. The suite checks for sideways scrolling. A successful workflow retains screenshots for seven days for visual review. A phone-width browser cannot validate a physical phone keyboard or replace a volunteer session.

## Run on a development machine

Use a clean checkout, Node 24 and installed Google Chrome. Keep the API origin below when building. The test blocks all other origins. The temporary dependency directory keeps the app lockfile unchanged.

~~~sh
npm ci
NEXT_PUBLIC_API_URL=http://127.0.0.1:3747/api/v1 npm run build
qa_dir="$(mktemp -d)"
npm install --prefix "$qa_dir" --no-fund --no-audit --ignore-scripts --no-save playwright-core@1.56.1
NODE_PATH="$qa_dir/node_modules" DLS_SCREENSHOTS="$qa_dir/screens" node --test tests/browser/*.test.mjs
~~~

The HTTP fixture exercises interface behavior. Run the paired backend suite separately to verify authorization, storage, revision conflicts and aggregate counts against SQLite. The browser suite never needs test credentials, a deployment or a running production API.

## Standalone phone rehearsal

From the frontend root, run `node tests/phone/build.mjs /absolute/output/DLS-Phone-Rehearsal.html` after installing the locked dependencies. Use a writable output directory and open the resulting HTML in a JavaScript-capable browser. No server, account or installation on the phone is required. The production bill panel, office editor and survey page use a test-only in-memory API in this build. The content policy disables network connections and the test fails on an external request.

The selector covers closed-pilot privacy, statewide and small-district results, a constituent comparison, a survey retry, an interrupted office confirmation and the House participation minimum. Exercise seven includes a late fifth response that changes the current count without unlocking a historical score. Only use fictional entries. Reopen exercise resets the unsaved form. Reloading the whole file resets the session. The pass and issue buttons let a person record observations while the file is open. Automated test selections are synthetic and do not count as volunteer results.

The browser command above also compiles and exercises this file at 320, 360, 384 and 412 CSS pixels. It checks touch targets, rotation, a reduced-height viewport, retries, private data remaining in memory and a fresh start. The builds use the webpack and minifier versions packaged with the locked Next version. The Next dashboard suite uses the locked axe-core package to check the seven captured states at each original width. Screenshots and automatic rule checks alone cannot establish accessibility or verify a physical keyboard.
