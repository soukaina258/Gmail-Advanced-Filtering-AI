"use client"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { type EmailTemplate, getUserTemplates } from "@/lib/template-manager"
import { Sparkles } from "lucide-react"

interface TemplateSuggestionsProps {
  emailContent: string
  userEmail: string
  onSelectTemplate: (template: EmailTemplate) => void
}

export default function TemplateSuggestions({ emailContent, userEmail, onSelectTemplate }: TemplateSuggestionsProps) {
  const [suggestedTemplates, setSuggestedTemplates] = useState<EmailTemplate[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function getSuggestions() {
      setIsLoading(true)
      try {
        // Get all user templates
        const allTemplates = getUserTemplates(userEmail)

        if (allTemplates.length === 0) {
          setIsLoading(false)
          return
        }

        // Call the API to get suggestions
        const response = await fetch("/api/suggest-templates", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            emailContent,
            templates: allTemplates,
          }),
        })

        if (!response.ok) {
          throw new Error("Failed to get template suggestions")
        }

        const data = await response.json()
        setSuggestedTemplates(data.suggestedTemplates)
      } catch (error) {
        console.error("Error getting template suggestions:", error)
        // Fallback to showing some random templates if AI fails
        const allTemplates = getUserTemplates(userEmail)
        if (allTemplates.length > 0) {
          // Just show up to 3 random templates as fallback
          setSuggestedTemplates(allTemplates.sort(() => 0.5 - Math.random()).slice(0, Math.min(3, allTemplates.length)))
        }
      } finally {
        setIsLoading(false)
      }
    }

    if (emailContent && userEmail) {
      getSuggestions()
    }
  }, [emailContent, userEmail])

  if (isLoading) {
    return (
      <div className="mb-4 space-y-2">
        <div className="flex items-center gap-2 text-sm text-[#a5adcb]">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <span>Suggested templates</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 bg-[#1a1f36]" />
          ))}
        </div>
      </div>
    )
  }

  if (suggestedTemplates.length === 0) {
    return null
  }

  return (
    <div className="mb-4 space-y-2">
      <div className="flex items-center gap-2 text-sm text-[#a5adcb]">
        <Sparkles className="h-4 w-4 text-amber-400" />
        <span>Suggested templates</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {suggestedTemplates.map((template) => (
          <Card
            key={template.id}
            className="bg-[#1a1f36] border-[#2d3452] hover:border-[#3c7df7] cursor-pointer transition-colors"
            onClick={() => onSelectTemplate(template)}
          >
            <CardContent className="p-3">
              <div className="font-medium text-sm text-[#e6e8f0] mb-1">{template.title}</div>
              <div className="text-xs text-[#a5adcb] line-clamp-2">{template.body}</div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
