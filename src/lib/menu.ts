// The game menu, used by the menu bar on the pages that sit outside the game
// screen (profiles, users online).
export const MENU_GROUPS = [
  {
    title: "Main",
    items: [
      "Home", "Updates", "Suggestion Box", "Daily Herald",
      "Guide", "Terms of Service", "Find Player", "Help Desk",
      "Profile", "Cities", "Statistics", "Users Online",
      "Full Site", "Logout"
    ]
  },
  {
    title: "Messaging",
    items: [
      "Forums", "Crew", "Game", "Classifieds",
      "Off Topic", "Chat", "Polls", "Mailbox", "Saved Mail", "Send Letter", "Discord"
    ]
  },
  {
    title: "Campaign",
    items: [
      "Auto Theft", "Bootlegging", "Crew", "Crimes",
      "Graveyard", "Gymnasium", "Whack", "Hitlist",
      "Organised Crime", "Rackets", "Search", "Smuggling", "Missions", "Assignments"
    ]
  },
  {
    title: "Resources",
    items: [
      "Daily Rewards", "Bullet Factory", "Store", "Escrow", "Gold", "Racket Pass",
      "Marketplace", "Auction House", "Hospital", "Jail", "Safe House", "Local Bank",
      "Stock Market", "Travel", "Cars", "Brothel", "Speakeasy"
    ]
  },
  {
    title: "Casino",
    items: [
      "Blackjack", "Keno",
      "Racetrack", "Roulette", "Slot Machines", "Jacks or Better", "Poker Rooms", "Plinko", "Sportsbook"
    ]
  }
];

// Where a menu item goes when you pick it from outside the game screen.
export function menuHref(item: string): string {
  if (item === "Logout") return "/logout";
  if (item === "Profile") return "/profile-edit";
  if (item === "Users Online") return "/users-online";
  if (item === "Full Site" || item === "Home") return "/";
  return `/?go=${encodeURIComponent(item)}`;
}
