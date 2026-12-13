import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import MiniSearch from "minisearch";
import { SEARCH_OPTIONS } from "../../lib/search-options";

type Hit = { id: string; title: string; section: string; url: string; module: string };

let indexPromise: Promise<MiniSearch> | null = null;
function loadIndex() {
  indexPromise ??= fetch(`${import.meta.env.BASE_URL}generated/search-index.json`)
    .then((r) => {
      if (!r.ok) throw new Error("search index missing");
      return r.text();
    })
    .then((json) => MiniSearch.loadJSON(json, { ...SEARCH_OPTIONS, fields: [...SEARCH_OPTIONS.fields], storeFields: [...SEARCH_OPTIONS.storeFields] }));
  return indexPromise;
}

export function SearchBox() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const listId = useId();
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    loadIndex()
      .then((idx) => {
        if (cancelled) return;
        const results = idx.search(query, SEARCH_OPTIONS.searchOptions).slice(0, 8) as unknown as Hit[];
        setHits(results);
        setActive(0);
      })
      .catch(() => setHits([]));
    return () => {
      cancelled = true;
    };
  }, [query]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = (hit: Hit) => {
    setOpen(false);
    setQuery("");
    navigate(hit.url);
  };

  return (
    <div ref={boxRef} className="relative min-w-0 flex-1 sm:max-w-md">
      <label htmlFor="site-search" className="sr-only">
        Search
      </label>
      <input
        id="site-search"
        type="search"
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder="Search lessons, commands…"
        value={query}
        onFocus={() => {
          setOpen(true);
          void loadIndex().catch(() => undefined);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, hits.length - 1));
          else if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
          else if (e.key === "Enter" && hits[active]) go(hits[active]);
          else if (e.key === "Escape") setOpen(false);
        }}
        className="h-11 w-full rounded-lg border border-line bg-panel px-3.5 text-sm placeholder:text-muted"
      />
      {open && query.trim().length >= 2 && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 top-12 z-40 max-h-96 overflow-y-auto rounded-lg border border-line bg-panel p-1 shadow-xl">
          {hits.length === 0 && <li className="px-3 py-2 text-sm text-muted">Koi result nahi mila</li>}
          {hits.map((h, i) => (
            <li
              key={h.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                go(h);
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer rounded-md px-3 py-2 ${i === active ? "bg-accent-soft" : ""}`}
            >
              <div className="text-sm font-medium">{h.title}</div>
              <div className="text-xs text-muted">
                {h.module} · {h.section}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
