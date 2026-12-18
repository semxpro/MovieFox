import type { Metadata } from "next";
import PartyClient from "@/components/PartyClient";

export const metadata: Metadata = { title: "Watch Party" };
export const dynamic = "force-dynamic";

export default async function PartyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <PartyClient code={code.toUpperCase()} />;
}
