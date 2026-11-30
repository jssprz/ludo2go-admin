'use client';

import dynamic from 'next/dynamic';
import { html } from '@codemirror/lang-html';
import { json } from '@codemirror/lang-json';
import { EditorView } from '@codemirror/view';

const CodeMirror = dynamic(() => import('@uiw/react-codemirror'), {
  ssr: false,
  loading: () => <div className="h-40 rounded-md border bg-muted/30" />
});

type CodeEditorProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  language: 'html' | 'json' | 'text';
  height?: string;
  disabled?: boolean;
};

export function CodeEditor({
  id,
  label,
  value,
  onChange,
  language,
  height = '320px',
  disabled
}: CodeEditorProps) {
  const extensions = [
    EditorView.lineWrapping,
    ...(language === 'html' ? [html()] : language === 'json' ? [json()] : [])
  ];
  return (
    <div className="overflow-hidden rounded-md border text-sm">
      <CodeMirror
        id={id}
        value={value}
        height={height}
        extensions={extensions}
        editable={!disabled}
        onChange={onChange}
        aria-label={label}
        basicSetup={{ lineNumbers: true, foldGutter: true }}
      />
    </div>
  );
}
