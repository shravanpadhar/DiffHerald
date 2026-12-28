import { z } from "zod";

const Claim = z.object({ span: z.string(), evidenceId: z.string(), quote: z.string() });
export const AnglesOut = z.object({ angles: z.array(z.object({ title: z.string(), why: z.string(), evidenceIds: z.array(z.string()) })) });
const Post = z.object({ channel: z.enum(["x", "bluesky", "linkedin"]), text: z.string(), claims: z.array(Claim) });
export const WriteOut = z.object({ posts: z.array(Post), hooks: z.array(z.object({ text: z.string(), claims: z.array(Claim) })) });
export const RepairOut = z.object({ posts: z.array(Post) });
export const BaselineOut = z.object({ post: z.string() });
export type PostOut = z.infer<typeof Post>;

/** Zod already emits `required` for every key and `additionalProperties: false`, which strict mode needs. */
export function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  const s = { ...(z.toJSONSchema(schema) as Record<string, unknown>) };
  delete s.$schema;
  return s;
}
