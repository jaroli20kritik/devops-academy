import { useEffect, useRef } from "react";
import Editor, { loader, type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/csharp/register";
import "monaco-editor/languages/definitions/yaml/register";
import "monaco-editor/languages/definitions/dockerfile/register";
import "monaco-editor/languages/definitions/shell/register";
import "monaco-editor/languages/definitions/bicep/register";
import "monaco-editor/languages/definitions/hcl/register";
import "monaco-editor/languages/definitions/javascript/register";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";

// Monaco CDN se nahi, isi app ke bundle se load hota hai (offline/local bhi chale).
(self as unknown as { MonacoEnvironment: { getWorker: () => Worker } }).MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

/** JSON ke liye alag worker-based service nahi; JavaScript tokenizer se highlighting kaafi hai. */
const LANG: Record<string, string> = { json: "javascript" };

export type CodeEditorProps = {
  value: string;
  language: string;
  dark: boolean;
  highlight: [number, number] | null;
  onChange: (v: string) => void;
};

export default function CodeEditor({ value, language, dark, highlight, onChange }: CodeEditorProps) {
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const decorations = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);

  const onMount: OnMount = (editor) => {
    editorRef.current = editor as unknown as monaco.editor.IStandaloneCodeEditor;
    decorations.current = editorRef.current.createDecorationsCollection([]);
  };

  useEffect(() => {
    const ed = editorRef.current;
    if (!ed || !decorations.current) return;
    if (!highlight) {
      decorations.current.clear();
      return;
    }
    const [a, b] = highlight;
    decorations.current.set([
      { range: new monaco.Range(a, 1, b, 1), options: { isWholeLine: true, className: "pg-line-highlight", linesDecorationsClassName: "pg-line-marker" } },
    ]);
    ed.revealLinesInCenterIfOutsideViewport(a, b);
  }, [highlight]);

  return (
    <Editor
      height="440px"
      language={LANG[language] ?? language}
      value={value}
      theme={dark ? "vs-dark" : "vs"}
      onChange={(v) => onChange(v ?? "")}
      onMount={onMount}
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace",
        scrollBeyondLastLine: false,
        wordWrap: "on",
        tabSize: 2,
        automaticLayout: true,
        renderWhitespace: "selection",
      }}
    />
  );
}
