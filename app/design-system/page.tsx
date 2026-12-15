import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  Box,
  Download,
  Heart,
  House,
  ImageIcon,
  LogOut,
  Mail,
  Pencil,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { ActionCard } from "@/components/ui/action-card";
import { Barcode } from "@/components/ui/barcode";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Divider } from "@/components/ui/divider";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { MediaFrame } from "@/components/ui/media-frame";
import { NavItem, NavMenu } from "@/components/ui/nav-menu";
import { PasswordInput } from "@/components/ui/password-input";
import { Tag } from "@/components/ui/tag";
import { Avatar } from "@/components/ui/avatar";
import { TopNav } from "@/components/ui/top-nav";
import { RatioDemo } from "./_parts/demos";
import { Hero } from "./_parts/hero";
import { Palette } from "./_parts/palette";
import { Spacing } from "./_parts/spacing";
import { States } from "./_parts/states";
import { Typography } from "./_parts/typography";

export const metadata: Metadata = {
  title: "Design system · AdMuse",
  robots: { index: false },
};

/**
 * Development only: every token and component, laid out like
 * prompt-assets/admuse-design-system.png for side-by-side comparison.
 */
export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto flex w-full max-w-362 flex-col gap-6 px-4 py-4 sm:px-6">
      {/* Static sample data: the header's real data arrives with auth and billing. */}
      <TopNav
        active="pricing"
        usage={{ plan: "pro", remaining: 163 }}
        account={<Avatar src="/design-system/avatar.png" name="Placeholder avatar" className="size-10 lg:size-13" />}
      />

      <Hero />

      <div className="grid gap-4 xl:grid-cols-[575fr_797fr]">
        <Palette />
        <Typography />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[390fr_308fr_316fr_318fr]">
        <Card title="Buttons">
          <div className="grid grid-cols-2 gap-3">
            <Button icon={Sparkles}>Primary</Button>
            <Button variant="action" icon={Zap}>Action</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="secondary" icon={Download}>Export</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="secondary" icon={Plus}>Add</Button>
          </div>
        </Card>

        <Card title="Pills / Tags">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-3">
              <Tag variant="plan" icon={Zap}>Pro</Tag>
              <Tag variant="neutral">Free</Tag>
              <Tag variant="outline">New</Tag>
            </div>
            <div className="flex flex-wrap gap-2">
              <Tag variant="status">AI enhanced</Tag>
              <Tag variant="icon" icon={Box}>Generated</Tag>
            </div>
            <RatioDemo />
          </div>
        </Card>

        <Card title="Form elements">
          <div className="flex flex-col gap-3">
            <Input aria-label="Email address" type="email" icon={Mail} placeholder="Email address" />
            <PasswordInput aria-label="Password" defaultValue="password" />
            <Checkbox defaultChecked>Remember me</Checkbox>
          </div>
        </Card>

        <Card title="Cards / Containers">
          <ActionCard
            href="/studio"
            icon={ImageIcon}
            title="Generate Ad"
            description="Create product ads with AI."
          />
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[400fr_278fr_330fr_325fr]">
        <Card title="Image styles">
          <div className="grid grid-cols-[128fr_107fr_94fr] gap-3">
            <MediaFrame src="/design-system/perfume.png" alt="Placeholder: perfume bottle" sizes="128px" className="h-34" />
            <MediaFrame src="/design-system/lily.png" alt="Placeholder: white lily" sizes="107px" className="h-34" />
            <MediaFrame src="/design-system/silk.png" alt="Placeholder: white silk" sizes="94px" className="h-34" />
          </div>
        </Card>

        <Card title="Navigation">
          <NavMenu label="Account sample">
            <NavItem href="#home" icon={House} active>Home</NavItem>
            <NavItem href="#billing" icon={Zap}>Plan &amp; Billing</NavItem>
            <NavItem href="#preferences" icon={SlidersHorizontal}>Preferences</NavItem>
            <NavItem href="#sign-out" icon={LogOut}>Sign Out</NavItem>
          </NavMenu>
        </Card>

        <Card title="Other elements">
          <div className="flex flex-wrap gap-3">
            <IconButton icon={Upload} label="Upload" />
            <IconButton icon={Download} label="Download" />
            <IconButton icon={Pencil} label="Edit" />
            <IconButton icon={Trash2} label="Delete" />
            <IconButton icon={Heart} label="Favorite" />
          </div>
          <Divider />
          <div className="flex items-center justify-between gap-6">
            <CornerFrame size="sm" className="h-15 w-19" />
            <Barcode className="h-8 w-36" />
          </div>
        </Card>

        <Spacing />
      </div>

      <States />
    </main>
  );
}
