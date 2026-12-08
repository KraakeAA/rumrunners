import { redirect } from "next/navigation";

// The Railway is now part of Travel. Old links and bookmarks land on the new page.
export default function Page() {
  redirect("/travel");
}
