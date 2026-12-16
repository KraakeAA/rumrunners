import type { ReactNode } from "react";
import SimplePage from "@/components/SimplePage";

// Put a real contact email between the quote marks to show it on this page.
const CONTACT_EMAIL = "";
const UPDATED = "16 December 2026";

function H({ children }: { children: ReactNode }) {
  return (
    <h2 style={{ margin: "16px 0 4px", fontFamily: "Georgia, serif", fontSize: 15, color: "#e4c04d", fontWeight: 400 }}>
      {children}
    </h2>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p style={{ margin: "6px 0 0" }}>{children}</p>;
}

function Li({ children }: { children: ReactNode }) {
  return <li style={{ margin: "3px 0" }}>{children}</li>;
}

export default function Privacy() {
  return (
    <SimplePage title="Privacy Policy">
      <p style={{ marginTop: 0, color: "#b7ad93", fontSize: 12 }}>Last updated {UPDATED}</p>
      <P>
        This page explains what Rumrunners (&ldquo;we&rdquo;) does with your personal information, in plain English.
        Rumrunners is a game for players aged 17 and over.
      </P>

      <H>1. What we collect</H>
      <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
        <Li>Your email address, which you give us when you sign up.</Li>
        <Li>Your password. We never store it as you typed it. We keep a scrambled version (a hash) that cannot be turned back into your password.</Li>
        <Li>Your username and everything you do in the game: your money, cars, crimes, crew, trades and so on.</Li>
        <Li>What you write: forum posts, letters to other players, crew messages, Help Desk tickets, reports and suggestions.</Li>
        <Li>When you were last online, so the Users Online list works.</Li>
      </ul>
      <P>
        To stop people running more than one account, we keep a record of the IP addresses you play from and the devices you
        play on. Each browser is given a random ID in a cookie, and we note what kind of device and browser it is (for example
        &ldquo;iPhone &middot; Safari&rdquo;). We also keep a &ldquo;fingerprint&rdquo; of your browser: a code worked out from
        technical details such as your screen size, graphics chip, fonts and timezone. Only our admins can see this, and we use
        it only to keep the game fair.
      </P>

      <H>2. Why we use it</H>
      <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
        <Li>To run your account and the game you signed up to play. This is the main reason, and the legal basis for it is that we need it to provide the game to you.</Li>
        <Li>To keep the game safe and fair, for example to stop cheating, bots and abuse, and to look into reports. The legal basis is our legitimate interest in running a safe game.</Li>
        <Li>To follow the law, if we are legally required to.</Li>
      </ul>
      <P>We do not use your information for advertising, and we do not sell it.</P>

      <H>3. Who can see it</H>
      <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
        <Li>Other players can see your username, rank, stats and anything you post publicly. They cannot see your email address.</Li>
        <Li>Our admins and staff can see your account details when they need to, for example to answer a ticket or deal with a report.</Li>
        <Li>
          Letters you send to or receive from other players are not public, but our moderators and admins can read them to look into
          reports of scams, threats, cheating or abuse. Every time they do, it is recorded, and only senior staff can see that record.
        </Li>
        <Li>Our hosting provider, Railway, stores the game&rsquo;s database and runs its servers for us. It only handles your information to provide that service.</Li>
      </ul>
      <P>We do not share your information with advertisers or data brokers. If the law or a court makes us hand something over, we will do so.</P>

      <H>4. Cookies</H>
      <P>
        We use two cookies. One keeps you signed in. The other holds a random ID for your device, used only to stop people running
        more than one account. The game needs both. We do not use advertising cookies, and we do not use analytics.
      </P>

      <H>5. How long we keep it</H>
      <P>
        We keep your information for as long as your account exists. When you delete your account, your account and the game
        records attached to it are erased.
      </P>

      <H>6. Your rights</H>
      <P>Under UK data protection law you can ask us to:</P>
      <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
        <Li>show you the information we hold about you;</Li>
        <Li>correct anything that is wrong;</Li>
        <Li>delete your information;</Li>
        <Li>limit how we use it, or object to how we use it;</Li>
        <Li>give you a copy of it in a usable form.</Li>
      </ul>
      <P>
        To delete your account yourself, open your Character, go to Settings and choose &ldquo;Delete my account&rdquo;. For anything
        else, send a ticket through the Help Desk in the game
        {CONTACT_EMAIL ? (
          <>
            {" "}
            or email{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: "#e4c04d" }}>
              {CONTACT_EMAIL}
            </a>
          </>
        ) : null}
        . We will reply within one month.
      </P>
      <P>
        If you are unhappy with how we have handled your information, you can complain to the Information Commissioner&rsquo;s
        Office at ico.org.uk.
      </P>

      <H>7. Age</H>
      <P>
        Rumrunners is for people aged 17 and over. If we find out that someone younger has an account, we will close it and erase
        their information.
      </P>

      <H>8. Changes</H>
      <P>
        If we change this policy in a way that matters, we will post it on the Updates page in the game. The date at the top shows
        when it was last changed.
      </P>
    </SimplePage>
  );
}
