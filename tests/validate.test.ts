import { describe, expect, it } from "vitest";
import { validatePost } from "@/lib/posts/validate";
import { composerUrl, withLink } from "@/lib/publish/intents";

const codes = (t: string, c: "x" | "bluesky" | "linkedin") => validatePost(t, c).map((p) => p.code);

describe("post validator", () => {
  it("counts a rocket as 2 on X", () => {
    expect(codes("🚀".repeat(140), "x")).toEqual([]);
    expect(codes("🚀".repeat(141), "x")).toEqual(["TOO_LONG"]);
  });
  it("counts a 90-character URL as 23 on X", () => {
    const url = `https://example.com/${"a".repeat(70)}`;
    expect(url).toHaveLength(90);
    expect(codes(`${"b".repeat(256)} ${url}`, "x")).toEqual([]);
    expect(codes(`${"b".repeat(257)} ${url}`, "x")).toEqual(["TOO_LONG"]);
  });
  it("counts graphemes on Bluesky", () => {
    expect(codes("👩‍💻".repeat(300), "bluesky")).toEqual([]);
    expect(codes("👩‍💻".repeat(301), "bluesky")).toEqual(["TOO_LONG"]);
  });
  it("limits LinkedIn", () => expect(codes("a".repeat(3001), "linkedin")).toEqual(["TOO_LONG"]));
  it("finds hashtags, bait, capitals and empty text", () => {
    expect(codes("#a1 #b2 #c3 hello", "x")).toContain("HASHTAG_STUFFING");
    expect(codes("Like if you agree", "x")).toContain("ENGAGEMENT_BAIT");
    expect(codes("THIS IS A VERY LOUD POST ABOUT CODE", "x")).toContain("ALL_CAPS");
    expect(codes("  ", "x")).toContain("EMPTY");
  });
});

describe("composer links", () => {
  it("adds the receipt link only when it fits", () => {
    const url = "https://github.com/acme/app/commit/abc";
    expect(withLink("Short post", url, "x")).toBe(`Short post\n\n${url}`);
    expect(withLink("a".repeat(270), url, "x")).toBe("a".repeat(270));
    expect(new URL(composerUrl("a & b #c", "x")).searchParams.get("text")).toBe("a & b #c");
  });
});
