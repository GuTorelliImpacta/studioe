import { Suspense } from "react";
import { Clients } from "@/components/panel/Clients";

export default function ClientesPage() {
  return (
    <Suspense>
      <Clients />
    </Suspense>
  );
}
