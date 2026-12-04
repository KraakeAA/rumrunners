import type { Metadata } from "next";
import "./globals.css";
import "./theme.css";
import PresenceHeartbeat from "@/components/PresenceHeartbeat";

export const metadata: Metadata = {
  title: "Rumrunners — A life of crime",
  description:
    "A browser-based underworld game set in Britain, 1933."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: 'try{var v=localStorage.getItem("rr-view");if(v!=="desktop"&&v!=="mobile")v=window.innerWidth>=900?"desktop":"mobile";document.documentElement.setAttribute("data-view",v)}catch(e){}'
          }}
        />
      </head>
      <body>
        <PresenceHeartbeat />
        {children}
      </body>
    </html>
  );
}
