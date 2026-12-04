import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./theme.css";
import "./pwa.css";
import "./app-only.css";
import PresenceHeartbeat from "@/components/PresenceHeartbeat";
import InstallHint from "@/components/InstallHint";
import AppTabBar from "@/components/AppTabBar";
import AppSplash from "@/components/AppSplash";
import AppServiceWorker from "@/components/AppServiceWorker";
import AppPullToRefresh from "@/components/AppPullToRefresh";

export const metadata: Metadata = {
  title: "Rumrunners — A life of crime",
  description:
    "A browser-based underworld game set in Britain, 1933.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
  appleWebApp: {
    capable: true,
    title: "Rumrunners",
    statusBarStyle: "black"
  },
  formatDetection: { telephone: false }
};

export const viewport: Viewport = {
  themeColor: "#17201c"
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
        <InstallHint />
        <AppTabBar />
        <AppSplash />
        <AppServiceWorker />
        <AppPullToRefresh />
      </body>
    </html>
  );
}
