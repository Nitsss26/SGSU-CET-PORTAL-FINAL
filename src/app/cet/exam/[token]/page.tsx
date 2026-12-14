import type { Metadata } from "next";
import { CetEntry } from "@/components/cet/entry";

export const metadata: Metadata = { title: "SGSU CET Examination" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CetEntry token={token} />;
}
