import { redirect } from "next/navigation";
import OrnamentStore from "@/christmas/OrnamentStore";
import { storeOpen } from "@/christmas/config";

// The Ornament Store only exists while ornaments are switched on (see src/christmas/config.ts).
export default function Page() {
  if (!storeOpen()) redirect("/");
  return <OrnamentStore />;
}
