# To Scale

A twelve-minute, unbroken camera move from 400 km above Earth to the edge of the observable universe and the end of time, through a new beginning, and home again by another way. Rendered live in the browser. Raw WebGL 2, no libraries, no build step.

The film travels along two axes, scale and time. A clock shows how long you have been away: days at Earth, 165 years at Neptune, 100,000 at Betelgeuse, billions at Andromeda, 10^100 in the last dark. On the way home it counts the distance to Earth instead, down to zero. Every stop has one event, and no event is used twice.

| Film time | Stop | What happens |
|---|---|---|
| 0:00 | Earth | The Nile by night, sunrise over Iran, the Himalaya by day; then time lets go and days turn in seconds |
| 0:51 | Neptune | Down through the clouds into diamond rain; on the way out Earth stands beside it, to scale |
| 1:16 | Saturn | Through the plane of the rings, between the ice |
| 1:41 | Jupiter | Io's electric current; the pieces of a torn comet strike, as in July 1994 |
| 2:03 | Proxima | A flare strips the air off a planet |
| 2:23 | Sun | Magnetic arches rise, twist and break loose; under one of them Earth, to scale |
| 2:44 | Solar System | Eight planets drawn as paths of light, comets, both belts, the bubble the Sun blows; then 8.6 light-years in eight seconds |
| 3:11 | Sirius | A dead star the size of Earth, with Earth beside it; one step back, and both are nothing next to Sirius A |
| 3:29 | Rigel | Light itself seen travelling, as an echo through dust |
| 3:52 | Betelgeuse | Boils, drags its companion through its air, and explodes at 4:07 |
| 4:17 | Neutron star | What is left: a city-sized star with two beams |
| 4:32 | VY Canis Majoris | Unspooled into a river of gas |
| 4:58 | M87* | The river winds into a disc round a hole that light cannot leave |
| 5:28 | TON 618 | Two black holes circle, meet at 5:44 and shake space; no light, no sound, only the wave |
| 6:01 | Orion | Stars ignite, planets sweep lanes in a newborn disc |
| 6:41 | Milky Way | Turns, with bubbles of hot gas above and below its centre |
| 7:10 | Andromeda | The two galaxies pass through each other and become one |
| 7:47 | Virgo | A falling galaxy is stripped of its gas; space bends the galaxies behind the cluster into arcs |
| 8:22 | Laniakea | The cosmic horizon closes in until one ember is left |
| 8:54 | Cosmic web | Sound from the newborn universe, frozen into rings; then a fall into a void with one galaxy in it |
| 9:31 | Observable universe | Out through the oldest light there is. It hangs alone for ten seconds; then imagine another, so large that its wall hardly curves, and what happens where they touch at 9:44. The lights in both go out |
| 10:02 | The beginning | Light everywhere at once, with no centre; the fog clears, real darkness, the first stars |
| 10:17 | The way home | Hoag's Object, the Sombrero, Omega Centauri above the Milky Way, the Crab, the Helix, TRAPPIST-1, Voyager 1, Pluto, Uranus, Mars |
| 11:29 | The Moon | Low over the far side, until Earth rises |
| 11:42 | Earth | Across the Atlantic into the night, over the lights of America. Betelgeuse, Rigel and Sirius stand above them; then the Sun comes up |

## Run

```
node serve.mjs 8080
```

Open http://localhost:8080. It needs a server because browsers block modules and data files opened straight from disk. Any static host works.

On phones and tablets, and after a start that ended in a crash, the film loads its largest maps at half the width (`assets/small`) and offers no speed test: 460 MB of graphics memory instead of 860.

| Control | Action |
|---|---|
| Space | Pause or play |
| ← → | Previous or next stop. Ways longer than 15 seconds of film lead through black |
| Scroll, pinch | Travel |
| Drag | Look around |
| Progress bar | Click or drag to any moment, or click a dot to visit that world |
| Home, End | Start, end |
| M, F, H | Mute, full screen, hide the words |

The words are in English, Korean, Japanese or Simplified Chinese. The page starts in the first of the four that the browser prefers. The choice stands in the corner of the title page from the first moment, and behind the Settings button during the film; it is remembered. `?lang=ko` names a language in a link.

`?at=231` is a link to a moment: the title page over that second. The button for it shows while the film is paused.

For testing: `?q=low|med|high|ultra` forces a detail level, `?t=231` starts at a second, `?play` starts without the title, `?mute` starts silent, `?bench=now` starts the long speed test by itself.

## How it holds 60 frames per second

- **Four detail levels, and no waiting for a test.** A probe of a third of a second picks a level that this chip should hold, and Begin is there as soon as the film has loaded. Whoever wants to know more presses "Test this computer": the page draws four of the film's heaviest moments on each level, shows the frame rate and picture height each one holds, and recommends one. Begin ends the test at once. The choice is remembered, and the Settings button changes it during the film.
- **Resolution follows the load.** `Governor` in `src/pipeline.js` lowers the internal resolution when frames are missed and raises it again when there is room. If it is already at the minimum, it trims step and particle counts.
- **Driver resets are survived.** The page restarts at the same second, one detail level lighter.
- **Bodies are ray-traced analytically** inside their own screen rectangle, so empty space costs almost nothing.
- **Nothing pops in mid-flight.** Every texture is uploaded and every shader is drawn once before Begin is enabled. Two exceptions: the late scenes on a slow line (next point), and the maps of the last five worlds, which are drawn behind the title. If someone begins at once, they are finished in thin slices during the first scenes, eleven minutes before they are needed.

- **A slow line does not wait for the end of the film.** About 27 MB must arrive before Begin. The other 27 MB, for the colliding galaxies and the cosmic web, come in behind the film when more than five seconds of them are left. So do the small maps of the last worlds, 3.2 MB. Whoever jumps there too early waits in black, with the progress in per cent; the way home does without these files and never waits for them. Measured at Light: Begin after 28 s at 8 Mbit/s and 70 s at 3 Mbit/s.
- **No strobing.** Every scene is checked for spots that flash more than three times a second, on 48 × 27 cells at 60 frames a second. No part of the picture a third of its width and height has more than a quarter of its cells doing so, on any of the four levels. This follows the idea of WCAG 2.3.1, but the film has not been certified for photosensitive viewers.

### The levels

| Level | Largest picture | What it adds |
|---|---|---|
| Light | 1280 × 720 | The floor, tuned to hold 60 frames per second on weak built-in graphics |
| Standard | 1920 × 1080 | More stars, finer gas |
| High | 2560 × 1440 | Every star, 8K Earth, larger maps of the small worlds and the cosmic web |
| Ultra | 3840 × 2160 | Finest gas, and extra pixels against jagged edges on ordinary screens |

A higher level is recommended only if it holds 60 frames per second and stays about as sharp as the level below in the heaviest moment. Otherwise the lower level looks better. Settings: `src/detail.js`.

### Measured, and not measured

Measured on an Apple M1 Pro in headless Chrome, 1920 × 1080 window. A slower computer is imitated by slowing the CPU and repeating every draw call, in a way the chip cannot skip:

| Load on the GPU | The page says | Checked against |
|---|---|---|
| 1× | High, 60 fps at 1080p. Ultra: 60 fps at 950p | High: 59.6 fps or better at all 38 stops, always 1080p. Ultra: 59.5 or better, never under 904p |
| 2.5× | Standard, 60 fps at 730p | 59.6 fps or better at all 38 stops, never under 754p |
| 13× | Light, 60 fps at 350p | 59.6 fps or better at all 38 stops, never under 306p (version 50, CPU slowed 4×). The whole film in version 52: 59.9 fps on average, 37 late frames in 43,983, the longest 100 ms, mostly at 720p |
| 20× | Light, 60 fps at 280p | 59.2 fps or better at all 38 stops, never under 306p (version 52, CPU slowed 4×) |
| 30× | Light, 45 fps at 240p | 58 fps or better at all 38 stops, never under 238p (version 52, CPU slowed 4×). The whole film in version 58: 59.7 fps on average, 56.5 in the worst five seconds, 153 late frames in 43,489 |

**It has not been run on a real low-end PC.** Repeating draws imitates less shading power. It does not imitate slower memory, drivers or thermal limits.

Firefox 162 and WebKit 27.2 (the engine of Safari, not Safari itself) were tested on the same Mac, both from the Playwright project, without a window. The whole film at High: Firefox 59.9 fps with 36 late pictures in 43,803, mostly at the full 1080 lines (version 53); WebKit 60 fps from 366 to 600 s, mostly at 1080 lines (version 54). Browsers without a GPU timer, like these two, are judged by the refreshes that pass without a new picture.

**Windows has only been imitated too.** The Windows build of Chrome 159 ran under Wine on the same Mac, with Microsoft's own shader compiler (`d3dcompiler_47.dll`) and Direct3D 11 translated to Metal by DXMT. This tests the path most Windows PCs take, but no Windows driver and no weak chip. Results at Light, 720p:

- Every shader compiles. Begin is ready after 27 s, on the first visit; it took 114 s before version 55.
- The whole film in version 59: 59.4 fps on average, 51 in the worst five seconds, the galaxy collision (version 55: 58.7 and 44).
- The rest is the test. Every picture is copied out of the emulation, and an empty page with a steady load of 10 ms reaches only 49 to 51 fps there. The collision takes about 10 ms per picture at 720p, against the 16.7 ms that 60 fps allows (13.9 ms in version 56).

The maps of the small worlds (Pluto, Charon, Mars, TRAPPIST-1e, the Moon) exist twice. Small ones come as files (3.2 MB, written by `tools/small_maps.mjs`; run it again after changing one of those shaders), so every world is there from the start. The sharp ones are painted behind the first minutes of the film, in slices of about 3 ms (`Brush` in `gl.js`), and never replace a small one while that world is in view. A click on the bar three seconds after Begin is black for 0.1 s, the length of the cut, on this Mac and at 13× and 30× alike. (Measure with `app.go`, as the bar does: setting the film time directly leaves the fade out.)

Galaxies behind the closing cosmic horizon are black and are left out before drawing (`seen` in `field.js`): through Direct3D the frame at 522 s went from 8.9 to 6.0 ms.

The gas of the cosmic web is read from blurred copies when the steps are long, and a blurred log density loses its light: on the Light level the web at 526 s was nearly black. `full` in `cosmos.js` gives the loss back, measured against the 48 steps of the High level.

Two rules follow from the Windows test. Loops in large shaders run to a limit taken from a uniform (`UPTO` in `atlas.js`), because Direct3D's compiler unrolls every loop whose length it knows. And squares by the thousand are one mesh, not instances (`squares` in `gl.js`). The far galaxies are also sorted into groups by place, and groups outside the picture are not drawn (`groups` and `seen` in `field.js`): in the collision 18,000 of 66,000 remain, and 137 frames compared with and without this differ by at most 2 of 255 steps.

### Test a real machine

Open the film with `?bench` in the address and press "Full speed test" on the title page (the button also appears after "Test this computer"). It takes about four minutes, tests every stop there and back plus the heaviest moments in between, and lists the frame rate and resolution each one reached. It can be stopped at any moment.

## The score

One piece from the first second to the last, 867 beats long, and a separate layer of sound effects under it.

- **One theme.** D, E, A, E, every step wider than the last. The piano asks it over the first night on Earth; every great arrival is built on it; it comes home in the major with the Milky Way, and again on the way back.
- **One pulse.** The tempo stays near 72 beats a minute. Between two events it takes whatever tempo fits a whole number of beats, so the events fall on the beat and the pulse never has to stop for them (`tempo.py`).
- **One orchestra, one hall.** Strings and piano for the planets, brass and organ from the Sun on, choir for the black holes and the galaxies, everyone at the edge of the universe. The seats and the reverberation never change.
- **One line of loudness.** No scene is cut against the next. Twice the music stops: just before the supernova, and at the end of time. That second silence is total.
- **The film follows the music.** If a slow computer loses frames, the picture catches up. The music is never sped up, slowed down or skipped.

The instruments are recordings: sections of violins, violas and cellos, horns, trombones, trumpets, tuba, a concert grand, a harp, a pipe organ, timpani and big drums from the public-domain libraries VSCO 2 CE and VCSL, and a choir from the MuseScore General sound font. A small sampler plays them (`orch.py`).

### The sound effects

- **The air** is driven by the picture. The motion of the left, middle and right third of the screen was measured 30 times a second, and each third moves its own wind (`motion.py`).
- **Pass-bys.** Wherever that measurement shows something going past, something is heard going past, on that side.
- **Places.** Each place has its own bed of sound, and it fades into the next one: the radio murmur of the cities, gliding tones after Saturn's radio, the boiling Sun, the hot gas of the Virgo Cluster, one's own breath on the Moon.
- **Neither drowns the other.** Music and effects were compared in 24 bands of hearing, 20 times a second, and each scene's effects set so that both can be heard (`masked.py`).
- **From measurement.** The Sun's ringing uses its real spacing of 135.1 µHz, sped up about 100,000 times. The two black holes chirp the way general relativity says. The Crab hums at 29 hertz, close to its true rate of turning. The chord at the edge of the universe is tuned to the acoustic peaks of the microwave background.

None of it could be heard out there: space is silent. A few sounds are real rhythms or real waves brought into hearing. The rest, from the whoosh of a planet to the roar of the Sun, is theatre.

Everything is rendered ahead of time into `assets/score.mp3`, so a weak PC only has to play a file. If the film jumps, a second player fades in at the new place. When you pause or travel by hand, the music gives way to a drone and to the wind of your own speed.

**It was composed and checked by measurement only: timing, harmony, balance, loudness and spectrum. The author cannot hear.**

## What is real

| Scale | Source |
|---|---|
| Earth, Moon, giant planets | Spacecraft maps; the city lights are NASA's Black Marble at 500 m a pixel; Earth's atmosphere is computed from Rayleigh, Mie and ozone scattering |
| Stars | Measured radius and temperature; surfaces are procedural |
| M87*, TON 618 | Light paths bent by the black hole; discs and jets are procedural |
| Orion Nebula | Hubble mosaic wrapped on a relief, its stars returned as 3D points |
| Milky Way | Disc map from an artist's reconstruction |
| Andromeda | True position and tilt. The disc follows the known star-forming rings and arm pitch; its individual star clouds and dust lanes are generated (`tools/prep_m31.py`) |
| Local Group | 32 smaller members at published directions and distances, drawn with stand-in images |
| Virgo, Laniakea | 43,000 galaxies from the 2MASS Redshift Survey; flow lines from linear theory, smoothed for drawing. The haze along the walls is the same survey smoothed into a density map. Faint companions are statistical |
| Cosmic web | N-body runs made for this piece (`tools/nbody.py`) |
| Andromeda collision | Simulation made for this piece (`tools/merger.py`) |
| Observable universe | The same runs dimmed and coloured with look-back time, inside the WMAP microwave map |

Liberties taken:

- **The cast has been brought together.** VY Canis Majoris is nowhere near M87*, and TON 618 will never meet M87*. The events themselves are real or predicted. Betelgeuse could explode any time in the next 100,000 years or so.
- Whether Andromeda and the Milky Way merge at all is about a coin toss. Here they do.
- The bending of galaxies behind Virgo is as strong as in much heavier clusters.
- The light echo is set around Rigel, where none has been seen. Diamond rain is supported by experiments, not by observation. Other universes are a conjecture, and the film says so on screen (“Imagine one”). The one that touches ours at 9:44 shows what such a meeting is expected to leave behind, a round scar in the oldest light. Astronomers have [searched for it](https://arxiv.org/abs/1012.1995) in the microwave background and [found no trace](https://arxiv.org/abs/1305.1964).
- Magnetic field lines, the solar wind, the flow lines of Laniakea and the sound rings in the cosmic web are invisible or statistical. They are drawn so they can be seen.
- The clock keeps running past Andromeda, but the Virgo Cluster, the cosmic web and the microwave sky are shown as they are today. So are Betelgeuse's companion and the Orion Nebula, although 100,000 years have passed by then.
- In the Solar System scene the planets are drawn 500 times too large, or they would not be visible at all. Their orbits and speeds are true to scale; where each one stands is chosen. The comets are typical ones, not particular ones. The Sun's bubble is invisible to the eye, and its shape is still debated.
- The comet on Jupiter took five and a half days to strike with all its 21 pieces. Here it takes nine seconds. The plumes are too tall, and the moons are timed to pass close by.
- Sirius B and Earth stand side by side close to the camera so that their size can be seen, then shrink to where they belong. In truth Sirius B is about 20 times as far from Sirius A as Earth is from the Sun, and a real Earth beside it would be torn apart.
- Proxima's planet has never been measured across, and it is drawn too close to its star.
- The newborn disc in Orion is far too large next to the nebula. The bubbles of the Milky Way are seen only in gamma rays and X-rays.
- The lone galaxy in the void is an invented one, old and red, with the dust of the last neighbour it swallowed. The void around it comes from the simulation.
- A ring of sound in the cosmic web is a statistical pattern: around any one cluster the excess of galaxies at that distance is far too small to see. One ring is drawn, bright and on its own.
- When the two black holes meet, the wave that bends the picture is drawn vastly stronger than it would be, and it carries no light. The disc is shown going dark for about six seconds and lighting up again from the inside, as some models predict.
- The Sun-sized spark in front of VY Canis Majoris is there for comparison. No such star is known there.
- The beginning is staged. Nobody has seen anything older than the microwave background, and the first stars are models.
- Earth turns faster than it should under the last flight, so that Africa gives way to America within ten seconds.
- The worlds on the way home are at their true distances from Earth, but they have been brought onto one line of sight. The galaxies and stars rushing past between them are stand-ins, denser than in reality. So are the Kuiper belt and the asteroid belt: in truth you could cross either and see nothing.
- TRAPPIST-1's planets are drawn 4 times too large and its other planets closer together; the star is 2.2 times too large. What its planet's surface looks like is a guess. Charon stands closer to Pluto than it does, Phobos is 4 times too large, the moons of Uranus 1.7 times and its rings are too wide. Heights are exaggerated 1.7 times on Pluto and 2.3 times on Mars.
- The craters on the Moon's far side are generated; only the large patches of light and dark come from the real map.
- The shock wave on the Sun is brighter than real ones, which are seen in ultraviolet light.
- Hoag's Object, the Sombrero, Omega Centauri, the Crab and the Helix are generated after photographs, star by star and thread by thread. None of them is a survey.
- From Neptune to TON 618 the gaps between neighbours are shortened so they can share a frame.
- Until the Orion Nebula the night sky is turned to suit the composition. From there on it has its true orientation to the galaxy, except over the last night on Earth: there Orion is placed above the edge of the world, with Sirius just risen under it, shortly before the Sun. The stars keep their true places against each other, and at dawn in late summer the sky does look like that from the ground, only with more room between Sirius and the Sun.
- The pale blue dot seen from Voyager is set apart from the Sun and brightened. From there Earth is lost in the glare; the photograph of 1990 was taken from about a quarter of that distance.
- The universe has no edge that a camera could pass through. The shell is only the limit of what we can see from here.
- Exposure changes at each stop.
- A thin band of the microwave map along the Milky Way's plane is filled in, and its degree-scale grain is added statistically because WMAP does not resolve it.
- Our own galaxy's dust hides part of the galaxy survey. That band (within 6° of the plane) is filled by mirroring the galaxies on either side of it.
- Planets catch light from the star next to them in the line-up, far more than they would across the real distances. Neptune's night side is lit by Saturn in the same way.
- Star spots, convection cells, flares, prominences, magnetic arches and VY Canis Majoris's dust shells are simulated patterns, not maps of real features. Streets inside city lights are too.
- Proxima is placed so that it rises from behind Jupiter.
- The Sun and the other stars are filmed as if through a dark filter. In space the Sun is white.
- Proxima's flare repeats every 8 seconds. Supernovae in the galaxies are heavily time-compressed.
- Andromeda's companions M32 and M110 are placed by eye.
- Galaxies outside the two big spirals are drawn up to 1.8 times life size from 421 to 463 seconds and up to 2.7 times from 486 to 517 seconds. At true size those stretches look empty.
- Virgo's hot gas is brightened on the flight from Andromeda, so the destination is visible.
- The Milky Way's band is brightened as the camera leaves Orion. The clouds, dust threads and single stars seen close above the disc are generated: the disc map is far too coarse to show them.
- The simulated cosmic web is smaller than the view from 555 seconds on. Beyond one box it is repeated in shifted patches.
- Lens glare is turned down for TON 618. At full strength it would veil the black hole's shadow. From about 354 seconds the glare grows until the disc drowns in it.
- Earth's cloud map is turned about 67° in longitude, which puts weather over the Mediterranean at sunrise.
- Planets and stars are shot through a longer lens than the rest, so they stay round near the edge of the frame.

## Layout

```
src/journey.js    camera keys, body positions, the Solar System flight
src/descent.js    the way home: distances, sizes and camera path
src/homeward.js   the way home: what is drawn when
src/script.js     names, figures and narration
src/words.js      the languages: which one, how each says numbers, lengths and ages
src/lang/         Korean, Japanese and Chinese, sentence by sentence
src/light.js      how bright the picture is behind the words, and the soft shade that keeps them readable
src/main.js       frame loop, detail levels, loading
src/show.js       the events: what moves, breaks, collides or ignites, and when
src/tags.js       names and rings at things in the picture: a familiar measure beside a strange one
src/lastsky.js    the stars above the last sunrise
src/clock.js      how long you have been gone
src/pipeline.js   HDR, bloom, tone mapping, resolution governor
src/objects/      one file per kind of thing
src/audio.js      plays the score in step with the film
src/bench.js      the long speed test
src/detail.js     the four detail levels, the short speed test, the choice
tools/            Python that turned the raw data into assets/, or generated them
tools/fonts.py    cuts the Noto fonts down to the letters the film uses; run it after changing a sentence in src/lang
tools/score/      the composition (piece.py), the sound effects (sfx.py), the orchestra (orch.py), the mix (mix.py); build.sh runs it all
```

## Credits

Instruments: [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) and [VCSL](https://github.com/sgossner/VCSL) by Versilian Studios (CC0). Choir: MuseScore General, MIT license, copyright 2000-02, 2008 Frank Wen, 2014-17 Michael Cowgill, 2018-19 S. Christian Collins; the full notice is in `tools/score/MuseScore_General_License.md`. NASA Blue Marble, Black Marble, Deep Star Maps and CGI Moon Kit. Planet maps by Solar System Scope (CC BY 4.0). Orion, Andromeda and galaxy imagery by NASA, ESA and the Hubble teams (CC BY 4.0). Milky Way disc after NASA/JPL-Caltech/R. Hurt (SSC/Caltech). HYG star catalogue. 2MASS Redshift Survey with the group catalogue of Tully (2015). NASA/WMAP nine-year map. Typefaces, all under the SIL Open Font License: Jost (`assets/jost-OFL.txt`), Noto Sans KR, JP and SC, cut down to the letters used (`assets/noto-OFL.txt`).
