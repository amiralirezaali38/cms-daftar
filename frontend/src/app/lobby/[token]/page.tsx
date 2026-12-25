"use client";

import { useParams } from "next/navigation";
import LobbyDashboard from "@/components/LobbyDashboard";

export default function LobbyTokenPage() {
  const params = useParams<{ token: string }>();
  return <LobbyDashboard initialToken={params.token} />;
}
