import { redirect } from "next/navigation";

// Rumrunners Live has become the Daily Herald.
export default function Page() {
  redirect("/dailyherald");
}
