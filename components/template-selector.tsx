"use client"

import { useState, useEffect, useRef, type RefObject } from "react"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { type EmailTemplate, getUserTemplates, searchTemplates } from "@/lib/template-manager"
import { FileText } from "lucide-react"

interface TemplateSelectorProps {
  userEmail: string
  onSelectTemplate: (template: EmailTemplate) => void
  triggerRef: RefObject<HTMLElement>
  searchQuery?: string
}

export default function TemplateSelector({
  userEmail,
  onSelectTemplate,
  triggerRef,
  searchQuery = "",
}: TemplateSelectorProps) {
  const [open, setOpen] = useState(false)
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [query, setQuery] = useState(searchQuery)
  const [filteredTemplates, setFilteredTemplates] = useState<EmailTemplate[]>([])
  const commandRef = useRef<HTMLDivElement>(null)

  // Helper function to strip HTML tags for preview
  const getCleanPreview = (htmlContent: string, maxLength = 60) => {
    const cleanText = htmlContent.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
    if (cleanText.length <= maxLength) return cleanText
    return cleanText.substring(0, maxLength) + "..."
  }

  // Load templates on mount and when userEmail changes
  useEffect(() => {
    if (userEmail) {
      const loadedTemplates = getUserTemplates(userEmail)
      setTemplates(loadedTemplates)
      setFilteredTemplates(loadedTemplates) // Initialize with all templates
    }
  }, [userEmail])

  // Filter templates when query changes
  useEffect(() => {
    if (query) {
      const filtered = searchTemplates(userEmail, query)
      setFilteredTemplates(filtered)
    } else {
      // When query is empty, show all templates
      setFilteredTemplates(templates)
    }
  }, [query, templates, userEmail])

  // Open the selector when searchQuery changes
  useEffect(() => {
    if (searchQuery) {
      setQuery(searchQuery)
      setOpen(true)
    }
  }, [searchQuery])

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+/ to open template selector
      if (e.ctrlKey && e.key === "/") {
        e.preventDefault()
        setOpen(true)
      }

      // Escape to close
      if (e.key === "Escape" && open) {
        setOpen(false)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [open])

  // Focus the input when opened
  useEffect(() => {
    if (open && commandRef.current) {
      const input = commandRef.current.querySelector("input")
      if (input) {
        setTimeout(() => {
          input.focus()
        }, 0)
      }
    }
  }, [open])

  // Handle trigger click
  useEffect(() => {
    const handleTriggerClick = () => {
      setOpen(true)
    }

    const triggerElement = triggerRef.current
    if (triggerElement) {
      triggerElement.addEventListener("click", handleTriggerClick)
      return () => triggerElement.removeEventListener("click", handleTriggerClick)
    }
  }, [triggerRef])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <span ref={triggerRef} />
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[350px] border-border bg-popover" align="start" side="bottom">
        <Command ref={commandRef} className="bg-transparent">
          <CommandInput
            placeholder="Search templates..."
            value={query}
            onValueChange={setQuery}
            className="border-b border-border text-foreground"
          />
          <CommandList className="max-h-[300px]">
            <CommandEmpty className="py-6 text-center text-muted-foreground">No templates found.</CommandEmpty>
            <CommandGroup heading="Your Templates" className="text-muted-foreground px-2 py-1.5 text-xs font-semibold">
              {filteredTemplates.length === 0 && templates.length > 0 && query && (
                <div className="py-6 text-center text-muted-foreground">No matching templates found.</div>
              )}
              {filteredTemplates.length === 0 && templates.length === 0 && (
                <div className="py-6 text-center text-muted-foreground">
                  No templates yet. Create templates to use them in your replies.
                </div>
              )}
              {filteredTemplates.map((template) => (
                <CommandItem
                  key={template.id}
                  onSelect={() => {
                    onSelectTemplate(template)
                    setOpen(false)
                  }}
                  className="flex items-start gap-2 p-2 cursor-pointer hover:bg-accent text-foreground"
                >
                  <FileText className="h-4 w-4 mt-0.5 text-primary" />
                  <div className="flex-1 overflow-hidden">
                    <div className="font-medium truncate">{template.title}</div>
                    <div className="text-xs text-muted-foreground line-clamp-2">{getCleanPreview(template.body)}</div>
                    {template.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {template.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 text-[10px] rounded-full bg-accent text-accent-foreground"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
