import { describe, expect, it } from "vitest";
import { MAX_THUMBNAIL_SOURCE_BYTES, pickThumbnailSource } from "./thumbnailSource";

describe("pickThumbnailSource", () => {
  it("renders the largest model file within the size limit", () => {
    expect(pickThumbnailSource([
      { name: "Blade.stl", size: "1000", webContentLink: "/blade" },
      { name: "Body.STL", size: "90000", webContentLink: "/body" },
      { name: "Huge.stl", size: MAX_THUMBNAIL_SOURCE_BYTES + 1, webContentLink: "/huge" },
      { name: "Box.png", size: "999999", webContentLink: "/box" },
    ])).toEqual({ fileUrl: "/body", fileType: "stl" });
  });

  it("falls back to the smallest file when every mesh is oversized", () => {
    expect(pickThumbnailSource([
      { name: "A.3mf", size: MAX_THUMBNAIL_SOURCE_BYTES + 10, webContentLink: "/a" },
      { name: "B.stl", size: MAX_THUMBNAIL_SOURCE_BYTES + 5, webContentLink: "/b" },
    ])).toEqual({ fileUrl: "/b", fileType: "stl" });
    expect(pickThumbnailSource([{ name: "readme.txt", webContentLink: "/r" }])).toBeNull();
  });
});
