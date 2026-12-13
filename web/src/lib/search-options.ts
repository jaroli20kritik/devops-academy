/** Build script aur browser dono ko same MiniSearch options chahiye, warna saved index load nahi hota. */
export const SEARCH_OPTIONS = {
  idField: "id",
  fields: ["title", "section", "text"],
  storeFields: ["title", "section", "url", "module"],
  searchOptions: { boost: { title: 3, section: 2 }, prefix: true, fuzzy: 0.2 },
} as const;

export type SearchDoc = {
  id: string;
  title: string;
  section: string;
  text: string;
  url: string;
  module: string;
};
