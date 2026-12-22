# A / Fold Atlas

[Walk the seven stages (standalone HTML)](concept-a.html) · [Inspect the entire journey (SVG)](concept-a.svg)

**A place first. An action next.** Keep a quiet atlas above one short field note. Reveal enough geography to answer “where?”, then give space back to the decision. Home starts with the largest map; comparison gives most of its height to aligned arrival, service, tradeoff and fare; the exit gives it to the station name. This is not seven pages with seven card collections.

## The interaction

Open the HTML locally. Use the main action at the bottom to step through one example, or the stage selector to jump. The Hebrew/English control changes direction, text and route labels without flipping the geography. Back retains the sample; it has no account, network, location tracking, purchase or ride-session effects.

| Moment | Main decision and composition |
|---|---|
| Home | Start at the named place, not an anonymous dot. The large context map gives way to one dominant **Plan a ride** action; the saved Work destination is a memory aid, not a claim to know where the rider lives. |
| New Ride | Origin, saved destination, departure: three typographic lines, no competing panels. This prototype fixes the endpoints, rather than pretending an empty field can perform search. Production would use the existing address and saved-place picker. |
| Compare | Fixed columns for **arrival / service and tradeoff / sample fare**. The rail + longer walk arrives at 08:52, the connection at 09:00 and the direct bus at 09:05. Selection does not equal endorsement. The sample transfer is tight. |
| Board | **Find bus 5**, look for the sign toward **Savidor Center**, board at **Dizengoff Center**. Time is explicitly scheduled. Tell the rider which direction to match rather than relying on the blue sign alone. |
| Transfer | Draw the connection, not just a walking icon: **Savidor Center 08:24** → six minutes on foot → **Arlozorov 08:30**, R1 toward **HaKomemiyut**. There is no spare time. The open recovery panel links back to alternatives; it invents neither a platform nor the next departure. |
| Active Ride | **Planned exit: HaKomemiyut** in the primary position. “R1 toward HaKomemiyut” and 08:55 support it. No location-aware deadline, prediction, progress ring or guessed number of remaining stops. |
| Exit | **Check the stop sign** before alighting. Then show the five-minute walk and planned 09:00 arrival. The timetable cannot know the rider is there. Finish preview is explicitly a prototype action, not a tracking or history event. |

The fictional geography is an original, non-navigable street diagram, marked **SCHEMATIC · NOT FOR NAVIGATION**. It does not represent route shapes, an actual walking path, a verified platform or operational Israeli service. The city, line names and schedules are the shared sample fixture; all three proposals must be tested on the same facts.

## Why choose this direction?

**Best for:** unfamiliar streets and interchanges. The map resolves the relationship between the arriving and departing places before the rider reads the detail. Place names carry between the map and note in both scripts. Service colors, verbal mode and the two-panel stop signs travel together.

**Weakness:** some riders will favor a faster, list-first comparison; a prominent map can waste scarce vertical space. Static HTML is intentionally a decision prototype, not a scrolling production map. If the map cannot explain something distinct, collapse it before growing the page. Avoid glass and location animations simply to make the map look busy.

**Research translated, not copied:** Apple's exit-first hierarchy and Work & Co's cross-surface handoff become the map-to-street-sign pair. Linear's column rhythm is restricted to Compare. Stripe's trust at the commitment becomes the zero-margin caution. Clay's consistent sign grammar gives Loba a signature; transit observations anchor those signs in Hebrew/English and a verifiable headsign.

**Implementation boundary if selected:** extend the shared Itinerary/Transit presentation, existing place/quote/journey contracts and native symbol layers. Use one live native map when interaction warrants it and the existing bounded still-image preview elsewhere. Do not add a second GPU renderer, persist precise location, or infer stop progress. The atlas drawing and all HTML are review artifacts only. Prototype typography embeds OFL-licensed subsets named Fold Atlas Latin and Fold Atlas Hebrew from project Inter and IBM Plex Sans Hebrew; original author/license notices are in the HTML. SVG is editable text and vectors with font fallbacks.

## Decision gates

1. Ask riders viewing the boarding note for two seconds: “Which bus, toward where, and what do you look for?” Reject any direction that increases wrong-direction confidence.
2. After the transfer frame, ask how much margin there is, which stop to leave and which stop to reach. Do not ship if a rider reasonably interprets the zero-margin example as guaranteed.
3. Test 320–430 CSS-pixel screens, large system type, TalkBack, Hebrew mixed with **5 / R1 / 08:30 / ₪8**, reduced motion and glare. Users should find a missed-connection recovery with one hand and never confuse schedule for position.
4. Static board raster-checked as a whole; standalone DOM exercised through all seven stages in both locales, forward/back destinations, stage selector and focus, plus recovery navigation. This is not a physical handset, assistive-technology or rider study. Measurable wins remain hypotheses.
