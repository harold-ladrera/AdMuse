import { Download, Ellipsis, Heart, Mail, Pencil, Plus, SendHorizontal, Sparkles, Zap } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Skeleton } from "@/components/ui/skeleton";
import { PickerDemo, RatioCostDemo, RatioDemo, SheetDemo } from "./demos";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-mono text-label text-ink-muted uppercase">{label}</h3>
      <div className="flex flex-wrap items-start gap-4">{children}</div>
    </div>
  );
}

/** States the design image can't show. Hover and keyboard focus are live everywhere. */
export function States() {
  return (
    <Card title="States">
      <div className="grid gap-8 lg:grid-cols-2">
        <Row label="Buttons: disabled and loading">
          <Button icon={Sparkles} disabled>Primary</Button>
          <Button variant="action" icon={Zap} loading>Action</Button>
          <Button variant="secondary" disabled>Secondary</Button>
          <Button variant="ghost" disabled>Ghost</Button>
        </Row>
        <Row label="Buttons: small (studio toolbar)">
          <Button variant="action" size="sm" icon={Sparkles}>Generate</Button>
          <Button variant="secondary" size="sm" icon={Pencil}>Edit</Button>
          <Button variant="secondary" size="sm" icon={Plus}>New chat</Button>
          <Button variant="action" size="sm" icon={Download}>Download</Button>
        </Row>
        <Row label="Inputs: invalid and disabled">
          <Input
            aria-label="Email address"
            icon={Mail}
            placeholder="Email address"
            defaultValue="not-an-email"
            error="Enter a valid email address."
            className="w-full sm:w-72"
          />
          <PasswordInput aria-label="Password" placeholder="Password" disabled className="w-full sm:w-72" />
        </Row>
        <Row label="Checkbox and choice: disabled">
          <Checkbox disabled>Remember me</Checkbox>
          <Checkbox disabled defaultChecked>Remember me</Checkbox>
          <RatioDemo disabled />
        </Row>
        <Row label="Icon buttons: pressed and disabled">
          <IconButton icon={Heart} label="Favorite" pressed />
          <IconButton icon={Download} label="Download" disabled />
        </Row>
        <Row label="Icon buttons: bare and small">
          <IconButton icon={Ellipsis} label="More" appearance="bare" size="sm" />
          <IconButton icon={Plus} label="Attach" appearance="bare" />
          <IconButton icon={Download} label="Download" size="sm" />
        </Row>
        <Row label="Composer: strong input with leading and trailing">
          <Input
            aria-label="Message"
            appearance="strong"
            placeholder="Describe your next edit…"
            leading={<IconButton icon={Plus} label="Attach" appearance="bare" size="sm" className="-ml-2" />}
            trailing={<IconButton icon={SendHorizontal} label="Send" appearance="bare" size="sm" className="-mr-2" />}
            className="w-full sm:w-96"
          />
        </Row>
        <Row label="Choice: option disabled with a note">
          <RatioCostDemo />
        </Row>
        <Row label="Skeleton and sheet">
          <div className="flex w-48 flex-col gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton radius="lg" className="h-16 w-full" />
          </div>
          <SheetDemo />
        </Row>
        <Row label="Avatar fallback">
          <Avatar name="Harper" className="size-13" />
        </Row>
        <Row label="Media picker: selected">
          <PickerDemo />
        </Row>
      </div>
    </Card>
  );
}
