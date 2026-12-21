"use client";

import { useState, type CSSProperties } from "react";

// A short guide for the staff, at the top of the Admin page. Plain words, closed until tapped.
const head: CSSProperties = { color: "#f1d58a", fontWeight: 700, fontSize: 12, marginTop: 10, marginBottom: 2 };
const text: CSSProperties = { color: "#d8ceb2", fontSize: 11, lineHeight: 1.45, marginBottom: 4 };
const list: CSSProperties = { margin: "2px 0 4px 16px", padding: 0 };

export default function AdminGuide() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ border: "1px solid #6b5d3a", background: "#1a1812", padding: 8, marginBottom: 8, fontSize: 12, color: "#e8dcc0" }}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={{ background: "none", border: 0, padding: 0, color: "#f1d58a", fontWeight: 700, cursor: "pointer", fontSize: 12 }}>
        {open ? "▾" : "▸"} Staff guide: how this page works
      </button>
      {open && (
        <div style={{ marginTop: 6 }}>
          <div style={head}>Who can do what</div>
          <div style={text}>
            Moderators can look players up, ban and unban, revive, release from jail, send letters, remove an e-mail, free someone from the Sewer, and let two players on the same connection play together. Admins can do everything else on a player (money, rank, rename, remove, verify an e-mail). Only the head administrator can see the staff activity log, change the admin limits, or wipe the saved addresses. Everything staff do is recorded in the log.
          </div>

          <div style={head}>Finding a player</div>
          <div style={text}>Type the name and press Find. Tap a name anywhere on this page (a flag, a shared address, a list) to open that player. The profile is a copy from the moment you found them: press Find again to refresh it.</div>

          <div style={head}>Possible scripts</div>
          <div style={text}>
            The red box lists players the game thinks may be using a script or auto-clicker. Some flags are strong and some are only warnings. A warning alone is not proof, so never punish on a warning alone.
          </div>
          <ul style={list}>
            <li style={text}><b>Scripted clicks</b>, <b>Robot rhythm</b>, <b>Robot timing</b>, <b>Hit the hidden trap</b>: strong. The player was put in the Sewer automatically.</li>
            <li style={text}><b>Some scripted clicks</b>, <b>Automated browser</b>: warnings. Nothing happened to the player.</li>
            <li style={text}><b>Actions with no game page</b> and <b>Actions with no ticket</b>: weak warnings. A busy player with a blocker or an old open page can trigger them. Read the line: if it says the game page IS sending its heartbeat, it is most likely a false alarm.</li>
            <li style={text}><b>Repeat scripter</b>: caught three times in a week. Think about a ban.</li>
          </ul>
          <div style={text}>Look for a pattern: the same player flagged again and again, over several days, on the strong kinds. One flag on its own is rarely enough.</div>

          <div style={head}>The Sewer</div>
          <div style={text}>
            The Sewer is a special jail for suspected scripters. The first offence in 7 days is 30 minutes, a repeat is 24 hours. The player can do nothing while inside, and nobody can bust them out. They must pass a two-step human check. On a first offence, passing it lets them out. On a repeat, passing it only lets them carry on after they have served the time.
          </div>
          <ul style={list}>
            <li style={text}><b>Free</b> (on the flag) lets the player out and clears their check. Use it when you are sure they were caught by mistake.</li>
            <li style={text}><b>Done</b> only marks the flag as dealt with. It does <b>not</b> free anyone.</li>
            <li style={text}>The <b>Release from jail</b> button on a player's profile also frees them and clears their check.</li>
          </ul>

          <div style={head}>Dealing with a suspect</div>
          <ul style={list}>
            <li style={text}>Don't tell the player exactly what the game looks for. Say that it counts clicks that do not come from a finger or mouse, and ask them to switch off any browser add-on, auto-clicker or helper app.</li>
            <li style={text}>If they own up, or keep getting flagged, ask the head administrator before banning.</li>
            <li style={text}>Press Free if you let someone out, and press Done when you have dealt with a flag, so the list stays clean.</li>
          </ul>

          <div style={head}>Same address and same device</div>
          <div style={text}>
            On a profile, "Same address as" lists other accounts that have played from the same internet connection. Green means that account was on the address before this player. "Possible same device" is a separate list, matched on the browser itself. Neither is proof of one person: families, flatmates, schools and mobile networks share addresses. Players on the same connection cannot trade, bust each other, team up, or fight. For a real family or pair of friends, open "Same connection: allow two players", type both names and press Allow. Put back undoes it.
          </div>
          <div style={text}>The head administrator also has a button there that wipes all saved addresses. It cannot be undone, so only use it when told to.</div>

          <div style={head}>E-mail</div>
          <div style={text}>In a player's E-mail section you can remove an address, and (admins only) mark it as verified for a player who cannot get the e-mail. Removing an address can't be undone.</div>

          <div style={head}>Good habits</div>
          <ul style={list}>
            <li style={text}>Check the player's profile before you act: how long they have played, their flags, their letters if you are allowed.</li>
            <li style={text}>When in doubt, don't. Ask the head administrator first.</li>
            <li style={text}>Never share a player's address, e-mail or flags with other players.</li>
          </ul>
        </div>
      )}
    </div>
  );
}
