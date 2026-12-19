// Missions: a story of 13 jobs, played one after another. Pure data, shared by the server and the browser.
//
// Each mission has a contact who gives the job, an opening and a closing cutscene, a list of objectives and a
// reward. After a mission is finished there is a wait (waitHours) before the next one can be taken.
// Each mission asks for more than the last, and the waits grow too, so the story gets longer as you climb.
// Missions are open to everyone. Later objectives use places that open with rank (auto theft at Thug, rackets
// and organised crime later), and the XP the missions pay helps you get there.
//
// Pictures (all optional, the game draws a stand-in until they are added):
//   public/images/missions/<contact key>.webp   a portrait of each contact (Eddie uses the Speakeasy picture)
// Each cutscene's backdrop is one of the page banners in public/images/banners/.

import { STORY_NAMES, storyUsername } from "@/lib/storynames";

export type ContactKey = "nell" | "solly" | "kelly" | "ruby" | "jock" | "crane" | "moretti" | "eddie";

export type Contact = {
  key: ContactKey;
  name: string;
  title: string;
  city: string;
  colour: string; // used for the stand-in portrait and the name plate
  image: string;
  // Things they say when you tap Talk.
  chatter: string[];
};

export const CONTACTS: Record<ContactKey, Contact> = {
  nell: {
    key: "nell",
    name: "Nell Hartigan",
    title: "Landlady of the Crooked Anchor, Wapping",
    city: "London",
    colour: "#8a3b2e",
    image: "/images/missions/nell.webp",
    chatter: [
      "Wipe your feet. This is a respectable pub, whatever the Yard says.",
      "I fenced more silver than the Royal Mint ever made, love. Now I just pour pints and pick winners.",
      "Every big man in this town started small. Most of them started in this snug.",
      "Keep your head down and your hands quicker than your mouth.",
      "Moretti thinks London's his. London doesn't belong to anybody. It just lets you borrow it.",
      "If a copper smiles at you, count your fingers."
    ]
  },
  solly: {
    key: "solly",
    name: "Solly Brandt",
    title: "Turf accountant, Digbeth, Birmingham",
    city: "Birmingham",
    colour: "#3e5d8a",
    image: "/images/missions/solly.webp",
    chatter: [
      "Odds, my friend. Everything in life is odds. The trick is to be the one offering them.",
      "I never forget a debt. I wrote them all down, in a little book, in a little safe.",
      "The Brummagem lads do the shouting. I do the sums.",
      "A man who pays on time is a man I can do business with. A man who doesn't is a man I can do business to.",
      "Cash, cars, horses. It all goes through the ledger in the end."
    ]
  },
  kelly: {
    key: "kelly",
    name: "Ma Kelly",
    title: "Queen of the Liverpool docks",
    city: "Liverpool",
    colour: "#2f6b4a",
    image: "/images/missions/kelly.webp",
    chatter: [
      "Nothing comes up the Mersey without me knowing, lad. Nothing.",
      "I've buried two husbands and a customs man. Don't make it three husbands.",
      "My boys load the liners for New York. The Yanks are thirsty and they pay in dollars.",
      "You want respect on these docks? Earn it with your back, not your mouth.",
      "Tea's in the pot. Rum's under it."
    ]
  },
  ruby: {
    key: "ruby",
    name: "Ruby Lark",
    title: "Singer at the Blue Parrot club, Manchester",
    city: "Manchester",
    colour: "#8a2e6b",
    image: "/images/missions/ruby.webp",
    chatter: [
      "Men tell a singer everything, darling. They think we only listen to the band.",
      "Second set starts at ten. Information costs more after midnight.",
      "I know who's sleeping where and who's paying whom. That's worth more than any diamond.",
      "Crane drinks here on Fridays. He tips badly and talks worse.",
      "Be sweet to me and I'll make sure you hear things before the papers do."
    ]
  },
  jock: {
    key: "jock",
    name: "Jock McRae",
    title: "Leader of the Gorbals Razors, Glasgow",
    city: "Glasgow",
    colour: "#5d4a2e",
    image: "/images/missions/jock.webp",
    chatter: [
      "Ye want tae talk business? Talk quick. Ma tea's gettin' cold.",
      "Every man in the Gorbals carries a razor. The smart ones carry two.",
      "London boys come up here thinking they're hard. The Clyde's full o' them.",
      "Bring me good whisky and I'll forget ye're English. For a wee while.",
      "Loyalty's the only thing worth havin'. Everythin' else, ye can steal."
    ]
  },
  crane: {
    key: "crane",
    name: "Inspector Albert Crane",
    title: "Flying Squad, Scotland Yard",
    city: "London",
    colour: "#2e3f5d",
    image: "/images/missions/crane.webp",
    chatter: [
      "Mind how you go. The streets are full of villains. Present company excepted, for the right price.",
      "The law is a fine thing. I've grown very fond of what it pays on the side.",
      "I could have you in Pentonville by teatime. I could also forget your face. Your choice.",
      "Don't mistake me for a friend. I'm an arrangement.",
      "Every man has his price. Mine just goes up every year."
    ]
  },
  moretti: {
    key: "moretti",
    name: "Don Salvatore Moretti",
    title: "Boss of Clerkenwell",
    city: "London",
    colour: "#1f1f1f",
    image: "/images/missions/moretti.webp",
    chatter: [
      "Little Italy is a family. And I am the father.",
      "I came here with nothing but a knife and a name. Now the racecourses pay me rent.",
      "You are ambitious. I respect ambition. I bury it, but I respect it.",
      "Nell Hartigan is an old woman with old friends. Old friends die."
    ]
  },
  eddie: {
    key: "eddie",
    name: "Eddie",
    title: "Barman at the Speakeasy",
    city: "Any city",
    colour: "#6b4a1f",
    image: "/images/speakeasy/eddie.webp",
    chatter: [
      "What'll it be? Don't say water. I'll be offended.",
      "I hear everything behind this bar. I repeat only half of it, and only for a tip.",
      "Nell sends her regards. Said you'd be thirsty.",
      "Doors open at six. Coppers drink at seven. Be gone by eight."
    ]
  }
};

// Booze keys, for delivery jobs: stout (Beer), gin, port, rum, irish (Moonshine), scotch (Whisky), brandy, champagne.
export type Objective =
  | { kind: "crimes"; n: number } // successful crimes of any kind
  | { kind: "crime"; crime: string; n: number } // successful crimes of one kind (crime id from src/lib/game.ts)
  | { kind: "thefts"; n: number } // cars stolen
  | { kind: "busts"; n: number } // real players broken out of jail
  | { kind: "crates"; n: number } // crates of booze sold
  | { kind: "ocs"; n: number } // organised crimes finished
  | { kind: "gym"; n: number } // gym XP earned, any stat
  | { kind: "casino"; n: number } // bets placed at the casino tables
  | { kind: "rackets"; n: number } // rackets running at once
  | { kind: "drink" } // a drink at the Speakeasy
  | { kind: "city"; city: string } // be standing in this city when you finish
  | { kind: "pay"; amount: number; to: string } // hand over cash
  | { kind: "deliver"; booze: string; n: number; city: string; to: string } // hand over crates from your car's boot
  | { kind: "jailbreak"; prison: string; prisoners: { name: string; security: number }[] } // break these men out
  | { kind: "boss"; name: string; city: string; hp: number; bullets: number; hit: number }; // shoot it out

export type Line = { who: ContactKey | "narrator" | "you"; text: string };

export type Reward = { cash: number; xp: number; items?: { key: string; n: number }[]; car?: string };

export type Mission = {
  n: number; // 1 to 13
  title: string;
  contact: ContactKey;
  city: string;
  scene: string; // banner used behind the cutscenes
  brief: string; // one line on the mission card
  intro: Line[];
  outro: Line[];
  objectives: Objective[];
  reward: Reward;
  waitHours: number; // wait after finishing this mission before the next can be taken
};

// The car handed over at the very end.
export const MISSION_CAR = "dons_lincoln";

export const MISSIONS: Mission[] = [
  {
    n: 1,
    title: "Fresh Off the Boat",
    contact: "nell",
    city: "London",
    scene: "/images/banners/railway.webp",
    brief: "Nell Hartigan wants to see if you've got the nerve. Work the streets of London and show her.",
    intro: [
      { who: "narrator", text: "London, 1932. Rain on the cobbles, smoke from a thousand chimneys, and you with £500 and a borrowed coat." },
      { who: "narrator", text: "A note in your pocket says one thing: the Crooked Anchor, Wapping. Ask for Nell." },
      { who: "nell", text: "So you're the one my sister wrote about. You look like a drowned cat." },
      { who: "you", text: "I can earn my keep." },
      { who: "nell", text: "Everybody says that. Few mean it. Go out there and work the streets. Twenty clean jobs, no excuses." },
      { who: "nell", text: "Then come back here, to London, and we'll talk about real money." }
    ],
    outro: [
      { who: "nell", text: "Twenty jobs and you're still in one piece. Not bad for a drowned cat." },
      { who: "nell", text: "Here. That's your cut, and a bit extra for not getting nicked." },
      { who: "nell", text: "Rest your legs. I've got a friend in Birmingham who needs a favour, and he doesn't like waiting." }
    ],
    objectives: [
      { kind: "crimes", n: 20 },
      { kind: "city", city: "London" }
    ],
    reward: { cash: 2_000, xp: 800, items: [{ key: "cigarette", n: 2 }] },
    waitHours: 2
  },
    {
    n: 2,
    title: "The Ledger",
    contact: "solly",
    city: "Birmingham",
    scene: "/images/banners/local-bank.webp",
    brief: "Nell owes Solly Brandt. Take the money to Birmingham and earn your welcome.",
    intro: [
      { who: "nell", text: "Years ago a bookie in Birmingham lent me money when nobody else would. Solly Brandt." },
      { who: "nell", text: "I still owe him. Take him £1,500 of your own. Call it an investment in your future." },
      { who: "narrator", text: "Digbeth. The smell of the canal, the clatter of the gun works, and a narrow office above a tobacconist." },
      { who: "solly", text: "Nell's new runner. Sit, sit. You know what this is?" },
      { who: "solly", text: "This is a ledger. Every debt in the Midlands lives in here. Including hers." },
      { who: "solly", text: "Pay what she owes, then show me you can make money in my city. Thirty-five good jobs. I'll be watching the books." }
    ],
    outro: [
      { who: "solly", text: "Paid in full, and you earned on top. I'm crossing Nell's name out. First time in nine years." },
      { who: "solly", text: "Take this for your trouble. And remember my face. One day you'll need a man who can count." }
    ],
    objectives: [
      { kind: "pay", amount: 1_500, to: "Solly Brandt" },
      { kind: "crimes", n: 35 },
      { kind: "city", city: "Birmingham" }
    ],
    reward: { cash: 5_000, xp: 1_500, items: [{ key: "coffee", n: 1 }] },
    waitHours: 2
  },
  {
    n: 3,
    title: "Four Lads in the Scrubs",
    contact: "nell",
    city: "London",
    scene: "/images/banners/jail.webp",
    brief: "Nell's nephews are rotting in Wormwood Scrubs. Get all four of them out.",
    intro: [
      { who: "narrator", text: "The Crooked Anchor is quiet tonight. Nell hasn't poured a single pint." },
      { who: "nell", text: "My sister's boys. All four of them pinched on one job, set up by somebody who knew they were coming." },
      { who: "nell", text: "Wormwood Scrubs. Tommy, Fingers, Lenny and Big Mick. The bigger the lad, the tighter they lock him up." },
      { who: "you", text: "And if I get caught?" },
      { who: "nell", text: "Then you'll be sharing a cell with them, won't you? Don't get caught." },
      { who: "nell", text: "Get them out. All four. Somebody sold them out, and I want to know who." }
    ],
    outro: [
      { who: "narrator", text: "Four men climb into the back of a laundry van at dawn. Nobody says a word until Shepherd's Bush." },
      { who: "nell", text: "You did it. You actually did it. Come here." },
      { who: "nell", text: "Big Mick says the screw who took the bribe works for a copper. Inspector Crane. Flying Squad." },
      { who: "nell", text: "Remember that name. We'll be hearing it again." }
    ],
    objectives: [
      {
        kind: "jailbreak",
        prison: "Wormwood Scrubs",
        prisoners: [
          { name: "Tommy Hartigan", security: 1 },
          { name: "Fingers Hartigan", security: 2 },
          { name: "Lenny Hartigan", security: 3 },
          { name: "Big Mick Hartigan", security: 4 }
        ]
      }
    ],
    reward: { cash: 10_000, xp: 3_000, items: [{ key: "joint", n: 2 }] },
    waitHours: 3
  },
  {
    n: 4,
    title: "Wheels",
    contact: "solly",
    city: "Birmingham",
    scene: "/images/banners/cars.webp",
    brief: "Solly needs motors for the racecourse season. Steal him six cars.",
    intro: [
      { who: "solly", text: "Race season. Every bookie in the Midlands needs to get to Doncaster, Epsom, Aintree. Fast." },
      { who: "solly", text: "Fast needs motors. Motors cost money. Unless, of course, somebody finds them lying about." },
      { who: "you", text: "How many?" },
      { who: "solly", text: "Six will do. I'm not fussy about the colour. I am fussy about the plates." }
    ],
    outro: [
      { who: "solly", text: "Six motors, six new plates. My lads will be at Epsom before the Yard has its boots on." },
      { who: "solly", text: "A railway pass, for a traveller. You'll be going north soon. Ma Kelly has asked about you." }
    ],
    objectives: [{ kind: "thefts", n: 6 }],
    reward: { cash: 15_000, xp: 6_000, items: [{ key: "ticket", n: 1 }] },
    waitHours: 3
  },
  {
    n: 5,
    title: "Wet Cargo",
    contact: "kelly",
    city: "Liverpool",
    scene: "/images/banners/bootlegging.webp",
    brief: "Ma Kelly has a liner leaving for New York and an empty hold. Fill it with rum.",
    intro: [
      { who: "narrator", text: "Liverpool. The great liners sit in the Mersey like sleeping whales, waiting for the tide." },
      { who: "kelly", text: "So you're Nell's. She says you've got quick hands. Let's see if you've got a strong back." },
      { who: "kelly", text: "The Laconia sails Friday. In her hold there's a space shaped exactly like twenty crates of rum." },
      { who: "kelly", text: "America's dry as a bone, lad. They'll pay anything for a drop of the good stuff." },
      { who: "kelly", text: "Bring the crates here, to Liverpool, in the boot of your own motor. I'll be waiting on the quay." }
    ],
    outro: [
      { who: "kelly", text: "Twenty crates, stowed under the third-class linen. New York won't know what hit it." },
      { who: "kelly", text: "You did all right. Have a pint on me. And go and see Ruby Lark in Manchester. She's got ears everywhere." }
    ],
    objectives: [
      { kind: "deliver", booze: "rum", n: 20, city: "Liverpool", to: "Ma Kelly" },
      { kind: "city", city: "Liverpool" }
    ],
    reward: { cash: 25_000, xp: 9_000, items: [{ key: "beer", n: 1 }] },
    waitHours: 4
  },
  {
    n: 6,
    title: "The Blue Parrot",
    contact: "ruby",
    city: "Manchester",
    scene: "/images/banners/speakeasy.webp",
    brief: "Ruby Lark trades in secrets. Prove you're a serious earner and buy yourself a drink with Eddie.",
    intro: [
      { who: "narrator", text: "Manchester. Smoke, rain, and a jazz band in a cellar off Deansgate." },
      { who: "ruby", text: "Nell's little bird. Sit down, darling, you're blocking my light." },
      { who: "ruby", text: "I only talk to people who matter. People who move money. Lots of it." },
      { who: "ruby", text: "Sell two hundred and fifty crates of anything, anywhere. Then go and have a proper drink at Eddie's place, like a gentleman." },
            { who: "eddie", text: "Ruby sent you? Then the first one's not on the house. Nothing's on the house." },
      { who: "ruby", text: "Do that, and I'll tell you something about Inspector Crane that'll curl your hair." }
    ],
    outro: [
      { who: "ruby", text: "Two hundred and fifty crates. You're making a name for yourself. That's dangerous, you know." },
      { who: "ruby", text: "Here's my secret. Crane doesn't just take bribes. He's on Don Moretti's payroll. It was Moretti who wanted Nell's boys locked up." },
      { who: "ruby", text: "Moretti wants Wapping. And Nell's in the way." }
    ],
    objectives: [
      { kind: "crates", n: 250 },
      { kind: "drink" }
    ],
    reward: { cash: 40_000, xp: 15_000, items: [{ key: "coffee", n: 2 }] },
    waitHours: 4
  },
  {
    n: 7,
    title: "Gorbals Muscle",
    contact: "jock",
    city: "Glasgow",
    scene: "/images/banners/hitlist.webp",
    brief: "If there's a war coming, Nell needs friends. Earn the respect of Jock McRae's razor gang.",
    intro: [
      { who: "nell", text: "If Moretti wants a war, he'll have one. But we need soldiers. Go to Glasgow. Find Jock McRae." },
      { who: "narrator", text: "Glasgow. The shipyards roar on the Clyde. In the Gorbals, every doorway has a pair of eyes." },
      { who: "jock", text: "An English runner in ma close. Ye've either got guts or nae sense." },
      { who: "jock", text: "Ma boys respect strength, and they respect loyalty. Show me both." },
      { who: "jock", text: "Get yersel' to the gym and toughen up. Then go and spring some poor souls from the jail. Eight of them." },
      { who: "jock", text: "Then come back here. Tae Glasgow. Face me like a man." }
    ],
    outro: [
      { who: "jock", text: "Ye trained hard and ye didnae leave anybody in a cell. That's the Gorbals way." },
      { who: "jock", text: "When Nell needs us, the Razors will come. Tell her that. And tell her she still owes me a dance." }
    ],
    objectives: [
      { kind: "gym", n: 1_200 },
      { kind: "busts", n: 8 },
      { kind: "city", city: "Glasgow" }
    ],
    reward: { cash: 60_000, xp: 25_000, items: [{ key: "lootbox", n: 1 }] },
    waitHours: 6
  },
  {
    n: 8,
    title: "Crane's Price",
    contact: "crane",
    city: "London",
    scene: "/images/banners/whack.webp",
    brief: "Inspector Crane wants a cut to look the other way. Pay him, and keep earning while he watches.",
    intro: [
      { who: "narrator", text: "A black Wolseley pulls up beside you on the Embankment. The back door opens." },
      { who: "crane", text: "Get in. Don't make me ask twice. I hate asking twice." },
      { who: "crane", text: "You've been busy. Wormwood Scrubs. Liverpool. Glasgow. I have a very thick file with your name on it." },
      { who: "crane", text: "Files get lost, of course. Seventy-five thousand pounds makes a file very easy to lose." },
      { who: "you", text: "And if I don't pay?" },
      { who: "crane", text: "Then you'll hang. Pay up, keep working, eighty clean jobs, and I won't see a thing. Not yet." }
    ],
    outro: [
      { who: "crane", text: "Pleasure doing business. Your file has been mislaid. Tragic." },
      { who: "nell", text: "You paid that snake? Good. Let him think we're frightened." },
      { who: "nell", text: "Every note you gave him, Solly wrote down the serial numbers. When the time comes, they'll hang him, not you." },
      { who: "nell", text: "Here. I've made back what he took, and more besides." }
    ],
    objectives: [
      { kind: "pay", amount: 75_000, to: "Inspector Crane" },
      { kind: "crimes", n: 80 },
      { kind: "city", city: "London" }
    ],
    reward: { cash: 100_000, xp: 40_000, items: [{ key: "beer", n: 1 }, { key: "joint", n: 1 }] },
    waitHours: 6
  },
    {
    n: 9,
    title: "Protection",
    contact: "solly",
    city: "Birmingham",
    scene: "/images/banners/rackets.webp",
    brief: "A war needs a war chest. Set up rackets and work the casino tables for Solly's books.",
    intro: [
      { who: "solly", text: "Wars are expensive. Guns, cars, bail money, funerals. Mostly funerals." },
      { who: "solly", text: "We need money that comes in while you sleep. Get three rackets running." },
      { who: "solly", text: "And the casinos. Play the tables. Sixty bets. I want to know which tables are honest and which are Moretti's." },
      { who: "you", text: "And if I lose?" },
      { who: "solly", text: "Then you've paid for information. Information is never a loss." }
    ],
    outro: [
      { who: "solly", text: "The rackets are paying and the tables have told me everything. Three of the five in London skim for Moretti." },
      { who: "solly", text: "We follow his money, we find his weak spots. Every king has a counting house." }
    ],
    objectives: [
      { kind: "rackets", n: 3 },
      { kind: "casino", n: 60 }
    ],
    reward: { cash: 120_000, xp: 60_000, items: [{ key: "lootbox", n: 1 }] },
    waitHours: 8
  },
  {
    n: 10,
    title: "The Counting House",
    contact: "nell",
    city: "London",
    scene: "/images/banners/organised-crime.webp",
    brief: "Moretti's money sits in a counting house in Clerkenwell. Put a crew together and hit it three times.",
    intro: [
      { who: "nell", text: "Solly found it. Every penny Moretti skims ends up in a counting house on Saffron Hill." },
      { who: "nell", text: "You can't do this one alone. You need a crew. A gun, a blaster and a driver." },
      { who: "nell", text: "Pull three organised jobs. Any jobs. Show Moretti that his money isn't safe anywhere." },
      { who: "narrator", text: "Across town, in a back room that smells of olive oil and cigar smoke, a man in a black suit reads a note about you." },
      { who: "moretti", text: "Nell's runner. Find out where this one sleeps." }
    ],
    outro: [
      { who: "narrator", text: "Three jobs done. Somewhere in Clerkenwell, a ledger has a very large hole in it." },
      { who: "nell", text: "He'll be raging. Good. Angry men make mistakes." },
      { who: "nell", text: "But keep your eyes open. He knows your name now." }
    ],
    objectives: [{ kind: "ocs", n: 3 }],
    reward: { cash: 150_000, xp: 90_000, items: [{ key: "lootbox", n: 2 }] },
    waitHours: 8
  },
  {
    n: 11,
    title: "Double Cross",
    contact: "kelly",
    city: "Liverpool",
    scene: "/images/banners/smuggling.webp",
    brief: "Crane's enforcer has taken Ma Kelly's warehouse. Go to Liverpool and take it back.",
    intro: [
      { who: "ruby", text: "Darling, it's bad. Crane sold you out. Moretti paid him double." },
      { who: "ruby", text: "He sent his enforcer to Liverpool. Knuckles Malone. He's taken Ma Kelly's warehouse and two of her boys." },
      { who: "kelly", text: "Twenty years I've held these docks. Twenty years. And a London thug walks in with a shooter." },
      { who: "kelly", text: "Malone's dug in at Stanley Dock with a gun and a temper. I want him gone." },
      { who: "kelly", text: "Bring bullets, lad. Lots of them. And make sure you've got something better than your fists." }
    ],
    outro: [
      { who: "narrator", text: "The warehouse doors swing open. Knuckles Malone is face down on a bale of cotton, out cold and trussed." },
      { who: "kelly", text: "That's my warehouse back, and my boys home for their tea. I'll not forget this." },
      { who: "kelly", text: "Malone talks when he's frightened. He says Moretti's holding a meeting. All his captains. Next month." }
    ],
    objectives: [
      { kind: "boss", name: "Knuckles Malone", city: "Liverpool", hp: 400, bullets: 120, hit: 16 }
    ],
    reward: { cash: 200_000, xp: 130_000, items: [{ key: "lootbox", n: 2 }, { key: "beer", n: 1 }] },
    waitHours: 12
  },
  {
    n: 12,
    title: "Raising the Clans",
    contact: "jock",
    city: "Glasgow",
    scene: "/images/banners/bootlegging.webp",
    brief: "The war is coming. Pay the Razors in good Scotch, and bring cars for the drive south.",
    intro: [
      { who: "nell", text: "This is it. Moretti's meeting. Every captain he has, in one room. We'll only get one chance." },
      { who: "nell", text: "We need Jock's boys. And Jock doesn't march for promises." },
      { who: "jock", text: "Ma lads'll fight. But a Glasgow man fights on a full stomach and a warm throat." },
      { who: "jock", text: "Sixty crates o' good whisky, brought here tae Glasgow. And motors. Twelve of them. We're no' walkin' tae London." },
      { who: "jock", text: "Bring me that, and the Razors ride south." }
    ],
    outro: [
      { who: "narrator", text: "A convoy of stolen motors rolls out of the Gorbals before dawn, full of hard men and harder whisky." },
      { who: "jock", text: "Tell Nell we're comin'. And tell Moretti nothin'. Let it be a surprise." }
    ],
    objectives: [
      { kind: "deliver", booze: "scotch", n: 60, city: "Glasgow", to: "Jock McRae" },
      { kind: "thefts", n: 12 }
    ],
    reward: { cash: 300_000, xp: 180_000, items: [{ key: "lootbox", n: 3 }, { key: "coffee", n: 2 }] },
    waitHours: 12
  },
  {
    n: 13,
    title: "The Last Supper",
    contact: "moretti",
    city: "London",
    scene: "/images/banners/whack.webp",
    brief: "Don Moretti sits down to dinner with his captains in Clerkenwell. End it.",
    intro: [
      { who: "narrator", text: "Clerkenwell. Rain hammers on the window of Ristorante Moretti. Inside, the Don's captains raise their glasses." },
      { who: "nell", text: "Jock's boys are on the back door. Kelly's lads have the street. Ruby's got the Yard looking the wrong way." },
      { who: "nell", text: "The front door is yours. Whatever happens in there, I'm proud of you. Now go." },
      { who: "moretti", text: "Ah. Nell's little runner. You came to dinner without an invitation." },
      { who: "moretti", text: "In my village, we have a saying. The wolf who walks into the house of the lion does not walk out." },
      { who: "you", text: "This isn't your village." }
    ],
    outro: [
      { who: "narrator", text: "The restaurant falls silent. Don Salvatore Moretti will never sit at the head of a table again." },
      { who: "narrator", text: "By morning, the Daily Herald prints a list of serial numbers, and a photograph of Inspector Crane spending them." },
      { who: "crane", text: "You can't prove anything! I'm a police officer! I'm..." },
      { who: "narrator", text: "Inspector Albert Crane is taken away in his own Flying Squad car." },
      { who: "nell", text: "London doesn't belong to anybody. But tonight, love, it's lending itself to you." },
      { who: "nell", text: "The Don won't be needing his motor. It's yours. Drive it like you own the place. You do." }
    ],
    objectives: [
      { kind: "boss", name: "Don Salvatore Moretti", city: "London", hp: 900, bullets: 300, hit: 26 }
    ],
    reward: { cash: 500_000, xp: 250_000, items: [{ key: "lootbox", n: 5 }], car: MISSION_CAR },
    waitHours: 0
  }
];

export const missionByNumber = (n: number) => MISSIONS.find((m) => m.n === n);

// Everyone a mission sends you after is a real account in the game (see src/lib/storynames.ts), e.g. Solly_Brandt.
// Pay them from Send Money at the Local Bank, bust them on the Jail page, shoot them from the Whack page.
// Players can't take these names.
export const contactHandle = (name: string) => storyUsername(name);
const PAY_CONTACTS = [...new Set(MISSIONS.flatMap((m) => m.objectives.flatMap((o) => (o.kind === "pay" ? [o.to] : []))))];
export function payContactFor(name: string): string | null {
  const want = contactHandle(name).toLowerCase();
  return PAY_CONTACTS.find((c) => contactHandle(c).toLowerCase() === want) ?? null;
}
const RESERVED = new Set(
  [...PAY_CONTACTS, ...STORY_NAMES, ...Object.values(CONTACTS).map((c) => c.name)].map((n) => contactHandle(n).toLowerCase())
);
export const isContactName = (name: string) => RESERVED.has(contactHandle(name).toLowerCase());

// How a shoot-out works, the same for every boss.
// Each round costs the boss's bullet price. Your shot does 10 damage plus half your gun's attack, give or take 30%.
// The boss shoots back half the time; your protection soaks up 10% of it for each level. You can't fight below 30 health,
// and a boss can never take you below 10: you're dragged out to get patched up instead.
export const BOSS_MIN_HEALTH = 30;
export const BOSS_FLOOR_HEALTH = 10;

// The line shown for an objective.
export function objectiveText(o: Objective, crimeName: (id: string) => string, boozeName: (key: string) => string): string {
  switch (o.kind) {
    case "crimes":
      return `Pull off ${o.n} successful crimes`;
    case "crime":
      return `Pull off ${o.n} successful ${crimeName(o.crime)} jobs`;
    case "thefts":
      return `Steal ${o.n} car${o.n === 1 ? "" : "s"} (Auto Theft)`;
    case "busts":
      return `Break ${o.n} player${o.n === 1 ? "" : "s"} out of jail`;
    case "crates":
      return `Sell ${o.n} crates of booze`;
    case "ocs":
      return `Take part in ${o.n} organised crime${o.n === 1 ? "" : "s"} (a failed one counts)`;
    case "gym":
      return `Earn ${o.n.toLocaleString("en-GB")} XP at the Gymnasium`;
    case "casino":
      return `Place ${o.n} bets at the casino`;
    case "rackets":
      return `Have ${o.n} rackets running`;
    case "drink":
      return "Have a drink with Eddie at the Speakeasy";
    case "city":
      return `Be in ${o.city} to finish`;
    case "pay":
      return `Send £${o.amount.toLocaleString("en-GB")} to ${contactHandle(o.to)} from the Local Bank`;
    case "deliver":
      return `Deliver ${o.n} crates of ${boozeName(o.booze)} to ${o.to} in ${o.city}`;
    case "jailbreak":
      return `Bust ${o.prisoners.map((x) => contactHandle(x.name)).join(", ")} out of ${o.prison} on the Jail page`;
    case "boss":
      return `Shoot ${contactHandle(o.name)} in ${o.city} from the Whack page`;
  }
}
