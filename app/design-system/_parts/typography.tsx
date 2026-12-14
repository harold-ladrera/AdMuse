import { Card } from "@/components/ui/card";
import { Divider } from "@/components/ui/divider";

export function Typography() {
  return (
    <Card title="Typography">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:gap-6">
        <p aria-hidden className="font-display text-specimen font-bold md:px-2">
          Aa
        </p>

        <Divider orientation="vertical" className="hidden md:block" />

        <div className="flex flex-1 flex-col gap-8">
          <div>
            <p className="text-body">
              <span className="font-display font-bold">Space Grotesk</span> (Display)
            </p>
            <p className="text-caption">Bold for headlines and key sections</p>
          </div>
          <div>
            <p className="text-body">Inter (Body)</p>
            <p className="text-caption">Clean, readable, and versatile for UI and content</p>
          </div>
        </div>

        <Divider orientation="vertical" className="hidden md:block" />

        <dl className="flex flex-col gap-3">
          <div>
            <dt className="font-display text-h2 uppercase md:text-sample">H1 Headline</dt>
            <dd className="font-mono text-caption">48 / Bold</dd>
          </div>
          <div>
            <dt className="font-display text-h2 uppercase">H2 Subhead</dt>
            <dd className="font-mono text-caption">24 / Semibold</dd>
          </div>
          <div>
            <dt className="text-body">Body Text</dt>
            <dd className="font-mono text-caption">16 / Regular</dd>
          </div>
        </dl>
      </div>
    </Card>
  );
}
