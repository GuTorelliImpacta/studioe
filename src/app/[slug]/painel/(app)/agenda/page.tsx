import { Suspense } from "react";
import { Agenda } from "@/components/panel/Agenda";

export default function AgendaPage() {
  return (
    <Suspense>
      <Agenda />
    </Suspense>
  );
}
