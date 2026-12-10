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
  "bccto.me", "ephemail.net", "temporary-mail.net", "tempmailaddress.com", "vomoto.com", "wegwerfmail.de", "wegwerfmail.net",
  "guerrillamail.info", "guerrillamail.us", "10minutemail.org", "10minemail.com", "20mail.it", "airmail.cc", "anonymail.org",
  "tempm.com", "temp-mail.com", "temp-mail.ru", "tempmail.dev", "tempmail.plus", "tempmail.email", "tempmailer.com",
  "mail.tm", "mailsac.com", "mailpoof.net", "mailtemp.net", "mail7.io", "mailbox92.biz", "mailexpire.com", "mailmoat.com",
  "mailmetrash.com", "mailnator.com", "mailzilla.com", "mohmal.in", "mohmal.tech", "mvrht.net", "nowmymail.com",
  "one-time.email", "onetimemail.org", "quickinbox.com", "receiveee.com", "relay.firefox.com", "simplelogin.com",
  "spam.la", "spamavert.com", "spambog.com", "spamfree24.org", "spamhereplease.com", "spamify.com", "spaml.com",
  "temp-inbox.com", "tempinbox.co.uk", "throwam.com", "throwawayemailaddress.com", "trashmail.io", "trashmail.me",
  "trashmail.org", "trbvm.com", "wh4f.org", "yomail.info", "zetmail.com", "zoemail.org", "emailfake.com", "email-temp.com",
  "emailtemporanea.net", "emailtemporar.ro", "etranquil.com", "fakemailbox.com", "filzmail.com", "freemail.ms",
  "gmailnator.com", "gmailom.co", "guerrillamail.xyz", "haltospam.com", "hidemail.de", "hulapla.de", "ihateyoualot.info",
  "incognitomail.com", "instant-mail.de", "mailinater.com", "mailde.de", "mailtrash.net", "mbox.re", "mintemail.net",
  "my10minutemail.com", "myspaceinc.com", "nepwk.com", "nwytg.net", "objectmail.com", "pjjkp.com", "plexolan.de",
  "privatdemail.net", "proxymail.eu", "putthisinyouremail.com", "safetymail.info", "sneakemail.com", "sofort-mail.de",
  "soodonims.com", "supermailer.jp", "tafmail.com", "tagyourself.com", "temporaryemail.net", "thankyou2010.com",
  "tilien.com", "tmailinator.com", "trash2009.com", "trashymail.com", "tyldd.com", "uggsrock.com", "veryrealemail.com",
  "wuzup.net", "xagloo.com", "yepmail.net", "yuurok.com", "zippymail.info", "inbox.testmail.app", "tempail.net",
  "fexpost.com", "fexbox.org", "fexbox.ru", "mailbox.in.ua", "ezztt.com", "1secmail.com", "1secmail.net", "1secmail.org",
  "esiix.com", "wwjmp.com", "xojxe.com", "yoggm.com", "kzccv.com", "qiott.com", "vjuum.com", "laafd.com", "txcct.com",
  "cheaphub.net", "cmail.net", "mailinator.net", "mailinator2.com", "binkmail.com", "bobmail.info", "chammy.info",
  "devnullmail.com", "letthemeatspam.com", "nospamfor.us", "reallymymail.com", "safe-mail.net", "sendspamhere.com",
  "sharedmailbox.org", "spoofmail.de", "streetwisemail.com", "suremail.info", "thisisnotmyrealemail.com", "zehnminuten.de",
  "altmail.kr"
]);

export function isDisposable(email: string): boolean {
  const domain = (email.split("@")[1] ?? "").trim().toLowerCase().replace(/\.$/, "");
  // Also catches sub-domains, e.g. "anything.yopmail.com".
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    if (DISPOSABLE.has(parts.slice(i).join("."))) return true;
  }
  return false;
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
