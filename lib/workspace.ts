declare const brand: unique symbol;

/**
 * Who owns a chat: a Clerk organization id (a team), or a user's own id (their
 * Personal chats). The brand makes passing a plain user id a type error, so a
 * query can't read Personal while a team is open.
 */
export type WorkspaceId = string & { readonly [brand]: "WorkspaceId" };

/** The signed-in user, and the workspace open in their session. */
export type Caller = { userId: string; workspaceId: WorkspaceId };

/** The only place that makes a WorkspaceId. `orgId` is empty while Personal is open. */
export function toCaller(userId: string, orgId: string | null | undefined): Caller {
  return { userId, workspaceId: (orgId ?? userId) as WorkspaceId };
}

/** True when the caller has a team open. */
export function isTeam({ userId, workspaceId }: Caller): boolean {
  return workspaceId !== userId;
}
