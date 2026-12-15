import type { ClerkProvider, OrganizationList, SignIn, UserButton } from "@clerk/nextjs";
import type { ComponentProps } from "react";

/**
 * Clerk's components in AdMuse's look. Variables point at our tokens. The
 * `elements` classes go on each component, never on the provider, because
 * there they leak into the profile modal (AGENTS.md). Clerk's own styles sit
 * in the "clerk" CSS layer, below Tailwind's utilities (see globals.css), so
 * these classes win without !important.
 */

type ProviderProps = ComponentProps<typeof ClerkProvider>;

export const clerkAppearance = {
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "var(--color-ink)",
    colorPrimaryForeground: "var(--color-cream)",
    colorBackground: "var(--color-surface)",
    colorForeground: "var(--color-ink)",
    colorNeutral: "var(--color-ink)",
    colorMuted: "var(--color-mist)",
    colorMutedForeground: "var(--color-ink-muted)",
    colorInput: "var(--color-surface)",
    colorInputForeground: "var(--color-ink)",
    colorBorder: "var(--color-line-soft)",
    colorRing: "var(--color-mint)",
    colorShadow: "var(--color-ink)",
    colorDanger: "var(--color-danger)",
    colorSuccess: "var(--color-teal-strong)",
    fontFamily: "var(--font-sans)",
    fontFamilyButtons: "var(--font-sans)",
    fontFamilyMono: "var(--font-mono)",
    borderRadius: "var(--radius-md)",
  },
  options: {
    // Our header carries the logo.
    logoPlacement: "none",
    // Google under the OR divider, as a full-width button, like the design.
    socialButtonsPlacement: "bottom",
    socialButtonsVariant: "blockButton",
  },
} satisfies ProviderProps["appearance"];

/** Copy that differs from Clerk's defaults. Clerk sets it app wide. */
export const clerkLocalization = {
  formFieldInputPlaceholder__emailAddress: "Email address",
  formFieldInputPlaceholder__password: "Password",
  dividerText: "or",
  signIn: {
    start: { actionText: "New to AdMuse?", actionLink: "Sign up" },
  },
  signUp: {
    start: { actionText: "Already have an account?", actionLink: "Sign in" },
  },
  // Clerk says organization. AdMuse says team.
  organizationSwitcher: { personalWorkspace: "Personal" },
  organizationList: {
    createOrganization: "Create a team",
    action__createOrganization: "Create a team",
  },
  createOrganization: { title: "Create a team", formButtonSubmit: "Create team" },
  organizationProfile: {
    navbar: { title: "Team", description: "Manage your team." },
    start: { profileSection: { title: "Team profile" } },
    profilePage: {
      dangerSection: {
        leaveOrganization: {
          title: "Leave team",
          messageLine1: "You will lose access to this team and its chats. What you made stays with the team.",
          messageLine2: "You can only come back with a new invitation.",
          successMessage: "You have left the team.",
        },
      },
    },
  },
} satisfies ProviderProps["localization"];

/** A leading icon drawn as a mask in ink, 20 px, centered on the 48 px field. */
const fieldIcon =
  "relative before:pointer-events-none before:absolute before:top-3.5 before:left-5 before:z-10 before:size-5 before:bg-ink before:mask-contain before:mask-no-repeat before:content-['']";
const mailIcon = `${fieldIcon} before:mask-[url(/icons/mail.svg)]`;
const lockIcon = `${fieldIcon} before:mask-[url(/icons/lock.svg)]`;

/** <SignIn /> and <SignUp /> laid flat on the page, with pill fields. */
export const authFormAppearance = {
  elements: {
    rootBox: "w-full",
    cardBox: "w-full max-w-none rounded-none border-0 bg-transparent shadow-none",
    card: "gap-6 rounded-none border-0 bg-transparent p-0 shadow-none",
    headerTitle: "font-display text-h2 text-ink",
    headerSubtitle: "text-body text-ink-muted",
    main: "gap-5",

    // Fields: labels stay for screen readers, the placeholder shows the name.
    form: "gap-4",
    formFieldLabel: "sr-only",
    formFieldLabelRow: "justify-end",
    formFieldAction: "text-label text-ink underline underline-offset-4 hover:text-ink-muted",
    formFieldInput:
      "h-12 max-h-none rounded-full border border-line-soft bg-surface px-5 text-body text-ink shadow-none placeholder:text-ink-subtle hover:border-line focus:border-teal-strong focus:shadow-focus",
    formField__identifier: mailIcon,
    formField__emailAddress: mailIcon,
    formFieldInputGroup: lockIcon,
    formFieldInput__identifier: "pl-13",
    formFieldInput__emailAddress: "pl-13",
    formFieldInput__password: "pl-13",
    formFieldInputShowPasswordButton: "mr-2 rounded-full text-ink hover:bg-mint-soft",
    formFieldInputShowPasswordIcon: "size-5",
    formFieldErrorText: "px-5 text-caption text-danger",
    formButtonPrimary:
      "h-12 rounded-full bg-ink bg-none text-body font-medium normal-case text-cream shadow-none after:hidden hover:bg-ink-soft",
    buttonArrowIcon: "hidden",
    otpCodeFieldInput: "rounded-md border-line-soft",
    identityPreview: "rounded-full border-line-soft bg-surface",
    alert: "rounded-lg",

    // OR, then Continue with Google.
    dividerLine: "bg-line-soft",
    dividerText: "font-mono text-label uppercase text-ink-muted",
    socialButtonsBlockButton:
      "h-12 rounded-full border border-ink bg-surface shadow-none hover:bg-mint-soft",
    socialButtonsBlockButtonText: "text-body font-medium text-ink",
    alternativeMethodsBlockButton: "h-12 rounded-full border-ink bg-surface hover:bg-mint-soft",

    // "New to AdMuse? Sign up", with the link as a mint pill.
    footer: "bg-transparent bg-none",
    footerAction: "items-center justify-center gap-3",
    footerActionText: "text-body text-ink-muted",
    footerActionLink:
      "inline-flex h-10 items-center rounded-full bg-mint px-4 text-body font-medium text-ink no-underline hover:bg-teal/50 hover:no-underline",
  },
} satisfies ComponentProps<typeof SignIn>["appearance"];

/** The account menu: a full-width row in the sidebar. */
export const accountRowAppearance = {
  elements: {
    rootBox: "w-full",
    userButtonBox: "w-full flex-row-reverse justify-end gap-3",
    userButtonTrigger:
      "w-full justify-start rounded-full p-1 pr-4 hover:bg-mint-soft focus:shadow-focus",
    userButtonOuterIdentifier: "truncate p-0 text-label font-semibold text-ink",
    avatarBox: "size-10",
    userButtonPopoverCard: "rounded-xl border border-line bg-surface shadow-card",
    userButtonPopoverActionButton: "text-label text-ink hover:bg-mint-soft",
    // Our own items, such as the team ones.
    userButtonPopoverCustomItemButton: "text-label text-ink hover:bg-mint-soft",
    userPreviewMainIdentifier: "text-label font-semibold text-ink",
    userPreviewSecondaryIdentifier: "text-caption text-ink-muted",
  },
} satisfies ComponentProps<typeof UserButton>["appearance"];

/** The list of teams, laid flat in our sheet. */
export const teamsListAppearance = {
  elements: {
    rootBox: "w-full",
    cardBox: "w-full max-w-none rounded-none border-0 bg-transparent shadow-none",
    card: "w-full rounded-none border-0 bg-transparent p-0 shadow-none",
    // The sheet has its own title.
    header: "hidden",
    footer: "hidden",
  },
} satisfies ComponentProps<typeof OrganizationList>["appearance"];

/** The account menu: just the avatar, in the top nav. */
export const accountAvatarAppearance = {
  elements: {
    userButtonTrigger: "rounded-full focus:shadow-focus",
    avatarBox: "size-10 lg:size-13",
    userButtonPopoverCard: accountRowAppearance.elements.userButtonPopoverCard,
    userButtonPopoverActionButton: accountRowAppearance.elements.userButtonPopoverActionButton,
    userButtonPopoverCustomItemButton: accountRowAppearance.elements.userButtonPopoverCustomItemButton,
    userPreviewMainIdentifier: accountRowAppearance.elements.userPreviewMainIdentifier,
    userPreviewSecondaryIdentifier: accountRowAppearance.elements.userPreviewSecondaryIdentifier,
  },
} satisfies ComponentProps<typeof UserButton>["appearance"];
