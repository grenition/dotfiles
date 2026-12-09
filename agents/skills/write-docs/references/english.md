# English documentation style

Write plain, neutral English. Use these checks alongside the shared rules, with the document's terminology and audience in mind. A familiar phrase or punctuation mark alone does not establish authorship.

## Inspect formulaic phrasing

| Pattern to inspect | Meaning-preserving edit |
| --- | --- |
| Empty openings such as "It is worth noting" or "Let's explore" | Begin with the point. Keep introductory context that the reader needs. |
| Promotional adjectives such as "robust", "seamless", or "powerful"; instructions described as "simply" or "easily" | State the supported behavior or exact step. Keep an adjective when it names a defined property or a supported comparison. |
| "Makes use of", "performs validation of", "serves as", or "utilizes" | Prefer "uses", "validates", or another direct verb when the meaning is the same. Preserve a specific technical role or distinction. |
| Trailing clauses such as ", ensuring...", ", enabling...", or ", highlighting..." | Check the actor, relationship, and implied guarantee. Preserve supported effects and conditions; flag missing evidence for a substantive claim. Splitting the clause into a sentence does not make it true. |
| Staged contrasts such as "not just X, but Y" or "This isn't X. It's Y." | State the supported claim directly. Preserve both sides when they express a real distinction. |
| Repeated "Furthermore", "Moreover", "Ultimately", or a recap after every paragraph | Retain needed transitions and actual conclusions. Remove connective padding and repeated claims; keep parallel wording for comparable requirements or steps. |

## Preserve precision

- Resolve ambiguous "it", "this", "which", and "they" by naming the referent when known. Repeat a noun when that is clearer. If the intended referent is unclear in the source, ask or flag it rather than guess.
- Unpack dense noun sequences into explicit relationships using prepositions or clauses. Keep established terms. Do not invent which object modifies which or which actor performs the action.
- Keep "only", negation, modal verbs, and limiting clauses attached to what they qualify. Preserve helper words such as "that", "if", and "of" when they prevent ambiguity; shortening must not widen a claim's scope.
- Follow the document's English variant, capitalization, and level of formality. Preserve exact product and interface labels. Do not introduce idioms, banter, or artificial variation to make documentation sound human.

## Punctuation

- Reduce repeated dash asides, parenthetical explanations, and quotes used only for emphasis. Integrate essential conditions into ordinary sentences while preserving their scope. Keep required punctuation, quotations, and references.
- Distinguish sentence dashes from compound hyphens. Keep necessary forms such as "read-only" and "two-phase commit", as well as command options, ranges, and minus signs. Rephrase a cluttered sentence instead of mechanically replacing punctuation.

## Example

Before:

> In order to perform validation of the configuration, the service makes use of the schema.

After:

> The service uses the schema to validate the configuration.

## Final pass

Check for repeated openings, inflated modifiers, unclear references, and appended benefits that the evidence does not establish. Compare each changed claim with its source. Keep supported uncertainty and already useful wording.
