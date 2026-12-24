// The 36 scenes the voice tells, each in three tones that differ only in the words in
// braces: {pleasant|neutral|unpleasant}. The scene, and so the answer to its question,
// is the same in all three. From docs/markdowns/breath_training_passages.md, section 5.
//   long    as recorded for the listening page; full-size kites
//   short   the same scene in one breath of medium or small size
//   answers the first is the right one; they are shuffled when asked

export const FRAMES = [
  {
    id: 'T1', scene: 'letter',
    long: 'A letter from the city came this morning, and I opened it at the table. My application had been {approved|received|refused}, and I read it twice, {smiling|slowly|frowning}.',
    short: 'I opened a letter at the table. They had {approved|received|refused} my application.',
    ask: 'where did the speaker open the letter?', answers: ['at the table', 'on the bus', 'at the library'],
  },
  {
    id: 'T2', scene: 'bread',
    long: 'I took the bread out of the oven after forty minutes. The crust was {golden and crisp|brown and firm|burnt and dry}, and I {proudly|carefully|angrily} set it on the rack.',
    short: 'After forty minutes in the oven, the bread came out {golden and crisp|brown and firm|burnt and dry}.',
    ask: 'how long was the bread in the oven?', answers: ['forty minutes', 'twenty minutes', 'sixty minutes'],
  },
  {
    id: 'T3', scene: 'dog',
    long: 'On Sunday my neighbour’s dog ran across the park toward me and {jumped up happily|sat down nearby|growled and snapped}. His owner {laughed|turned|shouted} and called him back.',
    short: 'On Sunday a dog ran across the park to me and {jumped up happily|sat down nearby|growled and snapped}.',
    ask: 'what day was it?', answers: ['sunday', 'saturday', 'friday'],
  },
  {
    id: 'T4', scene: 'marks',
    long: 'Our history marks went up on the board after lunch. My name was near the {top|middle|bottom} of the list, and I went back to my seat {pleased|again|upset}.',
    short: 'Our history marks went up after lunch. Mine was near the {top|middle|bottom} of the list.',
    ask: 'which subject were the marks for?', answers: ['history', 'math', 'french'],
  },
  {
    id: 'T5', scene: 'sky',
    long: 'When I stepped outside, the sky over the river was {clear|cloudy|gloomy}, and the wind felt {warm|mild|bitter} on my face. I walked home along the water.',
    short: 'I walked home along the water. The sky was {clear|cloudy|gloomy}, and the day felt {warm|mild|bitter}.',
    ask: 'what was the speaker walking beside?', answers: ['the water', 'a highway', 'a fence'],
  },
  {
    id: 'T6', scene: 'sister',
    long: 'My sister phoned while I was cooking dinner. The bakery on our street had {accepted|contacted|rejected} her after the interview, and she sounded {thrilled|busy|crushed}.',
    short: 'My sister phoned while I cooked dinner. The bakery had {accepted|contacted|rejected} her.',
    ask: 'what was the speaker doing when the call came?', answers: ['cooking dinner', 'driving home', 'reading a book'],
  },
  {
    id: 'T7', scene: 'tomatoes',
    long: 'This morning I checked the tomato plants I had watered all summer. The fruit was {ripe and red|green and small|split and rotten}, and I {picked|counted|tossed} a dozen.',
    short: 'I checked the tomatoes this morning. All down the row they were {ripe and red|green and small|split and rotten}.',
    ask: 'what plants did the speaker check?', answers: ['tomatoes', 'peppers', 'beans'],
  },
  {
    id: 'T8', scene: 'parcel',
    long: 'A parcel was waiting on the doorstep when I got home. The jacket inside was {perfect|folded|ripped}, and I {tried it on|put it away|sent it back} that evening.',
    short: 'A parcel was at my door when I got home. The jacket inside was {perfect|folded|ripped}.',
    ask: 'what was in the parcel?', answers: ['a jacket', 'some books', 'a lamp'],
  },
  {
    id: 'T9', scene: 'bus',
    long: 'The bus came as I reached the stop, and the driver gave me a {friendly wave|quick nod|cold glare}. I sat by the window and {smiled|read|sulked} the whole way.',
    short: 'The bus driver gave me a {friendly wave|quick nod|cold glare}. I sat down by the window.',
    ask: 'where did the speaker sit?', answers: ['by the window', 'at the back', 'beside the driver'],
  },
  {
    id: 'T10', scene: 'cafe',
    long: 'At the cafe near my office, I ordered the usual and sat by the door. The coffee tasted {rich|plain|sour}, and the barista was {cheerful|new|rude} today.',
    short: 'I had the usual at the cafe near my office. The coffee tasted {rich|plain|sour}.',
    ask: 'where was the cafe?', answers: ['near the office', 'near the station', 'near the airport'],
  },
  {
    id: 'T11', scene: 'library',
    long: 'The book I had reserved was waiting at the library desk. Its cover was {spotless|blue|stained}, and the librarian {chuckled|paused|grumbled} as she handed it over.',
    short: 'My book was waiting at the library desk. Its cover was {spotless|blue|stained}.',
    ask: 'where was the book waiting?', answers: ['at the library desk', 'in the campus mailbox', 'at the bookstore till'],
  },
  {
    id: 'T12', scene: 'haircut',
    long: 'I got my hair cut on Thursday at the place around the corner. It came out {great|shorter|uneven}, and I {grinned|glanced|scowled} at the mirror on the way out.',
    short: 'I got my hair cut on Thursday, around the corner. It came out {great|shorter|uneven}.',
    ask: 'on which day was the haircut?', answers: ['thursday', 'monday', 'saturday'],
  },
  {
    id: 'T13', scene: 'train',
    long: 'My train home was due at six, so I got to the platform early. It left {right on time|at six fifteen|an hour late}, and I {relaxed|waited|fumed} in my seat.',
    short: 'I waited on the platform for the six o’clock train. It left {right on time|at six fifteen|an hour late}.',
    ask: 'where did the speaker wait for the train?', answers: ['on the platform', 'in the station cafe', 'in the ticket hall'],
  },
  {
    id: 'T14', scene: 'cat',
    long: 'When I came in from work, my cat was sitting on the kitchen counter. She {purred|blinked|hissed} at me and {rolled over|walked away|swatted me} on the counter.',
    short: 'My cat was on the kitchen counter when I came in. She {purred|blinked|hissed} at me.',
    ask: 'where was the cat sitting?', answers: ['on the kitchen counter', 'on the bedroom windowsill', 'on the living room chair'],
  },
  {
    id: 'T15', scene: 'apartment',
    long: 'On Saturday I went to see an apartment two blocks from campus. The rooms were {bright and spacious|square and white|dark and cramped}, and the landlord was {kind|brief|harsh}.',
    short: 'I saw an apartment two blocks from campus. The rooms were {bright and spacious|square and white|dark and cramped}.',
    ask: 'how far was the apartment from campus?', answers: ['two blocks', 'four blocks', 'six blocks'],
  },
  {
    id: 'T16', scene: 'concert',
    long: 'My friend texted at noon about the concert at the old theatre. She had {upgraded|printed|cancelled} our tickets for the balcony, and I {cheered|answered|groaned} right away.',
    short: 'The concert was at the old theatre. My friend had {upgraded|printed|cancelled} our tickets.',
    ask: 'where was the concert?', answers: ['at the old theatre', 'at the new arena', 'in the city park'],
  },
  {
    id: 'T17', scene: 'bike',
    long: 'I left my bike outside the post office for twenty minutes. When I came back, a stranger had {fixed the chain|moved it aside|kicked it over}. I rode home.',
    short: 'I left my bike outside the post office. A stranger had {fixed the chain|moved it aside|kicked it over}.',
    ask: 'where did the speaker leave the bike?', answers: ['outside the post office', 'outside the town library', 'outside the corner bank'],
  },
  {
    id: 'T18', scene: 'photo',
    long: 'My aunt mailed me a photo from our summer at the lake. In it I looked {happy and carefree|young and serious|tired and sad}, and I {framed it|filed it|hid it} that night.',
    short: 'My aunt mailed me a photo from the lake. In it I looked {happy and carefree|young and serious|tired and sad}.',
    ask: 'who sent the photo?', answers: ['my aunt', 'my cousin', 'my uncle'],
  },
  {
    id: 'T19', scene: 'roommate',
    long: 'When I got up on Monday, my roommate was already in the kitchen. She had {cooked us pancakes|made some toast|broken my bowl}, and the sink was {gleaming|empty|filthy}.',
    short: 'My roommate was up early, in the kitchen. She had {cooked us pancakes|made some toast|broken my bowl}.',
    ask: 'where was the roommate?', answers: ['in the kitchen', 'in the hallway', 'on the balcony'],
  },
  {
    id: 'T20', scene: 'gift',
    long: 'I spent the weekend painting a small picture for my friend’s birthday. When she opened it, she {lit up|looked closely|went quiet} and {hung it|set it|left it} by the door.',
    short: 'I painted my friend a small picture. When she opened it, she {lit up|looked closely|went quiet}.',
    ask: 'what was the gift?', answers: ['a painting', 'a scarf', 'a book'],
  },
  {
    id: 'T21', scene: 'peaches',
    long: 'At the market I bought a basket of peaches from the last stall. They were {sweet and juicy|large and round|soft and bruised}, and I {ate three|ate one|threw two} on the way home.',
    short: 'I bought a basket of peaches at the market. They were {sweet and juicy|large and round|soft and bruised}.',
    ask: 'what fruit did the speaker buy?', answers: ['peaches', 'plums', 'apples'],
  },
  {
    id: 'T22', scene: 'recital',
    long: 'At my cousin’s recital, she played the piece she had practised for months. Her playing was {flawless|careful|shaky}, and the audience {stood up|sat still|walked out}.',
    short: 'My cousin played at her recital. Her playing was {flawless|careful|shaky}.',
    ask: 'who played at the recital?', answers: ['my cousin', 'my sister', 'my friend'],
  },
  {
    id: 'T23', scene: 'gloves',
    long: 'I left my gloves on the bus last night. This morning the clerk at the lost and found {handed them back|checked a list|shrugged at me}, and I {felt so grateful|signed a form|left with nothing}.',
    short: 'I left my gloves on the bus last night. This morning the clerk {handed them back|checked a list|shrugged at me}.',
    ask: 'where were the gloves left?', answers: ['on the bus', 'at the gym', 'in a cafe'],
  },
  {
    id: 'T24', scene: 'driving',
    long: 'My first driving lesson was on a quiet road behind the mall. The instructor said I was {a natural|doing okay|a danger}, and I {beamed|nodded|flushed} as I parked.',
    short: 'I had my first driving lesson behind the mall. She said I was {a natural|doing okay|a danger}.',
    ask: 'where was the driving lesson?', answers: ['behind the mall', 'near the school', 'on the highway'],
  },
  {
    id: 'T25', scene: 'phone',
    long: 'I dropped my phone on the sidewalk outside the bank. When I picked it up, the screen was {perfectly fine|facing down|badly cracked}, and I {was so relieved|put it away|felt like crying}.',
    short: 'I dropped my phone outside the bank. The screen was {perfectly fine|facing down|badly cracked}.',
    ask: 'where did the speaker drop the phone?', answers: ['outside the bank', 'outside the station', 'inside the pharmacy'],
  },
  {
    id: 'T26', scene: 'presentation',
    long: 'Our team gave its presentation to the manager on Wednesday afternoon. She called our work {excellent|complete|careless}, and the meeting ended {with applause|at four|in silence}.',
    short: 'Our team presented on Wednesday afternoon. They called the work {excellent|complete|careless}.',
    ask: 'when was the presentation?', answers: ['wednesday afternoon', 'tuesday morning', 'friday evening'],
  },
  {
    id: 'T27', scene: 'film',
    long: 'Last night a few friends came over to watch a film in my living room. The film was {hilarious|subtitled|terrible}, and everyone {asked for another|went home after|left halfway through}.',
    short: 'We watched a film in my living room last night. It was {hilarious|subtitled|terrible}.',
    ask: 'where did they watch the film?', answers: ['in the living room', 'in the back garden', 'at a small cinema'],
  },
  {
    id: 'T28', scene: 'plant',
    long: 'I bought a small plant for my desk at work about a month ago. This week it {started to bloom|stayed the same|wilted and drooped}, and my coworker {praised it|watered it|mocked it}.',
    short: 'I keep a plant on my desk at work. This week it {started to bloom|stayed the same|wilted and drooped}.',
    ask: 'where was the plant?', answers: ['on a desk at work', 'on a kitchen table', 'by the front door'],
  },
  {
    id: 'T29', scene: 'museum',
    long: 'On a rainy afternoon I visited the small museum near the station. The new exhibit was {stunning|modern|shabby}, and the guard {greeted me warmly|scanned my ticket|told me off}.',
    short: 'I went to the museum near the station. The new exhibit was {stunning|modern|shabby}.',
    ask: 'where was the museum?', answers: ['near the station', 'beside the park', 'across from the mall'],
  },
  {
    id: 'T30', scene: 'checkout',
    long: 'At the grocery store the line was long, so I waited with my basket. A stranger {waved me ahead|was behind me|cut in front}, and I {thanked her kindly|paid by card|muttered at her}.',
    short: 'I stood in the grocery line with my basket. A stranger {waved me ahead|was behind me|cut in front}.',
    ask: 'what was the speaker carrying?', answers: ['a basket', 'a backpack', 'a box'],
  },
  {
    id: 'T31', scene: 'note',
    long: 'This afternoon I found a note from my neighbour taped to my door. It said {she loved the flowers|she had a parcel|I was too loud}, and I {kept it close|put it down|tore it up}.',
    short: 'I found my neighbour’s note taped to my door. It said {she loved the flowers|she had a parcel|I was too loud}.',
    ask: 'where was the note?', answers: ['taped to the door', 'under the doormat', 'inside the mailbox'],
  },
  {
    id: 'T32', scene: 'highway',
    long: 'We drove north for the long weekend, and I drove first. The highway was {open and scenic|flat and straight|jammed for hours}, and my brother {sang along|played music|kept complaining}.',
    short: 'My brother and I drove north. The highway was {open and scenic|flat and straight|jammed for hours}.',
    ask: 'who else was in the car?', answers: ['my brother', 'my sister', 'my friend'],
  },
  {
    id: 'T33', scene: 'cake',
    long: 'I picked up the cake I had ordered for my dad’s birthday. The icing was {beautiful|yellow|smeared}, and the baker had {put on sprinkles|written his name|misspelled his name}.',
    short: 'I picked up the cake for my dad’s birthday. The icing was {beautiful|yellow|smeared}.',
    ask: 'whose birthday was the cake for?', answers: ['my dad’s', 'my mom’s', 'my friend’s'],
  },
  {
    id: 'T34', scene: 'scarf',
    long: 'I finished knitting my scarf and wore it to class on Tuesday. My friends said it looked {amazing|handmade|ugly}, and one of them {wanted one too|touched the wool|made a face}.',
    short: 'I wore the scarf I had knitted. My friends said it looked {amazing|handmade|ugly}.',
    ask: 'what did the speaker knit?', answers: ['a scarf', 'a hat', 'a sweater'],
  },
  {
    id: 'T35', scene: 'hotel',
    long: 'After the flight we checked into a small hotel near the harbour. Our room had {a lovely view|two single beds|a dripping tap}, and we went out for dinner.',
    short: 'We stayed at a small hotel near the harbour. Our room had {a lovely view|two single beds|a dripping tap}.',
    ask: 'where was the hotel?', answers: ['near the harbour', 'near the airport', 'near the station'],
  },
  {
    id: 'T36', scene: 'paint',
    long: 'This weekend I painted my bedroom a pale shade of green. The walls looked {fresh and calm|about the same|patchy and streaked}, and I was {delighted|done|annoyed}.',
    short: 'I painted my bedroom a pale green. The walls looked {fresh and calm|about the same|patchy and streaked}.',
    ask: 'what colour was the paint?', answers: ['green', 'blue', 'yellow'],
  },
]

// T19's neutral recording says the roommate is in the kitchen and has left for work.
// The game uses its own recording of the mended line.
export const REMADE = ['T19.n.long']

const TONE = { p: 0, n: 1, u: 2 }
export const TONES = Object.keys(TONE)
export const say = (template, tone) => template.replace(/\{([^}]*)\}/g, (_, words) => words.split('|')[TONE[tone]])
