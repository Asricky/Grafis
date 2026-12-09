"use client";
import { useState } from "react";
import { Copy, Check } from "lucide-react";
export default function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className="text-button"
      aria-label="Salin copywriting"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}{" "}
      {copied ? "Tersalin" : "Salin teks"}
    </button>
  );
}
