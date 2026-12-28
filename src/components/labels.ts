import type { Problem } from "@/lib/posts/receipts";
import type { Channel } from "@/lib/types";

export const channelName: Record<Channel, string> = { x: "X", bluesky: "Bluesky", linkedin: "LinkedIn" };

export function explain({ code, detail }: Problem): string {
  switch (code) {
    case "NUMBER_WITHOUT_RECEIPT": case "RESULT_WITHOUT_RECEIPT": return `"${detail}" has no receipt.`;
    case "NUMBER_NOT_IN_QUOTE": case "RESULT_NOT_IN_QUOTE": return `"${detail}" is not in the quoted source.`;
    case "QUOTE_NOT_FOUND": return `This quote is not in the source: "${detail}"`;
    case "SPAN_NOT_IN_POST": return `A receipt points to words that are not in the post: "${detail}"`;
    case "UNKNOWN_EVIDENCE": return `A receipt points to a source that does not exist (${detail}).`;
    case "NO_RECEIPTS": return "No claim in this post has a valid receipt.";
    case "TOO_LONG": return `Too long: ${detail}.`;
    case "HASHTAG_STUFFING": return "Too many hashtags. The limit is 2.";
    case "ENGAGEMENT_BAIT": return "This asks for likes or follows.";
    case "ALL_CAPS": return "The whole post is in capital letters.";
    case "DUPLICATE": return `This is ${detail}.`;
    case "EMPTY": return "The post is empty.";
    default: return code;
  }
}

export const failText: Record<string, string> = {
  AI_BUSY: "The free AI services are busy right now. Try again later, or open a saved example.",
  REPO_NOT_FOUND: "Repo not found, or it is private.",
  GITHUB_LIMIT: "GitHub's request limit is used up. Try again in an hour.",
  GITHUB_DOWN: "GitHub did not answer. Try again in a minute.",
};
