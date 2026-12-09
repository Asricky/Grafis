"use client";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Link as LinkIcon,
  Copy,
} from "lucide-react";
import { type RichNode, plain, https } from "@/lib/domain";
export function RichEditor({
  value,
  onChange,
  label,
}: {
  value: RichNode;
  onChange: (v: RichNode) => void;
  label: string;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: {
          openOnClick: false,
          protocols: ["https"],
          autolink: false,
          HTMLAttributes: { target: null, rel: null, class: null },
        },
      }),
    ],
    content: value,
    editorProps: {
      attributes: { "aria-label": label, class: "rich-input" },
      handlePaste: (_view, event) => {
        const html = event.clipboardData?.getData("text/html");
        if (html && /javascript:|data:|<script|<iframe/i.test(html)) {
          event.preventDefault();
          editor?.commands.insertContent(
            event.clipboardData?.getData("text/plain") ?? "",
          );
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getJSON() as RichNode),
  });
  return (
    <div className="rich-editor">
      <div
        className="rich-toolbar"
        role="toolbar"
        aria-label={`Format ${label}`}
      >
        <button
          type="button"
          className="icon-button"
          title="Tebal"
          aria-label="Tebal"
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold size={15} />
        </button>
        <button
          type="button"
          className="icon-button"
          title="Miring"
          aria-label="Miring"
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic size={15} />
        </button>
        <button
          type="button"
          className="icon-button"
          title="Daftar"
          aria-label="Daftar"
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <List size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          title="Daftar bernomor"
          aria-label="Daftar bernomor"
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          title="Tautan HTTPS"
          aria-label="Tautan HTTPS"
          onClick={() => {
            const url = prompt("Tautan HTTPS");
            if (url && https.safeParse(url).success)
              editor?.chain().focus().setLink({ href: url }).run();
            else if (url) alert("Gunakan URL HTTPS yang valid.");
          }}
        >
          <LinkIcon size={16} />
        </button>
        <button
          type="button"
          className="icon-button copy-button"
          title="Salin teks"
          aria-label="Salin teks"
          onClick={() => navigator.clipboard.writeText(plain(value))}
        >
          <Copy size={15} />
        </button>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
export function RichView({ value }: { value: RichNode | null | undefined }) {
  function render(n: RichNode, key: number): React.ReactNode {
    const children = n.content?.map(render);
    switch (n.type) {
      case "doc":
        return (
          <div className="rich-view" key={key}>
            {children}
          </div>
        );
      case "paragraph":
        return <p key={key}>{children ?? <br />}</p>;
      case "bulletList":
        return <ul key={key}>{children}</ul>;
      case "orderedList":
        return (
          <ol key={key} start={n.attrs?.start ?? 1}>
            {children}
          </ol>
        );
      case "listItem":
        return <li key={key}>{children}</li>;
      case "hardBreak":
        return <br key={key} />;
      case "text": {
        let result: React.ReactNode = n.text;
        n.marks?.forEach((m, i) => {
          if (m.type === "bold") result = <strong key={i}>{result}</strong>;
          if (m.type === "italic") result = <em key={i}>{result}</em>;
          if (m.type === "link" && https.safeParse(m.attrs?.href).success)
            result = (
              <a
                key={i}
                href={m.attrs!.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {result}
              </a>
            );
        });
        return <span key={key}>{result}</span>;
      }
      default:
        return null;
    }
  }
  return value ? render(value, 0) : null;
}
