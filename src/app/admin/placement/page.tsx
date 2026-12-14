import type { Metadata } from "next";
import { PlacementBank } from "@/components/admin/placement-bank";

export const metadata: Metadata = { title: "TNP Custom Question Bank" };
export default function Page() {
  return <PlacementBank />;
}
