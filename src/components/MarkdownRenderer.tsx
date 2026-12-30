"use client";

import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy, Play } from "lucide-react";

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const langMatch = /language-([\w+#-]+)/.exec(className || "");
  const lang = langMatch?.[1] || "code";

  const extractText = (node: React.ReactNode): string => {
    if (typeof node === "string") return node;
    if (typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(extractText).join("");
    if (React.isValidElement(node)) {
      const props = node.props as { children?: React.ReactNode };
      return extractText(props.children);
    }
    return "";
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(extractText(children).replace(/\n$/, ""));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--code-bg)]">
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
        <span>{lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-zinc-300 transition hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="overflow-x-auto p-3.5 text-[13px] leading-relaxed">
        <code className={className}>{children}</code>
      </div>
    </div>
  );
}

function transformYouTubeTags(markdown: string): string {
  // Skip fenced code blocks and inline code spans so literal examples stay untouched
  return markdown.replace(
    /(```[\s\S]*?```|`[^`\n]+`)|\[\[yt:([^\]]+?)\]\]/g,
    (match, codeSegment: string | undefined, rawTitle: string | undefined) => {
      if (codeSegment) return match;
      const title = (rawTitle ?? "").trim();
      if (!title) return match;
      const safeLabel = title.replace(/[\[\]]/g, "");
      const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(title)}`;
      return `[${safeLabel}](${ytSearchUrl})`;
    }
  );
}

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [rehypeKatex, rehypeHighlight];
const MARKDOWN_COMPONENTS = {
  pre({ children }: { children?: React.ReactNode }) {
    return <>{children}</>;
  },
  code({
    className,
    children,
    ...props
  }: React.ComponentPropsWithoutRef<"code">) {
    const isBlock = Boolean(className) || String(children).includes("\n");
    if (isBlock) {
      return <CodeBlock className={className}>{children}</CodeBlock>;
    }
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  },
  a({ href, children }: React.ComponentPropsWithoutRef<"a">) {
    const isYouTubeSearch =
      typeof href === "string" &&
      href.startsWith("https://www.youtube.com/results?search_query=");
    if (isYouTubeSearch) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text)] no-underline transition hover:bg-[var(--bg-hover)]"
        >
          <Play className="h-3 w-3 shrink-0 fill-current" />
          <span>{children}</span>
        </a>
      );
    }
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-[var(--border-strong)] underline-offset-3 hover:decoration-[var(--text)]"
      >
        {children}
      </a>
    );
  },
};

export const MarkdownRenderer = React.memo(function MarkdownRenderer({
  content,
}: {
  content: string;
}) {
  const processedContent = React.useMemo(() => transformYouTubeTags(content), [content]);
  return (
    <div className="nous-prose">
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={MARKDOWN_COMPONENTS}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
});

