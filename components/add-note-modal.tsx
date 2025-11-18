"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { StickyNote, Plus } from "lucide-react"
import { addEmailNote } from "@/lib/email-status"
import { useToast } from "@/hooks/use-toast"

interface AddNoteModalProps {
  isOpen: boolean
  onClose: () => void
  emailId: string
  emailSubject: string
  onSuccess?: () => void
}

export default function AddNoteModal({ isOpen, onClose, emailId, emailSubject, onSuccess }: AddNoteModalProps) {
  const [note, setNote] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { toast } = useToast()

  const handleSubmit = () => {
    if (!note.trim()) return

    setIsSubmitting(true)
    try {
      const timestamp = new Date().toISOString()
      const noteObj = { text: note.trim(), timestamp }

      addEmailNote(emailId, noteObj)

      toast({
        title: "Note added",
        description: "Your note has been added to this email.",
      })

      setNote("")
      if (onSuccess) onSuccess()
      onClose()
    } catch (error) {
      console.error("Error adding note:", error)
      toast({
        title: "Error",
        description: "Failed to add note. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="bg-[#252b43] border-[#2d3452] text-[#e6e8f0] sm:max-w-md"
        aria-describedby="add-note-description"
      >
        <DialogHeader>
          <DialogTitle className="text-[#e6e8f0] flex items-center">
            <StickyNote className="h-5 w-5 mr-2 text-[#9254de]" />
            Add Note
          </DialogTitle>
          <DialogDescription id="add-note-description" className="text-[#a5adcb]">
            Add an internal note to: <span className="font-medium">{emailSubject}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <Textarea
            placeholder="Write your note here... (Markdown supported)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-[120px] bg-[#1a1f36] border-[#2d3452] text-[#e6e8f0]"
          />

          <div className="text-xs text-[#a5adcb]">
            <p>* Notes are internal only and will never be sent to the email sender.</p>
            <p>* Markdown formatting is supported.</p>
          </div>
        </div>

        <DialogFooter className="sm:justify-between">
          <Button variant="outline" onClick={onClose} className="border-[#2d3452] text-[#a5adcb] hover:bg-[#1a1f36]">
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || !note.trim()}
            className="bg-[#9254de] hover:bg-[#9254de]/90"
          >
            <Plus className="h-4 w-4 mr-2" />
            {isSubmitting ? "Adding..." : "Add Note"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
