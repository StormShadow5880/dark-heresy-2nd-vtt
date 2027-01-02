import { hatredGroupOptions } from '../../rules/hatred.mjs';
import { VALIDATION_FLAG, threatView } from '../../tactica/threat-validation.mjs';
import { discardPending, startSecondAttack } from '../../combat/two-weapon.mjs';
import { pendingView } from '../../combat/two-weapon.mjs';
import { discardFollowUp, followUpViews, startFollowUp } from '../../combat/follow-up.mjs';
import { buildConditions } from '../../combat/condition-list.mjs';
import { drugPanel } from '../../combat/drug-use.mjs';
import { clearJam, coolWeapon } from '../../combat/weapon-state.mjs';
import { AcolyteSheet } from './acolyte-sheet.mjs';
import { prettifyDescription } from '../../rules/psy-text.mjs';
import { SYSTEM_ID } from '../../system-id.mjs';
import { assignHand, describeWeapon, HANDS_FLAG, handForNewWeapon, handsOfActor } from '../../rules/hands.mjs';
import { isOneHanded } from '../../rules/combat-talents.mjs';
import { moduleOn } from '../../modules.mjs';
import { LOOT_TYPES, typesOf, suggestTypes } from '../../rules/loot/tables.mjs';
import { homeworlds } from '../../rules/homeworlds.mjs';
import { backgrounds } from '../../rules/backgrounds.mjs';
import { roles } from '../../rules/roles.mjs';
import { ORIGIN_FIELDS, isUnlocked, originLocked, UNLOCK_FLAG } from '../../rules/origin-lock.mjs';
import { groupedOptions, isDlc, sourceLabel } from '../../rules/sources.mjs';
import { timerView } from '../../rules/fatigue.mjs';
import { approveElite, cancelElite, declineElite, eliteHistory, eliteView, grantElite, requestElite } from '../../actions/elite-manager.mjs';
import { defOf } from '../../rules/elite-purchase.mjs';
import { reloadWeapon } from '../../actions/ammo-manager.mjs';
import { requestInsanityRemoval } from '../../actions/origin-actions.mjs';
import { sororitasInsanity, sororitasOffer } from '../../rules/origin-grants.mjs';
import { giveReactionBack, takeReaction, chooseAndSpend, refundAction, resetAccount, viewFor as accountViewFor } from '../../combat/action-account.mjs';
import {
    buildArmour,
    buildCharacteristics,
    buildCriticalInjuries,
    buildCombatProfile,
    buildDevelopment,
    buildGear,
    buildProgression,
    buildOverview,
    buildEquippedArmour,
    buildPsychic,
    buildQuickSkills,
    buildTrainedSkills,
    fatigueStateOf,
    enrichPowerDescriptions,
    buildRelations,
    buildResources,
    buildStatusTiles,
    buildSkills,
    buildHands,
    buildWeapons,
    buildSpecialistGroups,
    buildTalentsAndTraits,
    getFavoriteSkills,
    CHARACTERISTIC_ADVANCE_LEVELS,
    TRAINING_LEVELS,
    st,
    soundOf,
    buildArmorMonger,
} from './dossier-context.mjs';
import { removeLogEntry } from '../../rules/experience.mjs';
import { MAX_CRITICAL, adjustDamage, applyTypedDamage } from '../../rules/wounds.mjs';
import { stepCounter } from '../../rules/counters.mjs';
import { activatePsychicPower, deactivatePsychicEffect, isPsychicPowerActive } from '../../actions/psychic-effect-manager.mjs';
import { prepareAwardExperience, prepareSpendExperience } from '../../prompts/experience-prompt.mjs';
import { confirmDialog } from '../../prompts/dialog-helpers.mjs';
import { attemptRows, timerRows } from '../../rules/healing.mjs';
import { restEpoch } from '../../actions/healing-manager.mjs';
import { isFreeAreaClick } from '../../rules/item-description.mjs';
import { tr } from '../../i18n.mjs';
import { criticalProfile, roleOfActor } from '../../rules/npc-critical.mjs';
import { stripProtected } from '../../rules/protected-fields.mjs';
import { critSettings } from '../../combat/death-service.mjs';
import { levelToModifier } from '../../rules/relations.mjs';
import { addContact, addFaction, buildNetworkView, removeFaction, setContactField, setFactionField } from '../../relations/sheet-actions.mjs';
import { actorPatronDoc, assignPatron, patronDocs, publicPatron } from '../../relations/store.mjs';

const T = 'systems/dark-heresy-2nd/templates/actor/dossier';

/** Rules lists of the header selects that carry a source (book and page): they are grouped by book */
const SOURCED = { homeWorld: homeworlds, background: backgrounds, role: roles };

/** A select of the header: label, value, options; home world, background and role grouped by book, with the source of the choice */
function bioField(actor, key) {
    const value = actor.bio?.[key] ?? '';
    const origin = ORIGIN_FIELDS.includes(key);
    const locked = origin && originLocked(actor);
    const field = { key, locked, origin, unlocked: origin && isUnlocked(actor), gm: game.user.isGM, label: key === 'homeWorld' ? 'Home World' : key.charAt(0).toUpperCase() + key.slice(1), value, options: CONFIG.dh.bio[key] };
    const list = SOURCED[key]?.();
    if (list) {
        field.groups = groupedOptions(list, value);
        const current = list.find((e) => e.name === value);
        field.sourceText = current ? `${current.name}: ${sourceLabel(current.source)}${isDlc(current.source) ? ' (expansion content)' : ''}` : '';
    }
    return field;
}

/** Sheet-wide UI state that must survive re-renders (filters are not stored on the actor) */
const DEFAULT_SKILL_UI = { query: '', mode: 'all', sort: 'name' };

/**
 * The "dossier" character sheet for agents (ApplicationV2).
 * Rules live in the actor document / rules modules; this class only prepares view data and handles interaction.
 */
/** One line for the NPC sheet: what the role does with critical damage (no talent is copied onto the actor) */
function critNoteOf(actor) {
    const role = roleOfActor(actor);
    if (!role) return '';
    const profile = criticalProfile({ role, hasTalent: actor.hasTalent?.('True Grit') ?? false, settings: critSettings() });
    if (profile.trueGritSource === 'master') return tr('DH2.Death.Note.Master');
    if (profile.trueGritSource === 'talent') return tr('DH2.Death.Note.Talent');
    return role === 'troop' && profile.instantDeath ? tr('DH2.Death.Note.Troop') : '';
}

export class AcolyteDossierSheet extends AcolyteSheet {
    static DEFAULT_OPTIONS = {
        classes: ['dossier'],
        position: { width: 1100, height: 780 },
        actions: {
            editImage: AcolyteDossierSheet.#onEditImage,
            toggleFavorite: AcolyteDossierSheet.#onToggleFavorite,
            applySoundConstitution: AcolyteDossierSheet.#onApplySoundConstitution,
            createStore: AcolyteDossierSheet.#onCreateStore,
            renameStore: AcolyteDossierSheet.#onRenameStore,
            deleteStore: AcolyteDossierSheet.#onDeleteStore,
            stowItem: AcolyteDossierSheet.#onStowItem,
            retrieveItem: AcolyteDossierSheet.#onRetrieveItem,
            toggleEquipped: AcolyteDossierSheet.#onToggleEquipped,
            startSecondAttack: AcolyteDossierSheet.#onStartSecondAttack,
            discardSecondAttack: AcolyteDossierSheet.#onDiscardSecondAttack,
            startFollowUp: AcolyteDossierSheet.#onStartFollowUp,
            startDisarm: AcolyteDossierSheet.#onStartDisarm,
            useDrug: AcolyteDossierSheet.#onUseDrug,
            loadDrug: AcolyteDossierSheet.#onLoadDrug,
            unloadDrug: AcolyteDossierSheet.#onUnloadDrug,
            invertRoll: AcolyteDossierSheet.#onInvertRoll,
            attemptWithdrawal: AcolyteDossierSheet.#onAttemptWithdrawal,
            discardFollowUp: AcolyteDossierSheet.#onDiscardFollowUp,
            reloadWeapon: AcolyteDossierSheet.#onReloadWeapon,
            weaponMods: AcolyteDossierSheet.#onWeaponMods,
            itemSpecial: AcolyteDossierSheet.#onItemSpecial,
            deviceToggle: AcolyteDossierSheet.#onDeviceToggle,
            armourPower: AcolyteDossierSheet.#onArmourPower,
            braceWeapon: AcolyteDossierSheet.#onBraceWeapon,
            deviceCharge: AcolyteDossierSheet.#onDeviceCharge,
            deviceTank: AcolyteDossierSheet.#onDeviceTank,
            deviceBuyTank: AcolyteDossierSheet.#onDeviceBuyTank,
            clearJam: AcolyteDossierSheet.#onClearJam,
            solarAccount: AcolyteDossierSheet.#onSolarAccount,
            solarBook: AcolyteDossierSheet.#onSolarBook,
            solarGive: AcolyteDossierSheet.#onSolarGive,
            giveItem: AcolyteDossierSheet.#onGiveItem,
            repairItem: AcolyteDossierSheet.#onRepairItem,
            copyItem: AcolyteDossierSheet.#onCopyItem,
            buyItem: AcolyteDossierSheet.#onBuyItem,
            sellItem: AcolyteDossierSheet.#onSellItem,
            addCondition: AcolyteDossierSheet.#onAddCondition,
            correctCondition: AcolyteDossierSheet.#onCorrectCondition,
            endCondition: AcolyteDossierSheet.#onEndCondition,
            treatCondition: AcolyteDossierSheet.#onTreatCondition,
            extinguishCondition: AcolyteDossierSheet.#onExtinguishCondition,
            coolWeapon: AcolyteDossierSheet.#onCoolWeapon,
            takeAction: AcolyteDossierSheet.#onTakeAction,
            wakeUp: AcolyteDossierSheet.#onWakeUp,
            showState: AcolyteDossierSheet.#onShowState,
            tacticaThreat: AcolyteDossierSheet.#onTacticaThreat,
            storeEnemy: AcolyteDossierSheet.#onStoreEnemy,
            takeReaction: AcolyteDossierSheet.#onTakeReaction,
            restoreReaction: AcolyteDossierSheet.#onRestoreReaction,
            toggleOriginLock: AcolyteDossierSheet.#onToggleOriginLock,
            fateFatigue: AcolyteDossierSheet.#onFateFatigue,
            removeInsanity: AcolyteDossierSheet.#onRemoveInsanity,
            taintLog: AcolyteDossierSheet.#onTaintLog,
            corruptionStatus: AcolyteDossierSheet.#onCorruptionStatus,
            mindLock: AcolyteDossierSheet.#onMindLock,
            eliteAction: AcolyteDossierSheet.#onEliteAction,
            refundAction: AcolyteDossierSheet.#onRefundAction,
            resetAccount: AcolyteDossierSheet.#onResetAccount,
            adjustValue: AcolyteDossierSheet.#onAdjustValue,
            spendExperience: AcolyteDossierSheet.#onSpendExperience,
            awardExperience: AcolyteDossierSheet.#onAwardExperience,
            buyAdvance: AcolyteDossierSheet.#onBuyAdvance,
            removeLogEntry: AcolyteDossierSheet.#onRemoveLogEntry,
            rollbackPurchase: AcolyteDossierSheet.#onRollbackPurchase,
            rollTable: AcolyteDossierSheet.#onRollTable,
            setTraining: AcolyteDossierSheet.#onSetTraining,
            toggleCharEdit: AcolyteDossierSheet.#onToggleCharEdit,
            adjustDamage: AcolyteDossierSheet.#onAdjustDamage,
            togglePsychicEffect: AcolyteDossierSheet.#onTogglePsychicEffect,
            togglePowerDetail: AcolyteDossierSheet.#onTogglePowerDetail,
            toggleSkillDetail: AcolyteDossierSheet.#onToggleSkillDetail,
            toggleGearDetail: AcolyteDossierSheet.#onToggleGearDetail,
            goTab: AcolyteDossierSheet.#onGoTab,
            setCritical: AcolyteDossierSheet.#onSetCritical,
            opposedTest: AcolyteDossierSheet.#onOpposedTest,
            firstAid: AcolyteDossierSheet.#onFirstAid,
            firstAidSelf: AcolyteDossierSheet.#onFirstAidSelf,
            fateHeal: AcolyteDossierSheet.#onFateHeal,
            addFaction: AcolyteDossierSheet.#onAddFaction,
            manageFactions: AcolyteDossierSheet.#onManageFactions,
            openPsychicTrees: AcolyteDossierSheet.#onOpenPsychicTrees,
            removeFaction: AcolyteDossierSheet.#onRemoveFaction,
            addContact: AcolyteDossierSheet.#onAddContact,
            relationRoll: AcolyteDossierSheet.#onRelationRoll,
            openPatron: AcolyteDossierSheet.#onOpenPatron,
        },
    };

    static DEFAULT_TAB = 'overview';

    static PARTS = {
        header: { template: `${T}/header.hbs` },
        nav: { template: `${T}/nav.hbs` },
        overview: { template: `${T}/overview.hbs`, scrollable: [''] },
        skills: { template: `${T}/skills.hbs`, scrollable: [''] },
        combat: { template: `${T}/combat.hbs`, scrollable: [''] },
        gear: { template: `${T}/gear.hbs`, scrollable: [''] },
        talents: { template: `${T}/talents.hbs`, scrollable: [''] },
        psychic: { template: `${T}/psychic.hbs`, scrollable: [''] },
        development: { template: `${T}/development.hbs`, scrollable: [''] },
        bio: { template: `${T}/bio.hbs`, scrollable: [''] },
    };

    // an NPC starts with the trained skills only
    _skillUi = { ...DEFAULT_SKILL_UI, mode: this.actor?.type === 'npc' ? 'trained' : DEFAULT_SKILL_UI.mode };
    _gearFilter = 'all';
    /** Characteristic tiles that are currently open for editing (kept across re-renders) */
    _openCharEdits = new Set();
    /** Psychic powers whose details are expanded (kept across re-renders) */
    _openPowers = new Set();
    /** Skills whose fold-out is open (kept across re-renders) */
    _openSkills = new Set();
    /** Gear rows whose description is open, and the prepared descriptions (kept across re-renders) */
    _openGear = new Set();
    _gearHtml = new Map();

    /** Players do not edit experience and characteristics by hand (the GM does; the system's functions write them directly) */
    _processFormData(event, form, formData) {
        if (!game.user.isGM && stripProtected(formData.object).length) ui.notifications.warn('These values are set by the GM and by the advancement functions.');
        return super._processFormData(event, form, formData);
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const actor = this.actor;
        // an NPC uses the same sheet without the character-only parts (advancement, biography, origin, aptitudes, patron)
        const npc = actor.type === 'npc';
        const skills = buildSkills(actor);
        const resources = buildResources(actor);
        const weapons = buildWeapons(actor);
        context.dossier = {
            characteristics: buildCharacteristics(actor),
            resources: resources,
            account: accountViewFor(actor),
            pending: pendingView(actor),
            followUps: followUpViews(actor),
            fatigue: { ...fatigueStateOf(actor), wake: timerView(actor.getFlag(SYSTEM_ID, 'fatigueTimer'), game.time.worldTime) },
            isNpc: npc,
            statusTiles: buildStatusTiles(actor).filter((t) => !npc || !['corruption', 'insanity', 'fate'].includes(t.id)),
            res: Object.fromEntries(resources.map((r) => [r.id, r])),
            skills,
            quickSkills: npc ? buildTrainedSkills(skills) : buildQuickSkills(actor, skills),
            specialistGroups: buildSpecialistGroups(actor),
            combat: buildCombatProfile(actor, skills),
            armour: buildArmour(actor),
            armorMonger: buildArmorMonger(actor),
            weapons,
            hands: buildHands(actor, weapons),
            hasEquippedWeapon: weapons.some((w) => w.equipped),
            hasStowedWeapon: weapons.some((w) => !w.equipped),
            criticalInjuries: buildCriticalInjuries(actor),
            sizeOptions: CONFIG.dh.bio.size,
            gear: buildGear(actor),
            psychic: buildPsychic(actor),
            development: npc ? { available: 0, log: [] } : buildDevelopment(actor),
            progression: npc ? { characteristics: [], skills: [], aptitudes: [] } : buildProgression(actor),
            elite: npc ? { list: [], history: [] } : { list: eliteView(actor), history: eliteHistory(actor) },
            equippedArmour: buildEquippedArmour(actor),
            relations: buildRelations(actor),
            favorites: getFavoriteSkills(actor),
            bioFields: npc ? [] : ['homeWorld', 'background', 'role', 'elite', 'divination'].map((key) => bioField(actor, key)),
            npcFields: npc ? { faction: actor.system.faction ?? '', subfaction: actor.system.subfaction ?? '', type: actor.system.type ?? '', groups: hatredGroupOptions(actor.system.hatredGroup), critNote: critNoteOf(actor), threat: threatView(actor.system, actor.getFlag(SYSTEM_ID, VALIDATION_FLAG)), loot: lootView(actor) } : null,
            characteristicAdvanceLevels: CHARACTERISTIC_ADVANCE_LEVELS,
            trainingLevels: TRAINING_LEVELS,
            skillUi: this._skillUi,
            isGM: game.user.isGM,
            timers: timerRows(actor.getFlag(SYSTEM_ID, 'healingTimers'), game.time.worldTime),
            attempts: attemptRows(actor.getFlag(SYSTEM_ID, 'healingAttempts'), restEpoch()),
        };
        Object.assign(context.dossier, await buildTalentsAndTraits(actor));
        await enrichPowerDescriptions(actor, context.dossier.psychic.powers);
        // patron and relationships (Biography)
        context.dossier.relationsEnabled = !npc && moduleOn('relations');
        context.dossier.network = context.dossier.relationsEnabled ? await buildNetworkView(actor) : { groups: [], loose: [] };
        const patronDoc = npc ? null : actorPatronDoc(actor);
        const patron = patronDoc ? publicPatron(patronDoc) : null;
        context.dossier.patron = patron
            ? {
                  id: patronDoc.id,
                  name: patronDoc.name,
                  img: patron.img,
                  faction: patron.faction,
                  dynasty: patron.dynasty,
                  affiliation: patron.affiliation,
                  boons: patron.boons,
                  liabilities: patron.liabilities,
                  // the stats come from the patron, nothing is copied to the character
                  relations: patron.relations.map((r) => ({ faction: r.faction, secret: !!r.secret, level: r.level, modifier: r.secret ? null : levelToModifier(r.level) })),
              }
            : null;
        context.dossier.patronOptions = game.user.isGM ? patronDocs().map((d) => ({ id: d.id, name: d.name, selected: d.id === patronDoc?.id })) : [];
        context.dossier.drugs = drugPanel(actor);
        context.dossier.conditions = buildConditions(actor, { worldTime: game.time?.worldTime, round: game.combat?.started ? game.combat.round : null, isGM: game.user.isGM });
        context.dossier.ov = buildOverview(actor, context.dossier, context.effects ?? []);
        const tabs = [
            { id: 'overview', label: st('Tabs.overview', 'Overview'), icon: 'fa-solid fa-id-card' },
            { id: 'skills', label: st('Tabs.skills', 'Skills'), icon: 'fa-solid fa-list-check' },
            { id: 'combat', label: st('Tabs.combat', 'Combat'), icon: 'fa-solid fa-crosshairs' },
            { id: 'gear', label: st('Tabs.gear', 'Gear'), icon: 'fa-solid fa-toolbox' },
            { id: 'talents', label: st('Tabs.talents', 'Talents'), icon: 'fa-solid fa-star' },
            { id: 'psychic', label: st('Tabs.psychic', 'Psychic'), icon: 'fa-solid fa-eye', dim: !context.dossier.psychic.isPsyker },
            { id: 'development', label: st('Tabs.development', 'Advancement'), icon: 'fa-solid fa-arrow-up-right-dots' },
            { id: 'bio', label: st('Tabs.bio', 'Biography'), icon: 'fa-solid fa-book' },
        ];
        context.dossier.tabs = npc ? tabs.filter((t) => !['development', 'bio'].includes(t.id)) : tabs;
        return context;
    }

    /** Context menu "Repair" on a damaged gear row (same action as the wrench icon) */
    _activateRepairMenu() {
        try {
            const Menu = foundry.applications.ux.ContextMenu.implementation ?? foundry.applications.ux.ContextMenu;
            new Menu(this.element, '.gear-row.cond-damaged', [{
                name: tr('DH2.Repair.Action'),
                icon: '<i class="fa-solid fa-screwdriver-wrench"></i>',
                condition: () => !!this.actor.isOwner,
                callback: async (li) => {
                    const item = this.actor.items.get((li instanceof HTMLElement ? li : li[0])?.dataset.itemId);
                    if (item) (await import('../../combat/repair-service.mjs')).startRepair(item);
                },
            }], { jQuery: false });
        } catch (error) {
            console.warn('Dark Heresy 2e | repair context menu unavailable', error);
        }
    }

    _activateListeners(html) {
        super._activateListeners(html);
        this._activateSkillFilters(this.element);
        this._activateRepairMenu();
        this._activateGearFilters(this.element);
        if (this.isEditable) this.#wireContainerDrops();
        // the damage field is derived (max - remaining wounds) and therefore not part of the form
        this.element.querySelectorAll('input.damage-input').forEach((input) =>
            input.addEventListener('change', async (ev) => {
                ev.stopPropagation();
                const wounds = this.actor.system.wounds;
                const update = applyTypedDamage(input.value, wounds.max, wounds.critical);
                await this.actor.update({ 'system.wounds.value': update.value, 'system.wounds.critical': update.critical });
                this.render();
            }),
        );
        this.element.querySelectorAll('.skill-row').forEach((row) => this._setSkillOpen(row, this._openSkills.has(row.querySelector('.skill-toggle')?.dataset.skillId)));
        this.element.querySelectorAll('.gear-row.has-detail').forEach((row) => {
            // a click on the free area of the row folds the description; the name, the image and every button have their own function
            row.addEventListener('click', (ev) => {
                if (isFreeAreaClick(ev.target)) this._toggleGear(row);
            });
            if (this._openGear.has(row.dataset.itemId)) this._setGearOpen(row, true);
        });
        this.element.querySelectorAll('.pw[data-power]').forEach((row) => this._setPowerOpen(row, this._openPowers.has(row.dataset.power)));
        this.element.querySelectorAll('.char').forEach((tile) => tile.classList.toggle('is-editing', this._openCharEdits.has(tile.dataset.char)));
        // Buttons inside <summary> must not toggle the surrounding <details>
        // relationships: text and number fields save on change (no redraw while typing, see sheet-actions.mjs)
        if (this.isEditable) {
            this.element.querySelectorAll('[data-ammo]').forEach((el) => el.addEventListener('change', async () => {
                const item = this.actor.items.get(el.dataset.ammo);
                if (item) await (await import('../../actions/ammo-manager.mjs')).chooseAmmo(this.actor, item, el.value);
            }));
            this.element.querySelectorAll('[data-hand]').forEach((el) => el.addEventListener('change', () => AcolyteDossierSheet.#setHand.call(this, el)));
            this.element.querySelectorAll('[data-contact]').forEach((el) => el.addEventListener('change', () => setContactField(this.actor, el.dataset.contact, el.dataset.field, el.value)));
            this.element.querySelectorAll('[data-faction-field]').forEach((el) => el.addEventListener('change', () => setFactionField(this.actor, el.dataset.factionId, el.dataset.factionField, el.value)));
        }
        this.element.querySelectorAll('[data-patron-drop]').forEach((zone) => {
            zone.addEventListener('dragenter', () => zone.classList.add('is-over'));
            zone.addEventListener('dragleave', () => zone.classList.remove('is-over'));
            zone.addEventListener('drop', () => zone.classList.remove('is-over'));
        });
        this.element.querySelectorAll('[data-patron-assign]').forEach((el) => el.addEventListener('change', () => assignPatron(this.actor, el.value || null)));
        this.element.querySelectorAll('summary button').forEach((b) => b.addEventListener('click', (ev) => ev.preventDefault()));
    }

    /* -------------------------------------------- */
    /*  Skill filtering (client side, no re-render) */
    /* -------------------------------------------- */

    _activateSkillFilters(root) {
        const list = root.querySelector('.skill-table');
        if (!list) return;
        const search = root.querySelector('.skill-search');
        const mode = root.querySelector('.skill-mode');
        const sort = root.querySelector('.skill-sort');
        const ui = this._skillUi;

        const apply = () => {
            const q = ui.query.trim().toLowerCase();
            list.dataset.sort = ui.sort;
            list.querySelectorAll('.skill-row').forEach((row) => {
                const matchesText = !q || row.dataset.name.includes(q);
                const trained = row.dataset.trained === 'true';
                const favorite = row.dataset.favorite === 'true';
                const matchesMode = ui.mode === 'all' || (ui.mode === 'trained' && trained) || (ui.mode === 'untrained' && !trained) || (ui.mode === 'favorites' && favorite);
                row.hidden = !(matchesText && matchesMode);
            });
        };

        search.value = ui.query;
        mode.value = ui.mode;
        sort.value = ui.sort;
        search.addEventListener('input', () => ((ui.query = search.value), apply()));
        mode.addEventListener('change', () => ((ui.mode = mode.value), apply()));
        sort.addEventListener('change', () => ((ui.sort = sort.value), apply()));
        apply();
    }

    _activateGearFilters(root) {
        const chips = root.querySelectorAll('.gear-filter');
        if (!chips.length) return;
        const apply = () => {
            chips.forEach((c) => c.classList.toggle('active', c.dataset.filter === this._gearFilter));
            root.querySelectorAll('.gear-group').forEach((g) => {
                g.hidden = this._gearFilter !== 'all' && g.dataset.group !== this._gearFilter;
            });
        };
        chips.forEach((chip) =>
            chip.addEventListener('click', () => {
                this._gearFilter = chip.dataset.filter;
                apply();
            }),
        );
        apply();
    }

    /* -------------------------------------------- */
    /*  Actions                                      */
    /* -------------------------------------------- */

    /** Clicking a training pip sets that level, clicking the highest filled pip lowers it by one */
    static async #onSetTraining(event, target) {
        if (!this.isEditable) return;
        const { path } = target.dataset;
        const level = Number(target.dataset.level);
        const current = Number(foundry.utils.getProperty(this.actor, path) ?? 0);
        await this.actor.update({ [path]: current === level ? level - 1 : level });
    }

    /** Pencil buttons of the overview: open another tab */
    static #onGoTab(event, target) {
        this.element.querySelector(`.dh-navigation a[data-tab="${target.dataset.tab}"]`)?.click();
    }

    _setSkillOpen(row, open) {
        row.classList.toggle('is-open', open);
        row.querySelector('.skill-detail')?.setAttribute('aria-hidden', String(!open));
        row.querySelector('.skill-toggle')?.setAttribute('aria-expanded', String(open));
    }

    /** Click on a skill name: show / hide its details (no re-render) */
    static #onToggleSkillDetail(event, target) {
        const id = target.dataset.skillId;
        const open = !this._openSkills.has(id);
        if (open) this._openSkills.add(id);
        else this._openSkills.delete(id);
        this._setSkillOpen(target.closest('.skill-row'), open);
    }

    _toggleGear(row) {
        const id = row.dataset.itemId;
        const open = !this._openGear.has(id);
        if (open) this._openGear.add(id);
        else this._openGear.delete(id);
        this._setGearOpen(row, open);
    }

    /** Folds the description of a gear row (no re-render). The text is prepared by Foundry's enricher on the first opening: links and formatting stay, the HTML is made safe. */
    async _setGearOpen(row, open) {
        row.classList.toggle('is-open', open);
        row.querySelector('.gear-detail')?.setAttribute('aria-hidden', String(!open));
        const toggle = row.querySelector('.gear-toggle');
        toggle?.setAttribute('aria-expanded', String(open));
        if (open) await this._fillGearDetail(row);
    }

    async _fillGearDetail(row) {
        const body = row.querySelector('.gear-detail__body');
        const item = this.actor.items.get(row.dataset.itemId);
        if (!body || !item || body.dataset.filled) return;
        const raw = item.system?.description ?? '';
        let cached = this._gearHtml.get(item.id);
        if (!cached || cached.raw !== raw) {
            const html = await foundry.applications.ux.TextEditor.implementation.enrichHTML(prettifyDescription(raw, this.actor.psy?.rating ?? 0), { rollData: { actor: this.actor, item, pr: this.actor.psy?.rating ?? 0 } });
            cached = { raw, html };
            this._gearHtml.set(item.id, cached);
        }
        body.innerHTML = cached.html;
        body.dataset.filled = '1';
    }

    static #onToggleGearDetail(event, target) {
        this._toggleGear(target.closest('.gear-row'));
    }

    _setPowerOpen(row, open) {
        row.classList.toggle('is-open', open);
        row.querySelector('.pw__detail')?.setAttribute('aria-hidden', String(!open));
        row.querySelector('.pw__toggle')?.setAttribute('aria-expanded', String(open));
    }

    /** Click on a power: show / hide its details (no re-render, the state survives re-renders) */
    static #onTogglePowerDetail(event, target) {
        const id = target.dataset.power;
        const row = target.closest('.pw');
        const open = !this._openPowers.has(id);
        if (open) this._openPowers.add(id);
        else this._openPowers.delete(id);
        this._setPowerOpen(row, open);
    }

    /** Ends an active power by hand, or switches a power with an effect on at the actor's psy rating */
    static async #onTogglePsychicEffect(event, target) {
        if (!this.isEditable) return;
        const power = this.actor.items.get(target.dataset.itemId);
        if (!power) return;
        if (isPsychicPowerActive(this.actor, power)) {
            await deactivatePsychicEffect(this.actor, power.id);
        } else {
            await activatePsychicPower(this.actor, power, this.actor.system.psy.rating);
        }
    }

    /** +1 damage (or -1 when healing). Damage beyond the maximum counts as critical damage. */
    /** Sound Constitution: adds only the difference to the maximum (or to the modifier of the derived maximum) and stores the applied count */
    static async #onApplySoundConstitution() {
        if (!this.isEditable) return;
        const s = soundOf(this.actor);
        if (!s.delta) return;
        const derived = !!this.actor.system.wounds.derived;
        const path = derived ? 'system.wounds.modifier' : 'system.wounds.max';
        const current = Number(derived ? this.actor.system.wounds.modifier : this.actor.system.wounds.max) || 0;
        await this.actor.update({ [path]: Math.max(0, current + s.delta) });
        await this.actor.setFlag(SYSTEM_ID, 'soundConstitution', s.count);
    }

    static async #onAdjustDamage(event, target) {
        if (!this.isEditable) return;
        const wounds = this.actor.system.wounds;
        const update = adjustDamage(wounds, Number(target.dataset.delta));
        if (!update) return;
        const data = {};
        if (update.value !== undefined) data['system.wounds.value'] = update.value;
        if (update.critical !== undefined) data['system.wounds.critical'] = update.critical;
        await this.actor.update(data);
    }

    /** Clicking a critical pip sets that level, clicking the highest filled one lowers it by one */
    /** Wake up: normally when the unconscious time is over (automatic); earlier only after a confirmation */
    static async #onWakeUp() {
        const { timerViewOf, wakeUp } = await import('../../actions/fatigue-manager.mjs');
        const view = timerViewOf(this.actor);
        if (view.active && !view.ready) {
            const ok = await confirmDialog({ title: 'Wake up now?', content: `<p>${foundry.utils.escapeHTML(this.actor.name)} is unconscious for another ${view.text}. Wake up anyway?</p>` });
            if (!ok) return;
        }
        await wakeUp(this.actor);
    }

    /** GM: lifts or restores the lock of home world, background and role of this character */
    static async #onToggleOriginLock() {
        if (!game.user.isGM) return;
        if (isUnlocked(this.actor)) await this.actor.unsetFlag(SYSTEM_ID, UNLOCK_FLAG);
        else await this.actor.setFlag(SYSTEM_ID, UNLOCK_FLAG, true);
    }

    static async #onFateFatigue() {
        const { fateRemovesFatigue } = await import('../../actions/fatigue-manager.mjs');
        await fateRemovesFatigue(this.actor);
    }

    static async #onTacticaThreat() {
        if (!game.user.isGM) return;
        (await import('../../tactica/window.mjs')).TacticaWindow.analyse(this.actor.uuid);
    }

    static async #onStoreEnemy() {
        if (!game.user.isGM) return;
        (await import('../../tactica/enemy-pack.mjs')).storeEnemyDialog(this.actor);
    }

    static async #onShowState() {
        const { openStateDialog } = await import('../../ui/state-dialog.mjs');
        await openStateDialog(this.actor);
    }

    static async #onTakeReaction() {
        await takeReaction(this.actor);
    }

    static async #onRestoreReaction() {
        await giveReactionBack(this.actor);
    }

    static async #onTakeAction() {
        await chooseAndSpend(this.actor);
    }

    static async #onRefundAction() {
        await refundAction(this.actor);
    }

    static async #onResetAccount() {
        await resetAccount(this.actor);
    }

    static async #onOpposedTest() {
        const { startGeneralOpposed } = await import('../../actions/opposed-test-start.mjs');
        await startGeneralOpposed(this.actor);
    }

    static async #onFirstAid() {
        const { startFirstAid } = await import('../../actions/healing-manager.mjs');
        await startFirstAid(this.actor);
    }

    static async #onFirstAidSelf() {
        const { startFirstAid } = await import('../../actions/healing-manager.mjs');
        await startFirstAid(this.actor, { self: true });
    }

    static async #onFateHeal() {
        if (!this.isEditable) return;
        const { startFateHeal } = await import('../../actions/healing-manager.mjs');
        await startFateHeal(this.actor);
    }

    static async #onAddFaction() {
        if (this.isEditable) await addFaction(this.actor);
    }

    /** The five discipline trees: what is learned, what is open, what a power asks for */
    static async #onOpenPsychicTrees() {
        const { PsychicTreeApp } = await import('../../ui/psychic-tree.mjs');
        PsychicTreeApp.open(this.actor);
    }

    static async #onManageFactions() {
        const { openFactionManager } = await import('../../relations/factions.mjs');
        await openFactionManager();
    }

    static async #onRemoveFaction(event, target) {
        if (this.isEditable) await removeFaction(this.actor, target.dataset.faction);
    }

    static async #onAddContact(event, target) {
        if (this.isEditable) await addContact(this.actor, target.dataset.faction || null);
    }

    static async #onRelationRoll(event, target) {
        const { relationRollPrompt } = await import('../../relations/roll.mjs');
        await relationRollPrompt(this.actor, { itemId: target.dataset.itemId ?? null, factionId: target.dataset.faction ?? null });
    }

    static async #onOpenPatron(event, target) {
        const { openPatron } = await import('../patron-dossier.mjs');
        openPatron(target.dataset.id);
    }

    static async #onSetCritical(event, target) {
        if (!this.isEditable) return;
        const level = Number(target.dataset.level);
        const current = Number(this.actor.system.wounds.critical ?? 0);
        const next = Math.min(MAX_CRITICAL, Math.max(0, current === level ? level - 1 : level));
        await this.actor.update({ 'system.wounds.critical': next });
    }

    static #onToggleCharEdit(event, target) {
        const key = target.dataset.char;
        const tile = target.closest('.char');
        if (this._openCharEdits.has(key)) this._openCharEdits.delete(key);
        else this._openCharEdits.add(key);
        tile?.classList.toggle('is-editing', this._openCharEdits.has(key));
    }

    static async #onToggleFavorite(event, target) {
        const id = target.dataset.skillId;
        const favorites = [...getFavoriteSkills(this.actor)];
        const index = favorites.indexOf(id);
        if (index >= 0) favorites.splice(index, 1);
        else favorites.push(id);
        await this.actor.setFlag(SYSTEM_ID, 'favoriteSkills', favorites);
    }

    static async #onStartSecondAttack() {
        await startSecondAttack(this.actor);
    }

    static async #onUseDrug(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (item) (await import('../../combat/drug-use.mjs')).useDrug(this.actor, item);
    }

    static async #onLoadDrug(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (item) (await import('../../combat/drug-use.mjs')).loadDrug(this.actor, item);
    }

    static async #onInvertRoll(event, target) {
        (await import('../../combat/drug-use.mjs')).invertRoll(this.actor, target.dataset.effectId);
    }

    static async #onAttemptWithdrawal(event, target) {
        (await import('../../combat/drug-use.mjs')).attemptWithdrawal(this.actor, target.dataset.drugId);
    }

    static async #onUnloadDrug(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (item) (await import('../../combat/drug-use.mjs')).unloadDrug(this.actor, item);
    }

    static async #onStartDisarm() {
        const { startDisarm } = await import('../../combat/disarm.mjs');
        await startDisarm(this.actor);
    }

    static async #onStartFollowUp(event, target) {
        await startFollowUp(this.actor, target.dataset.id);
    }

    static async #onDiscardFollowUp(event, target) {
        await discardFollowUp(this.actor, target.dataset.id);
    }

    static async #onDiscardSecondAttack() {
        await discardPending(this.actor);
    }

    static async #onSolarAccount() {
        (await import('../../ui/transfer-dialogs.mjs')).openSolarAccount(this.actor);
    }

    static async #onSolarBook(event, target) {
        (await import('../../ui/transfer-dialogs.mjs')).openSolarBooking(this.actor, target.dataset.kind);
    }

    static async #onSolarGive() {
        (await import('../../ui/transfer-dialogs.mjs')).openSolarGive(this.actor);
    }

    static async #onRepairItem(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (item) (await import('../../combat/repair-service.mjs')).startRepair(item);
    }

    static async #onGiveItem(event, target) {
        (await import('../../ui/transfer-dialogs.mjs')).openItemGive(this.actor, target.dataset.itemId);
    }

    static async #onAddCondition() {
        (await import('../../ui/condition-dialogs.mjs')).openAddCondition(this.actor);
    }

    static async #onCorrectCondition(event, target) {
        (await import('../../ui/condition-dialogs.mjs')).openCorrectCondition(this.actor, target.dataset.effectId);
    }

    static async #onEndCondition(event, target) {
        (await import('../../ui/condition-dialogs.mjs')).confirmEndCondition(this.actor, target.dataset.effectId);
    }

    static async #onTreatCondition() {
        (await import('../../ui/condition-dialogs.mjs')).openTreat(this.actor);
    }

    static async #onExtinguishCondition() {
        (await import('../../ui/condition-dialogs.mjs')).confirmExtinguish(this.actor);
    }

    static async #onClearJam(event, target) {
        const weapon = this.actor.items.get(target.dataset.itemId);
        if (weapon) await clearJam(this.actor, weapon);
    }

    static async #onCoolWeapon(event, target) {
        const weapon = this.actor.items.get(target.dataset.itemId);
        if (weapon) await coolWeapon(weapon);
    }

    static async #onToggleEquipped(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (!item) return;
        const equip = !item.system.equipped;
        // a backpack / combat vest: only one is active; its contents stay assigned to it (rules/containers.mjs)
        if (item.type === 'backpack') return (await import('../../actions/container-manager.mjs')).setContainerEquipped(this.actor, item, equip);
        await item.update({ 'system.equipped': equip });
        // a weapon that is drawn takes a free hand; one that is put away leaves its hand
        if (item.type === 'weapon') {
            const stored = this.actor.getFlag(SYSTEM_ID, HANDS_FLAG) ?? {};
            const weapon = { id: item.id, oneHanded: isOneHanded(describeWeapon(item)) };
            const next = equip ? handForNewWeapon(stored, handsOfActor(this.actor, SYSTEM_ID), weapon) : assignHand(stored, weapon, '');
            if (next) await this.actor.update({ [`flags.${SYSTEM_ID}.${HANDS_FLAG}`]: next });
        }
    }

    /** The hand choice of a weapon row */
    static async #setHand(select) {
        const item = this.actor.items.get(select.dataset.hand);
        if (!item) return;
        const stored = this.actor.getFlag(SYSTEM_ID, HANDS_FLAG) ?? {};
        const next = assignHand(stored, { id: item.id, oneHanded: isOneHanded(describeWeapon(item)) }, select.value);
        await this.actor.update({ [`flags.${SYSTEM_ID}.${HANDS_FLAG}`]: next });
    }

    /**
     * Simple reload: refills the magazine. The system does not track spare ammunition,
     * so no ammo is consumed from the inventory.
     */
    /** Switches of powered equipment (actions/device-manager.mjs) */
    static async #runDevice(sheet, fn, target) {
        const item = sheet.actor.items.get(target.dataset.itemId);
        if (item) (await import('../../actions/device-manager.mjs'))[fn](sheet.actor, item);
    }

    /** Buttons of manacles, collar and detonator */
    static async #onItemSpecial(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (!item) return;
        const R = await import('../../actions/restraint-manager.mjs');
        const C = await import('../../actions/collar-manager.mjs');
        const ops = { bind: R.bindManacles, open: R.openManacles, escape: R.escapeManacles, damage: R.damageManaclesDialog, fit: C.fitCollar, remove: C.removeCollar, trigger: C.triggerDetonator };
        if (target.dataset.op === 'takeBack') return C.takeBackDetonation(item);
        const U = await import('../../actions/use-items-manager.mjs');
        const uses = { kitUse: U.useKit, kitRefill: U.refillItem, oilAnoint: U.anointObject, oilRepeat: U.repeatAnointed, tarotRead: U.readTarot };
        const Q = await import('../../actions/equipment-manager.mjs');
        const gear = { test: Q.runTest, scan: Q.requestScan, boots: Q.toggleBoots, skull: Q.chooseSkull };
        if (gear[target.dataset.op]) return gear[target.dataset.op](this.actor, item);
        const Z = await import('../../actions/screamer-rope-manager.mjs');
        const rope = { screamArm: Z.armScreamer, screamIntrude: Z.intrudeScreamer, screamOff: Z.disarmScreamer, ropeRig: Z.rigHarness, ropeUnrig: Z.unrigHarness, ropeFall: Z.fallIntoLine, ropeShoot: Z.shootGrapnel, ropeLift: Z.liftWithGrapnel, ropeStop: Z.endGrapnelLift, ropeCut: Z.cutGrapnel };
        if (rope[target.dataset.op]) return rope[target.dataset.op](this.actor, item);
        if (target.dataset.op === 'tarotReset') return U.resetTarot(this.actor);
        if (uses[target.dataset.op]) return uses[target.dataset.op](this.actor, item);
        return ops[target.dataset.op]?.(this.actor, item);
    }

    /** Heavy (X): the persistent power switch of a power armour (system.powered; off or unknown -> on, on -> off). Putting the armour away does not switch it off. */
    static async #onArmourPower(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (!item || item.type !== 'armour') return;
        await item.update({ 'system.powered': item.system.powered === true ? false : true });
    }

    /** How many pieces? Only asked for a stack */
    static async #askQuantity(item) {
        const max = Math.max(1, Math.trunc(Number(item.system.quantity)) || 1);
        if (max < 2) return 1;
        const data = await foundry.applications.api.DialogV2.prompt({
            window: { title: game.i18n.localize('DH2.Container.Quantity') },
            content: `<p>${foundry.utils.escapeHTML(item.name)}</p><input type="number" name="qty" min="1" max="${max}" step="1" value="${max}" autofocus />`,
            ok: { label: 'OK', callback: (e, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
            rejectClose: false,
        });
        return data ? Math.min(max, Math.max(1, Math.trunc(Number(data.qty)) || 1)) : null;
    }

    static async #askName(titleKey, value = '') {
        const data = await foundry.applications.api.DialogV2.prompt({
            window: { title: game.i18n.localize(titleKey) },
            content: `<input type="text" name="name" value="${foundry.utils.escapeHTML(value)}" maxlength="60" autofocus />`,
            ok: { label: 'OK', callback: (e, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
            rejectClose: false,
        });
        return data?.name?.trim() || null;
    }

    static async #onCreateStore() {
        const name = await AcolyteDossierSheet.#askName('DH2.Container.New');
        if (name) await (await import('../../actions/container-manager.mjs')).createStore(this.actor, name);
    }

    static async #onRenameStore(event, target) {
        const store = this.actor.items.get(target.dataset.itemId);
        const name = store ? await AcolyteDossierSheet.#askName('DH2.Container.Rename', store.name) : null;
        if (name) await (await import('../../actions/container-manager.mjs')).renameStore(this.actor, store.id, name);
    }

    static async #onDeleteStore(event, target) {
        const store = this.actor.items.get(target.dataset.itemId);
        if (!store) return;
        const ok = await foundry.applications.api.DialogV2.confirm({
            window: { title: game.i18n.localize('DH2.Container.Remove') },
            content: `<p>${game.i18n.format('DH2.Container.RemoveConfirm', { name: foundry.utils.escapeHTML(store.name) })}</p>`,
            rejectClose: false,
        });
        if (ok) await (await import('../../actions/container-manager.mjs')).deleteStore(this.actor, store.id);
    }

    /** Pick the container (only asked when there are several) */
    static async #pickStore(actor) {
        const stores = [...actor.items].filter((i) => i.type === 'storageLocation');
        if (stores.length < 2) return stores[0]?.id ?? null;
        const data = await foundry.applications.api.DialogV2.prompt({
            window: { title: game.i18n.localize('DH2.Container.PickStore') },
            content: `<select name="store">${stores.map((s) => `<option value="${s.id}">${foundry.utils.escapeHTML(s.name)}</option>`).join('')}</select>`,
            ok: { label: 'OK', callback: (e, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
            rejectClose: false,
        });
        return data?.store ?? null;
    }

    static async #onStowItem(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (!item) return;
        const storeId = await AcolyteDossierSheet.#pickStore(this.actor);
        const qty = storeId ? await AcolyteDossierSheet.#askQuantity(item) : null;
        if (qty) await (await import('../../actions/container-manager.mjs')).stowItem(this.actor, item.id, storeId, qty);
    }

    static async #onRetrieveItem(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        const qty = item ? await AcolyteDossierSheet.#askQuantity(item) : null;
        if (qty) await (await import('../../actions/container-manager.mjs')).retrieveItem(this.actor, item.id, qty);
    }

    /** Drag and drop between the inventory and an own container (own data type, no clash with the core drops) */
    #wireContainerDrops() {
        const TYPE = 'application/x-dh-gear';
        this.element.querySelectorAll('.gear-row[data-item-id]').forEach((row) => {
            row.setAttribute('draggable', 'true');
            row.addEventListener('dragstart', (ev) => { ev.dataTransfer.setData(TYPE, row.dataset.itemId); ev.dataTransfer.effectAllowed = 'move'; });
        });
        const run = async (ev, fn) => {
            const id = ev.dataTransfer?.getData(TYPE);
            if (!id) return;
            ev.preventDefault();
            const item = this.actor.items.get(id);
            if (!item) return;
            const qty = await AcolyteDossierSheet.#askQuantity(item);
            if (qty) await fn(await import('../../actions/container-manager.mjs'), item, qty);
        };
        this.element.querySelectorAll('[data-container-drop]').forEach((zone) => {
            zone.addEventListener('dragover', (ev) => { if (ev.dataTransfer?.types?.includes(TYPE)) { ev.preventDefault(); zone.classList.add('is-over'); } });
            zone.addEventListener('dragleave', () => zone.classList.remove('is-over'));
            zone.addEventListener('drop', (ev) => { zone.classList.remove('is-over'); run(ev, (m, item, qty) => (item.system.backpack?.stowedIn === zone.dataset.containerDrop ? null : m.stowItem(this.actor, item.id, zone.dataset.containerDrop, qty))); });
        });
        this.element.querySelectorAll('.gear-group').forEach((zone) => {
            zone.addEventListener('dragover', (ev) => { if (ev.dataTransfer?.types?.includes(TYPE)) ev.preventDefault(); });
            zone.addEventListener('drop', (ev) => run(ev, (m, item, qty) => (item.system.backpack?.stowedIn ? m.retrieveItem(this.actor, item.id, qty) : null)));
        });
    }

    static async #onBraceWeapon(event, target) {
        await (await import('../../actions/brace.mjs')).braceWeapon(this.actor, target.dataset.itemId);
    }

    /** The portrait: the artwork picker (upload, own pictures); the Foundry file browser stays reachable inside it */
    static async #onEditImage(event, target) {
        const attr = target.dataset.edit ?? 'img';
        if (attr !== 'img') return;
        if (!this.isEditable) return;
        (await import('../../ui/art-picker.mjs')).openArtPicker(this.actor);
    }

    static #onDeviceToggle(event, target) { return AcolyteDossierSheet.#runDevice(this, 'toggleDevice', target); }
    static #onDeviceCharge(event, target) { return AcolyteDossierSheet.#runDevice(this, 'chargeDevice', target); }
    static #onDeviceTank(event, target) { return AcolyteDossierSheet.#runDevice(this, 'changeTank', target); }
    static #onDeviceBuyTank(event, target) { return AcolyteDossierSheet.#runDevice(this, 'buyTank', target); }

    static async #onWeaponMods(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (item) (await import('../../actions/weapon-mods-manager.mjs')).manageMods(this.actor, item);
    }

    static async #onReloadWeapon(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (!item?.usesAmmo) return;
        if (!(item.system.clip?.max ?? 0)) return ui.notifications.warn(`${item.name} has no magazine size yet.`);
        // in a combat on the turn of the character the reload time is booked like in the action list (Rapid Reload halves it); outside of it nothing is booked
        const { reloadCost } = await import('../../rules/action-offers.mjs');
        const { hasTalent, talentsOf } = await import('../../rules/talent-query.mjs');
        const { guardAction } = await import('../../combat/action-account.mjs');
        const cost = reloadCost({ text: item.system.reload, rapid: hasTalent(talentsOf(this.actor.items), 'Rapid Reload') });
        if (cost !== null && !(await guardAction(this.actor, { name: `Reload ${item.name}`, cost }))) return;
        await reloadWeapon(this.actor, item);
    }

    /** +/- on the simple counters (fatigue, fate, corruption, insanity) */
    static async #onAdjustValue(event, target) {
        if (!this.isEditable) return;
        const { path, delta } = target.dataset;
        const current = Number(foundry.utils.getProperty(this.actor, path) ?? 0);
        const next = stepCounter(current, Number(delta), target.dataset.max);
        if (next === current) return;
        if (path === 'system.corruption' && sororitasOffer(this.actor.system.bio?.background, next - current)) {
            return this.#sororitasCorruption(current, next);
        }
        // Corruption and Insanity: every change goes through the log (combat/taint.mjs); a gain of Corruption asks about Harden Soul
        if (path === 'system.corruption' || path === 'system.insanity') {
            const { sheetChange } = await import('../../combat/taint.mjs');
            return sheetChange(this.actor, path === 'system.corruption' ? 'corruption' : 'insanity', next - current);
        }
        await this.actor.update({ [path]: next });
    }

    /** Mind Lock (trait): the GM rolls the test for this creature */
    static async #onMindLock() {
        (await import('../../combat/mind-lock.mjs')).rollMindLock(this.actor);
    }

    /** The Corruption Track: state, open tests, Malignancies and Mutations */
    static async #onCorruptionStatus() {
        (await import('../../combat/corruption.mjs')).showCorruption(this.actor);
    }

    /** The personal log of Corruption and Insanity (the player sees his own) */
    static async #onTaintLog() {
        (await import('../../combat/taint.mjs')).showTaintLog(this.actor);
    }

    /**
     * Adepta Sororitas: a Corruption gain can be replaced by Insanity (gain minus 1, at least 0).
     * Only the +/- button asks (a rule-based gain); direct edits of the field and GM macros stay untouched,
     * and nothing already gained is converted afterwards. The GM can book a plain correction.
     */
    async #sororitasCorruption(current, next) {
        const gain = next - current;
        const insanity = sororitasInsanity(gain);
        const DialogV2 = foundry.applications.api.DialogV2;
        const buttons = [
            { action: 'corruption', label: `Gain ${gain} Corruption`, default: true },
            { action: 'insanity', label: `Gain ${insanity} Insanity instead` },
        ];
        if (game.user.isGM) buttons.push({ action: 'correction', label: 'GM correction (no rule)' });
        const choice = await DialogV2.wait({
            window: { title: 'Adepta Sororitas: Corruption' },
            content: `<p>This character would gain <strong>${gain} Corruption</strong>. As an Adepta Sororitas she may gain ${gain} − 1 = <strong>${insanity} Insanity</strong> instead (minimum 0).</p>`,
            buttons,
            rejectClose: false,
            modal: false,
        });
        if (!choice) return;
        if (choice === 'insanity') {
            if (insanity > 0) await (await import('../../combat/taint.mjs')).awardTaint(this.actor, { insanity, cause: 'Adepta Sororitas: Corruption replaced by Insanity' });
            ui.notifications.info(`Adepta Sororitas: ${gain} Corruption replaced by ${insanity} Insanity.`);
            return;
        }
        await (await import('../../combat/taint.mjs')).awardTaint(this.actor, { corruption: gain, cause: 'Manual (sheet)' });
    }

    /** Garden World: asks how many points, then the GM decides (actions/origin-actions.mjs) */
    static async #onRemoveInsanity() {
        const points = await foundry.applications.api.DialogV2.prompt({
            window: { title: 'Serenity of the Green' },
            content: '<p>Remove Insanity for 50 EP per point. The GM has to approve.</p><label>Points <input type="number" name="points" min="1" value="1" autofocus></label>',
            ok: { label: 'Ask', callback: (event, button) => Number(button.form.elements.points.value) },
            rejectClose: false,
            modal: false,
        });
        if (points) await requestInsanityRemoval(this.actor, points);
    }

    /** Elite Advances: request, grant (GM), approve, decline, cancel */
    static async #onEliteAction(event, target) {
        const { op, advance, request } = target.dataset;
        const DialogV2 = foundry.applications.api.DialogV2;
        const def = defOf(advance ?? this.actor.getFlag('dark-heresy-2nd', 'eliteRequests')?.find((r) => r.id === request)?.advance);
        const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
        // the choice (Forbidden Lore speciality of the Inquisitor)
        const askChoice = async () => {
            if (!def?.choice) return {};
            const specs = Object.values(this.actor.system.skills?.forbiddenLore?.specialities ?? {}).map((s) => s.label);
            const options = specs.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join('');
            const value = await DialogV2.prompt({
                window: { title: `${def.name}: ${def.choice.label}` },
                content: `<p>Choose the Forbidden Lore speciality of the Inquisitor (a known one, or write a new one).</p><label>Known <select name="known"><option value="">—</option>${options}</select></label><label>New <input type="text" name="other" maxlength="60" /></label>`,
                ok: { label: 'Choose', callback: (e, button) => button.form.elements.other.value.trim() || button.form.elements.known.value },
                rejectClose: false,
                modal: false,
            });
            return value ? { [def.choice.id]: value } : null;
        };
        if (op === 'request') {
            const choice = await askChoice();
            if (choice === null) return;
            const note = await DialogV2.prompt({
                window: { title: `Ask the GM: ${def.name}` },
                content: `<p>The GM decides. Nothing is spent and nothing changes until the GM approves.</p><label>Note for the GM <input type="text" name="note" maxlength="200" /></label>`,
                ok: { label: 'Send request', callback: (e, button) => button.form.elements.note.value },
                rejectClose: false,
                modal: false,
            });
            if (note === null || note === undefined) return;
            return requestElite(this.actor, def.id, choice, note);
        }
        if (op === 'cancel') return cancelElite(this.actor, request);
        if (op === 'decline') {
            const reason = await DialogV2.prompt({
                window: { title: 'Decline' },
                content: '<label>Reason (optional) <input type="text" name="reason" maxlength="200" /></label>',
                ok: { label: 'Decline', callback: (e, button) => button.form.elements.reason.value },
                rejectClose: false,
                modal: false,
            });
            if (reason === null || reason === undefined) return;
            return declineElite(this.actor, request, reason);
        }
        if (op === 'approve' || op === 'grant') {
            const choice = op === 'grant' ? await askChoice() : (this.actor.getFlag('dark-heresy-2nd', 'eliteRequests')?.find((r) => r.id === request)?.choice ?? {});
            if (choice === null) return;
            const ok = await DialogV2.confirm({
                window: { title: `${def.name}: ${op === 'grant' ? 'grant' : 'approve'}` },
                content: `<p>${esc(this.actor.name)} pays <strong>${def.cost} XP</strong> for <strong>${esc(def.name)}</strong>.</p>${def.narrative ? `<p><em>${esc(def.narrative)}</em></p>` : ''}<p>Prerequisites and XP are checked again now. Everything is applied once.</p>`,
                rejectClose: false,
                modal: false,
            });
            if (!ok) return;
            return op === 'grant' ? grantElite(this.actor, def.id, choice) : approveElite(this.actor, request);
        }
    }

    static async #onSpendExperience() {
        await prepareSpendExperience(this.actor);
    }

    /** Buy button of a row in the advancement overview: opens the dialog with that advance selected */
    static async #onBuyAdvance(event, target) {
        if (!this.isEditable) return;
        await prepareSpendExperience(this.actor, { kind: target.dataset.kind, key: target.dataset.key });
    }

    static async #onAwardExperience() {
        // a player cannot give himself EP: the request goes to the GM (actions/xp-request.mjs)
        if (!game.user.isGM) return (await import('../../actions/xp-request.mjs')).requestExperience(this.actor);
        await prepareAwardExperience(this.actor);
    }

    static async #onBuyItem() {
        (await import('../../ui/trade-dialogs.mjs')).openBuy(this.actor);
    }

    static async #onSellItem(event, target) {
        (await import('../../ui/trade-dialogs.mjs')).openSell(this.actor, target.dataset.itemId);
    }

    static async #onCopyItem(event, target) {
        if (!game.user.isGM) return;
        (await import('../../ui/transfer-dialogs.mjs')).openItemGive(this.actor, target.dataset.itemId, { copy: true });
    }

    static async #onRollbackPurchase(event, target) {
        const { rollbackPurchase } = await import('../../actions/xp-rollback.mjs');
        await rollbackPurchase(this.actor, target.dataset.logId);
    }

    static async #onRemoveLogEntry(event, target) {
        if (!game.user.isGM) return;
        const confirmed = await confirmDialog({
            title: 'Remove Log Entry',
            content: '<p>Remove this entry from the log? EP and advances are <strong>not</strong> reverted.</p>',
        });
        if (confirmed) await removeLogEntry(this.actor, target.dataset.logId);
    }

    /** Draws from a rollable table of the system compendium (e.g. Psychic Phenomena) */
    static async #onRollTable(event, target) {
        const name = target.dataset.table;
        const warp = { 'Psychic Phenomena': 'phenomena', 'Perils of the Warp': 'perils' }[name];
        if (warp) return (await import('../../actions/warp-manager.mjs')).rollWarpTable(warp, { actor: this.actor });
        const pack = game.packs.get(`${SYSTEM_ID}.tables`);
        const entry = pack?.index.find((e) => e.name === name) ?? (await pack?.getIndex())?.find((e) => e.name === name);
        if (!entry) return ui.notifications.warn(`Table "${name}" could not be found.`);
        const table = await pack.getDocument(entry._id);
        await table.draw();
    }
}

/** Loot type of an NPC for the sheet: the options, which are chosen, and the suggestion that counts while nothing is chosen */
function lootView(actor) {
    const hints = { traits: actor.items.filter((i) => i.type === 'trait').map((i) => i.name), faction: actor.system.faction, subfaction: actor.system.subfaction };
    const chosen = (Array.isArray(actor.system.lootTypes) ? actor.system.lootTypes : []).filter((t) => LOOT_TYPES.includes(t));
    const label = (k) => game.i18n.localize(`DH2.Loot.Types.${k}`);
    return { options: LOOT_TYPES.map((k) => ({ key: k, label: label(k), selected: chosen.includes(k) })), suggested: suggestTypes(hints).map(label).join(', '), effective: typesOf(chosen, hints).map(label).join(', '), chosen: chosen.length > 0 };
}
