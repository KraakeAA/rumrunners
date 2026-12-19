// Mission 2, The Ledger: the three debts Solly sends you to collect in Birmingham. Server only: the choices that work are kept here and
// never sent to the browser (only the labels are). A wrong choice costs nothing and doesn't reset the other debts, so you can try again.
// The money belongs to Solly and never touches your cash. Only Nell's £1,500 (paid at the Local Bank) comes out of your pocket.

export type Debt = {
  id: string;
  name: string;
  due: number;
  location: string;
  prompt: string;
  choices: { label: string; message: string; ok?: boolean }[];
};

export const DEBTS: Debt[] = [
  {
    id: "pike",
    name: "Ed Pike",
    due: 24,
    location: "Digbeth billiard hall",
    prompt: "Pike grins at his mates. \"Go on then. Tell them what I owe.\"",
    choices: [
      { label: "Bargain over the amount", message: "He starts a sweepstake on how low you'll go." },
      { label: "Call his bluff", message: "\"Shall I read the rest of your account out loud, Ed?\" The grin goes. He pays up.", ok: true },
      { label: "Offer his mate a tip", message: "His mate pockets nothing and shouts the offer across the hall." }
    ]
  },
  {
    id: "bell",
    name: "May Bell",
    due: 36,
    location: "Bull Ring market",
    prompt: "\"Last winter his runner lost my receipt. I nearly paid twice. What do I get in writing?\"",
    choices: [
      { label: "Offer a signed receipt and a witness", message: "May calls over the next stallholder. You sign both copies and she counts out the money.", ok: true },
      { label: "Demand it in front of her customers", message: "May folds her arms. \"Paper first.\"" },
      { label: "Offer to slip her a few bob", message: "\"I want proof, love. Not a favour.\"" }
    ]
  },
  {
    id: "ward",
    name: "Alf Ward",
    due: 60,
    location: "Canal warehouse",
    prompt: "The porter guards the stairs. \"Mr Ward's out.\" Upstairs, a chair scrapes.",
    choices: [
      { label: "Arrange an appointment", message: "The porter offers you next Christmas." },
      { label: "Threaten to tell Alf", message: "\"You'll have to find him first.\"" },
      { label: "Promise the porter a tip from your cut", message: "He steps aside. Ward sees Solly's book and hands you the full sixty.", ok: true }
    ]
  }
];
