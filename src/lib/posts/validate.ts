import twitter from "twitter-text";
import type { Problem } from "./receipts";

const BAIT = /\b(like if you|rt if|retweet if|follow (me )?for more|comment ["“]?\w+["”]? (and|to) )/i;
const graphemes = (s: string) => [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)].length;

export function validatePost(text: string, channel: "x" | "bluesky" | "linkedin"): Problem[] {
  const out: Problem[] = [];
  const add = (code: string, detail: string) => out.push({ code, detail });
  if (!text.trim()) add("EMPTY", "");
  if (channel === "x") {
    const n = twitter.parseTweet(text).weightedLength; // links count 23, emoji 2
    if (n > 280) add("TOO_LONG", `${n}/280`);
  }
  if (channel === "bluesky") {
    const n = graphemes(text);
    if (n > 300) add("TOO_LONG", `${n}/300`);
  }
  if (channel === "linkedin" && text.length > 3000) add("TOO_LONG", `${text.length}/3000`);
  if ((text.match(/#\w+/g) ?? []).length > 2) add("HASHTAG_STUFFING", "max 2");
  if (BAIT.test(text)) add("ENGAGEMENT_BAIT", "");
  const letters = text.replace(/[^a-z]/gi, "");
  if (letters.length > 20 && letters === letters.toUpperCase()) add("ALL_CAPS", "");
  return out;
}

/** Free X publishing: opens X's own composer. The user presses Post. */
export const xIntentUrl = (text: string) => `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
