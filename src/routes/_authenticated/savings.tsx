import { createFileRoute } from "@tanstack/react-router";
import { PersonSections } from "@/components/PersonSections";

export const Route = createFileRoute("/_authenticated/savings")({
  component: () => <PersonSections category="saving" title="Savings" />,
});
