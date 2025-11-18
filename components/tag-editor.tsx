"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { X, Plus, Save, AlertCircle } from "lucide-react"
import { getCategoryTags, saveCategoryTags } from "@/lib/category-tag-manager"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { toast } from "@/components/ui/use-toast"
import { Category } from "@prisma/client"

interface TagEditorProps {
  category: Category
  userEmail?: string
  onSave?: () => void
  className?: string
}

export default function TagEditor({ category, userEmail = "", onSave, className = "" }: TagEditorProps) {
  const [tags, setTags] = useState<string[]>([])
  const [newTag, setNewTag] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isDirty, setIsDirty] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  // Load tags when component mounts or category changes
  useEffect(() => {
    const loadTags = () => {
      try {
        setIsLoading(true)
        setError(null)
        // Get tags for this category
        const categoryTags = category.tags
        setTags(categoryTags)
        setIsDirty(false)
      } catch (err) {
        console.error("Error loading tags:", err)
        setError("Failed to load tags. Please try again.")
      } finally {
        setIsLoading(false)
      }
    }

    loadTags()

    // Listen for changes
    const handleTagsChanged = (e: Event) => {
      const customEvent = e as CustomEvent
      if (customEvent.detail?.category === category.name) {
        loadTags()
      }
    }

    window.addEventListener("category-tags-changed", handleTagsChanged)

    return () => {
      window.removeEventListener("category-tags-changed", handleTagsChanged)
    }
  }, [category, userEmail])

  const handleAddTag = () => {
    if (!newTag.trim()) return

    // Check if tag already exists (case insensitive)
    if (tags.some((tag) => tag.toLowerCase() === newTag.trim().toLowerCase())) {
      setError(`Tag "${newTag.trim()}" already exists`)
      return
    }

    // Add new tag
    const updatedTags = [...tags, newTag.trim()]
    setTags(updatedTags)
    setNewTag("")
    setError(null)
    setIsDirty(true)
  }

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((tag) => tag !== tagToRemove))
    setIsDirty(true)
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      // Save tags to localStorage
      saveCategoryTags(category.name, tags, userEmail)
      setIsDirty(false)

      toast({
        title: "Tags saved",
        description: `Tags for "${category}" have been updated.`,
      })

      if (onSave) onSave()
    } catch (error) {
      console.error("Error saving tags:", error)
      toast({
        title: "Error",
        description: "Failed to save tags. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return <div className="text-center py-4">Loading tags...</div>
  }

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex">
        <Input
          placeholder="Add new keyword..."
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          className="bg-background border-border text-foreground"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              handleAddTag()
            }
          }}
        />
        <Button onClick={handleAddTag} className="ml-2 bg-primary hover:bg-primary/90 text-primary-foreground" disabled={!newTag.trim()}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 max-h-60 overflow-y-auto p-1">
        {tags?.length === 0 ? (
          <p className="text-muted-foreground text-sm italic">
            No keywords added yet. Add some keywords to help categorize emails.
          </p>
        ) : (
          tags.map((tag) => (
            <div
              key={tag}
              className="px-2 py-1 rounded bg-muted text-foreground border border-border flex items-center gap-1"
            >
              {tag}
              <button
                onClick={() => handleRemoveTag(tag)}
                className="ml-1 text-muted-foreground hover:text-red-400 transition-colors"
                aria-label={`Remove ${tag} tag`}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="flex justify-end">
        <Button onClick={handleSave} className="bg-primary hover:bg-primary/90 text-primary-foreground" disabled={!isDirty || isSaving}>
          <Save className="h-4 w-4 mr-2" />
          Save Changes
        </Button>
      </div>
    </div>
  )
}
