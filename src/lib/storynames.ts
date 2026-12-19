// Story characters from the Missions who live in the game as real, computer-run accounts.
// Mission jobs are done to them on the normal pages: pay them from the Local Bank, bust them on the Jail page,
// shoot them from the Whack page. This file has no imports so anything (npc.ts, sign-up, missions) can use it.

export type StoryRole = "pay" | "prisoner" | "boss";

export type StoryNpc = {
  username: string; // their account name in the game
  name: string; // the name the mission uses
  role: StoryRole;
  city: string;
  picture: string | null;
  quote: string;
  security?: number; // prisoners only: how tightly they are locked up
};

export const STORY_PRISON_REASON = "Set up on the Hartigan job";

export const STORY_NPCS: StoryNpc[] = [
  {
    username: "Solly_Brandt",
    name: "Solly Brandt",
    role: "pay",
    city: "Birmingham",
    picture: "/images/missions/solly.webp",
    quote: "Everything has a price. Most things have two."
  },
  {
    username: "Inspector_Crane",
    name: "Inspector Crane",
    role: "pay",
    city: "London",
    picture: "/images/missions/crane.webp",
    quote: "Flying Squad. I don't take bribes. I accept donations."
  },
  {
    username: "Tommy_Hartigan",
    name: "Tommy Hartigan",
    role: "prisoner",
    city: "London",
    picture: null,
    quote: "Tell Aunt Nell I'm eating my greens.",
    security: 1
  },
  {
    username: "Fingers_Hartigan",
    name: "Fingers Hartigan",
    role: "prisoner",
    city: "London",
    picture: null,
    quote: "Give me a hairpin and ten minutes.",
    security: 2
  },
  {
    username: "Lenny_Hartigan",
    name: "Lenny Hartigan",
    role: "prisoner",
    city: "London",
    picture: null,
    quote: "Somebody sold us out. I'll find out who.",
    security: 3
  },
  {
    username: "Big_Mick_Hartigan",
    name: "Big Mick Hartigan",
    role: "prisoner",
    city: "London",
    picture: "/images/missions/mick.webp",
    quote: "They needed six screws to put me in here.",
    security: 4
  },
  {
    username: "Knuckles_Malone",
    name: "Knuckles Malone",
    role: "boss",
    city: "Liverpool",
    picture: null,
    quote: "The docks are mine. Ask anyone. Ask them nicely."
  },
  {
    username: "Jem_Tallis",
    name: "Jem Tallis",
    role: "boss",
    city: "London",
    picture: null,
    quote: "Mr Blackwood pays me to stand at the gate. I'm very good at standing."
  },
  {
    username: "Arthur_Blackwood",
    name: "Arthur Blackwood",
    role: "boss",
    city: "London",
    picture: "/images/missions/blackwood.webp",
    quote: "Everybody haggles."
  },
  {
    username: "Don_Moretti",
    name: "Don Salvatore Moretti",
    role: "pay",
    city: "London",
    picture: "/images/missions/moretti.webp",
    quote: "Family first. Business second. Forgiveness never."
  }
];

export const STORY_NAMES = STORY_NPCS.map((s) => s.username);

const lower = (s: string) => s.trim().toLowerCase();

// The game name for a mission name, e.g. "Solly Brandt" -> "Solly_Brandt".
export function storyUsername(name: string): string {
  return STORY_NPCS.find((s) => s.name === name)?.username ?? name.trim().replace(/\s+/g, "_");
}

export function storyNpc(username: string): StoryNpc | undefined {
  const want = lower(username);
  return STORY_NPCS.find((s) => lower(s.username) === want);
}

export const isStoryName = (username: string) => storyNpc(username) !== undefined;
