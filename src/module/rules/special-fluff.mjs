/**
 * A one-line flavour text for every weapon quality (attack special). Shown as the tooltip of the quality chips in the gear list.
 * Pure flavour, no rules: the rules text is the description of the quality item.
 */
export const SPECIAL_FLUFF = {
    Accurate: 'Machine-spirit and sights agree on the target before the finger tightens.',
    Balanced: 'It moves like a part of the arm, and answers a parry before the mind has asked.',
    Blast: 'Where it lands, the ground opens and the ones standing near pay for it.',
    Concussive: 'The blow rings in the skull long after the body has stopped moving.',
    Corrosive: 'A hiss, a sweet stink of burning plasteel, and then a hole where armour was.',
    Crippling: 'The wound does not close, and the limb remembers it every step.',
    Defensive: 'Built as much to turn a blade aside as to give one.',
    Felling: 'A hardy frame is only a bigger target for the right weapon.',
    Flame: 'Promethium blessed by the Emperor, and the heretic burns with it.',
    Flexible: 'Chain, whip or cable: it goes around what a sword cannot reach.',
    Force: 'The weapon is only a focus; the will behind it does the cutting.',
    Graviton: 'Armour is just more weight when the gravity around it turns on you.',
    Hallucinogenic: 'The enemy sees the Warp in his own mind before he falls.',
    Haywire: 'Servos stutter, lumens die and the machine-spirits beg for mercy.',
    Inaccurate: 'Prayers help; aiming does not.',
    Indirect: 'Fired blind over the wall, trusting the voice of the spotter.',
    Lance: 'The beam goes through plate as if it were parchment.',
    Maximal: 'The Tech-Priest warns against it; the Acolyte pulls the lever anyway.',
    Melta: 'Close enough to feel the heat of a small sun.',
    Overheats: 'The barrel glows, the grip burns, and the machine-spirit complains.',
    'Power Field': 'A sheath of crackling energy that turns steel to splinters.',
    Primitive: 'Made by hands, not by an Adeptus. It still kills, but not through everything.',
    Proven: 'Tested on a hundred battlefields; it does not fail its master at the worst hour.',
    'Razor Sharp': 'An edge so fine the victim notices it only when he looks down.',
    Recharge: 'A moment of silence while the weapon gathers itself for the next shot.',
    Reliable: 'Hand it to a scribe and it still works.',
    Sanctified: 'Blessed by a priest of the Ecclesiarchy: the Warp flinches from it.',
    Scatter: 'Close range turns a handful of pellets into a wall of metal.',
    Shocking: 'Crackling charge, and the target remembers how to be afraid.',
    Smoke: 'A grey curtain for those who want to leave or approach unseen.',
    Snare: 'Wire, net and tangle; the quarry fights itself.',
    Spray: 'Not aimed at one man, but at all that stand in front of you.',
    Storm: 'The air itself is torn by the rate of fire.',
    Tearing: 'The teeth do not cut; they tear, and the wound shows it.',
    Toxic: 'It is not the wound that kills, but what was in it.',
    'Twin-Linked': 'Two barrels, one purpose, double the chance to hit.',
    Unbalanced: 'Heavy and eager, it leaves little time to fend off a blow.',
    Unreliable: 'It will fail you at the worst moment; the old Tech-Priests never made it better.',
    Unwieldy: 'More of a burden than a weapon in the hands of the careless.',
    Vengeful: 'The faith of the wielder demands the heretic bleeds more.',
};

/** The flavour line of a quality, or '' */
export const specialFluff = (name) => SPECIAL_FLUFF[String(name ?? '').trim()] ?? '';
