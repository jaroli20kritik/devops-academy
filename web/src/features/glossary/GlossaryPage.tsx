import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useManifest } from "../../lib/manifest";
import { letterOf, searchGlossary, useGenerated, type GlossaryTerm } from "../../lib/reference";
import { Card, Crumbs, ErrorBox, Loading, Rich } from "../../components/ui";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function GlossaryPage() {
  const data = useGenerated<{ terms: GlossaryTerm[] }>("glossary.json");
  const manifest = useManifest();
  const { hash } = useLocation();
  const [query, setQuery] = useState("");
  const [module, setModule] = useState<string | null>(null);

  const terms = useMemo(() => searchGlossary(data.data?.terms ?? [], query, module), [data.data, query, module]);
  const groups = useMemo(() => {
    const g = new Map<string, GlossaryTerm[]>();
    for (const t of terms) g.set(letterOf(t.term), [...(g.get(letterOf(t.term)) ?? []), t]);
    return g;
  }, [terms]);

  useEffect(() => {
    if (data.data && hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [data.data, hash]);

  if (data.isLoading || manifest.isLoading) return <Loading what="Glossary" />;
  if (data.error || !data.data) return <ErrorBox error={data.error} />;
  const modTitle = (slug: string) => manifest.data?.modules.find((m) => m.slug === slug)?.title ?? slug;
  const usedModules = (manifest.data?.modules ?? []).map((m) => m.slug).filter((s) => data.data!.terms.some((t) => t.modules.includes(s)));

  return (
    <div className="mx-auto max-w-4xl">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Glossary" }]} />
      <h1 className="mt-4 text-3xl font-bold">Glossary</h1>
      <p className="mt-1.5 text-muted">
        {data.data.terms.length} DevOps terms, simple Hinglish mein — har term ke saath us lesson ka link jahan wo detail mein hai.
      </p>

      <div className="mt-5 flex flex-wrap gap-3">
        <label className="min-w-60 flex-1">
          <span className="sr-only">Term dhoondho</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Term dhoondho… (jaise pod, OIDC, cardinality)"
            className="h-11 w-full rounded-lg border border-line bg-panel px-3"
          />
        </label>
        <label>
          <span className="sr-only">Module filter</span>
          <select value={module ?? ""} onChange={(e) => setModule(e.target.value || null)} className="h-11 rounded-lg border border-line bg-panel px-2">
            <option value="">Saare modules</option>
            {usedModules.map((m) => (
              <option key={m} value={m}>
                {modTitle(m)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <nav aria-label="A to Z" className="z-10 mt-4 sm:sticky sm:top-16 flex flex-wrap gap-1 bg-bg py-2">
        {LETTERS.map((l) =>
          groups.has(l) ? (
            <a key={l} href={`#letter-${l}`} className="grid size-8 place-items-center rounded font-semibold text-accent-ink hover:bg-accent-soft">
              {l}
            </a>
          ) : (
            <span key={l} aria-hidden="true" className="grid size-8 place-items-center text-muted/50">
              {l}
            </span>
          ),
        )}
      </nav>

      {terms.length === 0 && <p className="mt-6 text-muted">Koi term nahi mila. Doosra shabd try karo.</p>}
      {[...groups.entries()].map(([letter, list]) => (
        <section key={letter} aria-labelledby={`letter-${letter}`} className="mt-6">
          <h2 id={`letter-${letter}`} className="scroll-mt-28 border-b border-line pb-1 text-xl font-bold">
            {letter}
          </h2>
          <dl className="mt-3 flex flex-col gap-3">
            {list.map((t) => (
              <Card key={t.term} className="!p-4">
                <dt id={t.term} className="scroll-mt-28 font-semibold">
                  {t.term}
                  {t.aka.length > 0 && <span className="ml-2 text-sm font-normal text-muted">({t.aka.join(", ")})</span>}
                </dt>
                <dd className="mt-1.5">
                  <p>
                    <Rich text={t.definition} />
                  </p>
                  {t.example && <code className="mt-2 block rounded bg-panel-2 px-2 py-1 text-[13px]">{t.example}</code>}
                  <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                    {t.modules.map((m) => (
                      <Link key={m} to={`/modules/${m}`} className="text-muted hover:text-ink">
                        {modTitle(m)}
                      </Link>
                    ))}
                    {t.lesson && (
                      <Link to={`/modules/${t.lesson}`} className="text-accent-ink underline underline-offset-2">
                        Lesson padho →
                      </Link>
                    )}
                  </p>
                </dd>
              </Card>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
