import { redirect } from "next/navigation";

/** Switching things on and off now lives with the prices. */
export default function AdminServicesPage() {
  redirect("/admin/rates");
}
