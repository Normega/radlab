// Passages for the reading arm of PracticeTaskStep (Sandy Study 4, step 6).
//
// `mail_sorting_centre` is Sandy's STAND-IN, copied word for word from section
// 2c of I:\Shared drives\Sandy\Study4\Design\Study_Flow_for_Norm.md and
// relaxation_step_prototype.html. Her notes on it: it may be replaced; its facts
// have not been checked against a source; at about 500 words (2 to 2.5 minutes
// plus a minute of questions) it is shorter than the 4-minute breathing practice.
//
// `how_mail_is_sorted` replaces it (Norm, 2026-12-17): written to take 4 minutes
// at the average silent reading speed for non-fiction, 238 words a minute
// (Brysbaert, 2019). Every fact has a source, listed with the passage below.
//
// The passage key is saved with every response, so a replacement passage gets a
// new key rather than new text under the old one.
//
// `correct` is the index of the right option. Participants are never shown it.

// Sources for `how_mail_is_sorted`, by paragraph:
//   1 collected in the afternoon, sorted overnight, sent on early in the morning:
//       en.wikipedia.org/wiki/ZIP_Code (sectional centers)
//   2 culling: news.usps.com/2015/01/13/whats-an-afcs
//   3 facing, the stamp's glow, cancelling: about.usps.com/strategic-planning/cs02/2e3.htm
//       and cs05/chp2-009.html; 30,000 an hour: en.wikipedia.org/wiki/Advanced_Facer-Canceler_System
//   4 camera, address reading, barcode: cs05/chp2-009.html; the AFCS page above
//   5 mark on the back, picture sent to a person, short code:
//       en.wikipedia.org/wiki/Multiline_optical_character_reader; cs02/2e2.htm
//   6 99%, 19 billion and 1.2 billion pictures, one centre, round the clock:
//       news.usps.com/2022/09/14/handwriting-hackers; 55 centres: ksl.com/article/46261254
//   7 302 pockets, 36,000 an hour: en.wikipedia.org/wiki/Delivery_Bar_Code_Sorter
//   8 en.wikipedia.org/wiki/ZIP_Code; en.wikipedia.org/wiki/Postal_codes_in_Canada
//   9 repeated passes down to walk order: the Multiline page above
//  10 parcels: about.usps.com/strategic-planning/cs02/2e3.htm
//  11 pigeonholes: en.wikipedia.org/wiki/Mail_sorting; railway cars, 1860s to 1977:
//       en.wikipedia.org/wiki/Railway_post_office
//  12 Rotterdam 1930, United States 1957: en.wikipedia.org/wiki/Mail_sorting

export const PASSAGES = {
  how_mail_is_sorted: {
    title: 'How Mail Is Sorted',
    minutes: 5,   // 4 to read, 1 for the questions
    paragraphs: [
      'A letter that is dropped into a mailbox in the afternoon is one of many thousands collected that day. Most of them are taken to a large sorting centre, sorted overnight, and sent on to local post offices early the next morning. Each step in the process has the same aim, which is to move every item a little closer to its address. This passage describes how the work is done today, and how it was done in the past. Most of the details come from the United States.',
      'The first step is called culling. A machine separates the letters from pieces that are too thick for the rest of the equipment. Those pieces are set aside and processed in another way. The letters that remain are thin enough to pass through the next machines, so they can be handled at speed.',
      'The letters are then faced, which means that they are turned so that they all point the same way. To do this, the machine looks for the stamp. Stamps contain a material that glows faintly under a special light, and the machine finds the corner of the envelope where that glow appears. It then prints a mark over the stamp to show that it has been used. This is called cancelling. One of these machines can face and cancel about 30,000 letters in an hour.',
      'Next, the address has to be read. A camera takes a picture of the front of the envelope, and a computer program finds the address in the picture and reads it. When the program succeeds, a barcode that stands for the address is printed on the envelope. From then on, the other machines do not need to read the address at all. They read the barcode, which is quicker.',
      'Sometimes the program cannot read an address, often because it is written by hand. When this happens, the letter is marked with a second barcode on the back and put to one side. The picture of the envelope is sent to another building, which may be far away. A person there looks at the picture on a screen and types in a short code for the address. The computer uses the mark on the back to find the letter that the code belongs to, and the address barcode is then printed in the usual way.',
      'This step is needed less often than it used to be. In the United States, about 99 in every 100 letters can now be sorted without it. In 1997, people typed in the addresses from about 19 billion pictures. By 2022, the number was about 1.2 billion a year. There were once 55 buildings where this work was done. One remains, in Salt Lake City, and it is open day and night.',
      'Letters that have a barcode go to another kind of machine, called a barcode sorter. It reads the barcode as each letter goes past, and sends the letter into one of a long row of pockets. Each pocket stands for one group of addresses. The largest of these machines have about 300 pockets, and they can sort about 36,000 letters in an hour, which is ten every second.',
      'Sorting in this way depends on the postal code, which describes a place in steps, from large to small. The United States introduced its version, the ZIP Code, in 1963. The first digit stands for a group of states, the next two stand for a region, and the last two stand for a local delivery area. Canada began to test its own code in Ottawa in 1971. The first letter usually stands for a province or a territory. The first three characters together stand for an area, and the last three stand for a smaller part of it.',
      'Because the code works in steps, the sorting can be done in steps too. The first time that letters go through a machine, they may be divided by region. After they have travelled to the right region, they go through a machine again and are divided by local area. The last time, they are put into the order in which the carrier walks the route. The first letter in the tray is then for the first address on the street, and the carrier does not have to search for it.',
      'Parcels follow a separate path. A machine measures the size of each parcel, and then weighs it while it is still moving. The parcel passes through a tunnel of scanners that reads its barcode, and a second machine sorts it by destination.',
      'For much of the twentieth century, letters were sorted by hand. Clerks worked in front of a wall of small compartments called pigeonholes. They read each address and placed the letter in the compartment for that place. Some of this work was done on the move. From the 1860s, clerks in the United States sorted mail in special railway cars while the train travelled from one city to the next. The last of these cars ran in 1977.',
      'Machines were brought in gradually. An early one, which was first used in Rotterdam in 1930, carried letters past people who read each address and pressed keys to choose where the letter would go. A machine of the same type was installed in the United States in 1957. It doubled the number of letters that could be sorted in the same time.',
      'The equipment has changed a great deal since then, but the order of the work has not. Items are separated into groups, the address is read, and each group is divided into smaller ones, until one tray holds the letters for one route. By that point, a letter may have passed through several machines without anyone having looked at the address. The next person to read it is often the carrier who takes it to the door.',
    ],
    questions: [
      {
        q: 'How does the machine find out which way round a letter is?',
        o: [
          'It reads the printed barcode on the back of the envelope.',
          'It measures how thick each end of the envelope is.',
          'It looks for the faint glow of the stamp on the envelope.',
          'It compares the envelope with a picture taken earlier.',
        ],
        correct: 2,
      },
      {
        q: 'What happens when the program cannot read an address?',
        o: [
          'A person looks at a picture of it and types in a short code.',
          'The letter is sent back to the mailbox that it came from.',
          'A clerk writes the address out again on a new envelope.',
          'The letter goes through the same machine until it is read.',
        ],
        correct: 0,
      },
      {
        q: 'How are letters arranged the last time they go through a machine?',
        o: [
          'By the time of day when they were collected from a mailbox.',
          'In the order in which the carrier walks the delivery route.',
          'By the size and thickness of the envelope that they are in.',
          'In the order in which the program read their addresses.',
        ],
        correct: 1,
      },
    ],
  },
  mail_sorting_centre: {
    title: 'How a Mail Sorting Centre Works',
    minutes: 3,
    paragraphs: [
      'Every day, a mail sorting centre receives letters and parcels that have been collected from mailboxes, post offices and businesses. The job of the centre is to send each item toward the right address, and to do it efficiently. Most items spend only a few hours in the building, moving from one machine or work area to the next.',
      'The first step is called culling. Items arrive in large containers, mixed together, and they are separated by size and shape: standard letters, larger flat envelopes, and parcels. Each group goes to a different line, because machines work best when every item in front of them is similar. Anything that cannot go through a machine, such as an unusually shaped item, is set aside to be handled by hand.',
      'Next, the letters are turned so that they all face the same way, with the address on the same side and the stamp in the same corner. A machine takes a picture of each envelope, and a program reads the address from the image. Reading handwriting is hard for a program, so when it cannot read an address with enough confidence, the picture is sent to a person at a screen, who types in what they see. The item is then marked with a printed barcode that records where it should go.',
      'Once an item has a barcode, sorting becomes simple. The letters pass along a belt, and a scanner reads each barcode and directs the letter into one of many slots. Each slot stands for a region or a group of postal codes. When a slot fills, its contents are put into a tray and labelled, then moved to a truck, a train or a plane.',
      'At the destination, the process happens again on a smaller scale. A local centre sorts the mail by street and by delivery route, and often arranges the letters in the order that the carrier will visit each address. This is called sequencing. It means the carrier can walk or drive a route and hand over each letter without having to search through a bag.',
      'Parcels follow a similar path but are handled differently because of their weight and size. Conveyor belts carry them past scanners that read labels, and sliding arms or tilting trays push each parcel off the belt at the right chute. Heavy or fragile parcels may be handled separately.',
      'Because mail arrives throughout the day, centres often run in shifts, with the busiest period in the evening, when much of the day\'s mail has been gathered. Workers watch the machines, clear jams, and check that containers are labelled correctly.',
      'Most of the time, the system works because every step makes the next one easier. An item that is sorted into the right group early does not need to be looked at again until it reaches the person at the end of its journey.',
    ],
    questions: [
      {
        q: 'Why are items first separated by size and shape?',
        o: [
          'Because machines work best when every item in front of them is similar.',
          'Because larger items are delivered first.',
          'Because small items are more valuable.',
          'Because workers prefer to handle parcels by hand.',
        ],
        correct: 0,
      },
      {
        q: 'What happens when the program cannot read an address with enough confidence?',
        o: [
          'The item is thrown away.',
          'A person looks at the picture and types in the address.',
          'The item is sent back to the sender.',
          'The machine tries again until it works.',
        ],
        correct: 1,
      },
      {
        q: 'What does "sequencing" mean in the passage?',
        o: [
          'Sorting mail by weight.',
          'Arranging letters in the order the carrier will visit each address.',
          'Putting barcodes on envelopes.',
          'Moving mail between cities by train.',
        ],
        correct: 1,
      },
    ],
  },
}
