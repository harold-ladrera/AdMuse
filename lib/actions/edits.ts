/** The 16 by 9 fill. It isn't an edit: the wide image is a size of its ad. The user writes nothing. */
export const FILL = {
  cost: 1,
  prompt: "Resize to 16:9",
  reply: "Here's your ad in 16:9.",
};

/**
 * The three ways to change a finished ad. Plain data, safe for the browser:
 * lib/actions/start.ts holds the provider calls.
 */
export const EDIT_ACTIONS = ["edit", "background", "remove"] as const;
export type EditAction = (typeof EDIT_ACTIONS)[number];

type EditRules = {
  /** Generations one change uses. */
  cost: number;
  promptMax: number;
  /** The user's message in the chat. */
  message: (prompt: string) => string;
  /** AdMuse's reply. It shows above the tile, before and after the version is done. */
  reply: string;
};

export const EDITS: Record<EditAction, EditRules> = {
  edit: { cost: 1, promptMax: 500, message: (prompt) => prompt, reply: "Here's your edited version." },
  // These two effects want a short description, not a paragraph.
  background: {
    cost: 1,
    promptMax: 200,
    message: (prompt) => `Background: ${prompt}`,
    reply: "Here's your ad with a new background.",
  },
  remove: { cost: 1, promptMax: 200, message: (prompt) => `Remove: ${prompt}`, reply: "Here's your ad without it." },
};
