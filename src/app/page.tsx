import { redirect } from "next/navigation";
import { env } from "@/lib/env";

export default function Root() {
  redirect(`/${env.NEXT_PUBLIC_DEFAULT_SLUG}`);
}
