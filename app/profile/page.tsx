import type { Metadata } from "next";
import ProfileClient from "./ProfileClient";

export const metadata: Metadata = {
  title: "—— // MEMBER CREDENTIAL",
};

export default function ProfilePage() {
  return <ProfileClient />;
}
