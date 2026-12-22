# B · Signal Index

**A departure board you carry from the curb to the exit.** [Interactive, offline prototype](concept-b.html) · [Zoomable storyboard](concept-b.svg). In HTML use English / עברית, the bottom action, Back, the screen selector, or the missed-connection disclosure. The board shows the seven English stages and a separate Hebrew boarding composition at the same scale. No product feature is implemented.

## Why try it

For a rider looking up from a phone at two buses numbered 5, *“5, Savidor Center”* is the brand experience; a large ring or a card saying “Bus” is not. A fixed clock column helps compare possibilities; once a rider commits, a sign face puts **line + signed destination** in the same place across the trip. A return to the map remains a useful secondary action in production, not the default reading surface or an additional renderer here.

| Stage | What changes and why |
|---|---|
| Home | A station masthead and one scheduled departure lead. Saved Work sits **outside** that departure board: a saved place is not a timetable entry. |
| New Ride | A single origin-to-destination rail holds the two stops. Home/Work/private controls, searches and field editing remain in the real app; this fixed-fixture prototype shows the filled form only. |
| Comparison | One clock rail, one service/tradeoff rail, one sample-fare rail; all three options remain visible. Black selection edge means **opened for preview**, not recommended or guaranteed. The 50-minute option is not the fastest. The two other options are comparison fixtures, not invented complete trips. |
| Boarding | Headsign dominates; match the line **and** destination against the vehicle. The labeled boarding place and scheduled clock are distinct. No guessed platform, service ID or direction. |
| Transfer | The end of the first service, walk to the second, and next boarding are adjacent. The six-minute walk consumes the full 08:24–08:30 gap. No “run,” recommendation or predicted catch. If missed: check the station board; the comparison action reopens the planned alternatives, not an invented replacement service. |
| Active | “Exit at HaKomemiyut,” not “Enjoy the ride.” The R1 service identity remains familiar, but no count of remaining stops or time-to-alight is invented. |
| Exit | The planned station and 08:55 clock precede the 5-minute final walk. The prototype never turns a scheduled time into “get off now.” |

## What the research changed

- **Linear:** equalize alignment, not visual weight. Time and fare occupy stable positions; make the odd transfer risk loud. Reject desk-density and hover dependence.
- **Apple:** one decision per state, not one grey design for everything. Reuse the identity across curb and onboard while changing what dominates. Reject glass over the map.
- **Stripe:** put the consequence before commitment. Green previews an option; it doesn't buy a ticket, promise a connection, or authenticate a live prediction.
- **Work & Co:** carry information across physical surfaces. The digital sign hands off to the real headsign; walking is a *seam between two stops*, not a decorative icon.
- **Clay:** signature is the signed-service block, not an illustrative mascot or motion effect. Saturated destination faces belong only where service identity matters.
- **Israeli transit:** real artwork distinguishes bus and light rail; mainline train stays navy in app contexts. The local fixture supplies the signed directions. In production, use a supplied headsign and locale-specific stop names only; a leg's final stop is not automatically its headsign.

## Where this would fail

It is weaker than a map-first concept if the problem is *where to stand* rather than *what to board*. Keep a real station/line map one deliberate action away; don't draw schematic segments as geography. The long dark sign face costs vertical space at enlarged text. Let hierarchy compress or scroll rather than truncating places, shrinking fonts or pinning controls over content. Keep nearby alternatives discoverable for a stranger, privacy controls of the current product, and a clear route to End ride without converting Profile into a destructive action. These are proposed production contracts, not all interactive in this seven-state sample.

## Proof before implementation

1. Show two opposite-direction vehicles with the same number. After a two-second glance ask for line, signed destination and boarding location. Test both locales and challenge results that are correct only when color is available.
2. Give a rider an arrival deadline and a no-transfer preference. Can they choose among 08:52 / 09:00 / 09:05, identify the zero-slack journey, and explain a feasible fallback without reading a “recommended” chip?
3. With R1, 08:55 and ₪8 inside a Hebrew paragraph, check visual and spoken order, a long Arabic/Hebrew place from the future backend, 200% system text, and one-handed Back. The prototype is bilingual only; official multilingual station naming depends on feed coverage.
4. Test stale, missing, cached and scheduled values independently. Unknown platform and ETA are not blanks the client may fill. The prototype does not use location, sensors, network or prediction.
5. Dev baseline: comparison, handoff and exit data must come from typed adapters; do not infer transfer safety or terminal from components. No extra native map, focus-time poll, repeat vibration or screenshot cache required for this direction. Preserve current no-blank Back behavior.

**Artifact QA:** Local SVG was rendered with Inkscape and viewed as an eight-frame board. Both languages' seven-state HTML navigation, Back, jump, and transfer recovery were exercised in a DOM runner. Detected zero external asset requests. HTML uses embedded subsets of Loba's licensed Inter and IBM Plex Sans Hebrew, local station art, native controls, wrapping flow and logical alignment; licenses are in the HTML. The vector board uses local font fallbacks. No Android browser, native app, physical sunlight, 200% type, rider or TalkBack usability verification is claimed. No performance multiplier is claimed.
