import { redirect } from "next/navigation";

// The Wiki is now called the Guide. Old links still work.
export default function Page() {
  redirect("/guide");
}
