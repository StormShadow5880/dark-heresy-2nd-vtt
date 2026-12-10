/**
 * Adapter for the module "Argon - Combat HUD" (Enhanced Combat HUD, id `enhancedcombathud`). Only registered when that module is active:
 * Argon fires the hook `argonInit` itself, without the module nothing here runs.
 *
 * The HUD is only a surface. Every click calls the existing logic of the actor (rollCharacteristic, rollSkill, rollItem), so the dialogs,
 * the action account and the rules stay exactly as on the character sheet. Argon's own action counters are not used (see docs/argon.md).
 * The classes are built inside the hook because they extend classes that Argon only provides at that moment.
 *
 * NOT VERIFIED in Foundry: the Argon class and method names below follow the Argon API as known from other adapters; check them against the
 * installed Argon version (docs/argon.md lists what to test).
 */
import { tr } from '../i18n.mjs';
import { moduleOn } from '../modules.mjs';
import { reactionViewFor } from '../combat/action-account.mjs';
import {
    REACTION_SKILLS,
    SUPPORTED_ACTOR_TYPES,
    characteristicList,
    portraitStats,
    psychicPowerList,
    skillList,
    weaponList,
} from '../rules/argon-view.mjs';

export const ARGON_MODULE_ID = 'enhancedcombathud';

export const argonActive = () => !!game.modules?.get(ARGON_MODULE_ID)?.active;

export function registerArgon() {
    Hooks.on('argonInit', (CoreHUD) => {
        if (!argonActive()) return;
        try {
            defineHud(CoreHUD);
        } catch (e) {
            console.error('Dark Heresy 2e | Argon adapter could not be registered', e);
        }
    });
}

function defineHud(CoreHUD) {
    const ARGON = CoreHUD.ARGON;

    class DHPortraitPanel extends ARGON.PORTRAIT.PortraitPanel {
        get description() {
            return this.actor?.name ?? '';
        }

        async getStatBlocks() {
            return portraitStats(this.actor?.system).map((s) => [
                { text: tr(`DH2.Argon.Stat.${s.key}`) },
                { text: s.max ? `${s.value} / ${s.max}` : `${s.value}` },
            ]);
        }
    }

    class DHDrawerPanel extends ARGON.DRAWER.DrawerPanel {
        get title() {
            return tr('DH2.Argon.Drawer.Title');
        }

        get categories() {
            const actor = this.actor;
            const row = (label, value, onClick) => [{ label, onClick }, { label: String(value), onClick }];
            return [
                {
                    gridCols: '7fr 2fr',
                    captions: [{ label: tr('DH2.Argon.Drawer.Characteristics') }, { label: '' }],
                    align: ['left', 'right'],
                    rows: characteristicList(actor?.system?.characteristics).map((c) =>
                        row(c.label, c.total, () => actor.rollCharacteristic(c.key)),
                    ),
                },
                {
                    gridCols: '7fr 2fr',
                    captions: [{ label: tr('DH2.Argon.Drawer.Skills') }, { label: '' }],
                    align: ['left', 'right'],
                    rows: skillList(actor?.system?.skills).map((s) =>
                        row(s.label, s.target, () => actor.rollSkill(s.key, s.spec ?? undefined)),
                    ),
                },
            ];
        }
    }

    const Button = ARGON.MAIN.BUTTONS.ActionButton ?? ARGON.MAIN.BUTTONS.ButtonPanelButton;

    /** One button that runs `run()` when clicked */
    class DHButton extends Button {
        constructor({ label, icon, run }) {
            super();
            this._dh = { label, icon, run };
        }
        get label() {
            return this._dh.label;
        }
        get icon() {
            return this._dh.icon;
        }
        async _onLeftClick() {
            await this._dh.run();
        }
    }

    const itemButtons = (actor, list) => list.map((i) => new DHButton({ label: i.name, icon: i.img, run: () => actor.rollItem(i.id) }));

    /** Panel without Argon's action counters: the action account of the system does the counting */
    class DHPanel extends ARGON.MAIN.ActionPanel {
        get maxActions() {
            return null;
        }
        get currentActions() {
            return null;
        }
    }

    class DHWeaponPanel extends DHPanel {
        get label() {
            return tr('DH2.Argon.Panel.Weapons');
        }
        async _getButtons() {
            return itemButtons(this.actor, weaponList(this.actor.items));
        }
    }

    class DHPsychicPanel extends DHPanel {
        get label() {
            return tr('DH2.Argon.Panel.Psychic');
        }
        async _getButtons() {
            return itemButtons(this.actor, psychicPowerList(this.actor.items));
        }
    }

    class DHReactionPanel extends DHPanel {
        get label() {
            const view = moduleOn('combat') ? reactionViewFor(this.actor) : null;
            const base = tr('DH2.Argon.Panel.Reactions');
            return view?.inCombat ? `${base} (${view.left}/${view.total})` : base;
        }
        async _getButtons() {
            const actor = this.actor;
            return REACTION_SKILLS.filter((k) => actor.system?.skills?.[k]).map(
                (k) => new DHButton({ label: actor.system.skills[k].label, icon: 'icons/svg/shield.svg', run: () => actor.rollSkill(k) }),
            );
        }
    }

    CoreHUD.defineSupportedActorTypes(SUPPORTED_ACTOR_TYPES);
    CoreHUD.definePortraitPanel(DHPortraitPanel);
    CoreHUD.defineDrawerPanel(DHDrawerPanel);
    CoreHUD.defineMainPanels([DHWeaponPanel, DHPsychicPanel, DHReactionPanel]);
    CoreHUD.defineMovementHud(null);
}
