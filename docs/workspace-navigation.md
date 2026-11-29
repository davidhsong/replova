# Workspace navigation measurements

The baseline was production commit `5f2e528`. The updated app was commit `1574e3a`. Both ran as optimized Next.js builds with the same local database and Auth fixture, one Growth workspace, one location, and no feedback. Chromium used a 1440 × 900 viewport with reduced motion and an unthrottled loopback network.

The table shows medians. Each pair gives the baseline followed by the updated build. Cold feedback measures first contentful paint. Warm feedback starts at the link click and ends at a visible loading indication or a changed page title. The usable measurement waits for the destination heading and, on Settings, the reply-delay control. HTTP request counts include Auth and PostgREST traffic observed up to that point, including prefetch.

| Route | Samples per build | Visible feedback (ms) | Usable (ms) | Auth requests | Database requests |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cold Overview | 1 | 900 → 600 | 1,090 → 697 | 2 → 6 | 12 → 8 |
| All warm dashboard transitions | 12 | 94 → 10.5 | 127 → 114 | 2 → 2 | 6.5 → 5 |
| Overview | 3 | 113 → 9 | 126 → 109 | 2 → 2 | 7 → 7 |
| Feedback | 3 | 116 → 112 | 128 → 114 | 2 → 2 | 6 → 6 |
| Playbooks | 3 | 94 → 12 | 101 → 129 | 2 → 2 | 4 → 4 |
| Settings | 3 | 32 → 7 | 243 → 114 | 6 → 2 | 11 → 4 |
| Resources to homepage | 3 | 97 → 153 | 135 → 215 | 0 → 0 | 0 → 0 |

Each build ran one initial circuit followed by three measured warm circuits. The longest updated warm transition in this run took 283 ms to reach usable content. Settings now reads the account and reply settings on the server and shares ownership reads within a render. An earlier candidate with a loading boundary on the whole dashboard delayed otherwise fast transitions. The rail now provides immediate link feedback, with a dedicated loading boundary for the slower provider settings page.

The public page had no Auth or database traffic in either build. Its three timing samples varied with the run. An earlier run of the updated app measured 46 ms to visible feedback and 64 ms to usable content on that route. The single cold entry also includes concurrent work triggered by the initial route and prefetch.

To repeat the measurements, run `node tests/local/pilot.local.mjs --profile-navigation` with the local pilot test prerequisites. Add `--workspace-checks` to exercise desktop and mobile navigation, tenant-scoped chat, and anonymous feedback after measuring.
