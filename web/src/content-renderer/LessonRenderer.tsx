import { Link } from "react-router-dom";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { AnalogyTable, BeforeAfter, CodeBlock, CodeExplain, MermaidView, MistakeCallout, TerminalBlock, VisualSteps } from "./blocks";

const textOf = (node: ReactNode): string =>
  Children.toArray(node)
    .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : isValidElement<{ children?: ReactNode }>(c) ? textOf(c.props.children) : ""))
    .join("");

/** "7. Architecture diagram" → "section-7" (search results aur TOC isi id pe link karte hain). */
export const sectionId = (heading: string) => {
  const m = /^(\d+)\./.exec(heading.trim());
  return m ? `section-${m[1]}` : heading.toLowerCase().replace(/[^a-z0-9]+/g, "-");
};

export function renderBlock(lang: string, code: string) {
  switch (lang) {
    case "mermaid":
      return <MermaidView code={code} />;
    case "terminal":
      return <TerminalBlock code={code} />;
    case "code-explain":
      return <CodeExplain code={code} />;
    case "callout-mistake":
      return <MistakeCallout code={code} />;
    case "analogy":
      return <AnalogyTable code={code} />;
    case "visual-steps":
      return <VisualSteps code={code} />;
    case "before-after":
      return <BeforeAfter code={code} />;
    default:
      return <CodeBlock lang={lang} code={code} />;
  }
}

const components: Components = {
  h2: ({ children }) => <h2 id={sectionId(textOf(children))}>{children}</h2>,
  pre: ({ children }) => {
    const child = Children.toArray(children)[0];
    if (!isValidElement(child)) return <pre>{children}</pre>;
    const props = (child as ReactElement<{ className?: string; children?: ReactNode }>).props;
    const lang = /language-([\w-]+)/.exec(props.className ?? "")?.[1] ?? "";
    return renderBlock(lang, textOf(props.children).replace(/\n$/, ""));
  },
  table: ({ children }) => (
    <div className="my-5 overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
  a: ({ href, children }) => {
    // Site ke andar ke links router se, taaki sub-path hosting (GitHub Pages) pe bhi sahi jagah jaayein.
    if (href && href.startsWith("/") && !href.startsWith("//")) return <Link to={href}>{children}</Link>;
    const external = !!href && /^https?:/.test(href);
    return (
      <a href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {children}
        {external && <span aria-hidden="true"> ↗</span>}
      </a>
    );
  },
};

export function LessonRenderer({ markdown }: { markdown: string }) {
  return (
    <div className="lesson-prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

/** TOC ke liye `## ` headings (code blocks ke andar wale chhod ke). */
export function headingsOf(markdown: string): { id: string; text: string }[] {
  const out: { id: string; text: string }[] = [];
  let inFence = false;
  for (const line of markdown.split("\n")) {
    if (/^(```|~~~)/.test(line)) inFence = !inFence;
    else if (!inFence && /^##\s+/.test(line) && !line.startsWith("###")) {
      const text = line.replace(/^##\s+/, "").trim();
      out.push({ id: sectionId(text), text });
    }
  }
  return out;
}
