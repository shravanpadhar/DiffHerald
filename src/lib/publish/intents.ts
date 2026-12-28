import twitter from "twitter-text";
import { xIntentUrl } from "../posts/validate";

/** Adds the receipt link only when the post still fits. */
export function withLink(text: string, url: string | null, channel: "x" | "linkedin"): string {
  if (!url) return text;
  const full = `${text}\n\n${url}`;
  const fits = channel === "x" ? twitter.parseTweet(full).weightedLength <= 280 : full.length <= 3000;
  return fits ? full : text;
}

export const composerUrl = (text: string, channel: "x" | "linkedin") =>
  channel === "x" ? xIntentUrl(text) : `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`;
