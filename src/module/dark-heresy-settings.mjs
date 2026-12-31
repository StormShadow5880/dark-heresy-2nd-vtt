import { registerMigration2Setting } from './market/migration2-service.mjs';
import { registerMerchantSettings } from './market/merchant-service.mjs';
import { registerOrderSettings } from './market/orders-service.mjs';
import { registerWarpLockSetting } from './combat/warp-lock.mjs';
import { registerTacticalSettings } from './tactical/tactical-settings.mjs';
import { SYSTEM_ID } from './hooks-manager.mjs';
import { registerClockSettings } from './ui/world-clock.mjs';
import { registerMarketSettings } from './market/location-store.mjs';
import { registerLootSettings } from './loot/loot-service.mjs';
import { registerDeathSettings } from './combat/death-service.mjs';
import { registerMaintenanceMenu } from './loot/maintenance.mjs';
import { registerTicketSettings } from './tickets/ticket-service.mjs';
import { registerAvailabilitySettings } from './market/availability-service.mjs';
import { registerSaleSettings } from './market/sale-service.mjs';
import { registerHistorySettings } from './market/history-service.mjs';
import { registerRequestSettings } from './market/acquisition-service.mjs';
import { registerStockSettings } from './market/stock-service.mjs';
import { registerMigrationSettings } from './market/migration-service.mjs';
import { registerFactionSettings } from './relations/factions.mjs';
import { registerTimeSettings } from './actions/time-runner.mjs';
import { SOUND_SETTINGS, SOUND_VOLUME_SETTING } from './vfx/vfx-config.mjs';

export class DarkHeresySettings {

    static SETTINGS = {
        worldVersion: 'world-version',
        simpleAttackRolls: 'simple-attack-rolls',
        simplePsychicRolls: 'simple-psychic-rolls',
        processActiveEffectsDuringCombat: 'active-effects-during-combat',
        darkChat: 'dark-chat',
        woundsFormula: 'wounds-formula',
        meleeRules: 'melee-rules',
        autoCombat: 'auto-combat',
        autoMovement: 'auto-movement',
        creatorStartingXp: 'creator-starting-xp',
        creatorVeteran: 'creator-veteran',
        creatorRandom: 'creator-random',
        creatorGuide: 'creator-guide',
        creatorGuideOpen: 'creator-guide-open',
        rulebookMacro: 'rulebook-macro-created',
        restEpoch: 'rest-epoch',
        vfx: 'vfx-enabled',
        classicAttackDialog: 'classic-attack-dialog',
        attackPanel: 'attack-panel',

    }

    /** CSS class on the body that switches the dark chat on (see scss/ui/_chat-log.scss) */
    static DARK_CHAT_CLASS = 'dh-dark-chat';

    static applyDarkChat() {
        document.body.classList.toggle(DarkHeresySettings.DARK_CHAT_CLASS, !!game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.darkChat));
    }

    static registerSettings() {
        // IM-001: house rule of Dark Maledictum (source: Imperium Maledictum), see docs/imperium-maledictum-imports.md
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.woundsFormula, {
            name: 'Maximum Wounds Rule',
            hint: 'House rule (source: Imperium Maledictum): Max Wounds = Strength Bonus + 2 x Toughness Bonus + Willpower Bonus, calculated automatically for player characters and updated when traits, powers or effects change a characteristic. Manual: the maximum entered on the sheet is used.',
            scope: 'world',
            config: true,
            default: 'im',
            type: String,
            choices: {
                im: 'House rule (calculated)',
                manual: 'Manual (as entered)',
            },
            onChange: () => game.actors?.forEach((a) => a.prepareData?.()),
        });
        // Retired: the opposed melee mode is gone, melee follows Dark Heresy 2E (Dodge and Parry use the Reaction). Kept registered so that a stored value does not break; not shown.
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.meleeRules, {
            scope: 'world',
            config: false,
            default: 'dh2',
            type: String,
        });
        // Local switch back to the old attack window (the new one only presents the same form differently)
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.classicAttackDialog, {
            name: 'Classic attack window',
            hint: 'Use the old, plain attack window instead of the compact one with the dial. Only for you; the attack itself is the same.',
            scope: 'client',
            config: true,
            default: false,
            type: Boolean,
        });
        // Open state and last tab of the attack window's side panel (only this user, only this browser; never a roll value)
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.attackPanel, { scope: 'client', config: false, default: { open: false, tab: 'options' }, type: Object });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.rulebookMacro, {
            scope: 'world',
            config: false,
            default: false,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.autoMovement, {
            name: 'Movement takes actions',
            hint: 'Moving the token of the character whose turn it is takes a Half Action (up to the half distance) or both Half Actions (further), and the ruler shows the zones by colour. Needs the action account. Nothing is blocked.',
            scope: 'world',
            config: true,
            default: false,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.vfx, {
            name: 'Module: Visual Effects (Sequencer + JB2A)',
            hint: 'Play animations for Las weapons, Psychic Bolt and Psychic Blast. Needs the modules Sequencer and JB2A Free Content; without them everything works as before.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
        });
        registerClockSettings();
        registerTacticalSettings();
        registerWarpLockSetting();
        registerTimeSettings();
        registerFactionSettings();
        for (const { key, name } of Object.values(SOUND_SETTINGS)) {
            game.settings.register(SYSTEM_ID, key, {
                name,
                hint: 'Audio file played with the animation (needs Sequencer). Empty = silent. Example: modules/my-sounds/laser.ogg',
                scope: 'world',
                config: true,
                default: '',
                type: String,
                filePicker: 'audio',
            });
        }
        game.settings.register(SYSTEM_ID, 'vfx-floating-numbers', {
            name: 'Floating damage and healing numbers',
            hint: 'Shows "-3" in red above a token that loses wounds and "+4" in green when it is healed (needs Sequencer).',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, SOUND_VOLUME_SETTING, {
            name: 'Sound volume of the effects',
            scope: 'world',
            config: true,
            default: 0.6,
            type: Number,
            range: { min: 0, max: 1, step: 0.05 },
        });
        game.settings.register(SYSTEM_ID, 'module-time', {
            name: 'Module: Time (clock bar, running clock, rest planner)',
            hint: 'Switch off to run without the world clock bar, the automatic clock and the rest planner. The world time itself, the recovery timers, the 24 h rest and the unconscious time of fatigue keep working. Stored data is not touched.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
            requiresReload: true,
        });
        game.settings.register(SYSTEM_ID, 'module-relations', {
            name: 'Module: Patrons, contacts and relationships',
            hint: 'Switch off to hide the patron and relationship panel, the relationship section of social tests and the patron and faction tools. Existing patrons and contacts stay stored.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
            requiresReload: true,
        });
        game.settings.register(SYSTEM_ID, 'module-market', {
            name: 'Module: Manufactorum (shop and locations)',
            hint: 'Switch off to hide the location line in the clock and the Manufactorum. Stored locations are not touched.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
            requiresReload: true,
        });
        game.settings.register(SYSTEM_ID, 'module-loot', {
            name: 'Module: Treasure board (shared loot)',
            hint: 'Switch off to hide the treasure board. An open board stays stored.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
            requiresReload: true,
        });
        game.settings.register(SYSTEM_ID, 'module-tickets', {
            name: 'Module: Tickets',
            hint: 'Switch off to hide the ticket window. Stored tickets stay.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
            requiresReload: true,
        });
        registerTicketSettings();
        registerLootSettings();
        registerDeathSettings();
        registerMaintenanceMenu();
        registerMarketSettings();
        registerOrderSettings();
        registerMerchantSettings();
        registerMigration2Setting();
        registerAvailabilitySettings();
        registerSaleSettings();
        registerHistorySettings();
        registerRequestSettings();
        registerStockSettings();
        registerMigrationSettings();
        game.settings.register(SYSTEM_ID, 'action-account', {
            name: 'Module: Action account and reactions in combat',
            hint: 'Each turn a character has 1 Full Action (= 2 Half Actions). Attacks, psychic powers and sustained powers are taken from it; if an action does not fit, the player is asked whether to do it anyway. Other actions are taken by hand on the sheet.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, 'sustain-prompt', {
            name: 'Module: Ask about sustained powers at the start of the turn',
            hint: 'In combat the psyker is asked at the start of his turn which sustained powers he keeps. The cost (Free, Half or Full Action) is taken from the actions of the turn; powers that are not kept end.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, 'relations-cap-mode', {
            name: 'Relationship modifier: limit',
            hint: 'House rule: one relationship level = ±10 on the target of a fitting social test. Here the GM can limit the relationship modifier (positive and negative). This is separate from the DH2 limit of ±60 for all modifiers of a roll, which always applies.',
            scope: 'world',
            config: true,
            default: 'none',
            type: String,
            choices: { none: 'No additional limit', cap: 'Limit to the value below' },
        });
        game.settings.register(SYSTEM_ID, 'relations-cap-value', {
            name: 'Relationship modifier: maximum (only with a limit)',
            hint: 'For example 20 means at most +20 and at least −20 from relationships. No value is built in: it only applies if the limit above is switched on.',
            scope: 'world',
            config: true,
            default: 20,
            type: Number,
            range: { min: 10, max: 60, step: 10 },
        });
        game.settings.register(SYSTEM_ID, 'relations-gm-confirm', {
            name: 'GM confirms every relationship test of the players',
            hint: 'If on, a social test of a player that uses a relationship is first shown to the GM, who can confirm or correct whether it is relevant. Secret patron values and an unclear patron membership always go through the GM.',
            scope: 'world',
            config: true,
            default: false,
            type: Boolean,
        });
        // counts the long rests (GM "24 h rest" dialog): First Aid and Seal Wounds are free again for everybody after each one
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.restEpoch, {
            scope: 'world',
            config: false,
            default: 0,
            type: Number,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.autoCombat, {
            name: 'Automatic Attack Resolution',
            hint: 'A weapon attack needs a targeted token (no roll without one). An attack that hits asks the target (its owner or the GM) in the chat to dodge, parry or take the hit. The evasion test is rolled, failed evasion applies the damage (armour, penetration, toughness bonus) to the target and one result card shows the damage.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, 'opposed-roll-button', {
            name: 'Opposed Tests Rolled By The Target',
            hint: 'Opposed tests (psychic powers such as Dominate, Feint, Knock Down) post one chat card with roll buttons; the player of the target rolls the opposed test (the GM can roll for them). Without an active player owning the target, or after 90 seconds, the system rolls automatically. Switch off to always roll automatically.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, 'blast-auto-area', {
            name: 'Blast: Check The Area Automatically',
            hint: 'After a successful Blast everyone caught in it (except the attacker) is listed on the attack card at once. Off: you pick the targets yourself with the "Check area" button.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, 'blast-dodge-move', {
            name: 'Blast: A Successful Dodge Leaves The Area',
            hint: 'Whoever dodges a Blast successfully is moved just outside the blast (any direction). Walls and other tokens are ignored. Off: move the token yourself.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
        });
        // Swift Attack and Lightning Attack need their talent (on by default; off = the old behaviour for existing characters)
        game.settings.register(SYSTEM_ID, 'combat-talent-gating', {
            name: 'Combat Actions Need Their Talent',
            hint: 'Swift Attack and Lightning Attack can only be chosen by a character with the talent (the action stays visible, disabled, with the reason). Switch off to keep the old behaviour for existing characters. Switching on lists the characters that used an action without its talent. Nothing about the characters is changed.',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
            onChange: async (value) => {
                if (value) (await import('./combat/talent-gating.mjs')).announceGating();
            },
        });
        // Character creation wizard
        // Guide of the character creation: personal (client) choices, never world-wide
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.creatorGuide, {
            name: 'DH2.Creator.Guide.SettingName',
            hint: 'DH2.Creator.Guide.SettingHint',
            scope: 'client',
            config: true,
            default: 'modal',
            type: String,
            choices: { modal: 'DH2.Creator.Guide.Ui.ModeModal', auto: 'DH2.Creator.Guide.Ui.ModeAuto', collapsed: 'DH2.Creator.Guide.Ui.ModeCollapsed', hidden: 'DH2.Creator.Guide.Ui.ModeHidden' },
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.creatorGuideOpen, {
            scope: 'client',
            config: false,
            default: {},
            type: Object,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.creatorStartingXp, {
            name: 'Creation: Starting XP',
            hint: 'Experience points a new agent has to spend in the character creation wizard (core rulebook: 1000).',
            scope: 'world',
            config: true,
            default: 1000,
            type: Number,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.creatorVeteran, {
            name: 'Creation: Veteran Variant',
            hint: 'Allows the optional variant in the wizard: characteristics are rolled with a base of 25 instead of 20 (point buy is not available with it).',
            scope: 'world',
            config: true,
            default: false,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.creatorRandom, {
            name: 'Creation: Random Choices',
            hint: 'Players may pick a random home world, background and role in the wizard (the GM always may).',
            scope: 'world',
            config: true,
            default: true,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.darkChat, {
            name: 'Dark Chat',
            hint: 'Shows the whole chat (message list, messages and input) in the dark imperial style, whatever the Foundry theme is. Only affects you.',
            scope: 'client',
            config: true,
            default: true,
            type: Boolean,
            onChange: () => DarkHeresySettings.applyDarkChat(),
        });

        // done once: items of the world get the price of their compendium item (item-prices-migration.mjs)
        game.settings.register(SYSTEM_ID, 'conditionIdsStamped', { scope: 'world', config: false, default: false, type: Boolean });
        game.settings.register(SYSTEM_ID, 'heavyMigrationOffered', { scope: 'world', config: false, default: false, type: Boolean });
        game.settings.register(SYSTEM_ID, 'itemPricesMigrated', { scope: 'world', config: false, default: false, type: Boolean });

        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.worldVersion, {
            name: 'World Version',
            hint: 'Used to handle data migration during system upgrades.',
            scope: 'world',
            config: true,
            requiresReload: true,
            default: 0,
            type: Number,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.processActiveEffectsDuringCombat, {
            name: 'Active Effect Processing',
            hint: 'Process effects like Fire or Blood Loss on combat turn change.',
            scope: 'world',
            config: true,
            requiresReload: true,
            default: true,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.simpleAttackRolls, {
            name: 'Simple Attack Rolls',
            hint: 'Changes the default weapon automation behavior to disabled. Attack rolls will trigger a WeaponSkill or BallisticSkill roll as needed.',
            scope: 'client',
            config: true,
            requiresReload: true,
            default: false,
            type: Boolean,
        });
        game.settings.register(SYSTEM_ID, DarkHeresySettings.SETTINGS.simplePsychicRolls, {
            name: 'Simple Psychic Rolls',
            hint: 'Changes the default psychic power automation behavior to disabled. Psychic rolls will trigger a simple WillPower roll.',
            scope: 'client',
            config: true,
            requiresReload: true,
            default: false,
            type: Boolean,
        });
    }
}
