/**
 * German texts of the tactical actions. The module is written in English (like the older settings of the system); with the German interface language every output
 * point (notification, chat card, dialog, setting) runs through `L`, which replaces the known English phrases by German ones. Unknown text stays English.
 * Longest phrases first; names of characters and values are not touched because only fixed phrases are listed.
 */
const PAIRS = [
    ['Tactical Actions: Interaction Attack', 'Taktische Aktionen: Interaktion'],
    ['Tactical Actions: Analysis', 'Taktische Aktionen: Analyse'],
    ['Tactical Actions: Binaric Screech for player characters (talent)', 'Taktische Aktionen: Binaric Screech für Spielercharaktere (Talent)'],
    ['Tactical Actions: the GM checks the plausibility of every use', 'Taktische Aktionen: SL prüft jede Verwendung auf Plausibilität'],
    ['House rule: a Half Action (Attack and Concentration) that compares an influence with the target and can distract or hinder it. Turning it off blocks new uses; running effects end after a confirmation.', 'Hausregel: Halbe Aktion (Angriff und Konzentration), die einen Einfluss mit dem Ziel vergleicht und es ablenken oder behindern kann. Ausgeschaltet sind neue Verwendungen gesperrt.'],
    ['House rule: a Half Action (Attack and Concentration), one test against a difficulty of the GM, that helps the group against one enemy.', 'Hausregel: Halbe Aktion (Angriff und Konzentration), eine Probe gegen eine Schwierigkeit der SL, die der Gruppe gegen einen Feind hilft.'],
    ['House rule: player characters may buy the talent Binaric Screech. An NPC with the ability always has it, whatever this switch says.', 'Hausregel: Spielercharaktere dürfen das Talent Binaric Screech kaufen. Ein NSC mit der Fähigkeit hat sie immer, unabhängig von diesem Schalter.'],
    ['On: every use of Interaction Attack and Analysis is sent to the GM (Allow, Adjust, Refuse) before the first roll. Off: valid defaults are used without asking.', 'An: jede Verwendung von Interaktion und Analyse geht vor dem ersten Wurf an die SL (Zulassen, Anpassen, Ablehnen). Aus: gültige Standardwerte werden ohne Rückfrage verwendet.'],
    // actions and effects
    ['Interaction Attack needs a learned skill: Charm, Deceive, Intimidate, Command, Tech-Use or Sleight of Hand.', 'Die Interaktion braucht eine erlernte Fertigkeit: Charm, Deceive, Intimidate, Command, Tech-Use oder Sleight of Hand.'],
    ['Analysis needs a learned skill: Forbidden Lore (Daemonology or Xenos), Scholastic Lore (Tactica Imperialis), Logic, Tech-Use, Medicae or Trade (Armourer).', 'Die Analyse braucht eine erlernte Fertigkeit: Forbidden Lore (Daemonology oder Xenos), Scholastic Lore (Tactica Imperialis), Logic, Tech-Use, Medicae oder Trade (Armourer).'],
    ['Dodge and Parry of the marked enemy are worse by the level (−10 / −15 / −20) until your next turn begins.', 'Dodge und Parry des markierten Feindes sind um die Stufe schlechter (−10 / −15 / −20), bis dein nächster Zug beginnt.'],
    ['Weapon Skill and Ballistic Skill attacks of the marked enemy are worse by the level (−10 / −15 / −20) until your next turn begins.', 'Nah- und Fernkampfangriffe des markierten Feindes sind um die Stufe schlechter (−10 / −15 / −20), bis dein nächster Zug beginnt.'],
    ['Weapon Skill and Ballistic Skill attacks of the recipients against the marked enemy are better by +10 / +15 / +20 until your next turn begins.', 'Nah- und Fernkampfangriffe der Empfänger gegen den markierten Feind sind um +10 / +15 / +20 besser, bis dein nächster Zug beginnt.'],
    ['Dodge and Parry of the recipients against attacks of the marked enemy are better by +10 / +15 / +20 until your next turn begins.', 'Dodge und Parry der Empfänger gegen Angriffe des markierten Feindes sind um +10 / +15 / +20 besser, bis dein nächster Zug beginnt.'],
    ['Every hit of a recipient against the marked enemy has +1 / +2 / +3 flat penetration (not multiplied, no effect against armour bypass) until your next turn begins.', 'Jeder Treffer eines Empfängers gegen den markierten Feind hat +1 / +2 / +3 Durchschlag (nicht multipliziert, wirkt nicht gegen ignorierte Rüstung), bis dein nächster Zug beginnt.'],
    ['is switched off by the GM.', 'ist von der SL abgeschaltet.'],
    ['is only available on your turn in a running combat. Ask the GM if the situation needs an exception.', 'ist nur in deinem Zug in einem laufenden Kampf möglich. Frag die SL, wenn die Lage eine Ausnahme braucht.'],
    ['No GM is connected: the action cannot be executed.', 'Keine SL verbunden: Die Aktion kann nicht ausgeführt werden.'],
    ['No GM is connected.', 'Keine SL verbunden.'],
    ['The target is not part of the combat.', 'Das Ziel ist nicht Teil des Kampfes.'],
    ['already carries', 'trägt bereits'],
    ['One enemy can carry only one effect; Interaction Attack and Analysis against it are locked until it ends.', 'Ein Feind kann nur einen Effekt tragen; Interaktion und Analyse gegen ihn sind gesperrt, bis er endet.'],
    ['The GM refused the Analysis', 'Die SL hat die Analyse abgelehnt'],
    ['The GM refused the Interaction Attack', 'Die SL hat die Interaktion abgelehnt'],
    ['The GM did not answer. No action was spent.', 'Die SL hat nicht geantwortet. Keine Aktion verbraucht.'],
    ['No action was spent.', 'Keine Aktion verbraucht.'],
    ['Interaction Attack: lost', 'Interaktion: verloren'],
    ['Interaction Attack', 'Interaktion'],
    ['Analysis failed', 'Analyse fehlgeschlagen'],
    ['Analysis', 'Analyse'],
    ['Weak Point', 'Schwachpunkt'], ['Predict Attack', 'Angriff vorhersehen'], ['Analyse Armour', 'Rüstung analysieren'],
    ['Distract', 'Ablenken'], ['Hinder', 'Behindern'],
    ['The Half Action is spent. No effect.', 'Die Halbe Aktion ist verbraucht. Keine Wirkung.'],
    ['One Half Action (Attack and Concentration). One test; the GM names the difficulty. A success lets you choose one effect against', 'Eine Halbe Aktion (Angriff und Konzentration). Eine Probe; die SL nennt die Schwierigkeit. Bei Erfolg wählst du einen Effekt gegen'],
    ['One Half Action (Attack and Concentration). Your test is compared with the answer of', 'Eine Halbe Aktion (Angriff und Konzentration). Deine Probe wird mit der Antwort von'],
    ['(Core Rulebook p. 24). On a win you choose one effect; its level is your net degrees.', 'verglichen (Grundregelwerk S. 24). Bei einem Sieg wählst du einen Effekt; die Stufe sind deine Netto-Grade.'],
    ['Effect on success', 'Effekt bei Erfolg'], ['Effect on a win', 'Effekt bei Sieg'],
    ['Recipients (stored as these combatants; you are included)', 'Empfänger (werden als diese Kämpfer gespeichert; du bist dabei)'],
    ['Recipients:', 'Empfänger:'],
    ['<label>Skill</label>', '<label>Fertigkeit</label>'], ['Continue?', 'Fortfahren?'], ['Continue', 'Weiter'],
    ['Infused Knowledge +1 degree', 'Infused Knowledge +1 Grad'], ['Known by Infused Knowledge', 'durch Infused Knowledge bekannt'],
    ['Infused Knowledge: +1 rule degree.', 'Infused Knowledge: +1 Regelgrad.'],
    ['Unnatural characteristic', 'Unnatürliche Eigenschaft'], ['extra degree(s) on a success.', 'Zusatzgrad/-grade bei Erfolg.'],
    ['answered by', 'beantwortet durch'], ['answers with', 'antwortet mit'], ['; rolled ', '; gewürfelt '], [': success', ': Erfolg'], [': failure', ': Fehlschlag'], [', success.', ', Erfolg.'], [', failure.', ', Fehlschlag.'],
    ['rule degrees', 'Regelgrade'],
    ['Tactical action: request', 'Taktische Aktion: Anfrage'],
    [' uses ', ' nutzt '], [' against ', ' gegen '], ['Answered by:', 'Beantwortet durch:'], ['(or set by the GM)', '(oder von der SL festgelegt)'], ['GM decides', 'SL entscheidet'],
    ['<label>Difficulty</label>', '<label>Schwierigkeit</label>'], ["Modifier to the attacker's test", 'Modifikator auf die Probe des Angreifers'], ['Reason (shown to the player)', 'Begründung (wird dem Spieler gezeigt)'],
    ['Allow', 'Zulassen'], ['Adjust', 'Anpassen'], ['Refuse', 'Ablehnen'], ['no decision', 'keine Entscheidung'],
    ['Obvious weakness', 'Offensichtliche Schwäche'], ['Ordinary enemy', 'Gewöhnlicher Feind'], ['Complex', 'Komplex'], ['Rare', 'Selten'], ['Almost unknown', 'Fast unbekannt'],
    ['Comparison undecided', 'Vergleich unentschieden'],
    ['Both failed or everything is equal', 'Beide gescheitert oder alles gleich'], ['Core Rulebook p. 24: the GM decides.', 'Grundregelwerk S. 24: Die SL entscheidet.'],
    ['Draw (no effect)', 'Unentschieden (keine Wirkung)'], ['Repeat both (no second action)', 'Beide wiederholen (keine zweite Aktion)'],
    ['The GM orders a repeat of both tests; it costs no second action. Use the same action again from the sheet after the GM resolved it.', 'Die SL ordnet eine Wiederholung beider Proben an; sie kostet keine zweite Aktion. Nutze die Aktion danach noch einmal vom Bogen.'],
    ['Draw: no effect.', 'Unentschieden: keine Wirkung.'],
    ['wins the comparison. No effect.', 'gewinnt den Vergleich. Keine Wirkung.'],
    ['Won: net rule degrees', 'Gewonnen: Netto-Regelgrade'], ['(the winner\'s degrees minus those of a successful loser; at least 1)', '(Grade des Siegers minus die eines erfolgreichen Verlierers; mindestens 1)'], [' → level ', ' → Stufe '],
    ['already carries an effect. Nothing was applied.', 'trägt bereits einen Effekt. Nichts wurde angewendet.'],
    [' penetration', ' Durchschlag'],
    ['ends (the next turn of', 'endet (der nächste Zug von'], ['begins)', 'beginnt)'], ['a participant left the combat', 'ein Beteiligter hat den Kampf verlassen'], ['a removed combatant', 'ein entfernter Kämpfer'], ['its source', 'seiner Quelle'],
    // Binaric Screech and Haywire
    ['Minor Haywire (−10)', 'Leichtes Haywire (−10)'], ['Major Haywire (−20)', 'Starkes Haywire (−20)'], ['Dead Zone', 'Tote Zone'],
    ['Click the centre of the field on the map (Escape cancels).', 'Klicke auf der Karte den Mittelpunkt des Feldes an (Esc bricht ab).'],
    ['Binaric Screech is only available on your turn in a running combat.', 'Binaric Screech ist nur in deinem Zug in einem laufenden Kampf möglich.'],
    ['The character has no token on this scene.', 'Der Charakter hat keinen Token auf dieser Szene.'],
    ['is not metres: the GM places the field by hand.', 'ist nicht Meter: Die SL setzt das Feld von Hand.'],
    ['The point is', 'Der Punkt ist'], ['m away; the limit is', 'm entfernt; die Grenze ist'],
    ['You have no line of sight to that point.', 'Du hast keine Sichtlinie zu diesem Punkt.'],
    ['Half Action (Attack and Concentration). Tech-Use test at +10', 'Halbe Aktion (Angriff und Konzentration). Tech-Use-Probe mit +10'],
    ['away, radius', 'entfernt, Radius'], ['(Intelligence bonus). The cooldown of 1d5 rounds starts with this attempt, even if the test fails.', '(Intelligenzbonus). Die Abklingzeit von 1d5 Runden beginnt mit diesem Versuch, auch bei einem Fehlschlag.'],
    ['Tech-Use test at', 'Tech-Use-Probe auf'], ['prolonged: d5', 'verlängert: d5'], ['No effect.', 'Keine Wirkung.'], ['Field:', 'Feld:'],
    ['Cooldown:', 'Abklingzeit:'], ['Ready from round', 'Bereit ab Runde'], ['Ready', 'Bereit'],
    ['Within the field only the strongest level applies; levels never add. Technology-dependent tests suffer the malus, a Dead Zone shuts the technology down; creatures with organs of the machine take Fatigue (at most 1 per round).', 'Im Feld gilt nur die stärkste Stufe; Stufen addieren sich nie. Technikabhängige Proben erhalten den Malus, eine Tote Zone legt die Technik lahm; Wesen mit Maschinenorganen erleiden Erschöpfung (höchstens 1 pro Runde).'],
    ['Check affected', 'Betroffene prüfen'], ['Correct level', 'Stufe korrigieren'], ['End field', 'Feld beenden'], ['Set the current level of this field.', 'Setze die aktuelle Stufe dieses Feldes.'],
    ['field: it ends', 'Feld: es endet'], ['The field no longer exists.', 'Das Feld existiert nicht mehr.'],
    ['Touched by the field now', 'Vom Feld jetzt berührt'], ['nobody', 'niemand'], ['Technology classification of their items is yours to confirm.', 'Die Technikeinstufung ihrer Gegenstände bestätigst du.'],
    ['Haywire Dead Zone, 1 Fatigue (cybernetics, once per round).', 'Haywire Tote Zone, 1 Erschöpfung (Kybernetik, einmal pro Runde).'],
    ['Haywire Dead Zone: technology does not work here. The GM rules on the roll.', 'Haywire Tote Zone: Technik funktioniert hier nicht. Die SL entscheidet über den Wurf.'],
    ['is active here. Whether this technology is affected is for the GM to decide; nothing was applied.', 'ist hier aktiv. Ob diese Technik betroffen ist, entscheidet die SL; nichts wurde angewendet.'],
    ['on technology tests (one malus per roll).', 'auf Technikproben (ein Malus pro Wurf).'],
    // Haywire weapons
    ['The attack missed: no Haywire field is placed. If the weapon strays (a thrown grenade), the GM places the field by hand.', 'Der Angriff hat verfehlt: Es wird kein Haywire-Feld gesetzt. Streut die Waffe (geworfene Granate), setzt die SL das Feld von Hand.'],
    ['Haywire without a radius: the GM places the field by hand.', 'Haywire ohne Radius: Die SL setzt das Feld von Hand.'], ['No target point: the GM places the field by hand.', 'Kein Zielpunkt: Die SL setzt das Feld von Hand.'],
    ['Haywire field of', 'Haywire-Feld mit'], ['m. d10:', 'm Radius. d10:'],
    ['A second field in the same place does not add: only the strongest level counts. The field weakens one step each round (counted on the turn of the attacker).', 'Ein zweites Feld am selben Ort addiert sich nicht: Es zählt nur die stärkste Stufe. Das Feld wird jede Runde um eine Stufe schwächer (gezählt am Zug des Angreifers).'],
    ['Stuff of Nightmares: effects that do not destroy it directly are ignored (no Blood Loss, Stunning or Fatigue from this critical hit); the critical damage still counts. If the entry destroys it outright, the GM rules.', 'Stuff of Nightmares: Effekte, die es nicht unmittelbar vernichten, werden ignoriert (kein Blutverlust, keine Betäubung, keine Erschöpfung aus diesem kritischen Treffer); der kritische Schaden zählt weiter. Vernichtet der Eintrag es sofort, entscheidet die SL.'],
    ['Stuff of Nightmares does not protect against this attack (Force weapon, psychic power or holy attack).', 'Stuff of Nightmares schützt nicht gegen diesen Angriff (Kraftwaffe, psionische Kraft oder heiliger Angriff).'],
    // Unnatural
    ['Unnatural characteristic', 'Unnatürliche Eigenschaft'],
    ['degrees of success on a successful test.', 'Erfolgsgrade bei einer erfolgreichen Probe.'], ['degree of success on a successful test.', 'Erfolgsgrad bei einer erfolgreichen Probe.'],
    // Daemonic and Undying
    ['The target is Undying: immune to poisons and toxic effects. No test, no damage.', 'Das Ziel ist Undying: immun gegen Gifte und toxische Effekte. Keine Probe, kein Schaden.'],
    ['does not count against this attack.', 'zählt gegen diesen Angriff nicht.'], ['Toughness Bonus +', 'Widerstandsbonus +'],
    ['a Force weapon', 'eine Force-Waffe'], ['a psychic power', 'eine psionische Kraft'], ['a holy (Sanctified) attack', 'ein heiliger (Sanctified) Angriff'], ['an attacker with the Daemonic trait', 'ein Angreifer mit dem Merkmal Daemonic'],
    // Warp Lock
    ['Warp Lock: Focus Power and sustaining are blocked until the start of your next turn.', 'Warp Lock: Focus Power und Aufrechterhalten sind bis zum Beginn deines nächsten Zuges gesperrt.'],
    ['Warp Lock was already used in this game session. Only the GM starts a new session.', 'Warp Lock wurde in dieser Spielsitzung schon benutzt. Nur die SL beginnt eine neue Sitzung.'],
    ['Annul this Psychic Phenomenon (a Perils of the Warp result included)? It costs 1d5 Energy damage to the head that ignores armour and Toughness Bonus, and until the start of your next turn you can neither use Focus Power nor sustain other powers. Once per game session.', 'Dieses Psionische Phänomen annullieren (auch ein Perils-of-the-Warp-Ergebnis)? Das kostet 1W5 Energieschaden am Kopf, der Rüstung und Widerstandsbonus ignoriert; bis zum Beginn deines nächsten Zuges kannst du weder Focus Power einsetzen noch andere Kräfte aufrechterhalten. Einmal je Spielsitzung.'],
    ['holds the Warp shut: the Psychic Phenomenon is annulled.', 'hält das Warp verschlossen: Das Psionische Phänomen ist annulliert.'], ['Energy damage to the head (ignores armour and Toughness Bonus).', 'Energieschaden am Kopf (ignoriert Rüstung und Widerstandsbonus).'],
    ['Focus Power and sustaining are blocked until the start of your next turn.', 'Focus Power und Aufrechterhalten sind bis zum Beginn deines nächsten Zuges gesperrt.'],
    ['Outside a combat the lock cannot be tracked: do not use Focus Power or sustain powers until your next turn.', 'Außerhalb eines Kampfes kann die Sperre nicht verfolgt werden: Nutze bis zu deinem nächsten Zug weder Focus Power noch Aufrechterhalten.'],
    ['Running sustained powers (the GM checks them, nothing is resumed or ended automatically):', 'Laufende aufrechterhaltene Kräfte (die SL prüft sie, nichts wird automatisch fortgesetzt oder beendet):'],
    ['the Warp Lock ends. Focus Power and sustaining are possible again; check which powers are still running.', 'das Warp Lock endet. Focus Power und Aufrechterhalten sind wieder möglich; prüft, welche Kräfte noch laufen.'],
    // Frenzy
    ['Frenzy can only be prepared on your turn in a running combat.', 'Frenzy kann nur in deinem Zug in einem laufenden Kampf vorbereitet werden.'],
    ['prepares the frenzy (Full Action). It becomes active at the start of the next round.', 'bereitet die Raserei vor (Volle Aktion). Sie wird zu Beginn der nächsten Runde aktiv.'],
    ['is in a frenzy.', 'ist in Raserei.'], ['The frenzy of', 'Die Raserei von'], ['grows (round', 'wächst (Runde'],
    ['Frenzy rules: no fleeing, no psychic powers, Fear, Pinning and Stunning do not affect you, the effects of Fatigue are ignored.', 'Raserei-Regeln: keine Flucht, keine psionischen Kräfte; Furcht, Niederhalten und Betäubung wirken nicht, die Folgen von Erschöpfung werden ignoriert.'],
    ['Battle Rage: you may Parry.', 'Battle Rage: Du darfst parieren.'], ['You cannot Parry (no Battle Rage).', 'Du kannst nicht parieren (kein Battle Rage).'],
    ['Attack the nearest enemy in melee, but not in an obviously suicidal way. The GM decides about "obviously suicidal".', 'Greife den nächsten Feind im Nahkampf an, aber nicht offensichtlich selbstmörderisch. Was „offensichtlich selbstmörderisch“ ist, entscheidet die SL.'],
    ['End Frenzy (Willpower test)', 'Raserei beenden (Willenskraftprobe)'],
    ['The combat is over.', 'Der Kampf ist vorbei.'], ['can end the frenzy with a Willpower test; on a failure the frenzy goes on and seeks the next target (NPCs first).', 'kann die Raserei mit einer Willenskraftprobe beenden; bei Misserfolg geht sie weiter und sucht das nächste Ziel (zuerst NSCs).'],
    ['Willpower test', 'Willenskraftprobe'], ['failed. The frenzy goes on.', 'misslungen. Die Raserei geht weiter.'],
    ['passed. The frenzy ends. It cannot be used again for an hour of game time.', 'bestanden. Die Raserei endet. Sie kann eine Spielstunde lang nicht erneut genutzt werden.'],
    ['The frenzy is already being prepared.', 'Die Raserei wird bereits vorbereitet.'], ['The frenzy is already active.', 'Die Raserei ist bereits aktiv.'],
    // Takedown and Whirlwind
    ['Takedown: the hit causes no wounds if damage is left after armour and Toughness Bonus; the target tests Toughness instead (stunned and prone on a failure)', 'Takedown: Der Treffer verursacht keine Wunden, wenn nach Rüstung und Widerstandsbonus Schaden übrig bleibt; stattdessen würfelt das Ziel auf Toughness (bei Misserfolg betäubt und liegend)'],
    ['Damage was left after armour and Toughness Bonus', 'Nach Rüstung und Widerstandsbonus blieb Schaden übrig'], ['no wounds.', 'keine Wunden.'],
    ['Toughness test pending.', 'Toughness-Probe steht aus.'], ['Toughness test', 'Toughness-Probe'],
    ['passed, the target stays on its feet.', 'bestanden, das Ziel bleibt auf den Beinen.'], ['failed, the target is Stunned for one round and Prone.', 'misslungen, das Ziel ist eine Runde betäubt und liegt am Boden.'],
    ['is only available on your turn in a running combat.', 'ist nur in deinem Zug in einem laufenden Kampf möglich.'],
    ['target the bound enemies first', 'markiere zuerst die gebundenen Feinde als Ziel'],
    ['Choose the targets.', 'Wähle die Ziele.'], ['At most', 'Höchstens'], ['attacks (Weapon Skill Bonus), one per enemy.', 'Angriffe (Waffenfertigkeitsbonus), einer je Feind.'],
    ['choose between 1 and', 'wähle zwischen 1 und'], ['enemies.', 'Feinden.'],
    ['One Half Action, booked once. Make one Standard Attack with the same melee weapon against each of:', 'Eine Halbe Aktion, einmal gebucht. Führe je einen Standardangriff mit derselben Nahkampfwaffe gegen jeden dieser Feinde aus:'],
    ['The attacks are not charged again.', 'Die Angriffe werden nicht erneut berechnet.'], ['all attacks use the same melee weapon.', 'alle Angriffe nutzen dieselbe Nahkampfwaffe.'],
    // account
    [' is a Attack action, but this turn already contains one (', ' ist eine Angriffsaktion, aber dieser Zug enthält schon eine ('],
    [' is a Concentration action, but this turn already contains one (', ' ist eine Konzentrationsaktion, aber dieser Zug enthält schon eine ('],
    ['). Normally only one Attack action is allowed per turn.', '). Normalerweise ist nur eine Angriffsaktion pro Zug erlaubt.'],
    ['). Normally only one Concentration action is allowed per turn.', '). Normalerweise ist nur eine Konzentrationsaktion pro Zug erlaubt.'],
    ['GM exception', 'SL-Ausnahme'], ['<label>Reason <input', '<label>Grund <input'], ['Not enough actions', 'Nicht genug Aktionen'], ['Do it anyway?', 'Trotzdem ausführen?'],
    // training
    ['Untrained weapon:', 'Waffe ohne Ausbildung:'], ['not found. The rules give −20 once on the attack (not −40). Nothing was applied; the GM or you decide.', 'nicht gefunden. Die Regeln geben einmalig −20 auf den Angriff (nicht −40). Nichts wurde angewendet; die SL oder du entscheidest.'],
    ['Blind: a Ballistic Skill attack fails automatically.', 'Blind: Ein Angriff mit Ballistischer Fertigkeit misslingt automatisch.'], ['Blind: Weapon Skill −15 (Blind Fighting).', 'Blind: Kampfgeschick −15 (Blind Fighting).'], ['Blind: Weapon Skill −30.', 'Blind: Kampfgeschick −30.'],
    ['Blind Fighting: no sight penalty in melee.', 'Blind Fighting: Im Nahkampf kein Sichtabzug.'], ['Dark-sight: no penalty for dim light or darkness.', 'Dark-sight: Kein Abzug bei schwachem Licht oder Dunkelheit.'],
    ['Sturdy: +20 to the defence against Grapple, Knock Down and Takedown.', 'Sturdy: +20 auf die Abwehr gegen Ringen, Niederschlagen und Takedown.'],
    ['Killing Strike is active this round: the melee attack cannot be avoided (no further Fate Point)', 'Killing Strike ist in dieser Runde aktiv: Der Nahkampfangriff kann nicht vermieden werden (kein weiterer Schicksalspunkt)'],
];
const SORTED = PAIRS.slice().sort((a, b) => b[0].length - a[0].length);
const german = () => globalThis.game?.i18n?.lang === 'de';

/** Replaces the known English phrases by German ones (only with the German interface; otherwise the text is returned as it is) */
export function L(text) {
    if (typeof text !== 'string' || !german()) return text;
    let out = text;
    for (const [en, de] of SORTED) if (out.includes(en)) out = out.split(en).join(de);
    return out;
}
export { PAIRS };
export const notify = { warn: (t) => ui.notifications.warn(L(t)), info: (t) => ui.notifications.info(L(t)) };
export const chat = (data) => ChatMessage.create({ ...data, content: L(data.content) });
export const localisedDialog = (D) => {
    const fix = (c) => ({ ...c, window: c.window ? { ...c.window, title: L(c.window.title) } : c.window, content: L(c.content), ok: c.ok ? { ...c.ok, label: L(c.ok.label) } : c.ok, buttons: c.buttons?.map((b) => ({ ...b, label: L(b.label) })) });
    return { prompt: (c) => D.prompt(fix(c)), confirm: (c) => D.confirm(fix(c)), wait: (c) => D.wait(fix(c)) };
};
