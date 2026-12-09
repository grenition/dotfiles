# Russian documentation style

Write direct, neutral Russian. Apply these editorial checks to remove repetitive or ornamental phrasing while preserving the document's meaning and required format. A punctuation mark or phrase alone does not establish who wrote a text.

## Punctuation

- Actively reduce repeated long dashes, especially em dashes (U+2014), used for pauses, explanations, and conclusions. Prefer phrasing without a dash when a direct verb, a suitable conjunction, or separate sentences express the same meaning. Preserve the actor, conditions, and order of actions. Rebuild the sentence instead of mechanically replacing every dash with a hyphen, colon, or parentheses.
- Move essential parenthetical explanations into the sentence or a separate sentence. Remove an aside only when it repeats information or contributes nothing. Preserve the conditions, exceptions, and uncertainty it contains. Keep parentheses for useful compact notation, units, acronym expansions, and references.
- Remove decorative quotation marks around ordinary words and established terms. Avoid repeatedly presenting each concept as a newly coined or ironic label with guillemets (U+00AB/U+00BB). Keep quotation marks needed for quotations, titles, exact labels, or a genuine special meaning; follow the target document's quotation style. Merely changing the shape of the quotes does not remove the clutter.
- Keep direct quotations, code, mathematical notation, numerical ranges, names, and mandatory wording intact. Restructure surrounding prose when necessary. Do not remove grammatically necessary punctuation from an otherwise unchanged sentence.

## Wording

| Pattern to inspect | Meaning-preserving edit |
| --- | --- |
| Empty announcements such as "Следует подчеркнуть, что", "Необходимо отметить", or "Давайте рассмотрим" | Start with the actual assertion. Remove general openings only when they add no relevant context. |
| Verb phrases buried in nouns, such as "осуществляет проведение проверки" | Use the direct verb, such as "проверяет". Name the actor only when known; keep the passive when the actor is unknown or irrelevant. |
| Repeated "является", "представляет собой", "данный", and "вышеуказанный" | Use a precise noun or action when it reads more plainly. Preserve definitions and referents; do not replace every linking verb with a dash. |
| Inflated claims such as "имеет первостепенное значение" or "открывает новые возможности" | State the supported effect or reason. If none is provided, remove the empty assessment or flag the missing basis. |
| Formulaic contrasts such as "не просто X, а Y" and "не только X, но и Y" | Remove staging around the claim. Preserve both facts when they differ and retain a contrast that explains a real distinction. |
| Repeated transitions and ceremonial endings such as "в свою очередь" or "таким образом" | Keep a transition when it carries a needed relationship. Remove a closing sentence that only repeats the paragraph. Preserve actual deductions and their premises. |
| Anonymous authority such as "эксперты отмечают" or "общеизвестно" | Retain available attribution and flag a missing source when the claim needs one. Do not turn an attributed or uncertain statement into an established fact by deleting its qualifier. |
| English-shaped metaphors and elaborate phrases around a simple action | Express the supported action in ordinary Russian. Preserve established technical terms and strength of evidence; "suggests" must not become "proves". |

## Structure and terminology

- Keep the same name for the same thing. Do not rotate "сервис", "решение", "инструмент", and "платформа" merely to avoid repetition. Keep different terms when they refer to different concepts.
- Let the content determine the structure. Remove repeated opening-summary pairs, decorative bold labels, and ornamental emojis. Keep useful headings, complete lists, and required templates; a real list of three items needs no alteration.
- Check headings for unnecessary English-style capitalization while preserving proper names and exact labels. Avoid word-for-word translation when a natural Russian construction preserves the same meaning.
- Keep a professional register. Do not introduce chat slang, rhetorical questions, personal reactions, deliberate errors, or arbitrary unevenness to make the prose appear human.

## Examples

Before:

> Сервис проверяет запрос — затем сохраняет данные — после этого возвращает ответ.

After:

> Сервис проверяет запрос, затем сохраняет данные. После сохранения он возвращает ответ.

Before:

> Следует подчеркнуть, что сервис осуществляет проверку "пакета" (перед сохранением).

After:

> Перед сохранением сервис проверяет пакет.

Before:

> Сервис повторяет запрос (только при тайм-ауте) (не более двух раз).

After:

> Сервис повторяет запрос только при тайм-ауте, не более двух раз.

## Final pass

Inspect adjacent sentences and paragraphs for repeated dashes, parenthetical asides, decorative quotes, openings, and conclusions. Reduce the repetition without substituting another repeated pattern or imposing a numerical quota. Keep each moved detail attached to its original claim. Leave independent facts separate when their relation is unspecified; a label or quoted message alone does not establish a trigger or runtime behavior. Recheck conditions and qualifications, and preserve useful text that already reads clearly.
