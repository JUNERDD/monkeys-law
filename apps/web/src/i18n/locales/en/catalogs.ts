import type { CatalogMessages } from '../../types.js';
import { campaignDifficultyStats } from '../campaignDifficulty.js';
import { EN_CHALLENGER_FIGHTERS } from './fightersChallengers.js';

export const EN_CATALOG_MESSAGES: CatalogMessages = {
  maps: {
    crownhold_keep: {
      name: 'Crownhold Keep',
      shortName: 'Keep',
      featureSummary:
        'Sprawling 4x twin-tower castle with breakable stone bridges, under-vault & siege crates',
    },
    sky_citadel: {
      name: 'Sky Citadel',
      shortName: 'Citadel',
      featureSummary:
        'Vast multi-island emerald archipelago, drifting cloud lifts, crystal spires & outer springs',
    },
    magma_foundry: {
      name: 'Magma Foundry',
      shortName: 'Foundry',
      featureSummary:
        'Colossal clockwork mega-foundry with rising lava tide, conveyors, blast barrels & shatterable grates',
    },
    neon_arcade: {
      name: 'Neon Arcade',
      shortName: 'Arcade',
      featureSummary:
        'Sweeping neon rooftop skyline with pinball bumper towers, breakable glass skylights & holo-pillars',
    },
    emerald_canopy: {
      name: 'Emerald Canopy',
      shortName: 'Canopy',
      featureSummary:
        'Towering ancient great-tree with giant spring mushroom shafts, hanging boughs & root-hollow sanctuary',
    },
    frostpeak_glacier: {
      name: 'Frostpeak Glacier',
      shortName: 'Glacier',
      featureSummary:
        'Twin alpine spires with opposing ice-slide conveyors, glacier cable-lifts & crystal skylight vault',
    },
    sunken_abyss: {
      name: 'Sunken Abyss',
      shortName: 'Abyss',
      featureSummary:
        'Grand low-gravity drowned sandstone temple with thermal geyser trenches, aqueducts & coral walls',
    },
    astral_colosseum: {
      name: 'Astral Colosseum',
      shortName: 'Astral',
      featureSummary:
        'Colossal celestial arena with orbiting starlight bridges, bumper conduits & observatory wings',
    },
    sunspire_bazaar: {
      name: 'Sunspire Bazaar',
      shortName: 'Bazaar',
      featureSummary:
        'Sandstone bazaar rooftops, silk canopy awnings, caravan lifts & brass bounce drums',
    },
    clockwork_harbor: {
      name: 'Clockwork Harbor',
      shortName: 'Harbor',
      featureSummary:
        'Grand coastal brass port with giant bronze gearwheels, steamship cranes & cargo conveyors',
    },
    whispering_bamboo: {
      name: 'Whispering Bamboo',
      shortName: 'Bamboo',
      featureSummary:
        'Misty jade mountain sanctum with swaying bamboo bridges, stone lantern shrines & spring-reed canopies',
    },
    obsidian_throne: {
      name: 'Obsidian Throne',
      shortName: 'Throne',
      featureSummary:
        'Colossal shattered basalt tribunal suspended by gilded decree chains, obelisk bumpers & astral vaults',
    },
  },
  mapSizeTiers: {
    standard: 'Standard',
    large: 'Large',
    grand: 'Grand',
    colossal: 'Colossal',
  },
  difficulties: {
    casual: {
      name: 'Casual',
      shortDesc: 'Relaxed rivals, softer enemies and an extra ring-out stock.',
      botSummary: 'Rival bots react every 6 ticks and rarely guard. Arena events come less often.',
      pveSummary: `Small groups leave long openings between attacks. You get an extra ring-out stock. ${campaignDifficultyStats('casual', 'en')}`,
    },
    normal: {
      name: 'Normal',
      shortDesc: 'Balanced rivals and room to counter in the campaign.',
      botSummary:
        'Rival bots react every 3 ticks, chain hits and recover from the edge. Arena events run at their usual pace.',
      pveSummary: `Enemies space out attacks on each hero. Watch for the boss warning, then dodge or interrupt. ${campaignDifficultyStats('normal', 'en')}`,
    },
    hard: {
      name: 'Hard',
      shortDesc: 'Fast counters, full campaign groups and shorter boss warnings.',
      botSummary:
        'Rival bots react every 2 ticks, parry and pursue offstage. Arena events come more often.',
      pveSummary: `Full groups attack in quicker succession. Bosses give less warning. ${campaignDifficultyStats('hard', 'en')}`,
    },
    nightmare: {
      name: 'Nightmare',
      shortDesc: '30Hz frame-accurate bots, lethal raids, -1 stock, no auto-revive.',
      botSummary:
        'Rival bots react every tick, pursue combos and steer out of launches. Arena events are most frequent.',
      pveSummary: `Reinforced groups leave little time between attacks. You have one fewer ring-out stock. ${campaignDifficultyStats('nightmare', 'en')}`,
    },
  },
  fighters: {
    bramble: {
      name: 'Bramble',
      title: 'Crimson Berry Knight',
      specialName: 'Thornblade Dash Slash',
      upSpecialName: 'Rising Thorn Uppercut',
      upSpecialDesc:
        'Launches skyward with a spiraling thornblade slash that slices foes and recovers high.',
      specialDesc:
        'Lunges forward in a swift thornblade cleave that pierces guards and closes gaps.',
      downSpecialName: 'Thorn Parry Stance',
      downSpecialDesc:
        'Counter stance that negates incoming hits and unleashes a 360° thorny counter-slash.',
      ultimateName: 'Crimson Blade Tempest',
      ultimateDesc:
        '4-hit teleporting thornblade flurry locking onto the nearest rival with a crimson finisher.',
    },
    voltbean: {
      name: 'Volt Bean',
      title: 'Espresso Spark',
      specialName: 'Jitter Bolt',
      upSpecialName: 'Spark Blink',
      upSpecialDesc:
        'Teleports upward in a crackling arc of lightning, shocking nearby rivals on re-entry.',
      specialDesc:
        'Fires crackling high-velocity electric bolts that chain pressure across platforms.',
      downSpecialName: 'Overclock Tesla Coil',
      downSpecialDesc:
        'Deploys a shock pylon that pulses electric arcs and supercharges Volt Bean nearby.',
      ultimateName: 'Hyper-Volt Thunderstorm',
      ultimateDesc:
        'Calls down 4 sequential lightning pillars across both flanks with a turbo overdrive aura.',
    },
    aubergoliath: {
      name: 'Aubergoliath',
      title: 'Eggplant Heavy',
      specialName: 'Quake Slam',
      upSpecialName: 'Meteor Vault',
      upSpecialDesc:
        'Vaults upward with heavy armor before slamming back down with a meteor-spike shockwave.',
      specialDesc:
        'Armored ground-crushing slam that launches nearby fighters and shatters weak props.',
      downSpecialName: 'Iron Bulwark Roar',
      downSpecialDesc:
        'Activates 2.5s Super-Armor and erupts a radial shockwave that shatters props and shields.',
      ultimateName: 'Colossus Cataclysm',
      ultimateDesc:
        'Leaps skyward then meteor-dives into a colossal tectonic quake that shatters bridges.',
    },
    peachy: {
      name: 'Peachy',
      title: 'Peach Acrobat',
      specialName: 'Spinning Cyclone',
      upSpecialName: 'Peach Parasol Lift',
      upSpecialDesc:
        'Floats upward on an ornate parasol updraft, sweeping airborne foes with gentle drift control.',
      specialDesc:
        'Whirling ribbon cyclone that juggles rivals horizontally with crisp multi-hit combo lift.',
      downSpecialName: 'Petal Illusion Dash',
      downSpecialDesc: 'Invulnerable evasive hop that leaves behind an explosive petal decoy bomb.',
      ultimateName: 'Grand Blossom Typhoon',
      ultimateDesc:
        'Summons a pulling blossom vortex that combos rivals with ribbons while healing Peachy.',
    },
    zestlock: {
      name: 'Zestlock',
      title: 'Citrus Bomber',
      specialName: 'Bouncy Acid Lob',
      upSpecialName: 'Citrus Jet',
      upSpecialDesc:
        'Blasts skyward on a pressurized citrus fizz plume that scorches rivals directly below.',
      specialDesc:
        'Lobs bouncing alchemical citrus flasks across tiers to zone ledges and crowd clusters.',
      downSpecialName: 'Alchemical Acid Pool',
      downSpecialDesc:
        'Shatters a flask underfoot creating a sticky acid pool that slows and corrodes rivals.',
      ultimateName: 'Supernova Citrus Barrage',
      ultimateDesc: 'Launches a fanned salvo of 6 glowing citrus mortar bombs across both flanks.',
    },
    gilded: {
      name: 'Gilded',
      title: 'Gilded Vault Trickster',
      specialName: 'Vault Reflect Burst',
      upSpecialName: 'Golden Warp',
      upSpecialDesc:
        'Steps through a gilded vault sigil to warp skyward and reappear in a dazzling flash.',
      specialDesc:
        'Unleashes a golden ward burst that reflects incoming projectiles back with extra punch.',
      downSpecialName: 'Gilded Time-Seal',
      downSpecialDesc:
        'Places a floating golden snare that freezes the first rival touching it in place.',
      ultimateName: 'Sovereign Vault Cannon',
      ultimateDesc:
        'Locks on with a golden reticle and fires a stage-spanning piercing solar laser.',
    },
    ...EN_CHALLENGER_FIGHTERS,
  },
  items: {
    hammer: 'Crownfall Hammer',
    bomb: 'Blast Bomb',
    peach_heal: 'Healing Peach',
    star_orb: 'Star Orb',
    slime_blaster: 'Slime Blaster',
    spring_mine: 'Spring Mine',
    katana: 'Storm Katana',
    greatsword: 'Titan Greatsword',
    railgun: 'Plasma Railgun',
    frost_staff: 'Frostbite Staff',
    boomerang: 'Razor Boomerang',
    lightning_rod: 'Thunder Rod',
    ult_core: 'Overdrive Core',
  },
  arenaEvents: {
    meteor_shower: {
      name: 'Meteor Shower',
      subtitle: 'Flaming meteors incoming — watch the bridges!',
    },
    lightning_storm: {
      name: 'Thunderstorm Strike',
      subtitle: 'Sky-to-floor lightning pillars locking on!',
    },
    supply_airlift: {
      name: 'Supply Airlift',
      subtitle: 'Parachuting high-tier weapons dropping across stage!',
    },
    hurricane_gale: {
      name: 'Hurricane Gale',
      subtitle: 'Howling crosswind tunnel sweeping every deck!',
    },
    magma_geyser: {
      name: 'Volcanic Geysers',
      subtitle: 'Floor vents superheating — high-altitude launch!',
    },
    overdrive_surge: {
      name: 'Overdrive Surge',
      subtitle: 'Stand inside the beacon to supercharge Ultimate!',
    },
  },
  awards: {
    gravitys_favorite: {
      title: "Gravity's Favorite",
      subtitle: 'Most enthusiastic visitor to the blast zones',
      primaryStatLabel: 'Blast-zone KOs taken',
    },
    dash_menace: {
      title: 'Knockout Menace',
      subtitle: 'Turned Damage % into low-Earth orbit',
      primaryStatLabel: 'Damage % dealt',
      fallbackStatLabel: 'Dashes fired',
    },
    chaos_architect: {
      title: 'Chaos Architect',
      subtitle: 'Unleashed the wildest Monkey Paw rule mayhem',
      primaryStatLabel: 'Mod chaos triggers',
      fallbackStatLabel: 'Wishes cast',
    },
    edge_walker: {
      title: 'Ledge Legend',
      subtitle: 'Lived dangerously off-stage and lived to tell the tale',
      primaryStatLabel: 'Seconds off-stage',
    },
    boss_slayer: {
      title: 'Boss Slayer',
      subtitle: 'Dealt the decisive blows against the Shattered Crown bosses',
      primaryStatLabel: 'Boss KOs & damage',
    },
    team_savior: {
      title: 'Team Savior',
      subtitle: 'Kept the fellowship standing with clutch mid-battle rescues',
      primaryStatLabel: 'Teammates revived',
    },
    keeper_of_secrets: {
      title: 'Keeper of Secrets',
      subtitle: 'Uncovered the hidden myths and True Ending of the Shattered Crown',
      primaryStatLabel: 'Secrets discovered',
    },
  },
};
