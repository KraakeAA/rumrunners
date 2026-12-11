// Shows a string of digits with thousands commas while it is typed: "2000000" becomes "2,000,000".
export const commas = (digits: string): string => digits.replace(/[^0-9]/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
