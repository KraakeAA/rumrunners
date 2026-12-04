import InfoPage from "@/components/InfoPage";
import BackLink from "@/components/BackLink";

// A public copy of the Terms of Service, so it can be read before signing up.
export default function Terms() {
  return (
    <main style={{ minHeight: "100dvh", background: "#0b0f0d", padding: "16px 12px", color: "#f1e8d3" }}>
      <InfoPage kind="terms" />
      <p style={{ textAlign: "center", marginTop: 14 }}>
        <BackLink />
      </p>
    </main>
  );
}
