// The stories level 5 tells: six episodes of six pieces, one piece to a kite. Each piece
// is short enough for the smallest kite, so an episode is the same at every size.
//   asks    three questions. `on` lists the pieces the answer is in; `a` never needs
//           more than the first four. The first answer is the right one.
//   log     the operator's line for the log book: what happened, in one line
// House rules for a story: no names, nothing about breathing or the controls (hold, press,
// rest, let go), nobody hurt or in distress, no moral.

export const SERIALS = [{
  id: 'ferry',
  title: 'the late ferry',
  episodes: [
    {
      title: 'the piano',
      pieces: [
        'Late ferry here. There was a piano waiting on the dock tonight.',
        'No owner, no van. Just a label on the lid: keep until called for.',
        'Four of us rolled it aboard, between a milk truck and a small red car.',
        'Halfway across, the milk driver lifted the lid and played one slow waltz.',
        'People got down from their cars to listen. Somebody danced in their work boots.',
        'Nobody came for it on the far side. So it is staying with us tonight.',
      ],
      asks: {
        a: { on: [4], ask: 'who played the piano?', answers: ['the driver of the milk truck', 'the owner of the red car', 'the captain of the ferry'] },
        b: { on: [2], ask: 'what did the label on the piano say?', answers: ['to keep it until called for', 'to take it to the far side', 'to leave the lid locked shut'] },
        c: { on: [6], ask: 'what happened on the far side?', answers: ['nobody came for the piano', 'a van came for the piano', 'the piano was left there'] },
      },
      log: 'a piano came aboard with no owner. the milk driver played it a waltz.',
    },
    {
      title: 'the pencil',
      pieces: [
        'Late ferry here. The piano is still with us, tied beside the stairs.',
        'One key in the middle made no sound. People learned to play around it.',
        'Tonight a woman in a yellow raincoat knelt and took off the front.',
        'She tunes pianos for the schools. She found a pencil under the key.',
        'It had gold letters down the side: the Harbour Hall, dancing on Fridays.',
        'None of the crew has heard of it. I have the pencil in my pocket.',
      ],
      asks: {
        a: { on: [4], ask: 'why did one key make no sound?', answers: ['a pencil was lying under it', 'a coin was stuck beside it', 'a string had come off behind it'] },
        b: { on: [5], ask: 'what was written on the pencil?', answers: ['the name of a dance hall', 'the name of a piano shop', 'the name of an old ferry'] },
        c: { on: [3, 4], ask: 'who opened up the piano?', answers: ['a woman who tunes for schools', 'a man who mends old clocks', 'a girl who was learning to play'] },
      },
      log: 'a pencil was under the silent key. it says: the harbour hall, dancing on fridays.',
    },
    {
      title: 'the hall',
      pieces: [
        'Late ferry here. I took the pencil ashore on my day off.',
        'The Harbour Hall sells bicycles now. The stage is full of wheels.',
        'The owner laughed when he saw the pencil. He has a whole box of them.',
        'There was a band, he said, and the postwoman played piano in it.',
        'She came straight from her round, still in uniform, and played until ten.',
        'She still lives above the landing. He thinks she takes our ferry on Fridays.',
      ],
      asks: {
        a: { on: [2], ask: 'what is the harbour hall now?', answers: ['a shop that sells bicycles', 'a cafe beside the landing', 'a school that teaches dance'] },
        b: { on: [4, 5], ask: 'who played piano in the band?', answers: ['the postwoman, after her round', 'the baker, after closing time', 'the teacher, after her classes'] },
        c: { on: [6], ask: 'when might she be on the ferry?', answers: ['on a friday crossing', 'on a sunday crossing', 'on a monday crossing'] },
      },
      log: 'the hall is a bicycle shop now. the postwoman used to play piano in its band.',
    },
    {
      title: 'one hand',
      pieces: [
        'Late ferry here. It is Friday, and she was first up the ramp.',
        'She looked at the piano for a good while. Then she asked who had tuned it.',
        'I gave her the pencil. She put it behind her ear and sat down.',
        'She played with her left hand only. It was low and steady, like walking.',
        'I asked about the other hand. That part was never mine, she said.',
        'It was a waltz for two players. The other one drove the milk truck.',
      ],
      asks: {
        a: { on: [4], ask: 'how did she play the piano?', answers: ['with only her left hand', 'with only her right hand', 'with both hands together'] },
        b: { on: [3], ask: 'what did she do with the pencil?', answers: ['she put it behind her ear', 'she put it back in the piano', 'she gave it back to the crew'] },
        c: { on: [6], ask: 'who used to play the other part?', answers: ['someone who drove the milk truck', 'someone who sold the bicycles', 'someone who worked on the ferry'] },
      },
      log: 'the postwoman played one hand of a waltz. the other part belonged to a milk driver.',
    },
    {
      title: 'the other half',
      pieces: [
        'Late ferry here. The milk truck was last aboard, as it always is.',
        'I asked the driver where he had learned his waltz. From my uncle, he said.',
        'His uncle drove that truck for years, and played in a band on Fridays.',
        'He only ever taught me the top half. I thought that was all of it.',
        'The postwoman was upstairs with her tea. I went and knocked on the glass.',
        'She came down with the cup still in her hand, and made room on the bench.',
      ],
      asks: {
        a: { on: [2, 3], ask: 'who taught the driver his waltz?', answers: ['his uncle, who drove the truck', 'his mother, who sang in the band', 'his teacher, who tuned the piano'] },
        b: { on: [4], ask: 'how much of the waltz did he know?', answers: ['only the top half of it', 'only the last few bars of it', 'every note from start to end'] },
        c: { on: [6], ask: 'what did the postwoman do?', answers: ['she made room on the bench', 'she went on drinking her tea', 'she asked him to play it alone'] },
      },
      log: 'the driver knew the top half and thought it was all of it. she made room on the bench.',
    },
    {
      title: 'the label',
      pieces: [
        'Late ferry here. They played the waltz together, all the way across.',
        'When we docked, not one car started its engine until the last note.',
        'The bicycle man was there, on foot. He had put the piano on our dock.',
        'His shop had no more room, he said, and he knew who rode on Fridays.',
        'We offered to bring it to her house. She said it was fine where it was.',
        'So I turned the label over and wrote a new one. It says, please play.',
      ],
      asks: {
        a: { on: [3], ask: 'who had put the piano on the dock?', answers: ['the man from the bicycle shop', 'the driver of the milk truck', 'the woman who tunes pianos'] },
        b: { on: [5], ask: 'where will the piano be kept?', answers: ['on the ferry, where it was', 'at her house, by the landing', 'in the hall, on the stage'] },
        c: { on: [6], ask: 'what does the new label say?', answers: ['please play', 'please wait', 'keep it dry'] },
      },
      log: 'both halves, all the way across. the piano stays aboard, and the label says: please play.',
    },
  ],
}]
