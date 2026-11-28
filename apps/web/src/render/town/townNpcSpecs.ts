import type { AllTownNpcId } from '@monkeys-law/shared';

export interface NpcVisualSpec {
  readonly cloak: string;
  readonly cloakShade: string;
  readonly accent: string;
  readonly skin: string;
  readonly hair: string;
  readonly boot: string;
  readonly height: number;
  readonly floating?: boolean;
  readonly outfit: 'robe' | 'armor' | 'apron' | 'smith' | 'parka' | 'coat';
  readonly headgear:
    | 'scholar'
    | 'headband'
    | 'bonnet'
    | 'goggles'
    | 'veil'
    | 'explorer_hat'
    | 'cap'
    | 'fur_hood'
    | 'turban'
    | 'pointed_hood'
    | 'captain_cap'
    | 'hairpin';
}

export const NPC_VISUALS: Readonly<Record<AllTownNpcId, NpcVisualSpec>> = {
  elder_rowan: {
    cloak: '#567347',
    cloakShade: '#3B5230',
    accent: '#D9C7A3',
    skin: '#F3D5B5',
    hair: '#E2E4E8',
    boot: '#4A3628',
    height: 58,
    outfit: 'robe',
    headgear: 'scholar',
  },
  warden_kael: {
    cloak: '#A65D2E',
    cloakShade: '#753E1B',
    accent: '#64707D',
    skin: '#EBC7A2',
    hair: '#5C3B24',
    boot: '#3B3532',
    height: 60,
    outfit: 'armor',
    headgear: 'headband',
  },
  innkeeper_mira: {
    cloak: '#B84354',
    cloakShade: '#872D3C',
    accent: '#F2E8D5',
    skin: '#F6D7BA',
    hair: '#6E452B',
    boot: '#543A28',
    height: 54,
    outfit: 'apron',
    headgear: 'bonnet',
  },
  smith_gorim: {
    cloak: '#4A4542',
    cloakShade: '#322E2C',
    accent: '#9C5430',
    skin: '#E6BD97',
    hair: '#8A8E96',
    boot: '#2B2726',
    height: 54,
    outfit: 'smith',
    headgear: 'goggles',
  },
  mystic_lyra: {
    cloak: '#6A428C',
    cloakShade: '#4A2B66',
    accent: '#DFC47C',
    skin: '#F7DFC8',
    hair: '#E8E4F0',
    boot: '#3C2A4D',
    height: 57,
    floating: true,
    outfit: 'robe',
    headgear: 'veil',
  },
  peddler_pip: {
    cloak: '#3D7380',
    cloakShade: '#28505B',
    accent: '#C99648',
    skin: '#F2CFAF',
    hair: '#7A4E2D',
    boot: '#523823',
    height: 48,
    outfit: 'coat',
    headgear: 'explorer_hat',
  },
  npc_oakhaven_maren: {
    cloak: '#526474',
    cloakShade: '#394856',
    accent: '#B8894F',
    skin: '#EFC9A5',
    hair: '#63432E',
    boot: '#3D352E',
    height: 54,
    outfit: 'coat',
    headgear: 'cap',
  },
  npc_frosthearth_tova: {
    cloak: '#3F6A8A',
    cloakShade: '#2B4C66',
    accent: '#EAE3D6',
    skin: '#F5D8BD',
    hair: '#B87642',
    boot: '#433830',
    height: 56,
    outfit: 'parka',
    headgear: 'fur_hood',
  },
  npc_sunspire_nadir: {
    cloak: '#B57D44',
    cloakShade: '#85592D',
    accent: '#4F7E7A',
    skin: '#DFAF82',
    hair: '#2E2622',
    boot: '#5C432E',
    height: 58,
    outfit: 'robe',
    headgear: 'turban',
  },
  npc_undercity_bit: {
    cloak: '#3B3A5E',
    cloakShade: '#272642',
    accent: '#B8734A',
    skin: '#F2D8C2',
    hair: '#4B4463',
    boot: '#2F2C38',
    height: 46,
    outfit: 'robe',
    headgear: 'pointed_hood',
  },
  npc_harbor_brine: {
    cloak: '#355E5A',
    cloakShade: '#23413E',
    accent: '#C9A45A',
    skin: '#E3B991',
    hair: '#B8BFC7',
    boot: '#2E2926',
    height: 56,
    outfit: 'coat',
    headgear: 'captain_cap',
  },
  npc_cloister_vesper: {
    cloak: '#4A4673',
    cloakShade: '#322F52',
    accent: '#D4B66A',
    skin: '#F6DFC9',
    hair: '#2E2A42',
    boot: '#38324F',
    height: 54,
    outfit: 'robe',
    headgear: 'hairpin',
  },
};
