# Axiom 2.0: buyer journey pilot

Scope: main site only, branch preview, not approved for production. Axiomx, the catalogue data, the map footprint, and sibling products are unchanged.

## Design

The column grid is map → offer → action. On the next section, the timeline's stop at alert generation is the visual entry; the question, source and case links are its exit. The measured span is solid, and the shorter dashed span to receipt is unmeasured, not a duration. Existing field photographs, the live map and current palette carry the identity. No new vendor, custom form, tracking endpoint or account.

Case: [Rain to Phone](https://axiom.nonarkara.org/research/rain-to-phone-v1.pdf), section 4.5. The prototype uses 6.7 minutes median across 162 matched water-level and precursor alerts, from the gauge timestamp to alert generation, not delivery or response. A browser test hashes the served PDF against the publication manifest.

The enquiry uses a regular mailto link and a visible three-line draft in the current language. Neither selecting nor clicking it sends email from the site.

## Owner review

Walk English and Thai from the map to the FloodDash evidence and email draft. Then show the original and the prototype to six prospective buyers/operators in counterbalanced order.

1. Ask what they would receive in two weeks and what would be separate.
2. Ask for an example they would forward to an internal decision-maker and what it does not prove.
3. Ask them to start an enquiry without sending it.

Proposed bar: at least five of six can do all three without help; nobody mistakes the pilot for a production rollout. This review has not been run. Before public release, Non and Poon need to confirm how pricing is agreed, what handover includes, and what ongoing support includes or excludes. Commercial performance, once live, is measured by qualified briefs actually received.

Local verification: `node .qa/serve.mjs 5520 public`, then `node .qa/pilot-journey.mjs`. Set `AXIOM_PILOT_EVIDENCE` to a local directory for captures.
