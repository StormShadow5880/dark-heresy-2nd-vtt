import { migrateManufactorum2 } from './market/migration2-service.mjs';
import { recoverPendingTransactions } from './market/journal-service.mjs';
import { registerMerchants } from './market/merchant-service.mjs';
import { stripManualThreat } from './tactica/threat-validation.mjs';
import { registerAcquisition, requestAcquisition } from './market/acquisition-service.mjs';
import { registerLoot, currentBoard as currentLootBoard } from './loot/loot-service.mjs';
import { registerDeath } from './combat/death-service.mjs';
import { registerCollarSocket } from './actions/collar-manager.mjs';
import { registerUseItemSockets } from './actions/use-items-manager.mjs';
import { registerFade } from './ui/fade.mjs';
import { registerRepair } from './combat/repair-service.mjs';
import { registerTickets, unreadCount as ticketUnread } from './tickets/ticket-service.mjs';
import { registerHistory, requestUndo } from './market/history-service.mjs';
import { registerSales, requestSale } from './market/sale-service.mjs';
import { registerOrders, requestOrder } from './market/order-service.mjs';
import { registerServices } from './market/service-service.mjs';
import { initCatalog, searchItems, catalogReport } from './market/catalog-service.mjs';
import { migrationApi } from './market/migration-service.mjs';
import { registerAvailability, requestPreroll, requestCheck, resetAvailability } from './market/availability-service.mjs';
import { DarkHeresyItem } from './documents/item.mjs';
import { DarkHeresyActiveEffect } from './documents/effect.mjs';
import { DarkHeresy } from './rules/config.mjs';
import { AcolyteDossierSheet } from './sheets/actor/dossier-sheet.mjs';
import { DarkHeresyItemSheet } from './sheets/item/item-sheet.mjs';
import { DarkHeresyWeaponSheet } from './sheets/item/weapon-sheet.mjs';
import { DarkHeresyArmourSheet } from './sheets/item/armour-sheet.mjs';
import { DarkHeresyTalentSheet } from './sheets/item/talent-sheet.mjs';
import { DarkHeresyJournalEntrySheet } from './sheets/item/journal-entry-sheet.mjs';
import { DarkHeresyPeerEnemySheet } from './sheets/item/peer-enemy-sheet.mjs';
import { DarkHeresyAttackSpecialSheet } from './sheets/item/attack-special-sheet.mjs';
import { DarkHeresyWeaponModSheet } from './sheets/item/weapon-mod-sheet.mjs';
import {
    createCharacteristicMacro,
    createItemMacro,
    createSkillMacro,
    rollCharacteristicMacro,
    rollItemMacro,
    rollSkillMacro,
} from './macros/macro-manager.mjs';
import { HandlebarManager } from './handlebars/handlebars-manager.mjs';
import { DarkHeresyAmmoSheet } from './sheets/item/ammo-sheet.mjs';
import { DarkHeresyPsychicPowerSheet } from './sheets/item/psychic-power-sheet.mjs';
import { DarkHeresyStorageLocationSheet } from './sheets/item/storage-location-sheet.mjs';
import { DarkHeresyTraitSheet } from './sheets/item/trait-sheet.mjs';
import { DarkHeresyActorProxy } from './documents/actor-proxy.mjs';
import { NpcDossierSheet } from './sheets/actor/npc-dossier-sheet.mjs';
import { VehicleSheet } from './sheets/actor/vehicle-sheet.mjs';
import { DarkHeresyCriticalInjurySheet } from './sheets/item/critical-injury-sheet.mjs';
import { DarkHeresyGearSheet } from './sheets/item/gear-sheet.mjs';
import { DarkHeresySettings } from './dark-heresy-settings.mjs';
import { DHTargetedActionManager } from './actions/targeted-action-manager.mjs';
import { DHBasicActionManager } from './actions/basic-action-manager.mjs';
import { crossing as fatigueCrossing, effectiveFatigue, fatigueOrigin, fatigueState } from './rules/fatigue.mjs';
import { changedOrigin, originLocked } from './rules/origin-lock.mjs';
import { clearTimer, processTimers, startUnconscious } from './actions/fatigue-manager.mjs';
import { moduleOn } from './modules.mjs';
import { decorateTracker, refreshAccountViews } from './combat/action-account.mjs';
import { DHCombatActionManager } from './actions/combat-action-manager.mjs';
import { DarkHeresyCyberneticSheet } from './sheets/item/cybernetic-sheet.mjs';
import { DarkHeresyForceFieldSheet } from './sheets/item/force-field-sheet.mjs';
import { checkAndMigrateWorld } from './dark-heresy-migrations.mjs';
import { isExecutor, registerExecutor, registerExecutorSetting } from './actions/gm-executor.mjs';
import { registerShocking } from './actions/shocking.mjs';
import { registerCriticalEffects } from './actions/critical-effects.mjs';
import { registerTransfers } from './actions/transfers.mjs';
import { registerDisarmDrop } from './combat/disarm-drop.mjs';
import { registerConditions, stampConditionIds } from './combat/conditions.mjs';
import { registerDrugs } from './combat/drug-use.mjs';
import { registerTactical } from './tactical/tactical-actions.mjs';
import { migrateItemPrices } from './item-prices-migration.mjs';
import { DHTourMain } from './tours/main-tour.mjs';
import { hudApi } from './api/hud-api.mjs';
import { applyHeavy, offerHeavyMigration, previewHeavy } from './heavy-migration.mjs';

import * as documents from './documents/_module.mjs'

import { SYSTEM_ID } from './system-id.mjs';
import { onPsychicEffectRemoved, onPsychicPowerDeleted, refreshPsychicEffects } from './actions/psychic-effect-manager.mjs';
import { aptitudesLocked, isCreatorGranted } from './rules/aptitude-lock.mjs';
import { applyRulebookStyles, ensureImportMacro, importRulebookPages } from './tools/rulebook-import.mjs';
import { registerCombatSocket } from './actions/combat-resolution-manager.mjs';
import { registerOpposedSocket } from './actions/opposed-request.mjs';
import { registerExchangeSocket } from './actions/opposed-exchange.mjs';
import { PatronSheet } from './sheets/patron-dossier.mjs';
import { initWorldClock } from './ui/world-clock.mjs';
import { initChatPopupFront } from './ui/chat-popup-front.mjs';
import { registerRelationSocket } from './relations/roll.mjs';
import { migrateJournalPatrons } from './relations/store.mjs';
import { initTimeRunner, registerTimeSocket } from './actions/time-runner.mjs';
import { loadAmmoDefaults } from './rules/ammo.mjs';
import { loadItemEffectDefaults } from './rules/item-effects.mjs';
import { loadWeaponModDefaults } from './rules/weapon-mod-model.mjs';
import { registerOriginSocket, applyInfluenceLoss, requestInsanityRemoval } from './actions/origin-actions.mjs';
import { registerHealingSocket, registerHealingLockSocket } from './actions/healing-manager.mjs';
import { CharacterCreator } from './creator/wizard.mjs';
import { preloadDossierImages } from './ui/preload-images.mjs';
import { registerWoundsSyncHooks, syncAllWounds } from './actions/wounds-sync.mjs';
import { registerMovement } from './combat/movement.mjs';
import { registerTacticaHooks } from './tactica/scene.mjs';
export { SYSTEM_ID };

export class HooksManager {
    static registerHooks() {
        console.log('Dark Heresy 2nd Edition | Registering system hooks');

        Hooks.once('init', HooksManager.init);
        registerMovement();
        Hooks.on('ready', HooksManager.ready);
        Hooks.on('hotbarDrop', HooksManager.hotbarDrop);
        Hooks.on('deleteActiveEffect', HooksManager.deleteActiveEffect);
        Hooks.on('deleteItem', HooksManager.deleteItem);
        for (const hook of ['createJournalEntryPage', 'updateJournalEntryPage', 'deleteJournalEntryPage', 'createJournalEntry', 'updateJournalEntry', 'deleteJournalEntry']) Hooks.on(hook, () => applyRulebookStyles());
        Hooks.on('preCreateItem', HooksManager.preCreateItem);
        Hooks.on('preDeleteItem', HooksManager.preDeleteItem);
        Hooks.on('renderActorDirectory', HooksManager.renderActorDirectory);
        // the action account of a turn follows the combat (sheets and combat tracker)
        for (const hook of ['updateCombatant', 'updateCombat', 'deleteCombat']) Hooks.on(hook, () => moduleOn('combat') && refreshAccountViews());
        Hooks.on('renderCombatTracker', (app, html) => decorateTracker(html instanceof HTMLElement ? html : html?.[0] ?? document));
        Hooks.on('getSceneControlButtons', HooksManager.gmTools);
        Hooks.on('getSceneControlButtons', HooksManager.clockTool);
        Hooks.on('getSceneControlButtons', HooksManager.marketTool);
        Hooks.on('getSceneControlButtons', HooksManager.lootTool);
        Hooks.on('getSceneControlButtons', HooksManager.ticketTool);
        Hooks.on('preUpdateActor', HooksManager.preUpdateActor);
        // the unconscious time of fatigue runs on the world clock
        Hooks.on('updateWorldTime', () => processTimers().catch((e) => console.error('Dark Heresy | fatigue timers', e)));
        Hooks.on('updateActor', HooksManager.updateActor);
        registerWoundsSyncHooks();
        registerTacticaHooks();

        DHTargetedActionManager.initializeHooks();
        DHBasicActionManager.initializeHooks();
        DHCombatActionManager.initializeHooks();
    }

    static init() {
        console.log(`Loading Dark Heresy 2nd Edition System
______________  _________ 
___  __ \__  / / /_|__  /
__  / / /_  /_/ /____/ /
_  /_/ /_  __  / _  __/ 
/_____/ /_/ /_/  /____/ 

"Only in death does duty end"
Enable Debug with: game.dh.debug = true           
`);

        const consolePrefix = 'Dark Heresy | ';
        game.dh = {
            /** Manufactorum: game.dh.market.requestCheck({ item, actor }) rolls the availability of an item at the active market */
            market: { requestAcquisition, requestUndo, requestPreroll, requestSale, requestOrder, open: async () => (await import('./market/manufactorum-window.mjs')).ManufactoriumWindow.open(), requestCheck, resetAvailability, searchItems, catalogReport },
            /** Treasure board: game.dh.loot.open() */
            loot: { open: async () => (await import('./loot/loot-window.mjs')).LootWindow.open() },
            /** Tickets: game.dh.tickets.open(id?) */
            tickets: { open: async (id) => (await import('./tickets/ticket-window.mjs')).TicketWindow.open(id) },
            debug: false,
            log: (s, o) => (!!game.dh.debug ? console.log(`${consolePrefix}${s}`, o) : undefined),
            warn: (s, o) => console.warn(`${consolePrefix}${s}`, o),
            error: (s, o) => console.error(`${consolePrefix}${s}`, o),
            rollItemMacro,
            rollSkillMacro,
            rollCharacteristicMacro,
            openCreator: () => CharacterCreator.open(),
            /** Tactica Imperialis (GM): game.dh.tactica.open() */
            /** Enemy compendium of the world (GM): game.dh.enemyPack.storeAll() copies all NPCs of the world into it */
            enemyPack: {
                ensure: async () => (await import('./tactica/enemy-pack.mjs')).ensureEnemyPack(),
                open: async () => (await import('./tactica/enemy-pack.mjs')).openEnemyPack(),
                store: async (actor, options) => (await import('./tactica/enemy-pack.mjs')).storeEnemy(actor, options),
                storeAll: async (options) => (await import('./tactica/enemy-pack.mjs')).storeAllEnemies(options),
            },
            tactica: { open: async (tab) => (await import('./tactica/window.mjs')).TacticaWindow.open(tab), analyse: async (uuid) => (await import('./tactica/window.mjs')).TacticaWindow.analyse(uuid) },
            importRulebookPages,
            /** Highborn-aware Influence loss: game.dh.loseInfluence(actor, 3, { source: 'rule', reason: '...' }) */
            loseInfluence: applyInfluenceLoss,
            removeInsanity: requestInsanityRemoval,
            /** Interface for the add-on module Argon - Combat HUD (DARK-HERESY-2ND) */
            hud: hudApi,
            // Heavy (X): preview / apply / dialog for existing items (GM): game.dh.heavy.offer({ always: true })
            heavy: { preview: previewHeavy, apply: applyHeavy, offer: offerHeavyMigration },
        };

        //CONFIG.debug.hooks = true;

        // Add custom constants for configuration.
        CONFIG.dh = DarkHeresy;
        CONFIG.Combat.initiative = { formula: '@initiative.base + @initiative.bonus', decimals: 0 };
        CONFIG.MeasuredTemplate.defaults.angle = 30.0;

        // Define custom Document classes
        CONFIG.Actor.documentClass = DarkHeresyActorProxy;
        CONFIG.Actor.documentClasses = {
            acolyte: documents.DarkHeresyAcolyte,
            npc: documents.DarkHeresyNPC,
            vehicle: documents.DarkHeresyVehicle,
            patron: documents.DarkHeresyPatron,

        };
        CONFIG.Actor.typeLabels = { ...(CONFIG.Actor.typeLabels ?? {}), acolyte: 'Agent', npc: 'NPC', patron: 'Patron', vehicle: 'Vehicle' };
        CONFIG.Item.documentClass = DarkHeresyItem;
        CONFIG.ActiveEffect.documentClass = DarkHeresyActiveEffect;

        // Register sheet application classes
        const { Actors, Items } = foundry.documents.collections;
        // Replace the core sheets with our ApplicationV2 sheets
        const { ActorSheet, ItemSheet } = foundry.appv1.sheets;
        try {
            Actors.unregisterSheet('core', ActorSheet);
            Items.unregisterSheet('core', ItemSheet);
        } catch (err) {
            game.dh.warn('Unable to unregister core sheets', err);
        }
        Actors.registerSheet(SYSTEM_ID, AcolyteDossierSheet, {types: ['acolyte'], makeDefault: true, label: 'Dark Maledictum Dossier'});
        Actors.registerSheet(SYSTEM_ID, NpcDossierSheet, {types: ['npc'], makeDefault: true, label: 'Dark Maledictum NPC Dossier'});
        Actors.registerSheet(SYSTEM_ID, PatronSheet, {types: ['patron'], makeDefault: true, label: 'Patron Dossier'});
        Actors.registerSheet(SYSTEM_ID, VehicleSheet, {types: ['vehicle'], makeDefault: true });

        Items.registerSheet(SYSTEM_ID, DarkHeresyItemSheet, { makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyAmmoSheet, { types: ['ammunition'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyArmourSheet, { types: ['armour'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyAttackSpecialSheet, { types: ['attackSpecial'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyCriticalInjurySheet, { types: ['criticalInjury'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyCyberneticSheet, { types: ['cybernetic'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyJournalEntrySheet, { types: ['journalEntry'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyForceFieldSheet, { types: ['forceField'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyGearSheet, { types: ['consumable', 'gear', 'drug', 'tool'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyPeerEnemySheet, { types: ['peer', 'enemy'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyPsychicPowerSheet, { types: ['psychicPower'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyStorageLocationSheet, {types: ['storageLocation'],makeDefault: true,});
        Items.registerSheet(SYSTEM_ID, DarkHeresyTalentSheet, { types: ['talent'], makeDefault: true });
        Items.registerSheet(SYSTEM_ID, DarkHeresyTraitSheet, {types: ['trait'],makeDefault: true,});
        Items.registerSheet(SYSTEM_ID, DarkHeresyWeaponModSheet, {types: ['weaponModification'],makeDefault: true,});
        Items.registerSheet(SYSTEM_ID, DarkHeresyWeaponSheet, { types: ['weapon'], makeDefault: true });

        DarkHeresySettings.registerSettings();
        registerExecutorSetting();
        HandlebarManager.loadTemplates();
    }

    static async ready() {
        console.log(`DH2e Loaded!`);
        DarkHeresySettings.applyDarkChat();
        preloadDossierImages();
        registerCombatSocket();
        import('./combat/bodyguard.mjs').then((m) => m.registerBodyguard());
        registerOpposedSocket();
        registerExchangeSocket();
        registerHealingSocket();
        registerHealingLockSocket();
        registerOriginSocket();
        loadAmmoDefaults().catch((e) => console.warn('Dark Heresy 2e | ammunition defaults', e));
        loadItemEffectDefaults().catch((e) => console.warn('Dark Heresy 2e | item effect defaults', e));
        loadWeaponModDefaults().catch((e) => console.warn('Dark Heresy 2e | weapon modification defaults', e));
        if (moduleOn('time')) registerTimeSocket();
        if (moduleOn('relations')) registerRelationSocket();
        if (moduleOn('relations') && isExecutor()) migrateJournalPatrons().then((n) => n && ui.notifications.info(`${n} patron(s) converted to patron actors.`)).catch((e) => console.warn('Dark Heresy 2e | patron migration failed', e));
        registerExecutor();
        registerConditions();
        registerDrugs();
        registerTactical();
        registerTransfers();
        registerDisarmDrop();
        if (moduleOn('market')) {
            registerAvailability();
            registerOrders();
            registerMerchants();
            registerServices();
            registerSales();
            registerHistory();
            registerAcquisition();
            initCatalog();
            game.dh2Market = { migration: migrationApi, admin: async () => (await import('./market/market-admin.mjs')).MarketAdmin.open(), migrate2: (opts) => migrateManufactorum2(opts) };
            // the GM that executes: once the world has settled, migrate (backup first) and look at unfinished transactions (never repeated by themselves)
            if (game.user.isGM) setTimeout(async () => { try { await migrateManufactorum2(); await recoverPendingTransactions(); await (await import('./market/orders-service.mjs')).checkAll(); } catch (e) { console.warn('Dark Heresy 2e | Manufactorum 2.0 start', e); } }, 6000);
        }
        registerFade();
        registerDeath();
        registerCollarSocket();
        registerUseItemSockets();
        registerRepair();
        if (moduleOn('loot')) registerLoot();
        if (moduleOn('tickets')) registerTickets();
        if (game.user.isGM) setTimeout(() => import('./ui/gm-dashboard.mjs').then((m) => m.announceInbox()).catch(() => {}), 7000);
        registerShocking();
        import('./actions/brace.mjs').then((m) => m.registerBraceHooks());
        registerCriticalEffects();
        stampConditionIds().catch((e) => console.warn('Dark Heresy 2e | condition ids', e));
        // offered once per world: existing items get their Heavy value from the compendium (preview first, manual values protected)
        if (game.user.isGM && !game.settings.get(SYSTEM_ID, 'heavyMigrationOffered')) offerHeavyMigration().then(() => game.settings.set(SYSTEM_ID, 'heavyMigrationOffered', true)).catch((e) => console.warn('Dark Heresy 2e | heavy migration offer', e));
        import('./actions/container-manager.mjs').then((m) => m.migrateAllBackpacks()).then((n) => n && ui.notifications.info(game.i18n.format('DH2.Container.MigrationDone', { n }))).catch((e) => console.warn('Dark Heresy 2e | backpack migration', e));
        migrateItemPrices().then((n) => n && ui.notifications.info(`${n} item(s) got their price in Solar.`)).catch((e) => console.warn('Dark Heresy 2e | item price migration failed', e));
        if (moduleOn('time')) initTimeRunner();
        processTimers().catch((e) => console.error('Dark Heresy | fatigue timers', e));
        initChatPopupFront();
        if (moduleOn('time')) initWorldClock();
        applyRulebookStyles();
        ensureImportMacro().catch((e) => console.warn('Dark Heresy 2e | macro could not be created', e));
        await syncAllWounds();
        await checkAndMigrateWorld();

        game.tours.register(SYSTEM_ID, "main-tour", new DHTourMain());

        console.log('Initializing with:', game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.processActiveEffectsDuringCombat));
        if (!game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.processActiveEffectsDuringCombat)) {
            DHCombatActionManager.disableHooks();
        }
    }

    /** Whoever deleted the effect of a sustained power also updates the sustained count */
    static async deleteActiveEffect(effect, options, userId) {
        if (userId !== game.user.id) return;
        await onPsychicEffectRemoved(effect);
    }

    /** Button "Create Agent" in the actor directory (opens the character creation wizard) */
    /**
     * Actors directory: players get no "Create Actor" / "Create Folder" (the GM tools are in the scene controls, see gmTools()); the character
     * generator is one full-width row under the buttons: "Create Character".
     */
    static renderActorDirectory(app, html) {
        const root = html instanceof HTMLElement ? html : html[0];
        if (!root) return;
        if (!game.user.isGM) {
            root.querySelectorAll('[data-action="createEntry"], [data-action="createFolder"], .create-entry, .create-folder').forEach((el) => el.remove());
        }
        if (root.querySelector('.dh-create-row')) return;
        // the button needs the Foundry permission "create actors" (a GM window is not involved)
        if (!game.user.hasPermission('ACTOR_CREATE')) return;
        const row = document.createElement('div');
        row.className = 'dh-create-row';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dh-create-acolyte';
        button.innerHTML = '<i class="fa-solid fa-user-plus"></i> Create Character';
        button.addEventListener('click', () => CharacterCreator.open());
        row.append(button);
        const actions = root.querySelector('.directory-header .header-actions');
        if (actions) actions.insertAdjacentElement('afterend', row);
        else (root.querySelector('.directory-header') ?? root.querySelector('header'))?.append(row);
    }

    /** The clock button in the scene controls (token tools, everybody): shows or hides the clock window of this client */
    static clockTool(controls) {
        const tools = controls.tokens?.tools;
        if (!tools || !moduleOn('time')) return;
        tools.dhClock = {
            name: 'dhClock',
            title: 'Imperial clock (show / hide, Alt+K)',
            icon: 'fa-solid fa-hourglass-half',
            order: Object.keys(tools).length,
            visible: true,
            button: true,
            onChange: async () => (await import('./ui/world-clock.mjs')).toggleClock(),
        };
    }

    /** The treasure board button in the scene controls: the GM always, players only while a board is open */
    static lootTool(controls) {
        const tools = controls.tokens?.tools;
        if (!tools || !moduleOn('loot')) return;
        const board = currentLootBoard();
        if (!game.user.isGM && board?.status !== 'open' && board?.status !== 'closed') return;
        tools.dhLoot = { name: 'dhLoot', title: 'Treasure board', icon: 'fa-solid fa-sack-dollar', order: Object.keys(tools).length, visible: true, button: true, onChange: async () => (await import('./loot/loot-window.mjs')).LootWindow.open() };
    }

    /** Tickets: button in the token tools for everybody (the title shows the unread count) */
    static ticketTool(controls) {
        const tools = controls.tokens?.tools;
        if (!tools || !moduleOn('tickets')) return;
        const n = ticketUnread();
        tools.dhTickets = { name: 'dhTickets', title: n ? `Tickets (${n})` : 'Tickets', icon: 'fa-solid fa-ticket', order: Object.keys(tools).length, visible: true, button: true, onChange: async () => (await import('./tickets/ticket-window.mjs')).TicketWindow.open() };
    }

    /** The Manufactorum button in the scene controls (token tools, everybody) */
    static marketTool(controls) {
        const tools = controls.tokens?.tools;
        if (!tools || !moduleOn('market')) return;
        tools.dhMarket = { name: 'dhMarket', title: 'Manufactorum', icon: 'fa-solid fa-store', order: Object.keys(tools).length, visible: true, button: true, onChange: async () => (await import('./market/manufactorum-window.mjs')).ManufactoriumWindow.open() };
    }

    /** GM tools in the scene controls (token tools, left side): Patrons, Factions, 24 h rest. Not shown to players. */
    static gmTools(controls) {
        const tools = controls.tokens?.tools;
        if (!tools || !game.user.isGM) return;
        const add = (name, title, icon, run) => {
            tools[name] = { name, title, icon, order: Object.keys(tools).length, visible: true, button: true, onChange: async () => run() };
        };
        if (moduleOn('relations')) {
            add('dhPatrons', 'Patrons', 'fa-solid fa-user-tie', async () => (await import('./sheets/patron-dossier.mjs')).openPatronDirectory());
            add('dhFactions', 'Factions', 'fa-solid fa-landmark', async () => (await import('./relations/factions.mjs')).openFactionManager());
        }
        add('dhTactica', 'Tactica Imperialis', 'fa-solid fa-compass', async () => (await import('./tactica/window.mjs')).TacticaWindow.open());
        add('dhParty', 'Party overview', 'fa-solid fa-people-group', async () => (await import('./ui/party-overview.mjs')).PartyOverview.open());
        add('dhDashboard', 'GM dashboard', 'fa-solid fa-gauge-high', async () => (await import('./ui/gm-dashboard.mjs')).GmDashboard.open());
        add('dhRest24', '24 h rest', 'fa-solid fa-bed', async () => (await import('./actions/healing-manager.mjs')).finishRest());
    }

    /** Aptitudes are fixed after character creation (see rules/aptitude-lock.mjs) */
    static preCreateItem(item, data) {
        if (item.type !== 'aptitude' || !item.parent?.getFlag || isCreatorGranted(data)) return;
        if (!aptitudesLocked(item.parent)) return;
        ui.notifications.warn('Aptitudes are set in stone once creation is done.');
        return false;
    }

    static preDeleteItem(item) {
        if (item.type !== 'aptitude' || !item.parent?.getFlag || !aptitudesLocked(item.parent)) return;
        ui.notifications.warn('Aptitudes are set in stone once creation is done.');
        return false;
    }

    static async deleteItem(item, options, userId) {
        if (userId !== game.user.id) return;
        await onPsychicPowerDeleted(item);
    }

    /** Active psychic effects follow a changed psy rating */
    /** Remembers the fatigue before the change, so that crossing the limit can be reported */
    static preUpdateActor(actor, changes, options) {
        // home world, background and role are fixed for players (the GM can change them or lift the lock)
        if (originLocked(actor) && changedOrigin(actor, changes).length) {
            ui.notifications.warn('Home world, background and role are fixed by fate. Ask the GM to lift the lock.');
            return false;
        }
        // the threat level of an NPC is only set by the Tactica Imperialis (validated), never by hand
        if (actor.type === 'npc' && stripManualThreat(changes, options, foundry.utils.getProperty, (o) => { if (o.system) delete o.system.threatLevel; delete o['system.threatLevel']; })) {
            ui.notifications.warn(game.i18n.localize('DH2.Tactica.ThreatManualBlocked'));
        }
        if (foundry.utils.getProperty(changes, 'system.fatigue.value') !== undefined) options.dhFatigueFrom = Number(actor.system?.fatigue?.value) || 0;
    }

    static async updateActor(actor, changes, options, userId) {
        if (userId !== game.user.id) return;
        await HooksManager.reportFatigue(actor, changes, options);
        if (foundry.utils.getProperty(changes, 'system.psy.rating') === undefined) return;
        await refreshPsychicEffects(actor);
    }

    /** A chat message when the fatigue crosses the limit (unconscious) or twice the limit (dead) */
    static async reportFatigue(actor, changes, options) {
        const to = foundry.utils.getProperty(changes, 'system.fatigue.value');
        if (to === undefined || options?.dhFatigueFrom === undefined) return;
        const t = actor.characteristics?.toughness;
        const ignored = fatigueOrigin(actor.system.bio).ignoredLevels;
        const state = fatigueState({ value: to, max: actor.system.fatigue.max, toughnessBonus: t?.bonusBeforeFatigue ?? t?.bonus, ignoredLevels: ignored });
        const kind = fatigueCrossing(effectiveFatigue(options.dhFatigueFrom, ignored), effectiveFatigue(to, ignored), actor.system.fatigue.max);
        // the unconscious time runs on the world clock; back below the limit it ends
        if (state.unconscious && !state.dead) await startUnconscious(actor);
        else if (!state.unconscious) await clearTimer(actor);
        if (!kind) return;
        const name = foundry.utils.escapeHTML(actor.name);
        const text =
            kind === 'dead'
                ? `<strong>${name}</strong> has more than twice the fatigue limit (${state.value} / ${state.limit}): the character dies.`
                : `<strong>${name}</strong> exceeds the fatigue limit (${state.value} / ${state.limit}) and collapses: unconscious for ${state.minutes} minute${state.minutes === 1 ? '' : 's'}. On waking up the fatigue drops by the Toughness Bonus.`;
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-chat"><p>${text}</p></div>`, style: CONST.CHAT_MESSAGE_STYLES.OTHER });
    }

    static hotbarDrop(bar, data, slot) {
        game.dh.log('Hotbar Drop:', data);
        switch (data.type) {
            case 'characteristic':
                createCharacteristicMacro(data, slot);
                return false;
            case 'item':
            case 'Item':
                createItemMacro(data, slot);
                return false;
            case 'skill':
                createSkillMacro(data, slot);
                return false;
            default:
                return;
        }
    }
}
