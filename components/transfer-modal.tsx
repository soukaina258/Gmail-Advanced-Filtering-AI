"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogTitle, DialogClose, DialogDescription } from "./ui/dialog"
import { Button } from "./ui/button"
import { Input } from "./ui/input"
import { X, Send, Forward } from "lucide-react"
import { useToast } from "./ui/use-toast"
import type { Email, EmailReply } from "../lib/types"

interface TransferModalProps {
  isOpen: boolean
  onClose: () => void
  email: Email
  replies: EmailReply[]
  accessToken?: string
}

export default function TransferModal({ isOpen, onClose, email, replies, accessToken }: TransferModalProps) {
  const [recipientEmail, setRecipientEmail] = useState("")
  const [message, setMessage] = useState("")
  const [isSending, setIsSending] = useState(false)
  const { toast } = useToast()

  const handleSend = async () => {
    if (!recipientEmail.trim()) {
      toast({
        title: "Error",
        description: "Please enter a recipient email address.",
        variant: "destructive",
      })
      return
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(recipientEmail.trim())) {
      toast({
        title: "Error",
        description: "Please enter a valid email address.",
        variant: "destructive",
      })
      return
    }

    setIsSending(true)
    try {
      // Format the conversation for forwarding
      const forwardedContent = formatConversationForForward(email, replies, message)

      // Collect attachment data from email and replies
      const attachmentData: Array<{ messageId: string, attachmentId: string, filename: string, mimeType: string }> = []

      // Add attachments from original email
      if (email.attachments && email.attachments.length > 0) {
        email.attachments.forEach(att => {
          if (att.attachmentId) {
            attachmentData.push({
              messageId: email.id,
              attachmentId: att.attachmentId,
              filename: att.filename,
              mimeType: att.mimeType
            })
          }
        })
      }

      // Note: Reply attachments are stored differently (as base64 content in JSON)
      // They cannot be forwarded the same way as Gmail attachments
      // For now, we'll only forward original email attachments
      // TODO: Implement reply attachment forwarding by converting base64 content to files

      console.log(`Forwarding email with ${attachmentData.length} attachments`)

      // Prepare form data for attachments
      const formData = new FormData()
      formData.append('accessToken', accessToken || '')
      formData.append('to', recipientEmail.trim())
      formData.append('subject', `Fwd: ${email.subject}`)
      formData.append('html', forwardedContent)

      // Add attachment metadata
      if (attachmentData.length > 0) {
        formData.append('attachmentData', JSON.stringify(attachmentData))
      }

      const response = await fetch("/api/forward-email", {
        method: "POST",
        body: formData, // Use FormData instead of JSON for attachment support
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to forward email")
      }

      const originalAttachmentCount = email.attachments?.length || 0

      toast({
        title: "✅ Conversation forwarded",
        description: `Conversation forwarded to ${recipientEmail}${originalAttachmentCount > 0 ? ` with ${originalAttachmentCount} attachment(s)` : ''}`,
      })

      // Dispatch event to refresh email counts in dashboard (for sent category)
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("email-sent", {
            detail: { type: "forward", recipient: recipientEmail },
          }),
        )
      }

      // Mark the email as transferred
      try {
        await fetch(`/api/emails/${email.id}/transfer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        })
        console.log("Email marked as transferred")
      } catch (tagError) {
        console.warn("Failed to mark email as transferred:", tagError)
      }

      // Reset form and close modal
      setRecipientEmail("")
      setMessage("")
      onClose()
    } catch (error) {
      console.error("Error forwarding email:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to forward conversation",
        variant: "destructive",
      })
    } finally {
      setIsSending(false)
    }
  }

  const formatConversationForForward = (email: Email, replies: EmailReply[], userMessage: string) => {
    let html = ""

    // Add user's optional message at the top
    if (userMessage.trim()) {
      html += `<div style="margin-bottom: 20px; font-family: Arial, sans-serif; font-size: 14px; line-height: 1.4;">
        ${userMessage.replace(/\n/g, "<br>")}
      </div>`
    }

    // Add forwarded message container with nice styling
    html += `
    <div style="
      margin: 25px 0;
      padding: 20px;
      background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
      border: 1px solid #dee2e6;
      border-radius: 12px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
    ">
      <!-- Forwarded message header -->
      <div style="
        display: flex;
        align-items: center;
        margin-bottom: 20px;
        padding-bottom: 12px;
        border-bottom: 2px solid #4285f4;
        color: #4285f4;
        font-weight: 600;
        font-size: 14px;
        letter-spacing: 0.5px;
      ">
        <span style="
          background: #4285f4;
          color: white;
          padding: 4px 8px;
          border-radius: 4px;
          margin-right: 10px;
          font-size: 12px;
          font-weight: 500;
        ">📧</span>
        Forwarded Message
      </div>

      <!-- Email metadata -->
      <div style="
        background: white;
        padding: 16px;
        border-radius: 8px;
        margin-bottom: 16px;
        border: 1px solid #e9ecef;
        box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      ">
        <div style="font-weight: bold; margin-bottom: 12px; font-size: 16px; color: #2c3e50; line-height: 1.4;">
          📄 ${email.subject}
        </div>
        <div style="margin-bottom: 8px; font-size: 14px; color: #495057;">
          <strong style="color: #6c757d; font-weight: 600;">From:</strong>
          <span style="color: #2c3e50; font-weight: 500;">${email.sender}</span>
        </div>
        <div style="margin-bottom: 8px; font-size: 14px; color: #495057;">
          <strong style="color: #6c757d; font-weight: 600;">Date:</strong>
          <span style="color: #2c3e50;">${new Date(email.date).toLocaleString()}</span>
        </div>
        ${email.cc ? `<div style="margin-bottom: 8px; font-size: 14px; color: #495057;">
          <strong style="color: #6c757d; font-weight: 600;">CC:</strong>
          <span style="color: #2c3e50;">${email.cc}</span>
        </div>` : ""}
      </div>

      <!-- Email content -->
      <div style="
        background: white;
        padding: 20px;
        border-radius: 8px;
        border-left: 4px solid #4285f4;
        color: #2c3e50;
        line-height: 1.6;
        font-size: 14px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      ">
        ${email.body || "No content available"}
      </div>

      <!-- Attachments section -->
      ${email.attachments && email.attachments.length > 0 ? `
      <div style="
        background: #fff3cd;
        border: 1px solid #ffeaa7;
        border-radius: 8px;
        padding: 16px;
        margin-top: 16px;
      ">
        <div style="
          display: flex;
          align-items: center;
          margin-bottom: 12px;
          color: #856404;
          font-weight: 600;
          font-size: 14px;
        ">
          <span style="margin-right: 8px;">📎</span>
          Attachments (${email.attachments.length})
        </div>
        <ul style="
          margin: 0;
          padding-left: 20px;
          color: #6c757d;
          font-size: 13px;
        ">
          ${email.attachments.map((att) => `
            <li style="
              color: #495057;
              margin-bottom: 4px;
              padding: 4px 0;
              border-bottom: 1px dotted #dee2e6;
            ">
              📄 ${att.filename}
            </li>
          `).join("")}
        </ul>
      </div>
      ` : ""}
    </div>`

    // Add replies with nice styling
    replies.forEach((reply, index) => {
      html += `
      <div style="
        margin: 20px 0;
        padding: 20px;
        background: linear-gradient(135deg, #f0f8f0 0%, #e8f5e8 100%);
        border: 1px solid #c3e6c3;
        border-radius: 12px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.08);
        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      ">
        <!-- Reply header -->
        <div style="
          display: flex;
          align-items: center;
          margin-bottom: 16px;
          padding-bottom: 10px;
          border-bottom: 2px solid #34a853;
          color: #34a853;
          font-weight: 600;
          font-size: 14px;
        ">
          <span style="
            background: #34a853;
            color: white;
            padding: 4px 8px;
            border-radius: 4px;
            margin-right: 10px;
            font-size: 12px;
            font-weight: 500;
          ">💬</span>
          Reply #${index + 1}
        </div>

        <!-- Reply metadata -->
        <div style="
          background: white;
          padding: 12px;
          border-radius: 6px;
          margin-bottom: 12px;
          border: 1px solid #e8f5e8;
        ">
          <div style="margin-bottom: 6px; font-size: 13px; color: #495057;">
            <strong style="color: #6c757d; font-weight: 600;">Date:</strong>
            <span style="color: #2c3e50;">${new Date(reply.createdAt).toLocaleString()}</span>
          </div>
          ${reply.cc ? `<div style="margin-bottom: 6px; font-size: 13px; color: #495057;">
            <strong style="color: #6c757d; font-weight: 600;">CC:</strong>
            <span style="color: #2c3e50;">${reply.cc}</span>
          </div>` : ""}
        </div>

        <!-- Reply content -->
        <div style="
          background: white;
          padding: 16px;
          border-radius: 6px;
          border-left: 4px solid #34a853;
          color: #2c3e50;
          line-height: 1.6;
          font-size: 14px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        ">
          ${reply.body.replace(/\n/g, "<br>")}
        </div>

        <!-- Reply attachments -->
        ${reply.attachments && reply.attachments.length > 0 ? `
        <div style="
          background: #fff3cd;
          border: 1px solid #ffeaa7;
          border-radius: 6px;
          padding: 12px;
          margin-top: 12px;
        ">
          <div style="
            display: flex;
            align-items: center;
            margin-bottom: 8px;
            color: #856404;
            font-weight: 600;
            font-size: 13px;
          ">
            <span style="margin-right: 6px;">📎</span>
            Reply Attachments (${reply.attachments.length})
          </div>
          <ul style="
            margin: 0;
            padding-left: 16px;
            color: #6c757d;
            font-size: 12px;
          ">
            ${reply.attachments.map((att) => `
              <li style="
                color: #495057;
                margin-bottom: 3px;
                padding: 2px 0;
                border-bottom: 1px dotted #dee2e6;
              ">
                📄 ${att.name}
              </li>
            `).join("")}
          </ul>
        </div>
        ` : ""}
      </div>`
    })

    return html
  }

  const handleClose = () => {
    if (!isSending) {
      setRecipientEmail("")
      setMessage("")
      onClose()
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl bg-[#1a1f36] border-[#2d3452] text-[#e6e8f0]">
        <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-[#e6e8f0]">
          <Forward className="h-5 w-5 text-[#3c7df7]" />
          Transfer Conversation
        </DialogTitle>
        <DialogDescription className="text-[#a5adcb]">
          Forward this entire conversation thread to another recipient
        </DialogDescription>

        <DialogClose asChild>
          <button
            className="absolute top-2 right-2 text-[#a5adcb] hover:text-[#e6e8f0] hover:bg-[#252b43] p-2 rounded-md"
            aria-label="Close"
            disabled={isSending}
          >
            <X className="h-4 w-4" />
          </button>
        </DialogClose>

        <div className="space-y-4 mt-4">
          <div>
            <label htmlFor="recipient" className="block text-sm font-medium text-[#e6e8f0] mb-2">
              To: <span className="text-red-400">*</span>
            </label>
            <Input
              id="recipient"
              type="email"
              placeholder="recipient@example.com"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              className="bg-[#252b43] border-[#2d3452] text-[#e6e8f0] focus:border-[#3c7df7]"
              autoFocus
              disabled={isSending}
            />
          </div>

          <div>
            <label htmlFor="message" className="block text-sm font-medium text-[#e6e8f0] mb-2">
              Optional Message:
            </label>
            <textarea
              id="message"
              placeholder="Add a message to include with the forwarded conversation..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 border rounded-md min-h-[100px] bg-[#252b43] border-[#2d3452] text-[#e6e8f0] focus:border-[#3c7df7] focus:outline-none resize-vertical"
              disabled={isSending}
            />
          </div>

          <div className="bg-[#252b43] border border-[#2d3452] rounded-md p-3">
            <div className="text-sm text-[#a5adcb] mb-2">Preview of what will be forwarded:</div>
            <div className="text-xs text-[#94a3b8]">
              • Original email: "{email.subject}" from {email.sender}
              {replies.length > 0 && (
                <>
                  <br />• {replies.length} reply{replies.length > 1 ? "ies" : ""} in the conversation
                </>
              )}
              {(email.attachments?.length || 0) > 0 && (
                <>
                  <br />• {email.attachments?.length} original email attachment(s) will be forwarded
                </>
              )}
              {replies.reduce((acc, reply) => acc + (reply.attachments?.length || 0), 0) > 0 && (
                <>
                  <br />• {replies.reduce((acc, reply) => acc + (reply.attachments?.length || 0), 0)} reply attachment(s) (filenames only - files not forwarded)
                </>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              onClick={handleSend}
              disabled={isSending || !recipientEmail.trim()}
              className="bg-[#3c7df7] hover:bg-[#3c7df7]/90 text-white"
            >
              <Send className="h-4 w-4 mr-2" />
              {isSending ? "Forwarding..." : "Forward Conversation"}
            </Button>
            <Button
              variant="outline"
              onClick={handleClose}
              disabled={isSending}
              className="border-[#2d3452] text-[#a5adcb] hover:bg-[#252b43]"
            >
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
