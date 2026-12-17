import type { Metadata } from "next";
import { CetPaymentSuccess } from "@/components/cet/payment";

export const metadata: Metadata = {
  title: "Payment Successful",
};

export default async function CetPaymentSuccessPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <CetPaymentSuccess token={token} />;
}
