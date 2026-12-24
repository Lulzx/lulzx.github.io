# Design

Every note is drawn as one unbroken line. The rules come from kolam, the patterns drawn in rice flour on doorsteps in South India: lay out dots, loop a line around all of them, come back to the start.

## The line (`assets/line.js`)

- `weave(text, count)` lays out `count` dots, guesses where the line turns, counts the resulting lines and stops at the first guess with exactly one. The text seeds the guesses, so a drawing works as a checksum: edit the note and it changes.
- One dot for every 12 words. Counts are always 4k + 1 and grids are odd, because quarter-turn symmetry needs a dot at the centre.
- Stage is how much the figure is filled: a seed is the bare line, a sprout is tinted, an evergreen is solid.
- `powder()` draws the line as loose grains on a canvas (the phrase box on `/learn`). `reader()` draws it as far as you have read, with a stop for each `h2`.
- The home page is one floor (`assets/floor.js`) with a dot per note, a dot per project, and one in the middle. The dots stay put. Only the line changes, seeded by the date.
- Every place where two dots meet is a switch: crossed, or turned back. Throwing one always changes the number of lines by exactly one. On the whole floor a drag throws every switch it passes. The tests hold both rules.
- Asking for something ties the line round the answer (`Line.gather`). Each connected piece gets exactly one loop. A region is always one piece, so going into it pulls it free as its own loop.
- A visitor's figure lives in the address as `?line=<dots>.<switches>`. Without one, the floor has the day's line.
- Each of the nine questions owns a region of that floor and a natural system (`assets/nature.js`): shell, starlings, slime mould, ferns, skin, river, lightning, pond, fireflies. The system has to run on the idea the question is about, and `HABITATS` in `index.html` says how in two or three sentences.
- The ground stops at the line, so a region has the line's own coast. In a region the system runs round the edge of every cell, and the middle of the cell is a window onto the work.
- One project in each region is a working model (`assets/models.js`). `core` is the mechanism, tested without a page. The picture goes in the dot, the controls in the panel, and the note under it says how the real project differs.
- Every place has an address: `#path-<id>`, `#project-<name>`, `#note-<id>`, `#lulzx`. Go through the router, so Back works.
- With reduced motion the systems are run ahead and held still, and the camera cuts.

## Grounds and colour (`assets/line.css`)

- The floor (`--floor`) is for drawing on, the sheet (`--sheet`) is for reading from. Red oxide and cool white in light, granite in dark.
- Rice white is the line on the floor, oxide is the line on the sheet. Turmeric marks where you are and what your hand is on. The biggest loop stays rice white, and pieces cut from it take a powder colour, `--paste-1` to `--paste-5`.

## Type

- Anek Latin for titles and interface, Tiro Tamil for prose. Both self-hosted in `assets/fonts/` with their licences.

## Layout

- `/learn` has one lattice. Every figure stands on it at the same scale, so a longer note is a bigger drawing. Hovering a note keeps its linked notes lit.
- Notes put the figure on a fixed floor beside the text. On a phone it moves to the top and a small copy tracks progress.
- Story and gallery keep their own page designs. `assets/pixel.css` gives them the shared bar and heading face.

## After editing

```
node scripts/generate-agent-assets.mjs   # raw homepage, markdown, SPA copies
node scripts/page-shells.mjs             # shell around the standalone pages
node scripts/garden-links.mjs            # links between notes, paths and story
node scripts/stamp-assets.mjs            # content hashes on shared assets
npm test
```
