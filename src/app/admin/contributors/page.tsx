import type { Metadata } from "next";
import { Contributors } from "@/components/admin/contributors";

export const metadata: Metadata = { title: "Question Contributors" };
export default function Page() {
  return <Contributors />;
}
