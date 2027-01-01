# Squared instant quote

A homeowner types an address, sees their own house in 3D, picks a shingle color, and gets a roof price with the measurements behind it. The prices are made up.

- **Change the company, prices, colors or shingles:** `public/prices.js`.
- **The page:** `public/`. `quote.js` turns measurements into a price, `stage.js` draws the house, `places.js` and `ad/` suggest addresses.
- **The 3D:** edit `web/src/`, then `cd web && npm install && npm run build`, which writes `public/stage.js` and `public/bake.js`. Commit both. `python tools/sample.py` remakes the made-up house on the first screen.
- **The quote server:** `api/quote.py`, which uses `house/` to find the house on Overture Maps and measure its roof from public USGS laser scans. There is no AI in it.
- **Accuracy test:** every roof is fitted to four fifths of its laser points (`house/fit.py`, then `house/solve.py`) and has to predict the other fifth. `solve.check` also looks for patches where the scan shows something else, outline missed or overrun, and parts hidden by trees. A roof that fails twice is never drawn: the page shows the raw scan and a wide price range.
- **Run it here:** `pip install -r requirements.txt`, then `python tools/serve.py` and open http://localhost:3000.
- **Refresh the map index:** `python house/idx.py`, then commit `house/index.json`. Map releases are deleted after about two months. If the saved one is gone the server makes a new index itself, which adds about 20 seconds or more to the first quote after it wakes up.

Vercel deploys every push to `main`.
