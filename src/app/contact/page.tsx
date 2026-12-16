import SimplePage from "@/components/SimplePage";
import { CREAM, MUTED } from "@/components/LoginTheme";

// Put a real contact email between the quote marks to show it on this page.
const CONTACT_EMAIL = "";

const box = {
  padding: "10px 12px",
  border: "1px solid #5d4527",
  background: "rgba(0,0,0,.25)",
  borderRadius: 2
};
const head = { margin: "0 0 2px", fontSize: 19, fontWeight: 700, color: CREAM };
const text = { margin: 0, fontSize: 16, color: MUTED, lineHeight: 1.45 };

export default function Contact() {
  return (
    <SimplePage title="Contact">
      <div style={{ display: "grid", gap: 10 }}>
        <div style={box}>
          <p style={head}>Already playing?</p>
          <p style={text}>Open the Help Desk inside the game and send a ticket. The staff will reply there.</p>
        </div>
        <div style={box}>
          <p style={head}>Locked out?</p>
          {CONTACT_EMAIL ? (
            <p style={text}>
              Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with your username and we&apos;ll get you back in.
            </p>
          ) : (
            <p style={text}>
              Try <a href="/lost-password">Lost Password</a> first. Contact details for locked-out players will be added here soon.
            </p>
          )}
        </div>
      </div>
    </SimplePage>
  );
}
