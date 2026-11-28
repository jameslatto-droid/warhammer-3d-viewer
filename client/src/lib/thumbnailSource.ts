export type ThumbnailSourceFile = { name?: string; size?: string | number | null; webContentLink?: string | null };

export const MAX_THUMBNAIL_SOURCE_BYTES = 60 * 1024 * 1024;

const fileType = (name = "") => name.toLowerCase().endsWith(".3mf") ? "3mf" : name.toLowerCase().endsWith(".stl") ? "stl" : null;

// The largest renderable part is usually the main body; very large meshes are skipped to keep batches moving.
export function pickThumbnailSource(files: ThumbnailSourceFile[] | null | undefined) {
  const candidates = (files ?? [])
    .filter(file => file.webContentLink && fileType(file.name))
    .map(file => ({ file, size: Number(file.size) || 0 }));
  if (!candidates.length) return null;
  const withinLimit = candidates.filter(candidate => candidate.size <= MAX_THUMBNAIL_SOURCE_BYTES);
  const chosen = withinLimit.length
    ? withinLimit.reduce((best, candidate) => candidate.size > best.size ? candidate : best)
    : candidates.reduce((best, candidate) => candidate.size < best.size ? candidate : best);
  return { fileUrl: chosen.file.webContentLink!, fileType: fileType(chosen.file.name)! as "stl" | "3mf" };
}
