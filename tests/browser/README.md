# Dashboard browser checks

The CI job starts the production Next.js build on the runner. Each scenario gets a fresh Chrome context. Requests outside the loopback origin fail the test. Every API response comes from the test fixture, including write confirmations. The suite uses fictional office and constituent records. The Senate, district, statewide-only and overview JSON files are examples from the Flask test client on the combined development branch.

The suite runs at 1366, 390 and 320 CSS pixels. It exercises touch navigation, keyboard focus, historical and current counts, closed-pilot restrictions, publication retries, the constituent comparison and edits made in competing tabs. It checks for sideways scrolling. A successful workflow retains screenshots for seven days for visual review. A phone-width browser cannot validate a physical phone keyboard or replace a volunteer session.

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
