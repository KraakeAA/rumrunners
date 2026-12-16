import type { ReactNode } from "react";
import LoginTheme from "@/components/LoginTheme";

// The small public pages linked from the login screen (contact, screenshots, reviews, lost password, privacy...).
// They all wear the login page's look: see LoginTheme.
export default function SimplePage({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <LoginTheme title={title} wide={wide}>
      {children}
    </LoginTheme>
  );
}
