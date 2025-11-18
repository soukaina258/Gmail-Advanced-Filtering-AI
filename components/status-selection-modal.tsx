"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { CheckCircle, Clock, Loader2 } from "lucide-react"
import type { EmailStatusType } from "@/lib/email-status"

interface StatusSelectionModalProps {
  isOpen: boolean
  onStatusSelect: (status: EmailStatusType) => void
  onCancel?: () => void
  isSending?: boolean
}

export default function StatusSelectionModal({
  isOpen,
  onStatusSelect,
  onCancel,
  isSending = false,
}: StatusSelectionModalProps) {
  const [selectedStatus, setSelectedStatus] = useState<EmailStatusType | null>(null)

  const handleSelect = (status: EmailStatusType) => {
    setSelectedStatus(status)
  }

  const handleConfirm = () => {
    if (selectedStatus) {
      onStatusSelect(selectedStatus)
      // Reset the selected status after confirming
      setSelectedStatus(null)
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        // Only allow closing if explicitly cancelled
        if (!open && onCancel) onCancel()
      }}
    >
      <DialogContent
        className="bg-[#1a1f36] border-[#2d3452] text-[#e6e8f0]"
        onInteractOutside={(e) => e.preventDefault()} // Prevent closing by clicking outside
        onEscapeKeyDown={(e) => e.preventDefault()} // Prevent closing with Escape key
      >
        <DialogTitle className="text-xl font-bold text-[#e6e8f0]">Select Email Status</DialogTitle>
        <DialogDescription className="text-[#a5adcb]">
          Please select a status for this email. Your reply will be sent after saving.
        </DialogDescription>

        <div className="grid grid-cols-2 gap-4 my-4">
          <Button
            variant="outline"
            className={`flex flex-col items-center justify-center p-6 h-auto border-2 ${
              selectedStatus === "terminé"
                ? "border-emerald-500 bg-emerald-500/10"
                : "border-[#2d3452] hover:border-emerald-500/50 hover:bg-emerald-500/5"
            }`}
            onClick={() => handleSelect("terminé")}
            disabled={isSending}
          >
            <CheckCircle className="h-12 w-12 mb-2 text-emerald-500" />
            <span className="text-lg font-medium text-emerald-400">Terminé</span>
            <span className="text-xs text-[#a5adcb] mt-1">Task is complete</span>
          </Button>

          <Button
            variant="outline"
            className={`flex flex-col items-center justify-center p-6 h-auto border-2 ${
              selectedStatus === "en attente client"
                ? "border-orange-500 bg-orange-500/10"
                : "border-[#2d3452] hover:border-orange-500/50 hover:bg-orange-500/5"
            }`}
            onClick={() => handleSelect("en attente client")}
            disabled={isSending}
          >
            <Clock className="h-12 w-12 mb-2 text-orange-500" />
            <span className="text-lg font-medium text-orange-400">En attente client</span>
            <span className="text-xs text-[#a5adcb] mt-1">Waiting for client response</span>
          </Button>
        </div>

        <div className="flex gap-3">
          <Button
            onClick={handleConfirm}
            disabled={!selectedStatus || isSending}
            className="flex-1 bg-[#3c7df7] hover:bg-[#3c7df7]/90 disabled:bg-[#3c7df7]/50"
          >
            {isSending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending...
              </>
            ) : (
              "Save"
            )}
          </Button>

          {onCancel && (
            <Button
              onClick={onCancel}
              variant="outline"
              disabled={isSending}
              className="border-[#2d3452] text-[#a5adcb] hover:bg-[#252b43]"
            >
              Cancel
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
