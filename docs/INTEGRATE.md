# Putting Still Here on another site

## 1. The card (one line)
```html
<script src="https://didrod205.github.io/still-here/embed.js" data-animal="a009" async></script>
```
The card shows the last weeks of one animal, the state of this week's photo and a button to the pledge page. It lives in a shadow root, so page styles do not leak in or out. `embed-test.html` is our own test page with the card in it. It has not been tested on PetFinder.my.

If your site sends a Content Security Policy, allow `https://didrod205.github.io` in `script-src`, `img-src` and `connect-src`, or host the files yourself.

## 2. The checker inside your own upload form
```js
import * as ort from './vendor/ort.wasm.min.mjs';
import { decode, embed, project, petCheck, queryHashes, hashBank, hamming, dot } from './js/pipeline.js';
```
`js/worker.js` is a complete example (about 80 lines). It answers one message:

| in | out |
|---|---|
| `blob` new photo, `enrolled` projected vectors of up to three confirmed photos, `seen` vectors and hashes of all used photos | `isPet`, `repeat`, `score`, `threshold`, `same`, and the new photo's own vectors to store |

Release only if `isPet && !repeat && same`. Everything else goes to a person. Do not refuse automatically: about one honest photo in seven needs a second look, more when the background changes.

## 3. What a server has to keep
| record | fields |
|---|---|
| photo | animal id, week, 32 floats, 768 bytes, 37 hashes of 8 bytes, state, who confirmed it |
| pledge | supporter, animal, amount per week, start week |
| payment | provider reference, amount, date |
| release | pledge, week, photo, amount |

A browser can be tampered with. In production run the same check again on the server for the photo that was stored (the ONNX file and `common.py` do this on a plain CPU), or sample releases by hand. The demo does not do this.
