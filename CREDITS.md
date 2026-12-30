# Credits

What Controlled Burn is made from, and what may be passed on. The code, the music, the simulated fire and smoke, the menus, the hero's clothes and hair and the finished sounds were made for this game.

## Left out of this repository

The first version used three sample characters that were not cleared for passing on (Mixamo figures and a Ready Player Me avatar from the three.js examples). They are no longer part of the game and their files are not in here: the hero, the townspeople, their hands, clothes and movements have been rebuilt from public domain material.

## Programs

- [three.js](https://threejs.org) and [cannon-es](https://github.com/pmndrs/cannon-es), both under the MIT licence, loaded from jsDelivr
- For the tools: [Blender](https://www.blender.org) as a Python module, NumPy, SciPy, Pillow, [glTF Transform](https://gltf-transform.dev), ffmpeg and Playwright

## Letters

[Grenze](https://fonts.google.com/specimen/Grenze) and [Grenze Gotisch](https://fonts.google.com/specimen/Grenze+Gotisch) by Omnibus-Type, SIL Open Font License 1.1. The game loads them from Google Fonts; `test/fonts/` holds copies for the checks, with the licence.

## Pictures (all public domain, CC0)

- [Poly Haven](https://polyhaven.com): [asphalt_02](https://polyhaven.com/a/asphalt_02), [concrete_wall_006](https://polyhaven.com/a/concrete_wall_006), [brick_wall_006](https://polyhaven.com/a/brick_wall_006), [weathered_brown_planks](https://polyhaven.com/a/weathered_brown_planks), [leather_red_02](https://polyhaven.com/a/leather_red_02), [cotton_jersey](https://polyhaven.com/a/cotton_jersey)
- [MakeHuman](https://github.com/makehumancommunity/makehuman): body and head shapes of the hero and the townspeople, hands, eyes, skin, eyebrows and eyelashes, released as CC0 by Data Collection AB, Joel Palmius and Jonas Hauquier. The skin, eye, brow and lash files come from the npm package `ara3d-data`, which repackages them. The licence texts are in `sources/makehuman/`

## Movements

The townspeople's and the hero's walks, runs, gestures and work come from the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), which may be used in projects of any kind and included in products that are sold, but not resold as data, even converted. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. The BVH conversion is by Bruce Hahne (cgspeed). How people stand, shift their weight, hold their hands and plant their feet is worked out by the game itself.

## Sound (all public domain, CC0)

None of these ask for credit, but they deserve it. The exact files are in `sources/recordings/`.

- **Orchestra:** [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios
- **Blows, footsteps, cloth, metal, wood, guns and small sounds:** 157 recordings from the [game-sound-effects](https://github.com/ChrisWu132/game-sfx) collection: 67 from the Impact Sounds and 23 from the RPG Audio pack by [Kenney](https://kenney.nl), 48 from [OpenGameArt](https://opengameart.org) and 19 from [Freesound](https://freesound.org)
- **Whooshes, page turns and a punch:** 9 recordings from the npm package `media-cut-workbench-sounds-sfx`, made by Ben Burnes
- **Fireplace, stream and wind:** from [Blanket](https://github.com/rafaelmardojai/blanket): [fireplace](https://soundbible.com/1543-Fireplace.html) by ezwa, [stream](https://freesound.org/people/gluckose/sounds/333987/) by gluckose, [wind](https://freesound.org/people/felix.blume/sounds/217506/) by felix.blume
- **Deep boom:** `misc_cineboom` from the [Sonic Pi](https://github.com/sonic-pi-net/sonic-pi) samples
- **Fire, thunder, sirens, horns, engines, animals, birds, insects, doors, water, steps on grass and gravel, wood and wind:** single clips from the [ESC-50](https://github.com/karolpiczak/ESC-50) collection. As a whole that collection is not free for commercial use, so only clips whose makers released them as CC0 are used:

| Clip | Recording | Made by |
| --- | --- | --- |
| `1-29532-A-16` | [wind3.wav](http://www.freesound.org/people/eliasheuninck/sounds/29532/) | eliasheuninck |
| `1-51433-A-17` | [pouring_water_4.wav](http://www.freesound.org/people/vibe_crc/sounds/51433/) | vibe_crc |
| `1-51805-A-33, 1-51805-B-33, 1-51805-D-33, 1-51805-E-33, 1-51805-F-33` | [door hinge squeak creak o,c.aiff](http://www.freesound.org/people/kyles/sounds/51805/) | kyles |
| `1-54084-A-42` | [civildefense.wav](http://www.freesound.org/people/guitarguy1985/sounds/54084/) | guitarguy1985 |
| `1-56233-A-9` | [Crows_01.wav](http://www.freesound.org/people/Q.K./sounds/56233/) | Q.K. |
| `1-56270-A-29` | [Water_Drink.wav](http://www.freesound.org/people/Q.K./sounds/56270/) | Q.K. |
| `1-59102-A-13` | [emmentaler crickets.wav](http://www.freesound.org/people/Zozzy/sounds/59102/) | Zozzy |
| `1-75162-A-9` | [crow.wav](http://www.freesound.org/people/nigelcoop/sounds/75162/) | nigelcoop |
| `1-223162-A-25` | [wooden panel footstep 3](http://www.freesound.org/people/Yoyodaman234/sounds/223162/) | Yoyodaman234 |
| `2-54086-A-43` | [horn.wav](http://www.freesound.org/people/guitarguy1985/sounds/54086/) | guitarguy1985 |
| `2-114587-A-0` | [Buddy Bark.wav](http://www.freesound.org/people/InDaHouse20/sounds/114587/) | InDaHouse20 |
| `2-117615-B-48, 2-117615-C-48, 2-117615-D-48, 2-117615-E-48` | [Fireworks - explode and fizz.wav](http://www.freesound.org/people/soundmary/sounds/117615/) | soundmary |
| `2-118072-A-0` | [dogbark.wav](http://www.freesound.org/people/ipears1/sounds/118072/) | ipears1 |
| `2-122616-A-14` | [Song thrush (pevchiy drozd)](http://www.freesound.org/people/urupin/sounds/122616/) | urupin |
| `2-122763-A-29` | [gurgles.aif](http://www.freesound.org/people/alienistcog/sounds/122763/) | alienistcog |
| `2-125520-A-43` | [car-horn.wav](http://www.freesound.org/people/krissyeliot/sounds/125520/) | krissyeliot |
| `3-51909-A-42` | [t128.wav](http://www.freesound.org/people/guitarguy1985/sounds/51909/) | guitarguy1985 |
| `3-94342-A-25` | [Fotsteg i p vta lv.wav](http://www.freesound.org/people/Ryding/sounds/94342/) | Ryding |
| `3-94344-A-25` | [Fotsteg p grus.wav](http://www.freesound.org/people/Ryding/sounds/94344/) | Ryding |
| `3-117293-A-9` | [Birds-Crow & Song Birds.wav](http://www.freesound.org/people/Bansemer/sounds/117293/) | Bansemer |
| `3-117504-A-16` | [winter wind 01a.aiff](http://www.freesound.org/people/klangfabrik/sounds/117504/) | klangfabrik |
| `3-134802-A-13` | [barrage_of_crickets_chirping.wav](http://www.freesound.org/people/ianjuby/sounds/134802/) | ianjuby |
| `3-142349-A-17` | [Pouring sounds](http://www.freesound.org/people/BranRainey/sounds/142349/) | BranRainey |
| `3-144891-B-19` | [20120202 Bangkok Thunderstorm](http://www.freesound.org/people/kijjaz/sounds/144891/) | kijjaz |
| `3-145774-A-12` | [crackling_fire_021012.wav](http://www.freesound.org/people/sagetyrtle/sounds/145774/) | sagetyrtle |
| `3-147342-A-34` | [open_can2.wav](http://www.freesound.org/people/fuzzpapi/sounds/147342/) | fuzzpapi |
| `3-154957-A-1` | [brahma-rooster.wav](http://www.freesound.org/people/signorvaso/sounds/154957/) | signorvaso |
| `3-155766-A-13` | [Crickets and Other Insects](http://www.freesound.org/people/kslagerman/sounds/155766/) | kslagerman |
| `3-158476-A-12` | [fire burning.mp3](http://www.freesound.org/people/SoundCollectah/sounds/158476/) | SoundCollectah |
| `3-162786-A-13` | [CricketFX.wav](http://www.freesound.org/people/Mark_Ian/sounds/162786/) | Mark_Ian |
| `3-163459-A-0` | [LBS_FX DOG Small Alert Bark001.wav](http://www.freesound.org/people/LittleBigSounds/sounds/163459/) | LittleBigSounds |
| `3-163727-A-3` | [Cow mooing in south of France (Limousin)](http://www.freesound.org/people/felix.blume/sounds/163727/) | felix.blume |
| `3-181132-A-14` | [bird chirps.wav](http://www.freesound.org/people/keweldog/sounds/181132/) | keweldog |
| `3-187549-A-6, 3-187549-B-6` | [Chickens in the hen house, in a farm in the south of Patagonia](http://www.freesound.org/people/felix.blume/sounds/187549/) | felix.blume |
| `3-243726-A-43` | [140619_Bike_06_R.wav](http://www.freesound.org/people/blaukreuz/sounds/243726/) | blaukreuz |
| `4-117627-A-25` | [footsteps - gravel pavement.wav](http://www.freesound.org/people/soundmary/sounds/117627/) | soundmary |
| `4-117630-A-25` | [footsteps woodland.wav](http://www.freesound.org/people/soundmary/sounds/117630/) | soundmary |
| `4-121532-A-42` | [01052010 Tornado siren test.flac](http://www.freesound.org/people/thaighaudio/sounds/121532/) | thaighaudio |
| `4-156993-A-19` | [Thunder.wav](http://www.freesound.org/people/chrscrwfrd18/sounds/156993/) | chrscrwfrd18 |
| `4-163697-A-13` | [Crickets Orchestra.flac](http://www.freesound.org/people/Znalac/sounds/163697/) | Znalac |
| `4-164661-A-12` | [Fire.wav](http://www.freesound.org/people/Adam_N/sounds/164661/) | Adam_N |
| `4-164859-A-1` | [rooster.wav](http://www.freesound.org/people/bob58/sounds/164859/) | bob58 |
| `4-165845-A-45` | [On a train in Argentina, between two wagons. Metal pieces are squeaking](http://www.freesound.org/people/felix.blume/sounds/165845/) | felix.blume |
| `4-168446-A-45` | [On a train, between the wagon with the door open (Hungary)](http://www.freesound.org/people/felix.blume/sounds/168446/) | felix.blume |
| `4-173865-A-9` | [ANML_M_Ext_Crows_Flock_Angry2.wav](http://www.freesound.org/people/conleec/sounds/173865/) | conleec |
| `4-175845-A-43` | [110703_17 car horn.WAV](http://www.freesound.org/people/toiletrolltube/sounds/175845/) | toiletrolltube |
| `4-178402-A-43` | [honk2.mp3](http://www.freesound.org/people/genel/sounds/178402/) | genel |
| `4-181563-A-12` | [Fire Crackling 01.wav](http://www.freesound.org/people/kingsrow/sounds/181563/) | kingsrow |
| `4-182368-A-12` | [Fire Crackling 02.mp3](http://www.freesound.org/people/kingsrow/sounds/182368/) | kingsrow |
| `4-182369-A-12` | [Fire Crackling 01.mp3](http://www.freesound.org/people/kingsrow/sounds/182369/) | kingsrow |
| `4-186935-A-44` | [engine_idle_loop.wav](http://www.freesound.org/people/ReadeOnly/sounds/186935/) | ReadeOnly |
| `4-186940-A-44` | [engine3_idle_loop.wav](http://www.freesound.org/people/ReadeOnly/sounds/186940/) | ReadeOnly |
| `4-187769-B-14` | [binaural-birds-06-05-2013.flac](http://www.freesound.org/people/dwareing/sounds/187769/) | dwareing |
| `4-188287-A-9` | [crow 1](http://www.freesound.org/people/pepv/sounds/188287/) | pepv |
| `4-191687-A-0` | [Dog Barks.wav](http://www.freesound.org/people/UnderlinedDesigns/sounds/191687/) | UnderlinedDesigns |
| `4-195805-A-13` | [crickets-and-bg.wav](http://www.freesound.org/people/arseniiv/sounds/195805/) | arseniiv |
| `4-197103-A-6` | [Chickens & Hens](http://www.freesound.org/people/musicradiocreative/sounds/197103/) | musicradiocreative |
| `4-198962-A-25, 4-198962-B-25` | [footsteps on wood](http://www.freesound.org/people/Mydo1/sounds/198962/) | Mydo1 |
| `4-207124-A-0` | [DogBARKING.wav](http://www.freesound.org/people/ahill86/sounds/207124/) | ahill86 |
| `4-215635-A-34` | [Open a can](http://www.freesound.org/people/edhutschek/sounds/215635/) | edhutschek |
| `4-218304-A-25, 4-218304-B-25` | [01-21 Footsteps, sneakers on gravel and leaves.wav](http://www.freesound.org/people/MentalSanityOff/sounds/218304/) | MentalSanityOff |
| `4-232495-A-6` | [Polish hen cackling.wav](http://www.freesound.org/people/eksaa/sounds/232495/) | eksaa |
| `5-51149-A-25` | [Footsteps Wooden Stairs Squeaking 1.wav](http://www.freesound.org/people/RutgerMuller/sounds/51149/) | RutgerMuller |
| `5-117773-A-16` | [roaring wind.aiff](http://www.freesound.org/people/klangfabrik/sounds/117773/) | klangfabrik |
| `5-156999-A-19, 5-156999-B-19, 5-156999-D-19` | [Lightening.wav](http://www.freesound.org/people/chrscrwfrd18/sounds/156999/) | chrscrwfrd18 |
| `5-179496-A-16` | [111224_04 wind.WAV](http://www.freesound.org/people/toiletrolltube/sounds/179496/) | toiletrolltube |
| `5-186924-A-12` | [Fire_Loop.wav](http://www.freesound.org/people/ReadeOnly/sounds/186924/) | ReadeOnly |
| `5-187201-A-4, 5-187201-B-4` | [file0306_pond_frog_bird_3.wav](http://www.freesound.org/people/maphill/sounds/187201/) | maphill |
| `5-189212-A-12` | [Burning Fire](http://www.freesound.org/people/Vurca/sounds/189212/) | Vurca |
| `5-194899-A-3, 5-194899-B-3, 5-194899-C-3, 5-194899-D-3` | [Distressed Mother Cow and Calves.wav](http://www.freesound.org/people/lolamadeus/sounds/194899/) | lolamadeus |
| `5-198278-A-7` | [Flies](http://www.freesound.org/people/miklovan/sounds/198278/) | miklovan |
| `5-200334-A-1, 5-200334-B-1` | [rooster_crows_inside.aif](http://www.freesound.org/people/jsbarrett/sounds/200334/) | jsbarrett |
| `5-208030-A-0` | [Chihuahua Barks](http://www.freesound.org/people/Mewsel/sounds/208030/) | Mewsel |
| `5-210540-A-13` | [crickets.wav](http://www.freesound.org/people/Sclolex/sounds/210540/) | Sclolex |
| `5-214362-A-17` | [ pouring Water into a glass ](http://www.freesound.org/people/edhutschek/sounds/214362/) | edhutschek |
| `5-219044-A-46` | [Church Clock Strikes 12.wav](http://www.freesound.org/people/JarredGibb/sounds/219044/) | JarredGibb |
| `5-243635-A-29` | [swallowing.wav](http://www.freesound.org/people/freakinbehemoth/sounds/243635/) | freakinbehemoth |
| `5-243773-A-44, 5-243773-B-44` | [Diesel-drive2.wav](http://www.freesound.org/people/fastson/sounds/243773/) | fastson |
| `5-243783-A-44` | [Diesel-drive.wav](http://www.freesound.org/people/fastson/sounds/243783/) | fastson |
| `5-244327-A-34` | [can open.wav](http://www.freesound.org/people/squashy555/sounds/244327/) | squashy555 |
