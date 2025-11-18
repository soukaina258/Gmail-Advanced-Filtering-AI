"use client"

import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import { TextStyle } from '@tiptap/extension-text-style'
import { Color } from '@tiptap/extension-color'
import { FontFamily } from '@tiptap/extension-font-family'
import Placeholder from '@tiptap/extension-placeholder'
import BulletList from '@tiptap/extension-bullet-list'
import OrderedList from '@tiptap/extension-ordered-list'
import ListItem from '@tiptap/extension-list-item'
import { Button } from "@/components/ui/button"
import { 
  Bold, 
  Italic, 
  Underline as UnderlineIcon, 
  List, 
  ListOrdered, 
  AlignLeft, 
  AlignCenter, 
  AlignRight,
  Undo,
  Redo,
  Type
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useState, useEffect } from "react"

// Client-side only editor
const EditorWrapper = ({ editor }: { editor: any }) => {
  return (
    <EditorContent
      editor={editor}
      className="prose max-w-none prose-ul:list-disc prose-ol:list-decimal prose-li:ml-4 prose-ul:pl-4 prose-ol:pl-4"
    />
  )
}

interface RichTextEditorProps {
  content: string
  onChange: (content: string) => void
  placeholder?: string
  className?: string
}

export function RichTextEditor({ content, onChange, placeholder, className }: RichTextEditorProps) {
  const [showFontMenu, setShowFontMenu] = useState(false)
  const [mounted, setMounted] = useState(false)
  
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        bulletList: false,
        orderedList: false,
        listItem: false,
      }),
      BulletList.configure({
        HTMLAttributes: {
          class: 'prose-bullet-list',
        },
      }),
      OrderedList.configure({
        HTMLAttributes: {
          class: 'prose-ordered-list',
        },
      }),
      ListItem.configure({
        HTMLAttributes: {
          class: 'prose-list-item',
        },
      }),
      Underline,
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      TextStyle,
      Color,
      FontFamily,
      Placeholder.configure({
        placeholder: placeholder || 'Write your message here...',
      }),
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML())
    },
    editorProps: {
      attributes: {
        class: 'focus:outline-none min-h-[200px] p-3 text-sm prose prose-sm max-w-none [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:ml-0',
      },
    },
    autofocus: false,
    injectCSS: false,
    immediatelyRender: false,
  })

  useEffect(() => {
    setMounted(true)
  }, [])

  // Handle external content updates (e.g., from AI suggestions)
  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content)
    }
  }, [content, editor])

  if (!mounted) {
    return <div className={cn("min-h-[200px] p-3 text-sm", className)}>{placeholder || 'Loading editor...'}</div>
  }

  if (!editor) {
    return null
  }

  const fontSizes = [
    { label: 'Small', value: '12px' },
    { label: 'Normal', value: '14px' },
    { label: 'Large', value: '18px' },
    { label: 'Huge', value: '24px' },
  ]

  const fonts = [
    { label: 'Sans Serif', value: 'Arial, sans-serif' },
    { label: 'Serif', value: 'Times New Roman, serif' },
    { label: 'Monospace', value: 'Courier New, monospace' },
  ]

  return (
    <div className={cn("border border-border rounded-md bg-background", className)}>
      {/* Toolbar */}
      <div className="border-b border-border p-2 flex items-center gap-1 flex-wrap">
        {/* Undo/Redo */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().undo().run()
          }}
          disabled={!editor.can().undo()}
          className="h-8 w-8 p-0"
        >
          <Undo className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().redo().run()
          }}
          disabled={!editor.can().redo()}
          className="h-8 w-8 p-0"
        >
          <Redo className="h-4 w-4" />
        </Button>

        <div className="w-px h-6 bg-border mx-1" />

        {/* Font Family Dropdown */}
        <div className="relative">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setShowFontMenu(!showFontMenu)
            }}
            className="h-8 px-3 text-sm"
          >
            {fonts.find(f => editor.isActive('textStyle', { fontFamily: f.value }))?.label || 'Sans Serif'}
          </Button>
          {showFontMenu && (
            <div className="absolute top-full left-0 mt-1 bg-background border border-border rounded-md shadow-lg z-10 min-w-[120px]">
              {fonts.map((font) => (
                <button
                  type="button"
                  key={font.value}
                  className={cn(
                    "w-full text-left px-3 py-2 text-sm hover:bg-accent",
                    editor.isActive('textStyle', { fontFamily: font.value }) && "bg-accent"
                  )}
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    editor.chain().focus().setFontFamily(font.value).run()
                    setShowFontMenu(false)
                  }}
                  style={{ fontFamily: font.value }}
                >
                  {font.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="w-px h-6 bg-border mx-1" />

        {/* Text Formatting */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().toggleBold().run()
          }}
          className={cn("h-8 w-8 p-0", editor.isActive('bold') && "bg-accent")}
        >
          <Bold className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().toggleItalic().run()
          }}
          className={cn("h-8 w-8 p-0", editor.isActive('italic') && "bg-accent")}
        >
          <Italic className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().toggleUnderline().run()
          }}
          className={cn("h-8 w-8 p-0", editor.isActive('underline') && "bg-accent")}
        >
          <UnderlineIcon className="h-4 w-4" />
        </Button>

        <div className="w-px h-6 bg-border mx-1" />

        {/* Text Alignment */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().setTextAlign('left').run()
          }}
          className={cn("h-8 w-8 p-0", editor.isActive({ textAlign: 'left' }) && "bg-accent")}
        >
          <AlignLeft className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().setTextAlign('center').run()
          }}
          className={cn("h-8 w-8 p-0", editor.isActive({ textAlign: 'center' }) && "bg-accent")}
        >
          <AlignCenter className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().setTextAlign('right').run()
          }}
          className={cn("h-8 w-8 p-0", editor.isActive({ textAlign: 'right' }) && "bg-accent")}
        >
          <AlignRight className="h-4 w-4" />
        </Button>

        <div className="w-px h-6 bg-border mx-1" />

        {/* Lists */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().toggleBulletList().run()
          }}
          className={cn("h-8 w-8 p-0", editor.isActive('bulletList') && "bg-accent")}
        >
          <List className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            editor.chain().focus().toggleOrderedList().run()
          }}
          className={cn("h-8 w-8 p-0", editor.isActive('orderedList') && "bg-accent")}
        >
          <ListOrdered className="h-4 w-4" />
        </Button>
      </div>

      {/* Editor Content */}
      <div className="min-h-[300px] [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:ml-0">
        <EditorWrapper editor={editor} />
      </div>
    </div>
  )
}

export default RichTextEditor
