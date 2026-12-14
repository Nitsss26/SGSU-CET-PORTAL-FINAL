import { redirect } from "next/navigation";

/** Sample formats now live on the Import Questions page. */
export default function Page() {
  redirect("/admin/import/upload");
}
