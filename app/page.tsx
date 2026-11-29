import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getIsAdmin } from "@/lib/guards";
import { Navbar } from "./components/Navbar";
import { HomeClient } from "./components/HomeClient";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  const isAdmin = user ? await getIsAdmin(user.id) : false;

  return (
    <>
      <Navbar isAdmin={isAdmin} minimal />
      <HomeClient />
    </>
  );
}
