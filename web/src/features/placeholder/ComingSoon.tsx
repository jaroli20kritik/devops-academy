import { Card, Crumbs } from "../../components/ui";

export function ComingSoon({ title, phase, what }: { title: string; phase: number; what: string }) {
  return (
    <div className="mx-auto max-w-3xl">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: title }]} />
      <h1 className="mt-4 text-3xl font-bold">{title}</h1>
      <Card className="mt-6">
        <p>
          Ye feature <strong>Phase {phase}</strong> mein ban raha hai.
        </p>
        <p className="mt-2 text-muted">{what}</p>
      </Card>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold">Page nahi mila</h1>
      <p className="mt-2 text-muted">Ye URL exist nahi karta. Sidebar se module ya Dashboard kholo.</p>
    </div>
  );
}
