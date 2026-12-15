import { Link2, Lock, Mail, type LucideIcon } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import type { Profile } from "@/lib/data/profile";
import { PasswordButton } from "./clerk-actions";

/** Email, password and connected accounts, as Clerk has them. Clerk's screen changes them. */
export function AccountCard({ profile }: { profile: Profile }) {
  return (
    <section aria-labelledby="account-title" className="flex flex-col gap-3">
      <h2 id="account-title" className="px-4 font-display text-h2 text-ink">
        Account
      </h2>
      <Card variant="outline" className="py-3!">
        <dl className="flex flex-col divide-y divide-line-soft">
          <Row icon={Mail} label="Email">
            <span className="truncate">{profile.email}</span>
          </Row>
          <Row icon={Lock} label="Password" action={<PasswordButton hasPassword={profile.hasPassword} />}>
            {profile.hasPassword ? <span aria-label="Set, hidden">••••••••</span> : "Not set"}
          </Row>
          <Row icon={Link2} label="Connected accounts">
            {profile.connections.length === 0 && "None connected"}
            {profile.connections.map((provider) => (
              <span key={provider} className="inline-flex h-9 items-center gap-3 rounded-full border border-line px-4 text-label capitalize">
                {provider === "google" && <Image src="/icons/google.svg" alt="" width={20} height={20} unoptimized />}
                {provider}
              </span>
            ))}
          </Row>
        </dl>
      </Card>
    </section>
  );
}

type RowProps = { icon: LucideIcon; label: string; action?: ReactNode; children: ReactNode };

function Row({ icon: Icon, label, action, children }: RowProps) {
  return (
    <div className="flex min-h-13 flex-wrap items-center gap-x-6 gap-y-1 py-2">
      <dt className="flex items-center gap-6 text-body font-medium text-ink max-sm:w-full sm:w-72">
        <Icon aria-hidden strokeWidth={1.75} className="size-6 shrink-0" />
        {label}
      </dt>
      <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-3 text-body text-ink max-sm:pl-12">{children}</dd>
      {action && <dd>{action}</dd>}
    </div>
  );
}
