// Testing switch. Set NEXT_PUBLIC_FREE_ENERGY=true on Railway to give everyone unlimited energy for jobs.
// Remove the variable (or set it to anything else) to turn it off.
export const FREE_ENERGY = process.env.NEXT_PUBLIC_FREE_ENERGY === "true";

// Testing switch for organised crime. Set NEXT_PUBLIC_FREE_OC_RESET=true on Railway and the Gold Shop's
// "Reset Organised Crime Timer" costs nothing and works at any time. Remove the variable to turn it off.
export const FREE_OC_RESET = process.env.NEXT_PUBLIC_FREE_OC_RESET === "true";
