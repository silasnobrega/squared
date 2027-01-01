# Squared instant quote

A homeowner types an address, sees their own house in 3D, picks a shingle color, and gets a roof price with the measurements behind it. The prices are researched averages until the company's own go in.

- **Change the company, prices, colors or shingles:** `public/prices.js`. Set `mine` on a shingle to use your own price per square. The sources for the researched prices are at the top of that file, and `node tools/check_prices.js` compares quotes with real bids.
- **The page:** `public/`. `quote.js` turns measurements into a price, `stage.js` draws the house, `places.js` and `ad/` suggest addresses.
- **The 3D:** edit `web/src/`, then `cd web && npm install && npm run build`, which writes `public/stage.js` and `public/bake.js`. Commit both. `python tools/sample.py` remakes the made-up house on the first screen.
- **The quote server:** `api/quote.py`, which uses `house/` to find the house on Overture Maps and measure its roof from public USGS laser scans. There is no AI in it.
- **How a roof is measured:** `house/fit.py` finds the first blocks, `house/solve.py` refines them, and `house/rules.py` holds them to how roofs are built: even gables, parts that line up, wings that run into the roof they meet, no small ledges. `house/emit.py` cuts the result into faces that share their edges, so the model is closed.
- **Accuracy tests, on every quote:** the roof is fitted to four fifths of its laser points and has to predict the other fifth (`solve.check`). An older scan from another flight has to agree where there is one (`solve.again`). Sight lines from all round must not see inside the house (`emit.leaks`). It must be clear which building the address means (`measure.target`). A roof that fails is never drawn as real: `how` is `rough` and `test.why` says `fit`, `scans`, `which` or `scan`.
- **Where scans come from:** `house/lidar.py` reads the USGS point service (`scans.json` lists its coverage). Where that has a hole, such as Pueblo, Colorado, `house/tiles.py` reads just the needed pieces of the USGS's own files (`tiles.json` lists them). That server is slow, so those first quotes take longer.
- **How close the sizes are:** on 13 buildings with a published EagleView or Roofr report, 15 of 18 scans that we call measured came within 5% and 12 within 3%. Two reports on one house differ by up to 1.5% themselves. `range` in the answer is the span the roof could really be, wider where the scan is thin.
- **The fit's inner loops** are in C (`house/inner.c`, built to `house/inner.so` by the command at its top). If the built file can't load, numpy does the same sums, about half as fast. Set `SLOW=1` to try that.
- **Check the measuring after a change:** `python tools/check_roofs.py` scans made-up houses of known size and compares.
- **Check the screens after a change:** with the page running, `node tools/check_paths.js` (and `node tools/check_paths.js phone`) walks every way between the screens and makes sure each one starts clean.
- **Bookings:** "Book a free roof check" posts to `api/book.js`, which keeps each booking in a private Vercel Blob store for 180 days with the contact details, the house, the measurements and the quote they saw. The list can only be read at the project's `git-main` address, which Vercel protects with the owner's sign-in, so there is no key to keep. Turning off Vercel Authentication on the project would open the list, so leave it on. Check it with `cd api && npm install`, then `node tools/check_bookings.mjs`.
- **Run it here:** `pip install -r requirements.txt`, then `python tools/serve.py` and open http://localhost:3000.
- **Refresh the map index:** `python house/idx.py`, then commit `house/index.json`. Map releases are deleted after about two months. If the saved one is gone the server makes a new index itself, which adds about 20 seconds or more to the first quote after it wakes up.

Vercel deploys every push to `main`.
