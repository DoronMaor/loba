# Product requirements

loba serves riders in Israel who need to know when to leave, what they can realistically catch, and how to recover when transit changes. The primary journey starts with a destination and continues through arrival.

## Proposed first release

| Rider task | Acceptance criteria |
| --- | --- |
| Decide when to leave | Nearby stops show upcoming departures, their time basis, and live-data freshness. |
| Choose a route | Results show realistic arrival estimates and meaningful alternatives with visible walking and transfer trade-offs. |
| Board and transfer | Active guidance identifies the next action, boarding stop, and connection status. |
| Recover mid-trip | Expired predictions fall back visibly. A threatened connection triggers a reassessment and a clear next action when supported. |
| Use the app in Hebrew or English | Search, time and stop information, and navigation work in both layouts, including mixed-direction text. |

Core constraints include low interaction cost, high information density, and intelligent routing defaults. The rider should never need to configure a walking speed or a transfer-risk setting. Personalized learning starts disabled, and the default routing experience must work without a learned profile.

Private pickup and drop-off are part of the product vision. Confirm release sequencing after the base transit journey is validated. Payment, referrals, account sync, more languages, and expanded offline coverage remain open scope decisions. Nationwide coverage is a goal. Pilot boundaries depend on feed quality and field tests.

## Measure in pilot

Measure trip-search completion, prediction error by time horizon and mode, availability of sufficiently fresh observations, observed connection outcomes, and trip recovery success. Set launch thresholds from pilot baselines. Do not count a scheduled fallback as a successful live prediction.

[Defining a Transit App](https://chatgpt.com/c/6b204a82-21a8-83ed-b6f7-424e09ec32a2)

## First trip in practice

1. The rider opens Home and sees nearby departures. With location unavailable, the rider can search for and choose an origin.
2. The rider chooses a destination. Loba proposes a journey and shows alternatives when the differences could change the rider’s decision.
3. The rider starts a trip and sees what to do now, where to do it, and when the next action matters.
4. If a vehicle or connection becomes doubtful, Loba updates the guidance. If the feed goes stale, the timing display identifies the fallback.
5. The rider arrives, closes the trip, and returns Home.

## Release scope decisions

| Area | Proposed pilot boundary |
| --- | --- |
| Coverage | Publish the supported area and modes after testing the feeds and field routes. |
| Account | Make anonymous trip planning a pilot requirement. Treat cross-device sync as a separate decision. |
| Personalization | Preserve the opt-in design. Enable learning in the pilot only after verifying consent, data handling, and a measurable improvement over defaults. |
| Private mobility | Validate pickup and drop-off assumptions separately from the first transit-only trip. |
| Reliability | Assign measurable gates for freshness, ETA error, and successful trip completion after collecting the baseline. |

Before closing a pilot issue, attach the tested itinerary, feed state, expected rider decision, and observed outcome. For route quality, include at least one tight transfer and one case where the faster scheduled journey is less likely to arrive first.
