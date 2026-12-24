# Void Reavers 2

Void Reavers, from the pilot's seat. A 3D space shooter for the browser, made first for a phone held upright: the window on top, the dashboard under your thumbs.

**Play it:** https://mjweiss1936-design.github.io/void-reavers-2/

One year after the war, someone is flying reaver ships again. "You broke a jar. I keep spares."

## The five missions

1. **The Drift**: launch from Kestrel Station, learn the ship, meet the first raiders.
2. **The Ore Run**: escort the hauler *Patient Mule* through an asteroid lane to the jump gate.
3. **Ember Reach**: three warp beacons, each on a fuse.
4. **The Line**: a cruiser to sink, then boarders on the *Resolute*. You fight them on foot, in first person, and fly back out for the second cruiser.
5. **The Spare Jar**: break the flagship's shield, fly down its throat, find the jar.

Checkpoints are saved, so you can stop and carry on later.

## Controls

| | Phone | Computer |
|---|---|---|
| Steer | drag anywhere that isn't a button | mouse or arrow keys (A and D also turn) |
| Lasers | FIRE | click or Space |
| Missile | MISSILE (wait for LOCK) | right-click or E |
| Torpedo | TORP (missions 4 and 5) | Q or middle-click |
| Boost (forward thruster) | BOOST | W or Shift |
| Brake, then reverse | BRAKE (keep holding to back up) | S or X |
| Pause | top right | P or Esc |
| Full screen | | F |

On foot, in mission 4:

| | Phone | Computer |
|---|---|---|
| Walk | left thumb | WASD |
| Look | right thumb (you can drag from FIRE too) | mouse, or left and right arrows |
| Fire | FIRE | click |
| Grenade | NADE | right-click, E or G |
| Dash | DASH | Space or Shift |

You fly like a real spaceship: turning only turns the nose, and you keep drifting the way you were going until you pulse BOOST in a new direction. The white ring shows where you're drifting. BOOST is the only thing that moves you forward; when its tank runs dry it pushes at half strength. BRAKE fires the reverse thrusters: they bring you to a dead stop (an easy target), and if you keep holding they fly you backwards. You can fly the missions in any order, or skip one from the pause menu. "Boarders on deck" in the mission list, or the button in the pause menu, jumps straight to the fight on foot.

One tap of FIRE is one blast, and one blast kills most reavers from a long way off. The pause menu has inverted pitch. On an iPhone, Share → Add to Home Screen gives you the full screen.

A gunship's purple shield soaks up several blasts; one missile cracks it at once. Wardens (blue) shoot missiles out of the air: use lasers. Tankers are flying fuel: hit one and everything near it goes too.

If your ship is destroyed you eject, and a fresh one brings you back into the same fight, twice per checkpoint. Some reaver pilots eject too: fly through their pods to top up shield, missiles and boost.

## Run it locally

It's plain files with no build step, but it needs a web server (browsers won't load modules from `file://`):

```
python -m http.server 8000
```

Then open http://localhost:8000. Three.js loads from a CDN, so you need to be online.

## What's where

| File | What it does |
|---|---|
| `js/main.js` | Screen layout, menus, saving, the frame loop |
| `js/game.js` | Flight, weapons, enemy pilots, asteroids, damage |
| `js/deck.js` | The fight on foot: the ship's deck, boarders, marines, rifle and grenades |
| `js/missions.js` | The five missions, their places and dialogue |
| `js/cockpit.js` | The canopy, dashboard and cracked glass |
| `js/hud.js` | Reticle, brackets and arrows, and the dashboard screens |
| `js/models.js` | Every ship and station, built in code |
| `js/sky.js` | Nebulae, suns, planets and the black hole |
| `js/fx.js` | Bolts, trails, explosions, debris, hyperspace |
| `js/input.js` | Touch, mouse and keyboard |
| `js/comms.js` | The radio |
| `js/cast.js`, `js/vr-audio.js` | Portraits, lines and sound effects from the first Void Reavers, and a new score |
