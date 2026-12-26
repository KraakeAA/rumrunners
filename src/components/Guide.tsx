"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import GuideApp from "@/components/GuideApp";
import { useGame } from "@/components/GameContext";
import { useIsApp } from "@/lib/useIsApp";

// The Rumrunners Guide. Plain data: each chapter is a list of blocks.
//   p      a paragraph
//   list   bullet points
//   rows   a two-column list (a name and what it means)
//   tip    a highlighted hint
type Block =
  | { p: string }
  | { list: string[] }
  | { rows: [string, string][] }
  | { tip: string };

type Chapter = { id: string; title: string; blocks: Block[] };

const CHAPTERS: Chapter[] = [
  {
    id: "welcome",
    title: "Welcome to Rumrunners",
    blocks: [
      { p: "Rumrunners is a game of crime in 1930s Britain. You start at the bottom as a Scum with £500 in your pocket, and work your way up to Legendary Crime Baron. You do it by stealing, smuggling, gambling, trading and teaming up with other players." },
      { p: "The game is set in five cities: London, Birmingham, Manchester, Liverpool and Glasgow. You can only act in the city you are standing in, so travel matters." },
      { p: "Everything you do is real-time. Waits tick down even while you are away, so you can come back later and carry on." },
      { rows: [
        ["Cash", "The money in your hand. You spend it on almost everything."],
        ["Bank", "Money you have put in the Local Bank. It earns interest."],
        ["Gold", "A rare currency. It buys special perks and trades between players. Gold is the one thing you keep if you die."],
        ["Energy", "Fuel for crimes, car thefts and training."],
        ["Experience (XP)", "Points that lift your rank."]
      ] },
      { tip: "New to the game? Read Your First Hour next, then come back to the rest when you want to know more." }
    ]
  },
  {
    id: "first-hour",
    title: "Your First Hour",
    blocks: [
      { list: [
        "You start in London with £500, 400 energy and a seven-day shield, so other players cannot attack you while you learn.",
        "Open Missions and meet Nell Hartigan at the Crooked Anchor. The story jobs pay well and help you rank up.",
        "Open Crimes and try Pickpocket and Street Robbery. They cost little energy and are open to everyone.",
        "Keep repeating the same crime. Your chance of success grows with every attempt you make at that crime (see Crimes).",
        "Your energy refills on its own, about 15 points a minute. Spend it before it sits full and goes to waste.",
        "At rank 3 (Thug) Auto Theft opens. At rank 4 (Crook) you can start Organised Crime.",
        "Put spare cash in the Local Bank. It pays 3% interest every day.",
        "Train in the Gymnasium. Stamina cuts what jobs cost, Strength unlocks bigger guns, Agility helps in jail.",
        "Check the Updates page now and then for news."
      ] }
    ]
  },
  {
    id: "missions",
    title: "Missions",
    blocks: [
      { p: "Missions are a story of 13 jobs, from the gutters of Wapping to the head of the table. Every mission opens and closes with a scene where the characters talk to you. Tap to move the words along, or Skip." },
      { p: "Missions are open to everyone, but they grow with you. The early ones need nothing more than crimes and a train ticket. Later ones send you to steal cars, run booze, start rackets, pull an organised crime and shoot it out with gangsters, so you will rank up along the way. The XP they pay helps." },
      { list: [
        "Take the job to start a mission. Everything you do after that counts towards it.",
        "Some objectives are special: sending money to someone from the Local Bank, handing over crates from your car's boot, busting four prisoners out of Wormwood Scrubs on the Jail page, or a shoot-out with a boss on the Whack page.",
        "Each mission prisoner usually takes a few tries to bust out, and every failed try puts you in jail.",
        "In a shoot-out every round costs bullets. Your gun decides how hard you hit, and your protection how much you take back. You can't fight under 30 health, and a boss never takes you below 10.",
        "When every objective is ticked, finish the mission for your reward: cash, XP and found items. The last mission gives a car you can't get anywhere else.",
        "Each mission asks for more than the last. After one, there is a wait before your contact is ready with the next: 2 hours at first, growing to 12 hours near the end.",
        "Tap Talk to chat to your contact. Everyone you meet is listed under Your contacts, and you can talk to them any time.",
        "Tap a ticked mission at the top to watch its scenes again."
      ] },
      { tip: "Keep the Next mission timer on your menu (Profile, Timers tab) so you know when the next job is ready." }
    ]
  },
  {
    id: "energy",
    title: "Energy",
    blocks: [
      { p: "Crimes, car thefts and gym sessions cost energy. Bootlegging and smuggling do not." },
      { rows: [
        ["Starting energy", "400 points."],
        ["Growth", "Every rank makes your tank bigger, slowly at first and faster near the top. A Legendary Crime Baron holds 4,500."],
        ["Refill", "About 15 points a minute at Scum, easing to 12.5 a minute at the top. An empty tank fills in under half an hour at Scum and about 6 hours at the top."],
        ["Job costs", "As your tank grows, jobs cost more energy to match, so a full tank always buys about the same number of jobs. The costs shown in this guide are at Scum."],
        ["Stamina", "Each Stamina level takes 1% off the energy cost of crimes and auto theft, up to 30% off at level 30."],
        ["Found items", "Every crime can turn up its own item on a successful job. Pickpocket and Street Robbery: a cigarette (+200 energy). Car Break-In: a packet of 20 cigarettes (+200 energy a smoke). Shop Job and Jewellery Heist: strong coffee (+400 energy). Warehouse Score and Pub Shakedown, now and then: a pint of beer (every crime wait finishes at once, but not major crimes). Lorry Hijack and Train Robbery: a free railway pass (clears your travel wait). Dockside Smuggling Run and Casino Heist: a joint (for 10 minutes any jail time is cut in half, and time you are already serving is halved). Armoured Van, Bank Job and Gold Bullion Heist: a loot box (2 or 3 different prizes: cash, bullets, gold or an item, with more cash and bullets at higher ranks). Warehouse Score, Pub Shakedown and Lorry Hijack can also, very rarely, turn up a loot box. Bigger crimes have a bigger chance of a find, so every crime turns up about the same number of items for a full tank of energy. They go in your Items: tap one and press its button. Smokes can be had every 2 minutes, coffee every 10 minutes, and beer and joints every hour. Energy never goes past full."]
      ] },
      { tip: "A full tank stops refilling. If you are away for long, spend some energy before you leave and the clock starts again." }
    ]
  },
  {
    id: "ranks",
    title: "Ranks and Experience",
    blocks: [
      { p: "There are 13 ranks. You rise by earning experience (XP). You never lose a rank." },
      { p: "Every promotion raises your energy tank, unlocks harder crimes, and opens new places such as Auto Theft, Organised Crime and Rackets. You are sent a letter when you are promoted." },
      { rows: [
        ["1 · Scum", "0 XP · 400 energy"],
        ["2 · Mug", "1,000 XP · 430 energy"],
        ["3 · Thug", "2,700 XP · 515 energy"],
        ["4 · Crook", "7,500 XP · 655 energy"],
        ["5 · Villain", "16,500 XP · 855 energy"],
        ["6 · Gunman", "26,500 XP · 1,110 energy"],
        ["7 · Gangster", "58,500 XP · 1,425 energy"],
        ["8 · Boss", "116,100 XP · 1,795 energy"],
        ["9 · Respected Boss", "219,780 XP · 2,220 energy"],
        ["10 · Crime Boss", "406,404 XP · 2,705 energy"],
        ["11 · Notorious Boss", "742,327 XP · 3,245 energy"],
        ["12 · Crime Baron", "1,346,988 XP · 3,845 energy"],
        ["13 · Legendary Crime Baron", "2,435,378 XP · 4,500 energy"]
      ] },
      { p: "The early ranks come quickly so you feel progress at once. After that each rank takes 1.8 times as much XP as the one before, so the top ranks take weeks and need XP from many activities." },
      { p: "Where XP comes from:" },
      { list: [
        "Crimes: from 5 XP for a pickpocket up to about 1,700 for a bullion heist. Harder crimes give more XP for each point of energy, so it pays to move up. Failing still gives a little.",
        "Major crimes: 1,000, 2,000, 5,000 and 10,000 XP, one for each tier of the Crimes page.",
        "Auto Theft: 35 to about 1,000 XP for a success, depending on the level, plus 8% more for each car class above the cheapest. A failure gives 3.",
        "Organised Crime: one good job is a whole rank at Scum. Higher up a rank takes more jobs, rising to about 93 at Crime Baron.",
        "Bootlegging and smuggling: a little for each sale, about 1 XP per 10 crates or cases, at most 25 a sale.",
        "Breaking players out of jail: 6 XP plus 6 for each level of the cell's security, and a little more the higher your rank (12 to 36 XP at Scum, up to 53 at the top)."
      ] },
      { p: "As you climb past a crime's rank, it pays a little more (3% per rank, up to 30% more) but gives less XP (12% less per rank, down to 35% of the original). Move up to harder crimes as you rank up." }
    ]
  },
  {
    id: "wealth",
    title: "Wealth",
    blocks: [
      { p: "Your wealth status is a title worked out from your cash plus your bank. Other players can see it, so it shows roughly how rich you are." },
      { rows: [
        ["Bankrupt", "under £10,000"],
        ["Lower Class", "£10,000"],
        ["Middle Class", "£30,000"],
        ["Upper Class", "£100,000"],
        ["Wealthy", "£300,000"],
        ["Millionaire", "£1,000,000"],
        ["Multi-Millionaire", "£3,000,000"],
        ["Excessively Rich", "£10,000,000"],
        ["Incredibly Rich", "£30,000,000"],
        ["Dangerously Rich", "£100,000,000"],
        ["Notoriously Rich", "£300,000,000"],
        ["Billionaire", "£1,000,000,000"]
      ] },
      { tip: "Wealth is not the same as rank. Rank is XP; wealth is money. A rich Scum and a poor Boss can both exist. Being worth £300,000,000 or more also ends your new-player shield early." }
    ]
  },
  {
    id: "money",
    title: "Money, the Bank and Gold",
    blocks: [
      { p: "The Local Bank holds your money safely and pays interest: 3% every 24 hours on what you have deposited. The clock restarts whenever you add to or take from the balance. If you leave the account alone, up to 30 days of interest are paid in one go." },
      { p: "Sending money to another player, trading in Escrow and selling on the Marketplace all carry a 10% fee that disappears from the game. Buying from the Store, banking and gambling carry no fee." },
      { p: "Gold is the premium currency. You spend it in the Gold Shop and the Brothel, buy top-end gear in the Store, and trade it on the Marketplace. It is the one thing you keep when you die." },
      { rows: [
        ["Full Health", "15 gold"],
        ["50 Bullets", "1 gold"],
        ["Get Out of Jail", "1 gold"],
        ["Reset Organised Crime wait", "60 gold, only when 6 hours or less are left"],
        ["Reset Travel wait", "10 gold"],
        ["Reset Travel and Border Heat", "20 gold"]
      ] }
    ]
  },
  {
    id: "crimes",
    title: "Crimes",
    blocks: [
      { p: "Crimes are your bread and butter. Each costs energy, has its own wait before you can repeat it, and is open once you reach its rank. The stats are the same in every city; only the story changes." },
      { p: "How your chance works: you start at 0% on every crime. Each attempt raises your chance, until at some number of attempts you reach 100%. Better crimes take more attempts to master. The bar on the Crimes page shows your real chance, so a crime you keep practising becomes close to certain." },
      { p: "When you succeed, the result can be Clean (normal pay), Messy (about half pay) or Perfect (double pay, about 1 success in 14). Wins in a row add a streak bonus of 4% per win, up to 5 wins (+20%)." },
      { p: "When you fail it is one of three things: you back off, you get away, or you are caught. About a third of failures are a catch, which sends you to jail." },
      { p: "The wait after a crime is 10 seconds plus 10 more for each 10 energy it costs." },
      { p: "Police raids: every few hours the police flood one city for 15 minutes. The Cities page flashes that city red, and a banner shows on the Crimes page if you are there. While the raid lasts, crimes in that city pay 50% more, but you are twice as likely to be caught and jailed. Organised crimes and major crimes are not affected." },
      { rows: [
        ["Pickpocket", "rank 1 · 10 energy · £1–4 · 25 tries to master · drops a cigarette"],
        ["Street Robbery", "rank 1 · 10 energy · £4–10 · 37 tries · drops a cigarette"],
        ["Shop Job", "rank 2 · 20 energy · £9–21 · 49 tries · drops a strong coffee"],
        ["Car Break-In", "rank 3 · 20 energy · £13–30 · 61 tries · drops a packet of 20 cigarettes"],
        ["Warehouse Score", "rank 4 · 30 energy · £20–48 · 73 tries · drops a pint of beer, very rarely a loot box"],
        ["Pub Shakedown", "rank 5 · 30 energy · £30–65 · 85 tries · drops a pint of beer, very rarely a loot box"],
        ["Lorry Hijack", "rank 6 · 30 energy · £38–85 · 97 tries · drops a railway pass, very rarely a loot box"],
        ["Armoured Van", "rank 6 · 40 energy · £55–130 · 109 tries · drops a loot box"],
        ["Jewellery Heist", "rank 7 · 40 energy · £110–240 · 121 tries · drops a strong coffee"],
        ["Dockside Smuggling Run", "rank 8 · 40 energy · £175–375 · 133 tries · drops a joint"],
        ["Bank Job", "rank 10 · 50 energy · £275–600 · 145 tries · drops a loot box"],
        ["Train Robbery", "rank 11 · 50 energy · £450–950 · 157 tries · drops a railway pass"],
        ["Casino Heist", "rank 12 · 60 energy · £1,500–3,500 · 169 tries · drops a joint"],
        ["Gold Bullion Heist", "rank 12 · 60 energy · £2,100–4,800 · 181 tries · drops a loot box"]
      ] },
      { tip: "Pay is shown before bonuses. Stamina training lowers the energy cost of every crime." },
      { p: "Drops: a successful job can turn up an item, shown at the end of each crime above. It goes in your Items. Only the item shown can drop, and the chance is small: bigger crimes have a better chance because they cost more energy, so a full tank finds about the same number of each item whichever crime you do. What each item does is in the Energy chapter." }
    ]
  },
  {
    id: "autotheft",
    title: "Auto Theft",
    blocks: [
      { p: "Steal cars, then keep them, sell them, melt them down for bullets or use them for bootlegging and Organised Crime. Auto Theft has four levels, each with its own wait." },
      { rows: [
        ["1 · Back-Street Opportunist", "rank 3 · 20 energy · wait 3 min"],
        ["2 · Hot-Wire Job", "rank 5 · 30 energy · wait 20 min"],
        ["3 · Garage Break-In", "rank 7 · 40 energy · wait 1 hour"],
        ["4 · Special Cars", "rank 9 · 50 energy · wait 2 hours"]
      ] },
      { p: "Your chance on each level starts at 0% and rises with every attempt, up to a cap of 50%. It takes about 100 attempts to reach the cap on level 1, 60 on level 2, 40 on level 3 and 25 on level 4. Nobody gets better than 50%, unless they have had Mother's Ruin at the Speakeasy, which adds 10% (up to 60%)." },
      { p: "Each car belongs to a class from 1 (cheap) to 5 (the supercars). Higher levels find finer cars. A failure gives 3 XP and a 40% chance of being arrested." },
      { p: "A very rare chance on any job turns up the police car (about 1 in 2,000). It never fails as an Organised Crime driver and is covered in the Organised Crime chapter." }
    ]
  },
  {
    id: "cars",
    title: "Cars, Heat and the Garage",
    blocks: [
      { p: "A car carries a plate from the city it was stolen in. You can equip one car at a time (Cars page). That car is the one you drive between cities, load booze into and bring to Organised Crime jobs." },
      { p: "Speed sets how fast you drive and how well you do as a driver. The boot is how many crates of booze it holds. Value is what it is worth." },
      { rows: [
        ["Austin Seven", "50 mph · boot 60 · £150"],
                ["Ford Model Y", "58 mph · boot 110 · £250"],
        ["Morris Eight", "60 mph · boot 135 · £350"],
        ["Morris-Commercial Van", "45 mph · boot 400 · £550"],
        ["Wolseley Hornet", "68 mph · boot 120 · £600"],
        ["Riley Nine", "70 mph · boot 135 · £700"],
        ["Bedford WLG Lorry", "38 mph · boot 900 · £900"],
        ["SS1 Coupé", "75 mph · boot 45 · £1,200"],
        ["Humber Snipe", "75 mph · boot 270 · £1,400"],
        ["Ford V8 Saloon", "80 mph · boot 225 · £1,800"],
        ["Bentley 3½ Litre", "90 mph · boot 180 · £6,000"],
        ["Bentley 4½ Litre Supercharged", "100 mph · boot 60 · £8,000"],
        ["Aston Martin Ulster", "100 mph · boot 50 · £9,000"],
        ["Alfa Romeo 8C 2300", "110 mph · boot 40 · £10,500"],
        ["Bugatti Type 57", "110 mph · boot 100 · £72,000"],
        ["Bentley 8 Litre", "100 mph · boot 300 · £70,000"],
        ["Rolls-Royce Phantom II", "90 mph · boot 450 · £65,000"],
        ["Mercedes-Benz SSK", "120 mph · boot 40 · £78,000"],
        ["Duesenberg SJ", "130 mph · boot 90 · £90,000"]
      ] },
      { p: "Two more cars exist that you cannot steal: the Penny Duesy and the Beuford. They are prizes handed out at events." },
      { p: "Heat shows how likely police are to find a car: green (safe), amber or red. A freshly stolen car is red. A new plate costs £20 and cools it by 50 points, but only works on a car that is away from the city it was stolen in. Heat drifts back up with time, so a cooled car does not stay cool for ever." },
      { p: "The police check the streets every 2 hours. A red car has a 12% chance of being found each time, an amber car 5%, a green car none. Cars that have been shipped are half as likely to be found. A car still wearing its stolen plates in the city it was stolen in is found after 5 minutes. A car that is found is lost and you are arrested." },
      { p: "Cars in your garage are never found, but you cannot use them. Garage space is bought in the Store (see The Store). You can hold up to 256 cars outside the garage." },
      { rows: [
        ["Selling", "A car sells for half its value, less damage, and up to 40% less if it is red hot."],
        ["Melting", "Melt a car at a Bullet Factory for bullets. Finer cars give more, and damage lowers it. A fee applies and the factory owner keeps a share."],
        ["Shipping", "Send a car to another city by rail freight for 5% of its value (at least £25). It arrives in 10 minutes and cannot be found while on the train."],
        ["Repairs", "Knocks from driving lower a car's worth and speed. Repairs are done in a city away from where the car was stolen."],
        ["Star", "A starred car cannot be sold or dropped by accident."]
      ] }
    ]
  },
  {
    id: "travel",
    title: "Travel",
    blocks: [
      { p: "You can only act in the city you are standing in. Travel by train or by car." },
            { rows: [
        ["Train", "Free. After a trip you wait 60 minutes before you can take the train again. Gold can clear the wait (10 gold)."],
        ["Car", "Uses the car you have equipped. You pay fuel. The drive takes the road miles divided by the car's speed, scaled so a few hours on the road is a few minutes in the game (never less than 5 minutes). A damaged car is slower, by up to half as long again. The car and the train have separate waits."]
      ] },
      { p: "Driving can knock the car about. The chance is 12% for the cheapest cars down to 4% for supercars, rising as a car gets more damaged." },
      { rows: [
        ["London ↔ Birmingham", "120 miles"],
        ["London ↔ Manchester", "185 miles"],
        ["London ↔ Liverpool", "200 miles"],
        ["London ↔ Glasgow", "405 miles"],
        ["Birmingham ↔ Manchester", "85 miles"],
        ["Birmingham ↔ Liverpool", "95 miles"],
        ["Birmingham ↔ Glasgow", "290 miles"],
        ["Liverpool ↔ Manchester", "35 miles"],
        ["Manchester ↔ Glasgow", "215 miles"],
        ["Liverpool ↔ Glasgow", "220 miles"]
      ] },
      { p: "Crossing a city border with booze in a car, or with cigarettes on a train, adds border heat. See Smuggling." }
    ]
  },
    {
    id: "bootlegging",
    title: "Bootlegging",
    blocks: [
      { p: "Buy booze where it is cheap and sell it where it is dear. You need an equipped car in the city, because the booze rides in its boot. The boot size is how much you can carry." },
      { p: "There are eight booze types. Each is cheap in one or two cities and dear in another, so every one has a route to run. Prices are the same for every player." },
      { rows: [
        ["Beer", "base £117 · cheap in London · dear in Birmingham"],
        ["Gin", "base £175 · cheap in London · dear in Glasgow"],
        ["Port", "base £245 · cheap in Birmingham · dear in Manchester"],
        ["Rum", "base £340 · cheap in Liverpool · dear in Glasgow"],
        ["Moonshine", "base £440 · cheap in Glasgow · dear in Liverpool"],
        ["Whisky", "base £585 · cheap in Glasgow · dear in London"],
        ["Brandy", "base £780 · cheap in Manchester · dear in Birmingham"],
        ["Champagne", "base £1,270 · cheap in Liverpool · dear in London"]
      ] },
      { p: "A cheap price is roughly half the base, a normal price is about the base, and a dear price is nearly double. Some cities do not deal in certain booze at all, and you can neither buy nor sell it there." },
      { list: [
        "You cannot sell crates in the city where you bought them.",
        "Each shelf (one booze in one city) is your own and refills on its own, like energy: the bigger your shelf, the longer it takes to fill. An empty shelf takes from 30 minutes at Scum up to 6 hours at the top rank. The limit grows with rank: 3 crates at Scum, rising to 450 at the top.",
        "Price spikes: each hour, for the first 30 minutes, one city's own dear booze spikes to double its base price in that city. London, Birmingham, Manchester, Liverpool and Glasgow take turns. A banner shows when it is on in the city you are standing in.",
        "Bring crates in from another city while a spike is on to make a big profit.",
        "A car with booze in the boot cannot be sold. Sell the crates first.",
        "Tipping crates out of the boot throws them away for good."
      ] }
    ]
  },
  {
    id: "smuggling",
    title: "Smuggling",
    blocks: [
      { p: "Smuggling is bootlegging for tobacco. You buy cases of cigarettes and cigars in one city and sell them in another. You carry them on yourself, so they travel by train, never in a car." },
      { p: "How many cases you can carry depends on your Gymnasium Strength: 5 at Strength 0, rising to 450 at Strength 30." },
      { rows: [
        ["Wild Woodbine", "cigarette · cheap in Birmingham · dear in Liverpool"],
        ["Indian Cheroots", "cigar · cheap in Glasgow · dear in Birmingham"],
        ["Navy Cut", "cigarette · cheap in Glasgow · dear in Birmingham"],
        ["Capstan", "cigarette · cheap in London · dear in Manchester"],
        ["Gold Flake", "cigarette · cheap in Liverpool · dear in Glasgow"],
        ["Craven 'A'", "cigarette · cheap in Manchester · dear in London"],
        ["Jamaican Cigars", "cigar · cheap in London · dear in Manchester and Glasgow"],
        ["Havana Cigars", "cigar · cheap in Liverpool · dear in London"]
      ] },
      { list: [
        "You cannot sell cases in the city where you bought them.",
        "Each of your shelves refills slowly, the same idea as booze shelves.",
        "Tobacco has its own hourly price spike, at double the base price, two hours out of step with booze.",
        "Border heat: crossing a city border with booze by car, or with cigarettes by train, puts the police on your books at 90 heat. It cools by 15 every 10 minutes, so it is gone after an hour.",
        "If you take the train while hot with cigarettes on you, your heat is the percentage chance the police search you. If they find them they seize every case and lock you up for 10 minutes. Nobody can break you out of that cell, and gold cannot buy you out, but you can still use the chat.",
        "Gold can wipe your border heat and travel waits (20 gold).",
        "You can dump cases you no longer want from the Smuggling page. They are gone for good, with no money back."
      ] }
    ]
  },
  {
    id: "gym",
    title: "The Gymnasium",
    blocks: [
      { p: "Train three stats with energy. Each stat goes up to level 30. Reaching level N needs 40 × N × N XP, so level 30 takes 36,000 XP." },
      { rows: [
        ["Strength", "Needed to hold the heavier guns from the Store, and sets how many cases of tobacco you can carry."],
        ["Stamina", "Cuts the energy cost of crimes and auto theft by 1% per level, up to 30%."],
        ["Agility", "Improves your chances of breaking out of jail or breaking others out, up to 25% more at level 30."]
      ] },
      { p: "There are four sessions for every stat. Longer ones give more XP for the energy." },
      { rows: [
        ["Light", "25 energy · 10 XP"],
        ["Standard", "50 energy · 22 XP"],
        ["Hard", "100 energy · 48 XP"],
        ["Intense", "200 energy · 105 XP"]
      ] },
      { tip: "The Brothel's Maisie halves gym energy costs for an hour." }
    ]
  },
  {
    id: "jail",
    title: "Jail",
    blocks: [
      { p: "Get caught and you go to jail. You cannot do most things while locked up, such as crimes, travel and gambling, but you can still read mail and chat." },
      { p: "A sentence gets longer with the size of the job and a little with your rank. A cell has a security level from 1 to 5. A top-rank bullion heist is only a couple of minutes." },
      { rows: [
        ["Break yourself out", "Once per sentence. The base chance is 35%, minus 6% for each security level above 1 (never below 10%), plus your Agility bonus. A failed try adds time: half of what is left, at least 5 seconds."],
        ["Break someone else out", "Hard when you are new: about 15% at Scum in the easiest cell, and only 6% in the toughest. Every rank and every level of Agility makes you better, up to 70% at the top rank with Agility 30 (28% in the toughest cell). You earn XP. If you are caught you are locked up too."],
        ["Gold", "The Gold Shop sells a Get Out of Jail card."]
      ] },
      { tip: "Some cells cannot be broken out of, such as the one you land in when police seize your smuggled cigarettes." },
      { p: "The Sewer. If the game decides an account is being run by a script or macro, it is locked in the Sewer instead of a normal cell. You can do nothing in there, not even gamble. To get out you pass a quick human check, and anyone caught again serves a longer sentence. Nobody can bust you out. If you are a real player and were caught by mistake, pass the check and message staff." }
    ]
  },
  {
    id: "health",
    title: "Health, the Hospital and Death",
    blocks: [
      { p: "You have up to 100 health. It heals on its own, 1 point every 3 minutes. The Hospital heals you instantly for £1 per missing point. Full Health also costs 15 gold in the Gold Shop." },
      { p: "If your health reaches 0 you are dead. You must start again with a rebirth: a new life as a Scum with £500, rank 1, full energy and a fresh seven-day shield." },
      { list: [
        "Gold is the only thing you keep.",
        "Everything else is wiped: cash, bank, cars, guns, casinos and bullet factories. A crew member keeps their place in the crew, but a crew boss's crew ends with him.",
        "Your old name is kept. You can revive it later, or choose a new one.",
        "You may leave one last line on the dead screen. It is shown on your grave in the Graveyard, where other players can leave comments."
      ] },
      { p: "Whoever shoots someone dead can be named if people saw it. Witnesses in the city get a statement, a trade item that names the killer once opened. Statements can be traded in Escrow." }
    ]
  },
  {
    id: "whack",
    title: "Whack, Detectives and the Hitlist",
    blocks: [
      { p: "Players can attack each other. The Whack page is where you do it, with bullets." },
      { list: [
        "You can only shoot someone who is in the same city.",
        "A new player's seven-day shield protects them, until they are worth £300,000,000 or more. Going after someone ends your own shield.",
        "Admins and moderators cannot be targeted.",
        "Each shot costs bullets. The price depends on your target's rank, the protection they wear, and how your own rank compares: it is dearer to shoot someone above your rank and cheaper below.",
        "You choose your chance of killing. A higher chance costs more bullets (75% costs 1.5 times as much as a 50% shot, 90% costs 1.8 times, and the top chance costs twice).",
        "A volley that does not kill still hurts. Protection takes the hit first, then health.",
        "Results are never exact: a volley can be up to 15% weaker or stronger."
      ] },
      { p: "To shoot someone you must first know where they are. Hire a detective, who reports back after a delay. Then you have a short window to reach the city and take the one shot." },
      { p: "Shootouts. If the man you shoot at is not in a crew, the shot does not land at once. It becomes a shootout. Your bullets are spent when you open fire, and he gets 2 minutes (30 seconds if your crew has bought Quick Draw) to run or return fire. Neither of you can travel or hide until it ends. If he runs, his Agility, rank and protection decide whether he is killed, hurt or gets clear. If he returns fire he needs a gun in his hand and enough bullets, or he runs instead. If he does nothing, the choice he saved on the Whack page plays out, and if he never saved one he runs. Members of a crew are still shot in one go, behind their crew's layers." },
      { rows: [
        ["Back-street Gumshoe", "£100,000 · reports in 6 to 8 hours · 60 minute window"],
        ["Private Enquiry Agent", "£1,000,000 · reports in 1 to 2 hours · 30 minute window"],
        ["Yard Man, Off the Books", "£15,000,000 · reports in 10 to 20 minutes · 5 minute window"]
      ] },
      { p: "The Hitlist lets you put a bounty on a player. Adding one costs the bounty plus a 5% fee. Whoever kills the target collects every bounty on his head. Hiding who paid costs £15,000 for each of the target's ranks. The more is on a man's head, the more wanted he looks, from Wanted up to Public Enemy, and one man at a time can be Public Enemy No. 1." },
      { p: "Bullets come from Bullet Factories, from other players, and from the Gold Shop (50 bullets for 1 gold). Melting cars at a factory also gives bullets." }
    ]
  },
  {
    id: "store",
    title: "The Store",
    blocks: [
      { p: "The Store sells guns, protection and garage space. You wear one weapon and one protection at a time." },
      { p: "Guns: a stronger gun hurts more, but you need enough Strength to hold it. A gun you can hold also gives a small boost to your chance on every crime: +2% for the Webley, then +3%, +4%, +5%, +6% and +7%, up to +8% for The Hit Squad." },
      { rows: [
        ["Webley Revolver", "£50 · attack 5 · Strength 0"],
        ["Colt M1911", "£200 · attack 12 · Strength 5"],
        ["Greener Shotgun", "£500 · attack 20 · Strength 11"],
        ["Lee-Enfield Rifle", "£800 · attack 30 · Strength 15"],
        ["Thompson Submachine Gun", "£2,500 · attack 50 · Strength 20"],
        ["Browning Automatic Rifle", "50 gold · attack 80 · Strength 25"],
        ["The Hit Squad", "100 gold · attack 120 · Strength 30"]
      ] },
      { p: "Protection is a rating from 10 to 70. Every 10 points makes you harder to kill, because it multiplies the bullets needed. Protection 70 takes eight times as many." },
      { rows: [
        ["Guard Dog", "£100 · protection 10"],
        ["Padded Leather Coat", "£400 · protection 20"],
        ["Reinforced Front Door", "£1,000 · protection 30"],
        ["Hired Heavy", "£2,500 · protection 40"],
        ["Steel-plated Jacket", "£6,000 · protection 50"],
        ["Armoured Limousine", "100 gold · protection 60"],
        ["Experimental Bulletproof Vest", "200 gold · protection 70"]
      ] },
      { p: "Protection wears down when it takes hits, and stops helping at 0%. Repairs cost 1% of the item's price for every percent missing." },
      { p: "Garage space keeps cars safe from police." },
      { rows: [
        ["Lock-up Under the Arches", "£500 · 3 cars"],
        ["Scrapyard", "£1,500 · 6 cars"],
        ["Dockside Warehouse", "£5,000 · 12 cars"],
        ["Old Tram Depot", "£15,000 · 20 cars"]
      ] },
      { tip: "The Store buys guns and protection back for a quarter of the price. You cannot sell garages, and you cannot trade guns or protection with other players." }
          ]
  },
    {
    id: "oc",
    title: "Organised Crime",
    blocks: [
      { p: "Organised Crime is a four-player job. One of you is the leader and starts the team, and three others bring the gear. You need to be rank 4 (Crook) to start one." },
      { p: "The three roles are Weapons Expert, Explosive Expert and Driver. The team must have one of each." },
      { list: [
        "The leader pays to start a team. The cost grows with rank, from £2,500 at Crook up to £25,000 at the top.",
        "Each member picks a kit, and pays for their own. The cheap kit gives a 70% chance their part goes right. The high kit gives 99% but costs more.",
        "The driver brings their equipped car. A faster car gives better odds, from 70% to 99%. A bigger boot makes the vault larger, up to half again. Damage and a red-hot car take some off.",
        "The job only works if every member's part goes right. Four people at 99% give a high chance, but one weak link lowers the lot.",
        "The vault is random, between £240,000 and £400,000 for every team whatever its rank. Better gear pushes it towards the top. Lucky breaks can make it much bigger: 15% of the time it is half as big again, and 5% of the time it is three times as big.",
        "The take is split four ways equally unless the leader agrees otherwise.",
        "You can only take part in one organised crime every 8 hours, and a failed one counts too. The Gold Shop can clear the wait for 60 gold once 6 hours or less are left. The Brothel's Vera takes 2 hours off.",
        "A riskier job earns more XP."
      ] },
      { tip: "The police car, if you ever find one, makes its driver never fail, halves everyone else's chance of slipping, and pays 1.6 times the vault." }
    ]
  },
  {
    id: "crews",
    title: "Crews",
    blocks: [
      { p: "A crew is a gang with a leader, a colour, a bank and up to 24 members. Only ten crews can exist at once, so a place in one is worth having." },
            { list: [
        "Starting a crew costs £250,000.",
        "To join one, apply on the Crew page and answer the leader's questions (up to five). The leader decides.",
        "Roles are leader, council, enforcer and member.",
        "Any member can pay into the crew bank. The leader and the council can take money out.",
        "The leader has a Ledger tab showing every payment in and out of the crew bank.",
        "The crew colour is the banner on every member's profile.",
        "Crews have their own forum.",
        "Below the leader come the council (at most 3) and the enforcers (at most 6). The leader promotes a member to enforcer, and an enforcer to the council.",
        "The leader can send the same amount to every living member at once from the crew bank. It is all or nothing: if the bank cannot cover every member, nobody is paid. It shows in the ledger."
      ] },
      { p: "Layers. A crew can put up walls: members on the outside, then the enforcers, then the council, then the boss. The leader switches them on in the Crew tab. They take 24 hours to go up, and the warm-up is free and can be cancelled." },
      { list: [
        "While the layers are up, you can only shoot the outer wall: the members. The enforcers can't be shot until every member standing is dead, the council can't be shot until the enforcers are dead too, and the boss can't be shot until the council is dead as well.",
        "A layer only breaks when every man counting in it is dead. An empty layer is passed straight through.",
        "Shoot a man behind a standing layer and the shot backfires: you die instead. This goes for a crew boss too.",
        "Layers cost £250,000 an hour from the crew bank. Miss a payment and the walls fall at once. Switching them on again takes another 24 hours.",
        "With the layers off, or still warming up, everyone in the crew is an open target.",
        "Dead members, new recruits in their first 24 hours, members who died and came back less than 24 hours ago, and anyone under new-player protection or in a safe house do not count towards a wall."
      ] },
      { p: "Betrayal. Trust is everything. Inside a crew you can shoot the rung directly above or below yours: member, enforcer, council, boss." },
      { list: [
        "It costs 100 bullets and always kills. The walls don't apply, and there is no detective or travel.",
        "The crew turns on you in the same moment, so you die too. Both of you lose everything but your gold.",
        "You can't skip a rung, and you can't betray someone under new-player protection or in a safe house.",
        "You can't hire a detective on, or shoot, a man in your own crew on the Whack page. Betrayal is the only way.",
        "You must have been in the crew for 24 hours first. A new recruit, or a member who has just come back from the dead, has to wait.",
        "The crew locks down for 2 hours after the first death. Nobody can betray during a lockdown.",
        "If the boss is one of the two, the crew is finished. A boss who shoots his own council kills himself, and the crew with him."
      ] },
      { p: "Leaving. Walking out costs you." },
      { list: [
        "Leave the hard way and the crew strips you: every gun and every piece of protection you own is taken for good, worn or not, and you drop to 1% health. Your cash, cars, bullets and gold stay with you.",
        "Or ask to be let go. The boss and council can see your request, and if they agree you walk out clean. You can take your request back.",
        "The council can let members and enforcers go. Only the boss can let a council man go. A boss can't leave: he has to disband.",
        "The boss can remove a man cleanly, or throw him out the hard way: the same penalty as walking out. The council can only remove cleanly.",
        "Nobody can leave, be let go or be thrown out during a lockdown."
      ] },
      { p: "Deaths and lockdown. Only being shot dead by a player kills you." },
      { list: [
        "When a member is shot dead, the crew locks down for 2 hours from the first death. More deaths do not add time. Nobody can join, leave or be moved, and the bank is frozen.",
        "Dead members show in red on the crew profile until they come back.",
        "A member who dies and is reborn keeps their place in the crew.",
        "If the boss is shot dead, the crew vanishes: the bank, gear, ledger, forum and chat all go, and a crew place opens up."
      ] }
    ]
  },
  {
    id: "casinos",
    title: "Casinos and Gambling",
    blocks: [
      { p: "Every city has six games. The minimum bet is £100, and the house table limit is £2,500 unless a player owns the casino and changes it." },
      { rows: [
        ["Slot Machines", "Three sevens pays 500 times your bet, and three bars 100 times. Smaller prizes are far more common: two cherries come about once in 9 spins."],
        ["Keno", "Pick your numbers and see how many come up. The top prize is 10,000 times your bet."],
        ["Blackjack", "Beat the dealer without going over 21. The dealer stands on all 17s. A win pays 1 to 1 and blackjack pays 3 to 2. You can split, double (after a split too) and take insurance."],
        ["Roulette", "A single-zero wheel from 0 to 36. A single number pays 36 times."],
        ["Jacks or Better", "Video poker. Five cards are dealt, you keep any and the rest are replaced once. The top prize is 800 times."],
        ["Racetrack", "Back a colour. A colour that pays N times wins a little under 1 race in N, so yellow wins just under 1 in 2 and green just under 1 in 11. The top payout is 11 times."]
      ] },
      { p: "Gambling does not earn XP. It is for money only." },
      { tip: "Luck runs in streaks. Only bet money you can afford to lose." }
    ]
  },
  {
    id: "owners",
    title: "Owning a Casino or Bullet Factory",
    blocks: [
      { p: "Casinos and bullet factories can be owned by players. Owners earn from them, and buy them from the house or from other players." },
      { rows: [
        ["Slots", "£1,000,000"],
        ["Keno", "£1,000,000"],
        ["Blackjack", "£750,000"],
        ["Jacks or Better", "£750,000"],
        ["Roulette", "£500,000"],
        ["Racetrack", "£500,000"]
      ] },
      { list: [
        "A casino's chips are its bankroll. Players bet against the chips, not against the owner's cash, so you stock it with chips.",
        "Prices follow how hard a casino is to bust. A bigger top prize is harder to bust, so it costs more.",
        "A new owner gets a few minutes to stock it before anyone can play.",
        "The owner sets the maximum bet, never lower than £2,500.",
        "If an owner dies, their casinos go back to the house and the chips are paid to their cash."
      ] },
      { p: "A Bullet Factory costs £1,500,000. It makes a batch of 1,500 bullets every 30 minutes, at a steel cost of £1,000 a batch paid from the owner's cash. The owner sets the price per bullet. Melting cars at a factory pays the owner a share of the melt fee." }
    ]
  },
  {
    id: "rackets",
    title: "Rackets",
    blocks: [
      { p: "Rackets are businesses that earn you money by the hour. Each one uses up Criminal Influence while it runs, so you have to choose which to keep. Takings build up to 72 hours' worth until you collect them. A racket pays 5% more for every rank you are above the rank it opens at, up to 50% more." },
      { rows: [
        ["Numbers Racket", "rank 3 · from £75 an hour · influence 1"],
        ["Milk Round Racket", "rank 4 · from £160 an hour · influence 2"],
        ["Shopkeeper Protection", "rank 6 · from £270 an hour · influence 3"],
        ["Loan Sharking", "rank 8 · from £400 an hour · influence 4"],
        ["Illegal Bookmaking", "rank 10 · from £660 an hour · influence 6"],
        ["Dock Levy", "rank 12 · from £960 an hour · influence 8"]
      ] },
      { p: "Your Criminal Influence grows with rank: 2 up to rank 3, then 4 at Crook, 6 at Villain, 7 at Gunman, 9 at Gangster, 11 at Boss, 13 at Respected Boss, 15 at Crime Boss, 16 at Notorious Boss, 18 at Crime Baron and 20 at the top." },
      { tip: "Takings stop building after 72 hours, so collect before then. Takings must be collected in the city where the racket was started." }
    ]
  },
  {
    id: "trading",
    title: "Trading: Marketplace, Escrow and the Auction House",
    blocks: [
      { p: "Players trade in three ways. Money that moves between players carries a 10% fee." },
      { rows: [
        ["Marketplace", "Buy and sell gold. A listing holds your gold until it sells, and buyers take whole batches."],
        ["Escrow", "A safe two-person trade. Both players put their goods in (cash, gold, cars, casinos or witness statements). Each locks, then both agree, and the trade goes through together. If it is not finished in 30 minutes, it is called off."],
        ["Auction House", "Sell cars and found items, such as witness statements, casinos and bullet factories. It has Cars, Items and Live Auction tabs."]
      ] },
      { p: "Auction House fees: listing costs 1% of the price (at least £50, or 1 gold when priced in gold). It is paid up front and is not refunded. Cash sales also carry a 10% sale tax. Gold sales have no sale tax. A seller picks cash or gold, and every bid is in that currency." },
      { p: "Casinos and bullet factories are sold at the live auction only. Lots go up one at a time. There is a short introduction, then about a minute of bidding that gets 20 seconds longer whenever someone bids near the end. A bidder's money is held when they bid and returned if they are outbid. The auction only moves on while someone has the Live Auction tab open, and a lot on the block cannot be taken back." }
    ]
  },
  {
    id: "brothel",
    title: "The Brothel and Gold Perks",
    blocks: [
      { p: "The Brothel is a gold shop for short boosts. Each hostess sells one perk for 20 gold, then needs a rest before she can be booked again." },
      { rows: [
        ["Dolly", "Crime and auto theft waits at half length for 1 hour."],
        ["Maisie", "Gym sessions cost half the energy for 1 hour."],
        ["Vera", "Takes 2 hours off your Organised Crime wait."],
        ["Violet", "Fills your energy to the top."]
      ] }
    ]
  },
  {
    id: "speakeasy",
    title: "The Speakeasy",
    blocks: [
      { p: "Every city has a hidden bar run by Eddie the barman. Open the Speakeasy, tap Eddie at the bar, then swipe through his drinks. Eddie only serves from 6pm till 2am, your own local time (the time on your phone or computer). You cannot drink while you are in jail." },
      { p: "Every drink gives a boost to one part of the game for a while. The dearer the drink, the longer it lasts. Cash prices go up with your rank; the two best drinks cost gold, a little more at higher ranks. A boost keeps working after the bar shuts." },
      { rows: [
        ["Prison Brew", "Breaking players out of jail +10% · lasts 30 minutes · one an hour"],
        ["Mother's Ruin", "Auto theft chance +10%, even past the 50% cap (up to 60%) · lasts 30 minutes · one an hour"],
        ["Dutch Courage", "Crimes pay 25% more · lasts 45 minutes · one every 2 hours"],
        ["Smuggler's Tipple", "Border heat from crossing is halved · lasts 45 minutes · one every 2 hours"],
        ["Single Malt", "Crimes give 15% more XP · lasts 1 hour · one every 3 hours"],
        ["Fighter's Brandy", "Gym training gives 20% more XP · lasts 1 hour · one every 3 hours"],
        ["Merchant's Port", "Bootlegging and smuggling sales pay 10% more · lasts 45 minutes · 5 to 20 gold"],
        ["The Big Night", "Double the chance of finding items on crimes · lasts 2 hours · 10 to 25 gold"]
      ] },
      { p: "Eddie also hears everything. Pay him for the word on the street and he might tell you where the next booze or tobacco spike is, who has been seen in which city, or how busy town is tonight. One tip every 15 minutes." },
      { tip: "Each drink has its own wait, so you can have a few different ones together. Pick the drinks that suit what you are about to do." }
    ]
  },
  {
    id: "social",
    title: "Mail, Chat, Forums and Friends",
    blocks: [
      { rows: [
        ["Mailbox", "Letters from the game and other players. You can save mail, block people, and reply."],
        ["Chat", "The global chat. Anyone can report a line, and staff look at the reported ones."],
        ["Forums", "Public talk. There are limits to stop spam: at least 5 seconds between posts, 3 new topics and 12 posts in total every 10 minutes."],
        ["Friends", "Send friend requests from a profile. Accept or decline one straight from the letter in your mailbox, or in the Friends tab."],
        ["Profiles", "Add a picture, a quote and a status. You choose what others can see."],
        ["Find Player and Users Online", "Look people up, and see who is playing right now."],
        ["Graveyard", "Where dead players are remembered. Leave a comment on a grave."]
      ] },
      { p: "Staff come in three kinds. Help Desk Operators answer tickets. Moderators also handle bans and reports. Admins can do everything." }
    ]
  },
  {
    id: "help",
    title: "Help, Safety and Referrals",
    blocks: [
      { list: [
        "Stuck, or found a bug? Open a ticket on the Help Desk. Do not exploit bugs.",
        "You can appeal a ban through the Help Desk.",
        "One account per person. Never share your password, and no admin will ever ask for it.",
        "Players on the same connection (the same Wi-Fi or home network) cannot do things together that earn XP or move money: bank transfers, escrow, marketplace and auction deals, organised crime, busts, whacks, shootouts, bounties, or sitting at the same poker table. They can still share a crew, chat, send mail and be friends. If you live with another player, message the staff.",
        "Forgot your password? Use the Lost Password link on the sign-in page. You will be e-mailed a one-hour link.",
        "Invite a friend and earn 25 gold when they have verified their e-mail, played on 7 different days, reached Crook and finished an Organised Crime. You can earn up to 5 rewards in a calendar month."
      ] },
      { p: "The Stock Market is still to come." }
    ]
  },
    {
    id: "tips",
    title: "Tips for New Players",
    blocks: [
      { list: [
        "Practise one crime until the bar is full, then move up. Your chance only grows by trying it.",
        "Spend your energy. A full tank does not refill.",
        "Bank your spare cash. Dying wipes everything but gold.",
        "Train Stamina early. It makes every job cheaper.",
        "Keep your best car in the garage until you need it.",
        "Learn the booze spikes and plan your routes around them.",
        "Find a good crew. They are rare and valuable.",
        "Do an Organised Crime every 8 hours."
      ] }
    ]
  }
];

const GOLD = "#e4c04d";
const LINE = "#6b5d3a";
const bar: CSSProperties = {
  padding: "6px 8px",
  textAlign: "center",
  fontFamily: "Georgia, serif",
  fontSize: 15,
  color: "#f7efdb",
  background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
  border: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0",
  textShadow: "0 1px 2px #000"
};

function BlockView({ b }: { b: Block }) {
  if ("p" in b) return <p style={{ margin: "0 0 8px" }}>{b.p}</p>;
  if ("list" in b) {
    return (
      <ul style={{ margin: "0 0 8px", paddingLeft: 18 }}>
        {b.list.map((t, i) => (
          <li key={i} style={{ margin: "0 0 4px" }}>
            {t}
          </li>
        ))}
      </ul>
    );
  }
  if ("rows" in b) {
    return (
      <div style={{ margin: "0 0 8px", border: `1px solid #3d4a41`, background: "#171d1a" }}>
        {b.rows.map(([k, v], i) => (
          <div
            key={i}
            style={{ padding: "5px 8px", borderTop: i === 0 ? 0 : "1px solid #2a342d", fontSize: 12.5, lineHeight: 1.4 }}
          >
            <span style={{ color: "#f0dfa8", fontWeight: 700 }}>{k}</span>
            <span style={{ color: "#b7ad93" }}> — {v}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div style={{ margin: "0 0 8px", padding: "6px 8px", borderLeft: `3px solid ${GOLD}`, background: "#232b21", fontSize: 12.5, lineHeight: 1.45 }}>
      <strong style={{ color: GOLD }}>Tip: </strong>
      {b.tip}
    </div>
  );
}
export default function Guide() {
  const { go } = useGame();
  const isApp = useIsApp();
  return isApp ? <GuideApp chapters={CHAPTERS} onBack={() => go("Home")} /> : <GuidePage />;
}

function GuidePage() {
  const [open, setOpen] = useState<string | null>(null);
  const jump = useRef<string | null>(null);

  function openChapter(id: string) {
    jump.current = id;
    setOpen(id);
  }

  // Scroll to a chapter once it has opened, so the heading lands at the top.
  useEffect(() => {
    if (!jump.current || open !== jump.current) return;
    const el = document.getElementById(`guide-${jump.current}`);
    jump.current = null;
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [open]);

  return (
    <div style={{ width: "100%", maxWidth: 560, margin: "0 auto", minWidth: 0 }}>
      <div style={bar}>Rumrunners Guide</div>
      <div style={{ border: `1px solid ${LINE}`, borderTop: 0, background: "#1f2a25", padding: "8px 10px", fontSize: 12.5, lineHeight: 1.5, color: "#c9bfa6" }}>
        Everything you need to know about the game, from your first crime to running a casino. Tap a chapter to open it.
        <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("rr:opening"))}
            style={{ padding: "6px 12px", border: "1px solid #b0904a", borderRadius: 8, background: "linear-gradient(180deg, #8a7038, #4d3d1c)", color: "#f7efdb", fontFamily: "Georgia, serif", fontSize: 13, cursor: "pointer" }}
          >
            ▶ Watch the opening scene
          </button>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("rr:trailer"))}
            style={{ padding: "6px 12px", border: "1px solid #e4c04d", borderRadius: 8, background: "linear-gradient(180deg, #c99a32, #6f5b2c)", color: "#fff7dc", fontFamily: "Georgia, serif", fontSize: 13, cursor: "pointer" }}
          >
            🎬 Watch the Racket Pass trailer
          </button>
        </div>
      </div>

      <div style={{ border: `1px solid ${LINE}`, borderTop: 0, borderRadius: "0 0 9px 9px", background: "#1a221e", padding: 6 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
          {CHAPTERS.map((c, n) => (
            <button
              key={c.id}
              type="button"
              onClick={() => openChapter(c.id)}
              style={{
                textAlign: "left",
                padding: "5px 7px",
                border: open === c.id ? "1px solid #f0dfa8" : "1px solid #3d4a41",
                background: open === c.id ? "linear-gradient(180deg, #6f5b2c, #3f3318)" : "#171d1a",
                color: open === c.id ? "#f7efdb" : "#d4cab2",
                fontSize: 11.5,
                lineHeight: 1.25,
                cursor: "pointer"
              }}
            >
              <span style={{ color: GOLD }}>{n + 1}. </span>
              {c.title}
            </button>
          ))}
        </div>
      </div>

      {CHAPTERS.map((c, n) => {
        const on = open === c.id;
        return (
          <div key={c.id} id={`guide-${c.id}`} style={{ marginTop: 6, scrollMarginTop: 8 }}>
            <button
              type="button"
              onClick={() => setOpen(on ? null : c.id)}
              aria-expanded={on}
              style={{
                display: "flex",
                width: "100%",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "6px 10px",
                border: `1px solid ${LINE}`,
                borderRadius: on ? "9px 9px 0 0" : 9,
                background: "linear-gradient(180deg, #8a7038, #4d3d1c)",
                color: "#f7efdb",
                fontFamily: "Georgia, serif",
                fontSize: 13.5,
                textAlign: "left",
                cursor: "pointer"
              }}
            >
              <span>
                {n + 1}. {c.title}
              </span>
              <span style={{ fontSize: 14, marginLeft: 8 }}>{on ? "−" : "+"}</span>
            </button>
            {on && (
              <div style={{ border: `1px solid ${LINE}`, borderTop: 0, borderRadius: "0 0 9px 9px", background: "#1f2a25", padding: "8px 10px", fontSize: 13, lineHeight: 1.5 }}>
                {c.blocks.map((b, i) => (
                  <BlockView key={i} b={b} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
