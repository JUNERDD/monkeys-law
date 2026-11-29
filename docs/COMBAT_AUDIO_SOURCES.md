# Combat sound sources

The renderer ships 24 one-shots in `/audio/sfx/combat-foley.wav`, a mono, 24 kHz, 16-bit PCM bank. The offsets in `apps/web/src/audio/foleyCatalog.ts` address each one-shot independently. A 10 ms gap separates adjacent slices.

## Recording credits

The following authors published their recordings under CC0 1.0. The dedication permits editing, mixing and redistribution with commercial games, including offline installs. Attribution is optional under CC0. The credits below identify the creators and preserve their requested names. [CC0 1.0 terms](https://creativecommons.org/publicdomain/zero/1.0/legalcode.en)

| Original submission | Creator | Recordings used |
| --- | --- | --- |
| Punch | Iwan “qubodup” Gabovitch | [Author’s release](https://opengameart.org/content/punch) · [Archive](https://opengameart.org/sites/default/files/qubodupPunch.7z) |
| Impact | Iwan “qubodup” Gabovitch | [Author’s release](https://opengameart.org/content/impact) · [Archive](https://opengameart.org/sites/default/files/qubodupImpact.7z) |
| Swishes Sound Pack | artisticdude | [Author’s release](https://opengameart.org/content/swishes-sound-pack) · [Archive](https://opengameart.org/sites/default/files/swishes.zip) |
| 50 RPG sound effects | Kenney.nl | [Author’s release](https://opengameart.org/content/50-rpg-sound-effects) · [Archive](https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip) |
| Breathing Tired | mikeask | [Author’s release](https://opengameart.org/content/breathing-tired) · [WAV](https://opengameart.org/sites/default/files/breathing%20tired.wav) |
| ropes | ssierra1202 | [Author’s release](https://freesound.org/people/ssierra1202/sounds/391946/) · [HQ recording](https://cdn.freesound.org/previews/391/391946_6450069-hq.mp3) |
| highvoltagearc.wav | Sclolex | [Author’s release](https://freesound.org/people/Sclolex/sounds/210878/) · [HQ recording](https://cdn.freesound.org/previews/210/210878_985466-hq.mp3) |
| metal creak | Rae_chuuu | [Author’s release](https://freesound.org/people/Rae_chuuu/sounds/797978/) · [HQ recording](https://cdn.freesound.org/previews/797/797978_12873269-hq.mp3) |
| rockfall2a.wav | AlanCat | [Author’s release](https://freesound.org/people/AlanCat/sounds/389303/) · [HQ recording](https://cdn.freesound.org/previews/389/389303_5486695-hq.mp3) |
| Ratchet Wrench Slow Multiple | Rudmer_Rotteveel | [Author’s release](https://freesound.org/people/Rudmer_Rotteveel/sounds/591528/) · [HQ recording](https://cdn.freesound.org/previews/591/591528_4921277-hq.mp3) |
| Ice Break Crunch Crack Foott 02 | JackMenhorn | [Author’s release](https://freesound.org/people/JackMenhorn/sounds/213579/) · [HQ recording](https://cdn.freesound.org/previews/213/213579_154322-hq.mp3) |

The original OpenGameArt submissions link to the CC0 dedication, and the Kenney archive includes a license file. The six Freesound authors’ pages also link to CC0. Their platform-hosted high-quality MP3 previews supplied the source audio for the cuts below. Gabovitch identifies three of his own CC0 recordings as the basis for the Punch and Impact collections. [Creator profile](https://opengameart.org/users/qubodup) · [Punching bag](https://freesound.org/people/qubodup/sounds/53985/) · [Metal hammer and wood](https://freesound.org/people/qubodup/sounds/54849/) · [Slime](https://freesound.org/people/qubodup/sounds/127449/)

## Edits and source ranges

Each entry identifies the exact downloaded filename, or the filename inside its source archive. Times are milliseconds from the start of the decoded recording, before the listed playback speed change. The master folds the cuts to mono, filters each layer for its role, blends the transients and fades the ends.

| Cue | Recording cuts and playback speed | Length |
| --- | --- | ---: |
| `light1` | `qubodupImpactMeat01.flac` 11–145 ms × 1.07, `qubodupPunch01.flac` 2–90 ms × 1.18 | 128 ms |
| `light2` | `qubodupImpactMeat02.flac` 2–131 ms × 1.08, `qubodupImpactWood.flac` 0–69 ms × 1.02 | 135 ms |
| `heavy1` | `qubodupPunch03.flac` 1–207 ms × 0.92, `qubodupImpactWood.flac` 0–86 ms × 1.08 | 226 ms |
| `heavy2` | `qubodupPunch04.flac` 1–207 ms × 0.91, `qubodupImpactMeat01.flac` 11–109 ms × 0.97 | 230 ms |
| `smash` | `qubodupPunch01.flac` 1–224 ms × 0.82, `qubodupImpactStone.flac` 0–192 ms × 0.82, `qubodupImpactWood.flac` 0–109 ms × 1.03 | 302 ms |
| `swing` | `swish-11.wav` 12–95 ms × 1.02, `cloth2.ogg` 95–217 ms × 1.11 | 122 ms |
| `release` | `swish-7.wav` 10–178 ms × 0.83, `swish-11.wav` 15–98 ms × 0.92, `cloth2.ogg` 93–262 ms × 0.9 | 257 ms |
| `land` | `footstep08.ogg` 5–154 ms × 1, `dropLeather.ogg` 39–221 ms × 1.1 | 170 ms |
| `confirm` | `bookPlace2.ogg` 35–131 ms × 1.03, `metalClick.ogg` 85–145 ms × 1 | 103 ms |
| `back` | `bookClose.ogg` 70–145 ms × 1, `dropLeather.ogg` 47–123 ms × 1 | 85 ms |
| `page` | `bookFlip2.ogg` 32–235 ms × 1, `bookPlace2.ogg` 35–102 ms × 1.03 | 208 ms |
| `blade` | `drawKnife2.ogg` 41–221 ms × 1.02, `knifeSlice2.ogg` 19–194 ms × 1.1 | 195 ms |
| `frost` | `213579_154322-hq.mp3` 27015–27214 ms × 1, `213579_154322-hq.mp3` 20693–20795 ms × 0.98 | 243 ms |
| `burst` | `qubodupImpactMetal.flac` 0–158 ms × 0.77, `swish-7.wav` 19–151 ms × 0.76, `qubodupImpactStone.flac` 1–166 ms × 0.8 | 263 ms |
| `windup` | `391946_6450069-hq.mp3` 2058–2307 ms × 0.97, `391946_6450069-hq.mp3` 693–967 ms × 1, `cloth2.ogg` 93–210 ms × 1, original gathered-string resonance | 300 ms |
| `warning` | `qubodupImpactMetal.flac` 0–126 ms × 0.82, `metalPot1.ogg` 83–206 ms × 0.83, `qubodupImpactMetal.flac` 0–147 ms × 0.72, `metalPot2.ogg` 139–261 ms × 0.77, original damped bell resonance | 360 ms |
| `takeoff` | `footstep04.ogg` 75–201 ms × 1.05, `clothBelt2.ogg` 73–226 ms × 1.05 | 145 ms |
| `arc` | `210878_985466-hq.mp3` 1208–1369 ms × 1, `metalClick.ogg` 84–124 ms × 1 | 169 ms |
| `resonantCast` | `797978_12873269-hq.mp3` 12055–12263 ms × 0.97, `swish-11.wav` 11–101 ms × 0.94 | 237 ms |
| `ultimate` | `qubodupPunch03.flac` 0–202 ms × 0.84, `swish-7.wav` 10–154 ms × 0.82, `389303_5486695-hq.mp3` 257–481 ms × 0.94, `qubodupImpactStone.flac` 0–179 ms × 0.83, `389303_5486695-hq.mp3` 708–849 ms × 1.05 | 348 ms |
| `guard` | `qubodupImpactMetal.flac` 0–144 ms × 1, `metalPot2.ogg` 135–259 ms × 0.89 | 187 ms |
| `pickup` | `handleCoins2.ogg` 61–214 ms × 1.07, `metalClick.ogg` 85–143 ms × 0.95 | 149 ms |
| `breath` | `breathing tired.wav` 169–351 ms × 1.04 | 211 ms |
| `ready` | `591528_4921277-hq.mp3` 34–107 ms × 1, `metalLatch.ogg` 36–109 ms × 0.91, `bookPlace2.ogg` 33–97 ms × 0.95 | 203 ms |

The charge blends two portions of a rope pull with cloth. The danger cue uses two recorded metal strikes spaced 128 ms apart. These two cues include a quieter, original resonant layer. The local Gemini API CLI 0.5.0 (`generate -m gemini-flash-latest`) supplied the deterministic DSP recipe, which Python’s standard library rendered using seeded noise and oscillators. The string and bell layers enter the premix at 18% and 12% respectively of their accompanying peak-normalized Foley.

The electrical cue uses a recorded transformer arc. The resonant cast combines a recording of a metal spring under load with moving air. The frost cue uses two sections of ice broken underfoot. The ultimate adds a real rockfall and delayed debris to the initial impact. The ready cue uses a socket wrench engaging several teeth, followed by a latch. The breath comes from one unvoiced exhalation.

## Master checks

The two light hits have 19–30% of their spectral energy below 280 Hz. The heavy hits have 63–68% in that band and last 226–230 ms, compared with 128–135 ms for the light hits. The short swing lasts 122 ms. Its charged release adds a lower sweep lasting 257 ms. The ultimate peaks at −2.1 dBFS. The exertion cue peaks at −13 dBFS and contains about 170 ms of audible breath.

The final bank contains 124,944 frames (5.206 s) in 249,932 bytes. Its highest sample is -1.9 dBFS. All 24 slices start and end at zero.

SHA-256 hashes identify the exact downloaded sources and edited master.

| Download or master | SHA-256 |
| --- | --- |
| `qubodupPunch.7z` | `757795e8778acc377abacea902052c2dc707583c69d00b8baa2e76b670a02398` |
| `qubodupImpact.7z` | `98d72b55d6f78a32072439ed4d052fc43fdd80b8b409d18a9bb3150fc2ccd97b` |
| `swishes.zip` | `7980215241b739a787dcf26f660ce510bb237900968789395a86911619795693` |
| `RPGsounds_Kenney.zip` | `3ae398ad63e293f9c450bda22d5d81c3af69c74df66fc1400f33c012c0bbc231` |
| `breathing tired.wav` | `08d9c9e15426f0cd889b63867a3bc68bafd985e8d39fd57f805d4372b23aeeca` |
| `391946_6450069-hq.mp3` | `732356f16f569577059d07069cc4a56f25edf3ea88c097acc283956617e4e2db` |
| `210878_985466-hq.mp3` | `eed39acdbfcb4f3c4e56cd27fa51d5932b84e70e79a2e51f814c914ae10f2536` |
| `797978_12873269-hq.mp3` | `bf43a87c9e0c447698abbe63d4efda1565ffbad446713d79e65b5f4c93657605` |
| `389303_5486695-hq.mp3` | `db15885029d027756ef2b90114c202f4837f10a128371f493904b4886818ffcd` |
| `591528_4921277-hq.mp3` | `9c4b32a58173d8f53894632e19ffdcf6e98f349bfcb6fb8ebb2075560c5b4544` |
| `213579_154322-hq.mp3` | `8f6113038bbb019b2076d034753f3795902412d69010e5a374848a2c5239bdad` |
| `combat-foley.wav` | `455177f9a780180d4f83c1a271ffbeeea120470f5a667fc2f174daabe7bfa147` |

## In-game comparison

On 2026-11-29, the baseline (`49e229f`) and this mix ran the same Voltbean inputs through the offline solo match host, seed 7531. The production snapshot handler and mixer rendered the excerpts in Chromium at 48 kHz stereo. Actor positions, action states and health matched across all 292 replayed match frames. The 13.5-second comparison keeps both versions at the default master gain of 0.68 and music gain of 0.34. The PvE excerpts include the original battle and boss music and Mandarin announcements. The isolated hits and PvP excerpts have music muted.

| Time | What to listen for |
| --- | --- |
| 0–2.7 s | Fighter select, air moving past a missed swing, then an isolated light, heavy and smash contact. The heavy sample has a lower body and a longer decay. |
| 2.8–5.3 s | PvP charge friction starts at 3.10 s, releases with a long sweep at 3.77 s, then a shoe lands at 5.10 s. |
| 5.6–8.7 s | In the Crownhold group, the light landing at 7.66 s has a 15 ms contact transient 3.5 dB above the rest of the mix by RMS. The shoe and leather then decay under the fight. |
| 9–13.5 s | The announcer introduces the boss. At 12.13 s and 12.56 s the player enters a threatening column and hears the metal double strike. |

| Measure in this comparison | Baseline | Updated |
| --- | ---: | ---: |
| Peak simultaneous effect voices | 24 | 16 |
| Peak digital mix, dBFS | +0.29 | −2.44 |
| Channel samples above full scale | 10 | 0 |

The updated mixer played all 34 effects identified as the local player's actions and both boss warnings in these excerpts. It served 169 of 174 accepted effects from the recorded bank. A second render muted just the foreground cues at their output, retaining the same voice reservations, cooldowns and mix automation. Subtracting this render from the full mix put the first warning 1.0 dB above the other audio by RMS, including 5.2 dB in the 250–1,000 Hz band. These are measurements of the replay. Model-assisted listening also recovered the Mandarin boss announcement in both versions.

With the bank request deliberately held through the first gesture, the first hit used the immediate fallback. Scheduling took 0.6 ms on an Apple M4 in this run. Chromium subsequently decoded the bank in 6.0 ms. Completing the download triggered no additional sound, the next hit used the recording, and the muted output measured zero. These timings use the offline audio context and exclude speaker output latency.

The geometry regression fixtures use the same event path. A belt-scroll lightning column with omitted depth warns on the zero lane. At depth 120 it falls outside the engine's 85-unit tolerance. Recovery sound, startup ring and flash share the cast projection at depth 100. On the campaign road at ground Y 220, a lightning column that intersects the road places its discharge and shockwave at the projected ground. A suspended column keeps its free-air offsets.
