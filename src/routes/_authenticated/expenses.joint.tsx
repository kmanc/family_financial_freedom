import { createFileRoute } from "@tanstack/react-router";
import { PersonSections } from "@/components/PersonSections";

export const Route = createFileRoute("/_authenticated/expenses/joint")({
  component: () => <PersonSections category="joint_expense" title="Joint expenses" joint />,
});
