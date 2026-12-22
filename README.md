# Long Way North

A post-apocalyptic adventure that runs in the browser: repair a broken-down motorhome, deal with the camps along the highway, recruit people and drive north to Mercy.

Built with three.js, no build step.

## Play it

The game needs a web server, because browsers do not load its modules from a double-clicked file. In this folder:

    npx serve

Then open the address it shows.

## Files

- `index.html`, `main.js`: the game
- `world.js`: the map, the highway and the camps
- `items.js`: everything that can be found or worn
- `lib/`: the building kits the game uses
- `EMBER.md`: notes about how the game works
