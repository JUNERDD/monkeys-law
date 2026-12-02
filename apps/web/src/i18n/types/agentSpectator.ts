import type {
  AgentControlMode,
  CalloutPresetId,
  DmBossAggression,
  DmMatchOutcome,
  ParticipantRole,
  TacticalStance,
} from '@monkeys-law/shared';

export interface AgentSpectatorMessages {
  readonly agentSpectator: {
    readonly participantRoles: Readonly<Record<ParticipantRole, string>>;
    readonly tacticalStances: Readonly<Record<TacticalStance, string>>;
    readonly controlModes: Readonly<Record<AgentControlMode, string>>;
    readonly controlModeShort: Readonly<Record<AgentControlMode, string>>;
    readonly calloutPresets: Readonly<Record<CalloutPresetId, string>>;
    readonly dmBossAggressions: Readonly<Record<DmBossAggression, string>>;
    readonly dmMatchOutcomes: Readonly<Record<DmMatchOutcome, string>>;
    readonly hostAsSpectatorTitle: string;
    readonly hostAsSpectatorDesc: string;
    readonly hostAsSpectatorBadge: string;
    readonly spectateByCodeButton: string;
    readonly copyRoomCode: string;
    readonly copySpectatorLink: string;
    readonly roomCodeCopied: string;
    readonly spectatorLinkCopied: string;
    readonly lobbyRoleAgent: string;
    readonly lobbySpectatorsHeading: (count: number) => string;
    readonly lobbyDmSeatHeading: string;
    readonly lobbyNoCombatantsHint: string;
    readonly hudAria: string;
    readonly spectatingBadge: string;
    readonly spectatorHostBadge: string;
    readonly byokButton: string;
    readonly combatantsStripAria: string;
    readonly waitingForCombatants: string;
    readonly controlAutopilotTag: string;
    readonly controlManualWsTag: string;
    readonly dmBarAria: string;
    readonly dmTitle: string;
    readonly dmActiveTag: string;
    readonly dmStandbyTag: string;
    readonly dmThreatLabel: string;
    readonly dmEventReady: string;
    readonly dmEventCooldown: (sec: number) => string;
    readonly dmCurseWindow: (sec: number) => string;
    readonly dmCurseSpent: string;
    readonly dmBossFocus: (slot: string) => string;
  };
}
