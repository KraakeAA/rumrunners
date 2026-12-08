// Throw-away e-mail services. Sign-ups with these addresses are refused.
const DISPOSABLE = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamail.biz", "guerrillamail.de",
  "sharklasers.com", "grr.la", "guerrillamailblock.com", "pokemail.net", "spam4.me", "10minutemail.com", "10minutemail.net",
  "10minutemail.co.uk", "20minutemail.com", "tempmail.com", "temp-mail.org", "temp-mail.io", "tempmail.net", "tempmailo.com",
  "tempr.email", "throwawaymail.com", "trashmail.com", "trashmail.net", "trashmail.de", "trash-mail.com", "yopmail.com",
  "yopmail.net", "yopmail.fr", "cool.fr.nf", "jetable.fr.nf", "nospam.ze.tc", "nomail.xl.cx", "mega.zik.dj", "speed.1s.fr",
  "courriel.fr.nf", "moncourrier.fr.nf", "monemail.fr.nf", "monmail.fr.nf", "getnada.com", "nada.email", "dispostable.com",
  "maildrop.cc", "mailnesia.com", "mailcatch.com", "mintemail.com", "mohmal.com", "emailondeck.com", "fakeinbox.com",
  "fakemail.net", "fakemailgenerator.com", "getairmail.com", "mytemp.email", "mt2015.com", "burnermail.io", "anonbox.net",
  "discard.email", "discardmail.com", "discardmail.de", "spamgourmet.com", "mailforspam.com", "spambox.us", "spamex.com",
  "inboxbear.com", "inboxkitten.com", "tmail.ws", "tmpmail.org", "tmpmail.net", "mailtemp.info", "emltmp.com", "luxusmail.org",
  "dropmail.me", "33mail.com", "harakirimail.com", "mailnull.com", "meltmail.com", "mytrashmail.com", "owlymail.com",
  "rmqkr.net", "sogetthis.com", "tempinbox.com", "tempail.com", "tempemail.net", "mailtothis.com", "email-fake.com",
  "crazymailing.com", "armyspy.com", "cuvox.de", "dayrep.com", "einrot.com", "fleckens.hu", "gustr.com", "jourrapide.com",
  "rhyta.com", "superrito.com", "teleworm.us", "mailpoof.com", "spamdecoy.net", "linshiyouxiang.net", "moakt.com",
  "bccto.me", "ephemail.net", "temporary-mail.net", "tempmailaddress.com", "vomoto.com", "wegwerfmail.de", "wegwerfmail.net"
]);

export function isDisposable(email: string): boolean {
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  return DISPOSABLE.has(domain);
}

// The address with the tricks removed: lower case, "+tag" dropped, and dots dropped for Gmail.
// "J.Smith+rr@googlemail.com" and "jsmith@gmail.com" give the same key.
export function emailKeyOf(email: string): string {
  const [localRaw, domainRaw] = email.trim().toLowerCase().split("@");
  let domain = domainRaw ?? "";
  let local = (localRaw ?? "").split("+")[0];
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}
