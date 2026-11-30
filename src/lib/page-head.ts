/** Shared metadata shape; each content route supplies its own title and description. */
export function pageHead(title: string, description: string) {
  const fullTitle = `${title} — MamboDock`;
  return { meta: [
    { title: fullTitle },
    { name: "description", content: description },
    { property: "og:title", content: fullTitle },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] };
}
