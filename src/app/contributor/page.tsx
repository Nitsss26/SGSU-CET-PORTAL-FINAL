import type { Metadata } from "next";
import { MyQuestions } from "@/components/contributor/contributor";

export const metadata: Metadata = { title: "My Questions" };
export default function Page() {
  return <MyQuestions />;
}
