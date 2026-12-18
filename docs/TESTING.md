# Testing

Use unit tests beside implementation, language-local integration tests where appropriate, and shared synthetic fixtures for cross-service tests.

| Scenario | What to verify |
| --- | --- |
| Missing, stale, or out-of-order feed updates | Data age stays truthful and routing falls back predictably |
| Overnight trips and calendar exceptions | Correct service day and stop order |
| Tight transfer or missed vehicle | Meaningful alternative and stable reroute guidance |
| Unknown rider profile | Reasonable default walking time and core routing with learning off |
| Learning disabled or permission revoked | No new personalized observations and a usable trip flow |
| Hebrew, English, and mixed direction content | Legible layout, useful focus order, line numbers, labels and motion settings |
| Weak signal during active navigation | Visible degraded state and actionable next step where available |

For the pilot, record prediction error by forecast horizon, fallback coverage, route candidate quality, and observed catchability. Sample across modes, directions, and times of day. Agree thresholds and log test evidence before release.
