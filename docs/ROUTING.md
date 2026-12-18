# Routing and predictions

Generate diverse feasible candidates and rank by realistic arrival, connection reliability, and the cost of missing a leg. Preserve meaningful alternatives with explicit trade-offs. Include walking, waiting, boarding, transfers, and alighting when timing a journey.

- Use a conservative default walking estimate. With learning enabled and sufficient observations, adapt to the rider, terrain, crossings, and station access. Evaluate building-exit overhead as a separate estimate. Avoid treating noisy indoor positions as observed walking speed.
- Estimate catchability from the joint uncertainty in arrival at the boarding point and vehicle departure. Consider the time to the next viable connection when assessing a missed leg.
- Use live arrivals when sufficiently fresh, then fall back to supported historical estimates or schedules with provenance. Validate calibration before showing numeric probabilities.
- Reassess when the rider deviates, a connection becomes unlikely, or service changes. Suppress duplicate or oscillating reroutes. Tell the rider what changed and what action to take.
- Represent private pickup/drop-off as journey legs with explicit handoff locations and timing assumptions.

Benchmark OpenTripPlanner and a Go RAPTOR prototype on the same origin/destination pairs, times, and disruption scenarios. Compare candidate diversity, missed viable routes, p95 latency, memory, and ranking quality. Record the routing engine decision after evaluation.

[Tech stack discussion](https://chatgpt.com/c/6b22f138-19b0-83eb-b8f4-475024e26483)
