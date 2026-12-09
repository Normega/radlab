// About 30 common words per length, lengths 3-12. Every word must be exactly the
// length of the list it sits in, because words are dealt by length as the score
// rises; a misfiled 5-letter word once appeared as "puusr" under a 6-letter label
// (anagrams.test.mjs checks this). Words are spelled the same in Canadian and
// American English, apart from theater/theatre, which share their letters.
// Anagram partners that are both in a list are accepted for each other.
export const anagramPool = {
  3: [
    'cat','act','dog','god','run','urn','sun','map','amp','jar','cup','net','ten','fog','box',
    'ant','tan','bat','tab','cow','egg','fan','gem','hat','ink','jug','key','leg','mud','nap',
    'pan','oak','rag','sap','tax','vat',
  ],
  4: [
    'calm','clam','lamp','palm','frog','drum','pink','vest','curl','wolf','knot','blot','bolt',
    'bark','cave','damp','earn','near','fact','glow','herb','itch','jury','kite','loft','moan',
    'nail','opal','quiz','rang','sail','tame','mate','team',
  ],
  5: [
    'brand','flute','plumb','crank','shout','dwarf','blaze','crisp','quota','swamp','angel',
    'blunt','clove','drain','feast','grasp','hinge','ivory','joust','knack','lemon','moist',
    'noble','orbit','perch','quest','rivet','scout','thorn','visor',
  ],
  6: [
    'battle','candle','dagger','enzyme','filter','goblin','hamlet','ignite','jigsaw','kettle',
    'garden','muffin','napkin','oyster','pencil','quartz','radish','saddle','tunnel','marble',
    'vanish','walrus','pirate','yellow','zipper','anchor','basket','castle','donkey','famine',
  ],
  7: [
    'balance','cabinet','decorum','eclipse','fantasy','garland','harvest','impress','journey',
    'kitchen','lantern','measure','nervous','obscure','pattern','qualify','rainbow','service',
    'theater','uniform','variant','warrior','yardage','zealous','absolve','blister','captain',
    'diamond','emerald','furnish',
  ],
  8: [
    'absolute','barnacle','calendar','darkness','estimate','floating','grateful','handsome',
    'illusion','journals','keynotes','blizzard','magnetic','nocturne','obstacle','pleasant',
    'radiance','scaffold','terminal','umbrella','valuable','wandered','yearning','mountain',
    'backbone','captains','dolphins','emotions','freshest','guidance',
  ],
  9: [
    'abandoned','breathing','carefully','daydreams','elaborate','flowering','chocolate',
    'happiness','important','justified','knowledge','butterfly','magnitude','northward',
    'overnight','paperback','qualified','reasoning','scattered','passenger','uncertain',
    'telescope','wristband','adventure','blueprint','celebrate','determine','encourage',
    'fireplace','strangers',
  ],
  10: [
    'accomplish','birthplace','challenged','democratic','estimation','basketball','government',
    'heightened','illuminate','journalism','skateboard','laboratory','magistrate','nomination',
    'optimistic','parliament','questioned','relaxation','simplicity','triumphant','understood',
    'vegetation','wilderness','youngsters','absolutely','background','capability','dedication',
    'everything','friendship',
  ],
  11: [
    'anniversary','butterflies','calculation','complicated','development','educational',
    'fingerprint','grasshopper','highlighted','imagination','competition','limitations',
    'measurement','negotiating','observation','temperature','questioning','responsible',
    'grandmother','electricity','unnecessary','vaccination','watermelons','fundamental',
    'information','mathematics','experiments','environment','personality','fascinating',
  ],
  12: [
    'accomplished','breakthrough','considerable','demonstrated','evolutionary','championship',
    'governmental','headquarters','thunderstorm','disappointed','entertaining','strawberries',
    'cheerfulness','construction','conversation','independence','presentation','relationship',
    'satisfaction','intelligence','experimental','appreciation','astronomical','broadcasting',
    'consequences','contribution','occasionally','compensation','confidential','refrigerator',
  ],
};

// Other real words made from exactly the same letters as a list word. They are
// accepted as answers but never dealt, so a participant who sees the letters of
// "lemon" and types "melon" is right. Includes the Canadian spelling theatre.
export const alsoAccepted = [
  'vets','flow','fowl','chit','meat','south','angle','glean','nadir','dinar','feats','fates',
  'neigh','melon','omits','north','kin','gel','spa','asp','lain','ails','scrip','tablet',
  'ragged','trifle','lifter','danger','ranged','gander','storey','ramble','ambler','archon',
  'cleats','thicken','theatre','bristle','keystone','conservation',
];
