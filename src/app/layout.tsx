import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./theme.css";
import "./pwa.css";
import "./app-only.css";
import PresenceHeartbeat from "@/components/PresenceHeartbeat";
import AchievementPopup from "@/components/AchievementPopup";
import InstallHint from "@/components/InstallHint";
import AndroidInstallBanner from "@/components/AndroidInstallBanner";
import AppTabBar from "@/components/AppTabBar";
import ChatDrawer from "@/components/ChatDrawer";
import AppSplash from "@/components/AppSplash";
import AppServiceWorker from "@/components/AppServiceWorker";
import AppPullToRefresh from "@/components/AppPullToRefresh";
import HumanCheck from "@/components/HumanCheck";
import ScriptWatch from "@/components/ScriptWatch";
import Honeypot from "@/components/Honeypot";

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
    statusBarStyle: "black",
    // Shown the instant the app opens, before the game has loaded.
    startupImage: [
      {
        url: "/splash/launch-1320x2868.png",
        media: "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-1206x2622.png",
        media: "(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-1260x2736.png",
        media: "(device-width: 420px) and (device-height: 912px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-1290x2796.png",
        media: "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-1179x2556.png",
        media: "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-1284x2778.png",
        media: "(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-1170x2532.png",
        media: "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-1125x2436.png",
        media: "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-1242x2688.png",
        media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-828x1792.png",
        media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-1242x2208.png",
        media: "(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)"
      },
      {
        url: "/splash/launch-750x1334.png",
        media: "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)"
      }
    ]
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
            __html: 'try{var v=localStorage.getItem("rr-view");if(v!=="desktop"&&v!=="mobile")v=Math.min(screen.width,screen.height)<600?"mobile":window.innerWidth>=900?"desktop":"mobile";document.documentElement.setAttribute("data-view",v)}catch(e){}try{var q=new URLSearchParams(location.search).get("app");if(q==="1")localStorage.setItem("rr-app","1");if(q==="0")localStorage.removeItem("rr-app");if(/RumrunnersApp/.test(navigator.userAgent)||localStorage.getItem("rr-app")==="1"||window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true)document.documentElement.setAttribute("data-app","1");var ua=navigator.userAgent;if(/RumrunnersApp/.test(ua))document.documentElement.setAttribute("data-store",/Android/.test(ua)?"google":/iPhone|iPad|iPod|Macintosh/.test(ua)?"apple":"other")}catch(e){}'
          }}
        />
      </head>
      <body>
        <PresenceHeartbeat />
        <AchievementPopup />
        {children}
        <InstallHint />
        <AndroidInstallBanner />
        <AppTabBar />
        <ChatDrawer />
        <AppSplash />
        <AppServiceWorker />
        <AppPullToRefresh />
        <HumanCheck />
        <ScriptWatch />
        <Honeypot />
      </body>
    </html>
  );
}
