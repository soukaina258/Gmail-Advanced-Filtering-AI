"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogOverlay } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { Sparkles, Loader2 } from "lucide-react"

interface AIEmailPromptAssistantProps {
  isOpen: boolean
  onClose: () => void
  onGenerate: (generatedContent: { subject?: string; body: string }) => void
  context?: {
    type: "compose" | "reply"
    originalSubject?: string
    originalSender?: string
    originalBody?: string
    recipients?: string[]
  }
}

export function AIEmailPromptAssistant({
  isOpen,
  onClose,
  onGenerate,
  context,
}: AIEmailPromptAssistantProps) {
  const [prompt, setPrompt] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)
  const { toast } = useToast()

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      toast({
        title: "Prompt required",
        description: "Please enter a prompt to generate email content.",
        variant: "destructive",
      })
      return
    }

    setIsGenerating(true)

    try {
      const response = await fetch("/api/ai-email-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          context: context || {},
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Failed to generate email content")
      }

      const data = await response.json()

      // Call the onGenerate callback with the generated content
      onGenerate({
        subject: data.subject,
        body: data.body,
      })

      toast({
        title: "Email generated successfully!",
        description: "The AI has generated your email content based on your prompt.",
      })

      // Close the dialog and reset
      setPrompt("")
      onClose()
    } catch (error) {
      console.error("Error generating email:", error)
      toast({
        title: "Generation failed",
        description: error instanceof Error ? error.message : "Failed to generate email content",
        variant: "destructive",
      })
    } finally {
      setIsGenerating(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Allow Ctrl+Enter or Cmd+Enter to trigger generation
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault()
      handleGenerate()
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogOverlay style={{ zIndex: 199 }} />
      <DialogContent className="sm:max-w-[600px] bg-card border-border" style={{ zIndex: 200 }}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <Sparkles className="h-5 w-5 text-purple-500" />
            AI Email Prompting Assistant
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Describe what you want to write, and AI will generate the email content for you.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label htmlFor="prompt" className="text-sm font-medium text-foreground">
              Your Prompt
            </label>
            <Textarea
              id="prompt"
              placeholder={
                context?.type === "reply"
                  ? "Example: Write a professional reply thanking them for their inquiry and offering to schedule a meeting..."
                  : "Example: Write a professional email introducing our new product launch with a special discount offer..."
              }
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              className="min-h-[150px] bg-background border-border text-foreground placeholder:text-muted-foreground resize-none"
              disabled={isGenerating}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              Tip: Press <kbd className="px-1 py-0.5 bg-muted rounded text-xs">Ctrl+Enter</kbd> to generate
            </p>
          </div>

          {context && (
            <div className="p-3 bg-muted rounded-md border border-border">
              <h4 className="text-xs font-semibold text-muted-foreground mb-2">Context Information:</h4>
              <div className="space-y-1 text-xs text-muted-foreground">
                {context.type === "reply" && context.originalSubject && (
                  <p>
                    <span className="font-medium">Subject:</span> {context.originalSubject}
                  </p>
                )}
                {context.type === "reply" && context.originalSender && (
                  <p>
                    <span className="font-medium">From:</span> {context.originalSender}
                  </p>
                )}
                {context.type === "compose" && context.recipients && context.recipients.length > 0 && (
                  <p>
                    <span className="font-medium">To:</span> {context.recipients.join(", ")}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={isGenerating}>
            Cancel
          </Button>
          <Button
            onClick={handleGenerate}
            disabled={isGenerating || !prompt.trim()}
            className="bg-purple-600 hover:bg-purple-700 text-white"
          >
            {isGenerating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                Generate Email
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
