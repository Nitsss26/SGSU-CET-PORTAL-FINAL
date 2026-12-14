import type { Metadata } from "next";
import { CetPayment } from "@/components/cet/payment";

export const metadata: Metadata = { title: "SGSU CET Registration Fee" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CetPayment token={token} />;
}
