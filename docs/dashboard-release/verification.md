# Regression evidence

## Scope and environment

The audit ran on Windows using a local optimized Next.js build, Chromium, disposable PostgreSQL, PostgREST, fixture Auth sessions and a local structured model transport. Each run applied the repository migrations in order through 071. The application server was restricted to loopback connections. Dynamic paths used actual rows owned by the synthetic workspace. The restricted recruiting page used a synthetic allowlisted account, and Studio used a cached synthetic channel with an expired connection.

| Check | Result |
| --- | --- |
| Repository test suite | 234 passed, zero failures or skips. Includes database migrations, permissions, account recovery, evidence, operational analysis, approval and workflow execution tests. |
| Review Center regression | Correct counts and 90-day average over 1,205 reviews, zero results for an unauthorized owner, defined empty aggregates, paid-plan intelligence and denied direct authenticated RPC access. |
| Assistant and preview regression | Seven focused shell and public preview tests passed after deferred chat loading. |
| Static checks | TypeScript and ESLint passed. The optimized Next.js build completed against fixture configuration. |
| Migration verification | All migrations through 071 applied in the local HTTP and database fixture. The legacy schema-audit consistency command passed. Hosted drift requires a separate comparison. |
| Dashboard paths | 34 file-backed routes and five compatibility views. All 27 baseline routes remain. Review Requests returned its documented redirect to Command Center. |
| Responsive coverage | 39 entries at six widths, 234 viewport captures. Every sampled document fit its viewport. Dense tables can scroll within their labelled regions. |
| Accessibility | 78 desktop and phone scans passed after the legacy overview tab fix. All targeted routes returned the expected destination with zero uncaught browser errors. The legacy overview's six captures and two scans come from its post-fix production-build rerun. |
| Full operational lifecycle | Three anonymous pickup complaints led to one evidence-backed issue, a versioned procedure, a reviewed proposal and one assigned task. The owner completed the task in the procedure editor. Command Center displayed the recorded before sample of 3/171 and the after sample of 0/1 with a limited-sample qualification. Opening the original source succeeded for its owner and returned 404 to the second workspace. |
| Preference and consent interactions | Required terms retained keyboard focus and required agreement. The owner saved a low-rating alert threshold at the selected location and saw the Agency gate for report branding. |
| Authentication and public preview | Saved and anonymous session entry, both supported email-link handoffs, return paths, Billing navigation, device instructions and public dashboard previews passed in Chromium. |
| Device setup | The optimized-build rehearsal passed packaged and blank setup, QR content, expiry, refreshed handoff, single-use confirmation, wrong tenant and wrong tag, first-location creation, NFC permission fallback, one device record and correct attribution of the first anonymous response. |

## Runtime observations

The full matrix observed a median of **1.69 seconds** and a maximum of **2.89 seconds** from direct navigation to network idle. The legacy overview later took **9.59 seconds** as the first measured page in a fresh build with another browser rehearsal running. The measurement includes the browser's idle wait, warm assets between routes, local fixtures and a shared development machine. Use production traces to establish a latency target. The machine-readable register includes transfer bytes, resource counts and repeated same-origin paths. Preloading, refresh attempts and separate HTTP methods can share a path.

The legacy Review Center previously sent individual review rows to the application for totals and averages. Once a location exceeded the API response limit, some legitimate reviews disappeared from the calculations. The new service-role SQL aggregates send one summary row. They use the existing location indexes and do not require a second copy of the reviews. The closed assistant previously mounted its client and requested starter suggestions during unrelated page loads. The matrix checked that those loads no longer issued that chat request. After opening, the panel retains its chat state when closed.

The visual review covered the desktop rail, the mobile navigation and horizontal tabs, compact analytical surfaces, the empty composer, list and detail views, record editors, charts, legacy screens and unavailable-integration states. The review fixed inaccessible metric help, an unnamed sentiment graphic, task-table structure, keyboard access to the scrolling competitor comparison, low-contrast procedure text and inactive tabs in the legacy overview. Required terms acceptance now uses a native modal. The lifecycle checks also open and dismiss the evidence inspector from the keyboard.

## Screenshots and raw results

[All original route screenshots](rendered-workspace.zip) · [Route measurements and accessibility results](routes.json) · [Findings and retest](findings.json) · [Lifecycle record](lifecycle.json)

The findings file records the remaining violations from the full matrix after the initial repairs, followed by the targeted retest. The archive includes the 234 route captures and four screenshots taken during the lifecycle test.

| Desktop | Tablet and phone |
| --- | --- |
| [1920 × 1080](screens-1920.jpg) | [1024 × 768](screens-1024.jpg) |
| [1440 × 900](screens-1440.jpg) | [768 × 1024](screens-768.jpg) |
| [1280 × 800](screens-1280.jpg) | [390 × 844](screens-390.jpg) |

[Investigation](lifecycle-investigation.jpg) · [Original evidence](lifecycle-source.jpg) · [Approval](lifecycle-approval.jpg) · [Measured outcome](lifecycle-outcome.jpg)

## Reproduction

Install the repository dependencies, the existing local pilot fixture tools, a Playwright Chromium binary and PostgREST. Set `PILOT_POSTGREST_IMAGE` to a locally available PostgREST image when using Docker. Select an unused set of three consecutive loopback ports with `PILOT_LOCAL_PORT` if running isolated rehearsals concurrently.

```powershell
npm test
npm run lint
npm run typecheck
npm run schema:audit:check
$env:PILOT_POSTGREST_IMAGE = 'postgrest/postgrest:v13.0.7'
$env:REPLOVA_SCREENSHOTS = 'tmp/release-final'
node tests/local/pilot.local.mjs --unified-workspace --release-audit
node tests/local/pilot.local.mjs --auth-and-preview --add-device
```

## Verification boundaries

The route screenshots are viewport captures. They do not show every possible dialog, customer record or permission state. Automated WCAG 2 and 2.1 A/AA scans cover the rendered desktop and phone states. Full assistive-technology certification, mobile Safari, actual NFC hardware, real vendor delivery, managed verification email delivery and production-scale query plans require further testing. The guarded hosted staging suite could not run because its dedicated staging configuration was absent. Earlier feature-specific browser results remain linked from their respective architecture documents. They are separate from this audit's newly executed tests.
