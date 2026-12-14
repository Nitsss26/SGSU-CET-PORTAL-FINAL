import { redirect } from "next/navigation";

/** Built-in question sets are imported automatically; this page now goes to file upload. */
export default function Page() {
  redirect("/admin/import/upload");
}
