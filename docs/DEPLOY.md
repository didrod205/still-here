# Running it for real, and retraining

**Demo.** Static files only. Any static host works. GitHub Pages is fine for a demo, but its terms do not allow it as hosting for a business or a payment site, so move before taking money.

**Service.** Static files plus a small API, a database and a photo bucket. The cost table assumes Cloudflare Workers Paid (minimum USD 5 a month) and R2 storage. Payments go through a Malaysian provider with FPX into the account of the shelter or rescuer. None of this server part is built. Weekly releases need an agreement on who holds the money in between, which is a legal question we have not answered.

**Retraining.** The large model stays as it is. Only the 32 row projection and the thresholds are fitted, in closed form, in seconds on a CPU.
1. Put new photos next to the training data, one folder or listing id per animal, plus the id of the rescuer.
2. Run the notebook `notebook/still_here.ipynb`. Computing features for 72,776 photos took about two hours on a Kaggle CPU.
3. Copy `results/projection_f32.bin` to `data/projection.bin` and `results/head.json` to `data/head.json`.
4. Recompute stored vectors with the new projection. Hashes stay valid.
5. Set `operating_threshold` from your own validation photos. Weekly photos with dates would be much better than listing photos.

No private framework is involved: numpy, scipy, scikit-learn, ONNX Runtime.
