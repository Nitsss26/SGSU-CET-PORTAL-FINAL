import type { Metadata } from "next";
import { ContributorUpload } from "@/components/contributor/contributor";

export const metadata: Metadata = { title: "Upload Questions" };
export default function Page() {
  return <ContributorUpload />;
}
