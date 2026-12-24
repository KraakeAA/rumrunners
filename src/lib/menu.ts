// The game menu, used by the menu bar on the pages that sit outside the game
// screen (profiles, users online).
export const MENU_GROUPS = [
  {
    title: "Main",
    items: [
      "Home", "Daily Rewards", "Profile", "Statistics",
      "Cities", "Users Online", "Find Player", "Updates",
      "Daily Herald", "Guide", "Suggestion Box", "Help Desk",
      "Terms of Service", "Full Site", "Logout"
    ]
  },
  {
    title: "Messaging",
    items: [
      "Forums", "Game Room", "Crew", "Game", "Classifieds",
      "Off Topic", "Chat", "Polls", "Mailbox", "Saved Mail", "Send Letter", "Discord"
    ]
  },
  {
    title: "Campaign",
    items: [
      "Missions", "Assignments", "Crimes", "Auto Theft",
      "Bootlegging", "Smuggling", "Organised Crime", "Rackets",
      "Crew", "Gymnasium", "Whack", "Hitlist", "Search"
    ]
  },
  {
    title: "Resources",
    items: [
      "Local Bank", "Store", "Bullet Factory", "Gold", "Racket Pass",
      "Marketplace", "Auction House", "Escrow", "Stock Market"
    ]
  },
  {
    title: "Casino",
    items: [
      "Blackjack", "Roulette", "Slot Machines", "Poker Rooms",
      "Jacks or Better", "Keno", "Racetrack", "Plinko", "Sportsbook"
    ]
  },
  {
    title: "Services",
    items: [
      "Travel", "Cars", "Hospital", "Jail",
      "Safe House", "Brothel", "Speakeasy", "Graveyard"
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
