"use client";

import TesterMoney from "@/components/TesterMoney";
import TesterKit from "@/components/TesterKit";
import { useGame } from "@/components/GameContext";

import AdminSection from "@/components/AdminSection";
import ReferralAdmin from "@/components/ReferralAdmin";
import BanAppeals from "@/components/BanAppeals";
import AutoTheftSection from "@/components/AutoTheft";
import BankSection from "@/components/BankSection";
import BankApp from "@/components/BankApp";
import CrewSection from "@/components/CrewSection";
import EscrowApp from "@/components/EscrowApp";
import EscrowSection from "@/components/EscrowSection";
import GoldHub, { GoldTabs, type GoldTab } from "@/components/GoldHub";
import GoldMarketplace from "@/components/GoldMarketplace";
import AuctionHouse from "@/components/AuctionHouse";
import AuctionApp from "@/components/AuctionApp";
import GymnasiumSection from "@/components/Gymnasium";
import GymApp from "@/components/GymApp";
import JailApp from "@/components/JailApp";
import JailSection from "@/components/Jail";
import ChatSection from "@/components/Chat";
import MailboxSection from "@/components/Mailbox";
import MailApp from "@/components/MailApp";
import { useIsApp } from "@/lib/useIsApp";
import OrganisedCrimeSection from "@/components/OrganisedCrime";
import OrganisedCrimeApp from "@/components/OrganisedCrimeApp";
import SendLetterSection from "@/components/SendLetter";
import WhackSection from "@/components/WhackSection";
import WhackApp from "@/components/WhackApp";
import { TravelSection } from "@/components/Travel";
import TravelApp from "@/components/TravelApp";
import { BulletFactorySection } from "@/components/Venues";
import StockMarketSection from "@/components/StockMarket";
import StockMarketApp from "@/components/StockMarketApp";

export type GamePage =
  | "Admin"
  | "Auto Theft"
  | "Bullet Factory"
  | "Crew"
  | "Escrow"
  | "Gold"
  | "Gymnasium"
  | "Jail"
  | "Local Bank"
  | "Chat"
  | "Mailbox"
  | "Marketplace"
  | "Auction House"
  | "Organised Crime"
  | "Travel"
  | "Send Letter"
  | "Stock Market"
  | "Whack";

// A page that needs more from the game frame than cash, for example /travel.
export default function GameRoute({ page, tab }: { page: GamePage; tab?: GoldTab }) {
  const g = useGame();
  const isApp = useIsApp();

  if (page === "Auto Theft") {
    return (
      <AutoTheftSection
        rankLevel={g.rankLevel}
        energy={g.energy}
        staminaLevel={g.staminaLevel}
        theftLeft={g.theftLeft}
        onActed={g.refresh}
        jailLeft={g.jailLeft}
        isAdmin={g.isAdmin}
        currentCity={g.currentCity}
        onResult={(r) => {
          g.setEnergy(r.energy);
          g.setMoney(r.money);
          g.setExperience(r.experience);
          g.noteRank(r.rank, r.rankLevel);
        }}
      />
    );
  }
  if (page === "Stock Market") return isApp ? <StockMarketApp onCash={g.setMoney} /> : <StockMarketSection onCash={g.setMoney} />;
  if (page === "Bullet Factory") {
    return <BulletFactorySection onCash={g.setMoney} onBullets={g.setBullets} />;
  }
  if (page === "Admin") {
    if (g.staffLevel < 2) return null;
    return (
      <>
        <AdminSection staff={g.staffLevel} />
        <BanAppeals />
        {g.staffLevel >= 3 && <ReferralAdmin />}
      </>
    );
  }
  if (page === "Crew") return <CrewSection onCash={g.setMoney} isAdmin={g.isAdmin} playerId={g.playerId} />;
  if (page === "Chat") return <ChatSection />;
  if (page === "Mailbox") {
    if (isApp) {
      return <MailApp onOpenOc={() => g.go("Organised Crime")} refreshKey={g.latestMailId} onChanged={g.mailChanged} />;
    }
    return (
      <MailboxSection
        onOpenOc={() => g.go("Organised Crime")}
        onReply={g.openLetter}
        refreshKey={g.latestMailId}
        onChanged={g.mailChanged}
      />
    );
  }
  if (page === "Send Letter") {
    return <SendLetterSection key={g.letterTo} initialTo={g.letterTo} quote={g.letterQuote} />;
  }
  if (page === "Escrow") return isApp ? <EscrowApp onBack={() => g.go("Home")} /> : <EscrowSection onCash={g.setMoney} onGold={g.setGold} />;
  if (page === "Gymnasium") {
    if (isApp) return <GymApp onEnergy={g.setEnergy} onLevels={g.onTrainingLevels} />;
    return <GymnasiumSection onEnergy={g.setEnergy} onLevels={g.onTrainingLevels} />;
  }
  if (page === "Jail") {
    if (isApp) return <JailApp onChanged={g.refresh} onBrokeOut={g.showBreakout} />;
    return <JailSection onChanged={g.refresh} onBrokeOut={g.showBreakout} />;
  }
  if (page === "Local Bank") {
    return (
      <>
        <TesterMoney onMoney={g.setMoney} />
        {isApp ? (
          <BankApp money={g.money} bank={g.bank} onMoney={g.setMoney} onBank={g.setBank} onBack={() => g.go("Home")} />
        ) : (
          <BankSection money={g.money} bank={g.bank} onMoney={g.setMoney} onBank={g.setBank} />
        )}
      </>
    );
  }
  if (page === "Gold") return <GoldHub tab={tab === "Marketplace" ? undefined : tab} />;
  if (page === "Marketplace") {
    return (
      <>
        {!isApp && <GoldTabs active="Marketplace" />}
        <GoldMarketplace onCash={g.setMoney} onGold={g.setGold} />
      </>
    );
  }
  if (page === "Auction House") return isApp ? <AuctionApp onCash={g.setMoney} /> : <AuctionHouse onCash={g.setMoney} />;
  if (page === "Organised Crime") return isApp ? <OrganisedCrimeApp onBack={() => g.go("Home")} onChanged={g.refresh} /> : <OrganisedCrimeSection />;
  if (page === "Travel") {
    if (isApp) return <TravelApp onArrive={g.setCurrentCity} isAdmin={g.isAdmin} onChanged={g.refresh} />;
    return <TravelSection onArrive={g.setCurrentCity} isAdmin={g.isAdmin} onChanged={g.refresh} />;
  }
  if (isApp) return <WhackApp onCash={g.setMoney} isAdmin={g.isAdmin} onBack={() => g.go("Home")} onTravel={() => g.go("Travel")} />;
  return (
    <>
      <TesterKit />
      <WhackSection onCash={g.setMoney} isAdmin={g.isAdmin} />
    </>
  );
}
