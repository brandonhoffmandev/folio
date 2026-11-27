"use client";

import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? "⌘" : "Ctrl+";

type BlockStyle = "paragraph" | "h1" | "h2" | "h3";

export function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      blockquote: e.isActive("blockquote"),
      align: (["center", "right"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
      block: ([1, 2, 3] as const).reduce<BlockStyle>(
        (found, level) => (e.isActive("heading", { level }) ? (`h${level}` as BlockStyle) : found),
        "paragraph",
      ),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();

  function setBlock(style: BlockStyle) {
    if (style === "paragraph") chain().setParagraph().run();
    else
      chain()
        .setHeading({ level: Number(style.slice(1)) as 1 | 2 | 3 })
        .run();
  }

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex flex-wrap items-center gap-0.5 rounded-xl border border-stone-200 bg-white px-2 py-1.5 shadow-sm"
    >
      <Tool icon={Undo2} label={`Undo (${mod}Z)`} onClick={() => chain().undo().run()} disabled={!state.canUndo} />
      <Tool
        icon={Redo2}
        label={`Redo (${mod}Shift+Z)`}
        onClick={() => chain().redo().run()}
        disabled={!state.canRedo}
      />
      <Divider />
      <label className="sr-only" htmlFor="block-style">
        Text style
      </label>
      <select
        id="block-style"
        value={state.block}
        onChange={(e) => setBlock(e.target.value as BlockStyle)}
        className="h-8 rounded-md border-0 bg-transparent py-0 pr-7 pl-2 text-sm text-stone-800 hover:bg-stone-100 focus:ring-2 focus:ring-brand-200"
      >
        <option value="paragraph">Normal text</option>
        <option value="h1">Title</option>
        <option value="h2">Heading</option>
        <option value="h3">Subheading</option>
      </select>
      <Divider />
      <Tool icon={Bold} label={`Bold (${mod}B)`} active={state.bold} onClick={() => chain().toggleBold().run()} />
      <Tool
        icon={Italic}
        label={`Italic (${mod}I)`}
        active={state.italic}
        onClick={() => chain().toggleItalic().run()}
      />
      <Tool
        icon={Underline}
        label={`Underline (${mod}U)`}
        active={state.underline}
        onClick={() => chain().toggleUnderline().run()}
      />
      <Tool
        icon={Strikethrough}
        label="Strikethrough"
        active={state.strike}
        onClick={() => chain().toggleStrike().run()}
      />
      <Divider />
      <Tool
        icon={List}
        label="Bulleted list"
        active={state.bulletList}
        onClick={() => chain().toggleBulletList().run()}
      />
      <Tool
        icon={ListOrdered}
        label="Numbered list"
        active={state.orderedList}
        onClick={() => chain().toggleOrderedList().run()}
      />
      <Tool icon={Quote} label="Quote" active={state.blockquote} onClick={() => chain().toggleBlockquote().run()} />
      <Divider />
      <Tool
        icon={AlignLeft}
        label="Align left"
        active={state.align === "left"}
        onClick={() => chain().setTextAlign("left").run()}
      />
      <Tool
        icon={AlignCenter}
        label="Align center"
        active={state.align === "center"}
        onClick={() => chain().setTextAlign("center").run()}
      />
      <Tool
        icon={AlignRight}
        label="Align right"
        active={state.align === "right"}
        onClick={() => chain().setTextAlign("right").run()}
      />
      <Divider />
      <Tool
        icon={RemoveFormatting}
        label="Clear formatting"
        onClick={() => chain().unsetAllMarks().clearNodes().unsetTextAlign().run()}
      />
    </div>
  );
}

function Tool({
  icon: Icon,
  label,
  onClick,
  active,
  disabled,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()} // keep the text selection
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      title={label}
      className="inline-flex size-8 items-center justify-center rounded-md text-stone-700 transition hover:bg-stone-100 disabled:opacity-35 aria-pressed:bg-brand-100 aria-pressed:text-brand-800"
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

function Divider() {
  return <span className="mx-1 h-5 w-px bg-stone-200" aria-hidden />;
}
