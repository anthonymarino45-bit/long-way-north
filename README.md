# Long Way North

A post-apocalyptic adventure that runs in the browser: repair a broken-down motorhome, deal with the camps along the highway, recruit people and drive north to Mercy.

Built with three.js, no build step.

## Play it

In the browser: https://anthonymarino45-bit.github.io/long-way-north/

### Play together

Up to 4 players. One player chooses **Play together** on the title screen, then **Host a new game**, and gets a 5-letter code. The others choose **Play together** and type the code. Everybody has their own bag and health; the world, the camps, the cars and the story are shared.

The browsers connect directly to each other. A free public server (PeerJS) only helps them find each other. Some school, work or phone networks block such connections.

### On your own computer

The game needs a web server, because browsers do not load its modules from a double-clicked file. In this folder:

    npx serve

Then open the address it shows.

### Dynamite

A few old buildings along the road can be blown up. Press **T** to throw dynamite: there is a box of it at the old checkpoint east of the start, and it can be crafted. Red fuel barrels explode too.

## Files

- `index.html`, `main.js`: the game
- `world.js`: the map, the highway and the camps
- `story.js`: the stops along the highway and the side stories
- `items.js`: everything that can be found or worn
- `lib/`: the building kits the game uses
- `EMBER.md`: notes about how the game works
