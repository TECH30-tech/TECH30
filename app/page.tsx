import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getIsAdmin } from "@/lib/guards";
import { Navbar } from "./components/Navbar";
import { HomeClient } from "./components/HomeClient";
import { HOME_COPY } from "./lib/homeContent";
import { pickWeighted } from "./lib/utils";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [isAdmin, statusLine, bottomLine] = await Promise.all([
    user ? getIsAdmin(user.id) : Promise.resolve(false),
    Promise.resolve(pickWeighted(HOME_COPY.lost.statusLines).text),
    Promise.resolve(pickWeighted(HOME_COPY.lost.bottomLines).text),
  ]);

  return (
    <>
      <Navbar isAdmin={isAdmin} />
      <HomeClient statusLine={statusLine} bottomLine={bottomLine} />
    </>
  );
}
