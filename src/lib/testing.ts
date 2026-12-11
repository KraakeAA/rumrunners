// Testing switch. Set NEXT_PUBLIC_FREE_ENERGY=true on Railway to give everyone unlimited energy for jobs.
// Remove the variable (or set it to anything else) to turn it off.
export const FREE_ENERGY = process.env.NEXT_PUBLIC_FREE_ENERGY === "true";

// Testing switch for organised crime. Set NEXT_PUBLIC_FREE_OC_RESET=true on Railway and the Gold Shop's
// "Reset Organised Crime Timer" costs nothing and works at any time. Remove the variable to turn it off.
export const FREE_OC_RESET = process.env.NEXT_PUBLIC_FREE_OC_RESET === "true";

// Testing switch for travel. Set NEXT_PUBLIC_FREE_TRAVEL_RESET=true on Railway and the Gold Shop's
// "Reset Travel Timer" costs nothing. Remove the variable to turn it off (it then costs 10 gold).
export const FREE_TRAVEL_RESET = process.env.NEXT_PUBLIC_FREE_TRAVEL_RESET === "true";

// Testing switch for cash. Set NEXT_PUBLIC_TESTER_MONEY=true on Railway and the Local Bank page shows a
// "Tester cash" button that gives £100,000,000,000 a press, once every 10 minutes. Remove the variable to turn it off.
export const TESTER_MONEY = process.env.NEXT_PUBLIC_TESTER_MONEY === "true";
export const TESTER_MONEY_AMOUNT = 100_000_000_000;
export const TESTER_MONEY_COOLDOWN_SECONDS = 600;

// Testing switch for gear. Set NEXT_PUBLIC_TESTER_GEAR=true on Railway and everyone can buy and equip any gun or
// protection with no Gymnasium Strength requirement. Remove the variable to turn it off.
export const TESTER_GEAR = process.env.NEXT_PUBLIC_TESTER_GEAR === "true";

// Testing switch for Whack. Set NEXT_PUBLIC_WHACK_OFF=true on Railway and nobody can hire a detective or shoot anyone.
// Remove the variable to turn Whack back on.
export const WHACK_OFF = process.env.NEXT_PUBLIC_WHACK_OFF === "true";
