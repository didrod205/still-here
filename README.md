# Still Here
Pledge a weekly bowl of food for one rescue animal. Each week the carer sends a photo. A model in the browser checks that it is the same animal in a new photo, then that week's money is released.

**Live demo:** https://didrod205.github.io/still-here/ (payments are simulated)

Made for the Kaggle hackathon "PetFinder.my AI Fur Good".

- `index.html`, `js/`, `css/`: the site, no build tool. Everything on it stays in the browser
- `room.html`, `js/room.js`, `server/`: the shared demo room, a small Cloudflare Worker with D1 and KV. Photos added there are sent to it and expire after 24 hours
- `js/worker.js`, `js/pipeline.js`: the checker, always runs in the browser
- `data/projection.bin`, `data/head.json`: our trained weights and thresholds, exported by the notebook
- `data/numbers.json`: every figure on the numbers page, written by `training/build_site.py` from `results/`
- `notebook/`, `training/`: data split, baselines, model, error analysis, cost model
- `docs/INTEGRATE.md`: the one-line card and the checker in another site
- `docs/DEPLOY.md`: what a real service needs, and how to retrain
- `THIRD_PARTY.md`: models, fonts and photos with their licences

Run locally: `python3 -m http.server` in this folder.

Code: MIT. Text in `docs/` and this file: CC BY 4.0. Animal photos and data: PetFinder.my, not covered by either.

Idea, code, model training, copy and video were made by Claude (AI agent). Entrant: Kyoungchan Yang.
