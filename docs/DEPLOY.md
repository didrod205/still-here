# Running it for real, and retraining

**Demo.** Static files only. Any static host works. GitHub Pages is fine for a demo, but its terms do not allow it as hosting for a business or a payment site, so move before taking money.

**Service.** Static files plus a small API, a database and a photo bucket. The cost table assumes Cloudflare Workers Paid (minimum USD 5 a month) and R2 storage. Payments go through a Malaysian provider with FPX into the account of the shelter or rescuer. A first small version of the server exists for the shared demo room, see below. A real service still needs accounts, real payments, a permanent photo store and its own run of the model. Weekly releases need an agreement on who holds the money in between, which is a legal question we have not answered.

**Retraining.** The large model stays as it is. Only the 32 row projection and the thresholds are fitted, in closed form, in seconds on a CPU.
1. Put new photos next to the training data, one folder or listing id per animal, plus the id of the rescuer.
2. Run the notebook `notebook/still_here.ipynb`. Computing features for 72,776 photos took about two hours on a Kaggle CPU.
3. Copy `results/projection_f32.bin` to `data/projection.bin` and `results/head.json` to `data/head.json`.
4. Recompute stored vectors with the new projection. Hashes stay valid.
5. Set `operating_threshold` from your own validation photos. Weekly photos with dates would be much better than listing photos.

No private framework is involved: numpy, scipy, scikit-learn, ONNX Runtime.

## The shared demo room
`server/worker.js` is one Cloudflare Worker. `server/schema.sql` is its D1 database, photos sit in KV and expire by themselves.

| Rule | How it is kept |
|---|---|
| A week is released once | primary key (room, pledge, week) |
| Never more than was pledged | balance check inside the same SQL statement |
| A review counts once | update only while the photo is still waiting |
| A doubtful new photo of a pet waits 48 hours at most, then the week goes out first | checked on every request, not twice in a row without a confirmed photo |
| One skip in four weeks | checked in SQL |

Limits: 24 hours per room, 12 photos per room, 200 KB per photo. Per address and day: 10 rooms, 40 photos, 6,000 requests. For everyone together and day: 200 rooms, 1,000 photos, 20,000 requests. The address is stored only as a salted hash that changes daily. When a limit is reached the page sends people to the one-browser version.

Not covered: there are no accounts, so everyone with the link can play every role. The match is computed in the carer's browser and the server does not repeat it. Requests over the limit are refused, but Cloudflare still counts them. Expired rooms answer nothing at once and their rows are removed within the hour. The database's own recovery history keeps rows without photos for up to 30 days.
