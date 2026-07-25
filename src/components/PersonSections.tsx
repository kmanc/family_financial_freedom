import { useSnapshot } from "@/hooks/useFinance";
import { LineItemsTable } from "./LineItemsTable";
import { Card, CardHeader, CardTitle, CardContent } from "./ui/card";

export function PersonSections({
  category,
  title,
  joint = false,
}: {
  category: string;
  title: string;
  joint?: boolean;
}) {
  const { data, isLoading } = useSnapshot();
  if (isLoading || !data?.people) return <div className="text-muted-foreground">Loading…</div>;
  const { people, lineItems } = data;

  if (joint) {
    const items = lineItems.filter((i) => i.category === category);
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <LineItemsTable
          category={category}
          personId={null}
          items={items}
          namePlaceholder="e.g. Rent, Groceries"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {people.map((p) => {
          const items = lineItems.filter((i) => i.person_id === p.id && i.category === category);
          return (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle>{p.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <LineItemsTable
                  category={category}
                  personId={p.id}
                  items={items}
                  namePlaceholder="Item"
                />
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
