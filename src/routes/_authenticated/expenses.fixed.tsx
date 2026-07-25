import { createFileRoute } from "@tanstack/react-router";
import { PersonSections } from "@/components/PersonSections";

export const Route = createFileRoute("/_authenticated/expenses/fixed")({
  component: () => <PersonSections category="fixed_expense" title="Fixed expenses" />,
});
