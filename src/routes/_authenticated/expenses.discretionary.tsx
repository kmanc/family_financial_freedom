import { createFileRoute } from "@tanstack/react-router";
import { PersonSections } from "@/components/PersonSections";

export const Route = createFileRoute("/_authenticated/expenses/discretionary")({
  component: () => (
    <PersonSections category="discretionary_expense" title="Discretionary expenses" />
  ),
});
