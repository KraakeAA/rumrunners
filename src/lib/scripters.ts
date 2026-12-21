// The Sewer: where accounts the game thinks are run by a script are put. Safe to import anywhere (no database code).
// A first offence in 7 days is 30 minutes and can be bailed by passing the two human checks. After that the full time is served.
export const SCRIPT_JAIL_REASON = "Possible scripter";
export const FIRST_SENTENCE_SECONDS = 30 * 60;
export const REPEAT_SENTENCE_SECONDS = 24 * 60 * 60;
