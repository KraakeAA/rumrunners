// Missions: the Wapping story, 13 jobs played one after another (written from the Master Script: Jack or Evie, Billy's photograph, Arthur Blackwood). Pure data, shared by the server and the browser.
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

export type ContactKey = "nell" | "solly" | "kelly" | "ruby" | "jock" | "crane" | "moretti" | "eddie" | "mick" | "blackwood";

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
    name: "Sal Moretti",
    title: "Boss of Clerkenwell",
    city: "London",
    colour: "#1f1f1f",
    image: "/images/missions/moretti.webp",
    chatter: [
      "I paid for ten minutes. I never paid for what happened in them.",
      "Billy told me Crane was crooked. I told him to mind his wages.",
      "I came here with nothing but a knife and a name. I'm trying to remember which of them I'm still using.",
      "Nell has every reason to keep me outside. She hasn't yet."
    ]
  },
  mick: {
    key: "mick",
    name: "Big Mick Hartigan",
    title: "Nell's nephew",
    city: "London",
    colour: "#6b3a2a",
    image: "/images/missions/mick.webp",
    chatter: [
      "Seven weeks in the Scrubs and all I want is my mum's stew.",
      "I saw the money change hands. I'll swear to it.",
      "Black saloon, plate ending six-one-four. I'll never forget it."
    ]
  },
  blackwood: {
    key: "blackwood",
    name: "Arthur Blackwood",
    title: "Owner of Crown Wharf, the Undertaker",
    city: "London",
    colour: "#2a2a35",
    image: "/images/missions/blackwood.webp",
    chatter: [
      "Everybody haggles.",
      "A man's wages are a private matter. Seven of them, rather more so.",
      "I never raise my voice. It saves so much time."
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
  | { kind: "debts" } // collect the three debts in Birmingham (Mission 2, see src/lib/debts.ts)
  | { kind: "pay"; amount: number; to: string } // hand over cash
  | { kind: "deliver"; booze: string; n: number; city: string; to: string } // hand over crates from your car's boot
  | { kind: "jailbreak"; prison: string; prisoners: { name: string; security: number }[] } // break these men out
  | { kind: "boss"; name: string; city: string; hp: number; bullets: number; hit: number }; // shoot it out

// lead: only for Jack or only for Evie. end: only when mission 13 ended that way (custody or revenge).
export type Line = { who: ContactKey | "narrator" | "you"; text: string; lead?: "jack" | "evie"; end?: "custody" | "revenge" };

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

// Two leads: Jack (a man) and Evie (a woman) are picked on the character screen. Lines tagged with a lead are only played for that
// lead; untagged lines play for both. player() is the chosen lead speaking a line that is the same for both.
const jack = (text: string): Line => ({ who: "you", lead: "jack", text });
const evie = (text: string): Line => ({ who: "you", lead: "evie", text });
const player = (text: string): Line => ({ who: "you", text });

export const MISSIONS: Mission[] = [
  {
    n: 1,
    title: "Fresh Off the Boat",
    contact: "nell",
    city: "London",
    scene: "/images/banners/railway.webp",
    brief: "Billy's photograph is all you have. Nell wants a runner she can trust. Work the streets of London and prove it.",
    intro: [
      { who: "narrator", text: "A constable lingers outside the Crooked Anchor. On the bar lies the single photograph Billy carried." },
      jack("Billy had this photograph on him. Who is he, Nell?"),
      evie("They killed my brother, Nell. I want to know who gave the order."),
      { who: "nell", text: "Keep your voice down. The police are still looking for you. You want answers? I need a runner I can trust." },
      player("I can earn my keep."),
      { who: "nell", text: "Everybody says that. Few mean it. Go out there and work the streets. Twenty clean jobs. No excuses. Then come straight back here. I'll tell you where the money came from." }
    ],
    outro: [
      { who: "narrator", text: "Nell sets down a roll of notes. You wait. Nell realises the money is beside the point." },
      { who: "nell", text: "Twenty jobs and you're still in one piece. You've earned this. Here. That's your cut, and a bit extra for not getting nicked." },
      { who: "nell", text: "The money for that hit came through Birmingham. My friend Solly keeps the books." }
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
    brief: "Solly recorded the payment for Wapping. Clear Nell's debt and he'll open the ledger.",
    intro: [
      { who: "narrator", text: "At the Anchor, Nell studies the photograph. Cut to the canal, the gun works and a light above a tobacconist's." },
      { who: "nell", text: "Solly recorded the payment for Wapping. I owe him fifteen hundred pounds. Clear my debt and he'll open that ledger." },
      { who: "narrator", text: "Digbeth. The smell of the canal, the clatter of the gun works, a narrow office above a tobacconist." },
      { who: "solly", text: "Nell's new runner. Sit, sit. You know what this is? This is a ledger. Every debt in the Midlands lives in here." },
      { who: "solly", text: "Settle Nell's account first. Then collect these three debts. Bring me the money and we'll talk about Wapping. Understood?" }
    ],
    outro: [
      { who: "narrator", text: "Three red PAID stamps. Solly finally turns back to the page he's been hiding." },
      { who: "solly", text: "All three debts paid in full. I'm crossing Nell's name out. First time in nine years. Take this for your trouble." },
      jack("What about the man in the photograph?"),
      evie("Who paid to have my brother killed?"),
      { who: "solly", text: "Wapping. Here it is. Payment authorised the night before the shooting. See that little cross? Same mark on the tip that put Nell's four lads in the Scrubs." },
      { who: "solly", text: "Get back to London. One of them knows the name you're after." }
    ],
    objectives: [
      { kind: "pay", amount: 1_500, to: "Solly Brandt" },
      { kind: "debts" },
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
    brief: "One of Nell's nephews can put a name to the face in the photograph. Get all four of them out of Wormwood Scrubs.",
    intro: [
      { who: "narrator", text: "Four portraits land on the bar. Nell presses a crease out of Mick's with her thumb." },
      { who: "nell", text: "My sister's boys. Tommy, Fingers, Lenny and Big Mick. Four of them in the Scrubs and their mum's still putting six plates out for tea." },
      jack("Solly reckons one of them can put a name to this face."),
      evie("One of your boys knows who had Billy killed. Which one?"),
      { who: "nell", text: "Mick. But don't you dare bring him home on his own." },
      player("And if I get caught?"),
      { who: "nell", text: "Then I'll be putting a seventh plate out. Go on." }
    ],
    outro: [
      { who: "narrator", text: "Dawn. Four men climb out of a laundry van. Mick sees the photograph and takes his hand off the door." },
      { who: "mick", text: "The Undertaker. That's what his drivers call him. Never knew his Sunday name." },
      jack("What about the man who put you inside?"),
      evie("Who sold you out, Mick?"),
      { who: "mick", text: "Inspector Crane. I saw him take the money. Black saloon, plate ending six-one-four." },
      { who: "nell", text: "Solly keeps a book on motors, too. Take him that number." }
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
    brief: "Solly will run the plate through his book if you steal six motors for the racecourse season.",
    intro: [
      { who: "narrator", text: "Solly's chalkboard lists Doncaster, Epsom and Aintree. Opposite each name he's drawn two little cars." },
      { who: "solly", text: "Race season. Every bookie in the Midlands wants a motor. And you want me to find one particular black saloon." },
      jack("Six-one-four. A copper was paid out of the back of it."),
      evie("Six-one-four. Find me the man who owns it."),
      { who: "solly", text: "Six motors for my lads and I'll run the number through my book." },
      player("Fussy about the colour?"),
      { who: "solly", text: "No. Very fussy about the plates." }
    ],
    outro: [
      { who: "narrator", text: "Solly rubs chalk from his fingers and hands over a key and a railway pass." },
      { who: "solly", text: "Your saloon belongs to Crown Wharf & Co. Liverpool office. Here, keep the last motor till Friday." },
      jack("What's the pass for, then?"),
      evie("You expecting me to walk back?"),
      { who: "solly", text: "One day you'll need to leave a car behind. Ma Kelly's waiting on the Mersey." }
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
    brief: "Billy left a parcel with Ma Kelly. It's under twenty crates of rum bound for New York.",
    intro: [
      { who: "narrator", text: "A liner sounds her horn. Ma Kelly is weighing a crate on a luggage scale, holding the needle down with her thumb." },
      { who: "kelly", text: "Laconia sails Friday. America's dry and I've promised New York twenty crates of rum." },
      jack("I'm asking about Billy. He was looking into Crown Wharf."),
      evie("Did you know my brother? Billy. He worked Wapping."),
      { who: "kelly", text: "Billy? Aye. Lad asked me to keep a parcel till somebody came with that photograph." },
      player("Where is it?"),
      { who: "kelly", text: "Under twenty crates of rum. Give us a hand, eh?" }
    ],
    outro: [
      { who: "narrator", text: "The last crate lifts. Ma unwraps a tobacco tin marked in Billy's handwriting. Inside is a cloakroom ticket with a blue parrot on it." },
      { who: "kelly", text: "He said, \"If I go missing, make sure this gets home.\"" },
      jack("He knew what was coming?"),
      evie("That's his writing. He always put two lines under \"home\"."),
            { who: "kelly", text: "Ruby Lark. Manchester. Ask her what's hanging on hook seventeen." }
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
    brief: "Billy's ticket opens hook seventeen. Ruby wants you to look like a night out: sell a crate, play roulette, have a drink at Eddie's.",
    intro: [
      { who: "narrator", text: "Applause dies behind a velvet curtain. Ruby puts a finger to her lips. A man in a dinner jacket listens from the other side." },
      { who: "ruby", text: "Darling, you're blocking my light." },
      jack("Billy sent me. Hook seventeen."),
      evie("Billy sent me. What was on hook seventeen?"),
      { who: "ruby", text: "You've got an audience, too. Sell a crate to the house, take a seat at roulette, then order a bitter from Eddie. He'll think you're here for a night out." },
      player("And the coat?"),
      { who: "ruby", text: "You'll have it by closing time." }
    ],
    outro: [
      { who: "narrator", text: "Eddie checks Billy's ticket against a stub pinned behind the bar. He slips a signed membership card from tonight's coat on the same hook. Hold it beside Billy's photograph. The faces match. Cut to the same man watching from a box." },
      { who: "ruby", text: "Billy paid me to photograph him. Same box every Friday. Arthur Blackwood. Owns Crown Wharf. The Undertaker." },
      { who: "blackwood", text: "Eddie. My coat, please." },
      jack("Who paid Crane to put the boys away?"),
      evie("Whose name's on Crane's payment?"),
      { who: "ruby", text: "Salvatore Moretti. Ask Jock in Glasgow if you don't believe me." }
    ],
    objectives: [
      { kind: "crates", n: 1 },
      { kind: "casino", n: 1 },
      { kind: "drink" },
      { kind: "city", city: "Manchester" }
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
    brief: "Jock knew Billy. Train hard in his gloves and he'll tell you what Sal bought from Crane.",
    intro: [
      { who: "narrator", text: "Jock catches a swinging bag without looking up. An empty hook on the wall bears a brass plate engraved BILLY. He hands over a pair of worn gloves." },
      { who: "jock", text: "Billy could take a punch. Trouble was, he'd stop to ask you why you'd thrown it." },
      jack("Ruby says Sal put Nell's boys inside. I work for him."),
      evie("If Sal sold Billy out, I want to hear it from you."),
      { who: "jock", text: "Then get those gloves on. Twelve hundred points' worth of training. I'll tell you what Sal bought from Crane while you catch your breath." }
    ],
    outro: [
      { who: "narrator", text: "Jock tears a carbon receipt from a pad behind the speed bag. The signature matches Ruby's copy. The description doesn't." },
      { who: "jock", text: "Sal paid Crane to keep the police off the quay for ten minutes. Somebody put a second order on the same account." },
      jack("Ten minutes. Plenty of time to kill a crew."),
      evie("Billy was lying there till morning."),
      { who: "jock", text: "Crane's got the original. Tell Nell the Razors are hers when she needs us. And she owes me a dance." }
    ],
    objectives: [
      { kind: "gym", n: 1_200 },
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
    brief: "Crane has the original order, and his price is £75,000. Solly has written down every note. Pay him.",
    intro: [
      { who: "narrator", text: "A black saloon pulls alongside. The rear plate ends in 614. Crane opens the door. A police file lies on the seat, tied with cotton tape." },
      { who: "crane", text: "Wormwood Scrubs. Liverpool. Glasgow. You've been busy. Seventy-five thousand pounds makes a file like that very easy to lose." },
      jack("I'd like a receipt."),
      evie("And I'd like the page with my brother's name on it."),
      { who: "crane", text: "You'll take what you're given." },
      { who: "narrator", text: "Cut to Nell in the back room of the Anchor." },
      { who: "nell", text: "Let him have it. Solly's written down the number of every note." }
    ],
    outro: [
      { who: "narrator", text: "Crane pockets a single note. The rest goes into a Crown Wharf envelope. Later, Nell gets a telephone call and writes a number on her wrist." },
      { who: "nell", text: "Your inspector just paid for his supper with one of ours. The rest went into Blackwood's counting house." },
      jack("And my file?"),
      evie("Did he hand over Billy's page?"),
      { who: "nell", text: "He kept it. We'll take the whole bloody drawer." },
      { who: "narrator", text: "Cut to the counting house. Blackwood watches a man outside jot down the van's number." },
      { who: "blackwood", text: "Crane, you've been followed." }
    ],
    objectives: [
      { kind: "pay", amount: 75_000, to: "Inspector Crane" },
      { kind: "city", city: "London" }
    ],
    reward: { cash: 100_000, xp: 40_000, items: [{ key: "beer", n: 1 }, { key: "joint", n: 1 }] },
    waitHours: 6
  },
  {
    n: 9,
    title: "The Fourth Man",
    contact: "nell",
    city: "London",
    scene: "/images/banners/organised-crime.webp",
    brief: "Blackwood's counting house holds the original order. Put four people together and take the drawer.",
    intro: [
      { who: "narrator", text: "Nell sets four glasses on the table. The telephone rings. Jock speaks over the racket of a railway station." },
      { who: "jock", text: "You wanted the Razors. First train down. How many?" },
      { who: "nell", text: "Four on the job. Someone to drive, someone on the door, someone for the safe and someone to carry the books." },
      jack("I'll carry them. Last time I was on that quay I hid behind a crate."),
      evie("I want the book with Billy's name in it. You can split the rest."),
      { who: "nell", text: "Agree the shares before you go. Money makes dreadful friends of people." }
    ],
    outro: [
      { who: "narrator", text: "The drawer lands on Nell's table. A cross on the signed order. The next sheet lists addresses." },
      { who: "nell", text: "\"Hold Hartigan's four. Clear Wapping at midnight.\" Signed Arthur Blackwood." },
      jack("That's my address there."),
      evie("That's our house. He's got Mum's address."),
      { who: "nell", text: "And mine. Get everyone somewhere safe. Now." }
    ],
    objectives: [
      { kind: "ocs", n: 1 },
      { kind: "city", city: "London" }
    ],
    reward: { cash: 120_000, xp: 60_000, items: [{ key: "lootbox", n: 1 }] },
    waitHours: 8
  },
  {
    n: 10,
    title: "No Safe Haven",
    contact: "nell",
    city: "London",
    scene: "/images/banners/rackets.webp",
    brief: "Blackwood has every address. Get the witnesses somewhere safe, and keep a watch on the door.",
    intro: [
      { who: "narrator", text: "A kettle rattles on a gas ring. Nell is moving people through the back of the pub. Someone taps the glass with a wedding ring. Three taps. A pause. Two more." },
      { who: "nell", text: "That's Sal's knock. Haven't heard it since the night before Wapping." },
      jack("He told me I work for him. He can wait outside for once."),
      evie("I've still got his pistol. He can knock again."),
      { who: "nell", text: "See to the others first. Get the house open, put a watch on it, then let him in. I want to hear what he's got to say." }
    ],
    outro: [
      { who: "narrator", text: "Sal takes off his hat. He places a small key on the table. Nell stays between him and the door." },
      { who: "moretti", text: "I paid for ten minutes without police. Billy told me Crane was crooked. I told him to mind his wages." },
      jack("You told them I saw nothing. You never asked me."),
      evie("You handed me a gun because you couldn't face me empty-handed."),
      { who: "moretti", text: "Aye. Billy kept a second set of books. That's the key to his till." }
    ],
    objectives: [
      { kind: "crimes", n: 40 },
      { kind: "city", city: "London" }
    ],
    reward: { cash: 150_000, xp: 90_000, items: [{ key: "lootbox", n: 2 }] },
    waitHours: 8
  },
  {
    n: 11,
    title: "The Price of a Wharf",
    contact: "nell",
    city: "London",
    scene: "/images/banners/local-bank.webp",
        brief: "Billy's till is at the pay office. Collect a day's takings and see how many men Blackwood billed for.",
    intro: [
      { who: "narrator", text: "Behind a cracked pane marked WAGES is a till with two keyholes. Sal's key fits the smaller one. A payslip falls out. Billy has written a question on the back." },
      jack("\"How many men worked Friday?\" I signed for twelve. There were twelve."),
      evie("\"How many men worked Friday?\" He used to make me check his sums."),
      { who: "nell", text: "Collect a day's takings and put the wage book beside the company return. See how many men Blackwood charged for." },
      player("And if they don't match?"),
      { who: "nell", text: "Then we'll know why Billy kept a copy." }
    ],
    outro: [
      { who: "narrator", text: "Nell puts seven blank pay packets in a row. Each bears the little cross. A dock lease sits beneath them." },
      { who: "nell", text: "Seven men who never drew a wage. Their money went to Crane. Billy sent a copy to the owners." },
      jack("Blackwood would've lost the lease."),
      evie("He killed my brother over seven pay packets?"),
      { who: "nell", text: "Over every wharf he'd bought with them. They vote on the lease tomorrow." }
    ],
    objectives: [
      { kind: "rackets", n: 2 },
      { kind: "city", city: "London" }
    ],
    reward: { cash: 200_000, xp: 130_000, items: [{ key: "lootbox", n: 2 }, { key: "beer", n: 1 }] },
    waitHours: 12
  },
  {
    n: 12,
    title: "The Last Watch",
    contact: "nell",
    city: "London",
    scene: "/images/banners/bullet-factory.webp",
    brief: "Blackwood has sent men to burn the pay office, with Crane inside. Arm yourself and hold the dock gate.",
    intro: [
      { who: "narrator", text: "A man at the dock gate lifts a receiver. Cut to Blackwood in his box at the Parrot." },
      { who: "blackwood", text: "Burn it. With the inspector inside." },
      { who: "narrator", text: "The watchman's lamp goes out. Across the yard, Crane steps out of the saloon alone. He waves a white handkerchief." },
      { who: "crane", text: "Blackwood's sent men to burn the pay office. With me in it, if he can manage it." },
      jack("Funny. You're quite keen on witnesses now."),
      evie("You knew they were going to kill him."),
      { who: "crane", text: "I kept the police away. I'll tell the owners the rest if you can get me through that gate." },
      { who: "nell", text: "Get the watch ready. Keep the witnesses alive." }
    ],
    outro: [
      { who: "narrator", text: "The last shot dies away. Crane signs his statement on the bonnet. Nell cuffs him. Sal makes him read the last sentence aloud." },
      { who: "crane", text: "\"Arthur Blackwood ordered me to hold the police back until Billy and Moretti's crew were dead.\"" },
      jack("Put the time on it. I was there when the clock struck twelve."),
      evie("Write my brother's name in full. You knew it well enough that night."),
      { who: "crane", text: "He'll be at the pay office at midnight. He thinks I've burnt the books." }
    ],
    objectives: [
      { kind: "boss", name: "Jem Tallis", city: "London", hp: 400, bullets: 120, hit: 18 }
    ],
    reward: { cash: 300_000, xp: 180_000, items: [{ key: "lootbox", n: 3 }, { key: "coffee", n: 2 }] },
    waitHours: 12
  },
  {
    n: 13,
    title: "Midnight at Wapping",
    contact: "nell",
    city: "London",
    scene: "/images/banners/whack.webp",
    brief: "Back to the quay where it began. Blackwood is waiting under the lamp. Settle it.",
    intro: [
      { who: "narrator", text: "Return to the opening composition. Same clock. Same crate. This time you walk past it. Blackwood waits beneath the lamp, holding out a gloved hand." },
      { who: "blackwood", text: "You've brought my books, I hope." },
      jack("I've come to tell you what I saw."),
      { who: "blackwood", text: "Moretti says you saw nothing." },
      jack("I saw twelve men sign for their wages. That was enough."),
      evie("Tell me why you had Billy killed."),
      { who: "blackwood", text: "I offered him a year's wages. He wanted the seven names taken off the book." },
      evie("You thought he was haggling."),
      { who: "blackwood", text: "Everybody haggles." }
    ],
    outro: [
      { who: "narrator", text: "The clock strikes. Nell lowers the receiver. Sal blocks the way back to the car." },
      { who: "nell", text: "The owners have the books. They've heard Crane. It's over, Arthur." },
      { who: "you", lead: "jack", end: "custody", text: "You can say the rest in court." },
      { who: "you", lead: "evie", end: "custody", text: "You'll hear his name every day of that trial." },
      { who: "narrator", end: "custody", text: "Two officers take Blackwood away. Crane goes in a second car, still in cuffs." },
      { who: "you", lead: "jack", end: "revenge", text: "I'm done taking orders." },
      { who: "you", lead: "evie", end: "revenge", text: "This one's for Billy." },
      { who: "narrator", end: "revenge", text: "Blackwood reaches for the car door. Cut to the clock. One shot. His glove falls into the water. Crane leaves in cuffs." },
      { who: "moretti", text: "What now, then?" },
      jack("We open the gates. There's men waiting for work."),
      evie("Pay the families first. Every penny. Then we open the gates."),
      { who: "narrator", text: "Morning shift. Cut to black. A gold title bursts in as Sal says \"Rum Runners.\"" }
    ],
    objectives: [
      { kind: "boss", name: "Arthur Blackwood", city: "London", hp: 900, bullets: 300, hit: 26 }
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
    case "debts":
      return "Collect the three debts in Solly's ledger in Birmingham, one at a time: Ed Pike, then May Bell, then Alf Ward. Send Solly his money first";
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
