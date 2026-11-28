import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getIsAdmin } from "@/lib/guards";
import { Navbar } from "./components/Navbar";
import { HomeClient } from "./components/HomeClient";
import { STATUS_LINES, BOTTOM_LINES } from "./lib/constants";
import { pickWeighted } from "./lib/utils";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [isAdmin, statusLine, bottomLine] = await Promise.all([
    user ? getIsAdmin(user.id) : Promise.resolve(false),
    Promise.resolve(pickWeighted(STATUS_LINES).text),
    Promise.resolve(pickWeighted(BOTTOM_LINES).text),
  ]);

  return (
    <>
      <Navbar isAdmin={isAdmin} />
      <HomeClient statusLine={statusLine} bottomLine={bottomLine} />
    </>
  );
}
