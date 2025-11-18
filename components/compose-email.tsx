"use client"

import { useState, useRef, useEffect } from "react"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { useToast } from "@/hooks/use-toast"
import { X, Minimize, Maximize, Send, Paperclip, FileText, Image, File, Plus, Bot, Sparkles } from "lucide-react"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
import { useGmailAliases, type GmailAlias } from "@/hooks/use-gmail-aliases"
import { useSignature } from "@/hooks/use-signature"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { AIEmailPromptAssistant } from "@/components/ai-email-prompt-assistant"

interface ComposeEmailCardProps {
  onClose: () => void
}

interface AttachmentFile {
  file: File
  id: string
}

export function ComposeEmailCard({ onClose }: ComposeEmailCardProps) {
  const { data: session } = useSession()
  const { toast } = useToast()
  const [recipients, setRecipients] = useState<string[]>([])
  const [currentRecipient, setCurrentRecipient] = useState("")
  const [subject, setSubject] = useState("")
  const [message, setMessage] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [attachments, setAttachments] = useState<AttachmentFile[]>([])
  const [isGeneratingAI, setIsGeneratingAI] = useState(false)
  const [showAIPromptAssistant, setShowAIPromptAssistant] = useState(false)
  
  // Gmail aliases state
  const { aliases, primaryAlias, loading: aliasesLoading, error: aliasesError } = useGmailAliases()
  const [selectedAlias, setSelectedAlias] = useState<GmailAlias | null>(null)
  
  // Signature state
  const { signature, isLoading: isLoadingSignature } = useSignature()
  
  // Log when aliases change
  useEffect(() => {
    console.log("📬 Compose Email: Gmail aliases updated", {
      count: aliases.length,
      primary: primaryAlias?.sendAsEmail,
      loading: aliasesLoading,
      error: aliasesError
    })
  }, [aliases, primaryAlias, aliasesLoading, aliasesError])

  // Initialize message with signature when signature loads
  useEffect(() => {
    if (signature && !message && !isLoadingSignature) {
      const signatureHtml = `<div style="margin-top: 20px; padding-top: 10px; border-top: 1px solid #ccc; color: #666;">${signature.replace(/\n/g, '<br>')}</div>`
      setMessage(signatureHtml)
    }
  }, [signature, isLoadingSignature])

  const cardRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Handle click outside to close
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (cardRef.current && !cardRef.current.contains(event.target as Node)) {
        // Don't close, just stop propagation
        event.stopPropagation()
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [onClose])

  const addRecipient = () => {
    if (!currentRecipient.trim()) return

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(currentRecipient.trim())) {
      toast({
        title: "Invalid email format",
        description: `Please enter a valid email address.`,
        variant: "destructive",
      })
      return
    }

    if (recipients.includes(currentRecipient.trim())) {
      toast({
        title: "Duplicate recipient",
        description: `This email address is already added.`,
        variant: "destructive",
      })
      return
    }

    setRecipients(prev => [...prev, currentRecipient.trim()])
    setCurrentRecipient("")
  }

  const removeRecipient = (email: string) => {
    setRecipients(prev => prev.filter(recipient => recipient !== email))
  }

  const handleRecipientKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      addRecipient()
    }
  }

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files) return

    const newAttachments: AttachmentFile[] = []
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      // Check file size (limit to 25MB per file)
      if (file.size > 25 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: `${file.name} is larger than 25MB and cannot be attached.`,
          variant: "destructive",
        })
        continue
      }

      newAttachments.push({
        file,
        id: Math.random().toString(36).substr(2, 9),
      })
    }

    setAttachments(prev => [...prev, ...newAttachments])

    // Reset the file input
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const removeAttachment = (id: string) => {
    setAttachments(prev => prev.filter(att => att.id !== id))
  }

  const getFileIcon = (fileName: string) => {
    const extension = fileName.split('.').pop()?.toLowerCase()
    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(extension || '')) {
      return <Image className="h-4 w-4" />
    } else if (['pdf', 'doc', 'docx', 'txt', 'rtf'].includes(extension || '')) {
      return <FileText className="h-4 w-4" />
    } else {
      return <File className="h-4 w-4" />
    }
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  // Generate AI suggestions for new email composition
  const generateAISuggestion = async () => {
    console.log("🤖 AI Suggestion button clicked")
    console.log("📧 Current state:", {
      subject: subject.trim(),
      recipients: recipients,
      message: message.trim(),
      userEmail: session?.user?.email,
      isGeneratingAI
    })

    if (isGeneratingAI) {
      console.log("⚠️ Already generating, skipping...")
      return
    }

    // Need at least a subject or recipient to generate meaningful content
    if (!subject.trim() && recipients.length === 0) {
      console.log("❌ No subject or recipients provided")
      toast({
        title: "Need more context",
        description: "Please add a subject or recipient to generate AI suggestions.",
        variant: "destructive",
      })
      return
    }

    console.log("🚀 Starting AI generation...")
    setIsGeneratingAI(true)

    try {
      const requestBody = {
        subject: subject.trim(),
        recipients: recipients.join(', '),
        currentMessage: message.trim(),
        userEmail: session?.user?.email,
      }

      console.log("📤 Sending request to API:", requestBody)

      const response = await fetch("/api/ai-compose-suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      })

      console.log("📥 API Response status:", response.status)
      console.log("📥 API Response headers:", Object.fromEntries(response.headers.entries()))

      const data = await response.json()
      console.log("📥 API Response data:", data)

      if (!response.ok) {
        console.error("❌ API Error:", data)
        throw new Error(data.error || "Failed to generate AI suggestion")
      }

      console.log("✅ AI suggestion received:", {
        suggestedSubject: data.suggestedSubject,
        suggestedMessage: data.suggestedMessage ? data.suggestedMessage.substring(0, 100) + "..." : null,
        templatesUsed: data.templatesUsed
      })

      // Set the suggested content
      if (data.suggestedSubject && !subject.trim()) {
        console.log("📝 Setting suggested subject:", data.suggestedSubject)
        setSubject(data.suggestedSubject)
      }
      if (data.suggestedMessage) {
        console.log("📝 Setting suggested message (length):", data.suggestedMessage.length)
        console.log("📝 Current message before update:", message.substring(0, 50) + "...")
        setMessage(data.suggestedMessage)
        console.log("📝 Message state updated, new content preview:", data.suggestedMessage.substring(0, 100) + "...")
      }

      // Templates are used internally by AI, not exposed to users

      toast({
        title: "AI Content Generated",
        description: `Email content generated using ${data.templatesUsed || 0} admin template(s) as context.`,
      })

      console.log("✅ AI suggestion applied successfully")
    } catch (error) {
      console.error("❌ Error generating AI suggestion:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to generate AI suggestion",
        variant: "destructive",
      })
    } finally {
      console.log("🏁 AI generation finished")
      setIsGeneratingAI(false)
    }
  }

  const handleSendEmail = async () => {
    console.log("📤 Compose Email: Handling send email")
    
    if (recipients.length === 0 || !subject || !message) {
      console.error("❌ Compose Email: Missing required fields")
      toast({
        title: "Missing information",
        description: "Please fill in all fields before sending.",
        variant: "destructive",
      })
      return
    }

    // Verify agent still has access before sending
    try {
      console.log("🔍 Compose Email: Verifying agent access")
      const permissionsResponse = await fetch('/api/agent/permissions')
      if (!permissionsResponse.ok && permissionsResponse.status === 401) {
        console.error("❌ Compose Email: Agent access denied")
        toast({
          title: "Access Denied",
          description: "Your session has expired or you longer have access. Please log in again.",
          variant: "destructive",
        })
        // Redirect to login
        window.location.href = "/agent/login"
        return
      }
    } catch (error) {
      console.error("🔥 Compose Email: Error verifying agent access:", error)
    }

    setIsSending(true)
    try {
      console.log("📤 Compose Email: Sending email with formData:", {
        accessToken: !!session?.accessToken,
        to: recipients.join(','),
        subject,
        messageLength: message.length,
        attachmentsCount: attachments.length,
        fromAddress: selectedAlias?.sendAsEmail
      })

      // Prepare form data for attachments
      const formData = new FormData()
      formData.append('accessToken', session?.accessToken || '')
      formData.append('to', recipients.join(','))
      formData.append('subject', subject)
      formData.append('message', message)

      // Add the selected alias if available
      if (selectedAlias?.sendAsEmail) {
        console.log("📧 Compose Email: Adding fromAddress to form data", selectedAlias.sendAsEmail)
        formData.append('fromAddress', selectedAlias.sendAsEmail)
      }

      // Add attachments to form data
      attachments.forEach((attachment, index) => {
        console.log(`📎 Modal: Adding attachment ${index}:`, {
          name: attachment.file.name,
          size: attachment.file.size,
          type: attachment.file.type
        })
        formData.append(`attachment_${index}`, attachment.file)
      })
      console.log(`📎 Modal: Total attachments added to form data: ${attachments.length}`)

      const res = await fetch("/api/emails/send", {
        method: "POST",
        body: formData, // Use FormData instead of JSON for file uploads
      })

      console.log("📥 Compose Email: Email API response status:", res.status)
      const data = await res.json()
      console.log("📥 Compose Email: Email API response data:", data)

      if (!res.ok) {
        console.error("❌ Compose Email: Failed to send email", data)
        throw new Error(data.error || "Failed to send email")
      }

      console.log("✅ Compose Email: Email sent successfully")
      console.log("Showing success toast")
      toast({
        title: "Email sent successfully!",
        description: "Your email has been sent successfully.",
        duration: 5000,
      })
      console.log("Success toast shown")

      // Dispatch events to refresh the email lists
      window.dispatchEvent(new CustomEvent("email-sent", {
        detail: {
          messageId: data.messageId,
          to: recipients.join(','),
          subject,
          message,
          sender: session?.user?.email
        }
      }))

      // Close the compose card after sending
      onClose()
    } catch (error) {
      console.error("🔥 Compose Email: Error sending email:", error)
      toast({
        title: "Failed to send email",
        description: error instanceof Error ? error.message : "An unexpected error occurred",
        variant: "destructive",
      })
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50">
      <Card 
        ref={cardRef}
        className="w-full max-w-2xl bg-card border-border relative z-[101]"
      >
        <CardHeader className="p-3 border-b border-border">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-foreground">New Message</h3>
            <div className="flex items-center space-x-1">
              {isMinimized ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground hover:bg-accent"
                  onClick={() => setIsMinimized(false)}
                >
                  <Maximize className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground hover:bg-accent"
                  onClick={() => setIsMinimized(true)}
                >
                  <Minimize className="h-4 w-4" />
                </Button>
              )}
              <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground hover:bg-accent"
                  onClick={onClose}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        
        {!isMinimized && (
          <>
            <CardContent className="p-3 space-y-3 flex-grow overflow-auto">
              {/* Gmail Aliases Selector */}
              <div className="flex items-center gap-2">
                {!aliasesLoading && aliases.length > 1 && (
                  <>
                    <label className="text-sm text-muted-foreground">From:</label>
                    <Select
                      value={selectedAlias?.sendAsEmail || primaryAlias?.sendAsEmail || ""}
                      onValueChange={(value) => {
                        const alias = aliases.find(a => a.sendAsEmail === value)
                        console.log("🔄 Compose Email: Alias selected", value)
                        setSelectedAlias(alias || null)
                      }}
                    >
                      <SelectTrigger className="w-[200px]">
                        <SelectValue placeholder="Select alias" />
                      </SelectTrigger>
                      <SelectContent className="z-[300]">
                        {aliases.map((alias) => (
                          <SelectItem 
                            key={alias.sendAsEmail} 
                            value={alias.sendAsEmail}
                          >
                            {alias.displayName ? `${alias.displayName} <${alias.sendAsEmail}>` : alias.sendAsEmail}
                            {alias.verificationStatus !== "accepted" && " (Not verified)"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </>
                )}
                
                {aliasesLoading && (
                  <div className="text-sm text-muted-foreground">Loading aliases...</div>
                )}
                
                {aliasesError && (
                  <div className="text-sm text-destructive">Failed to load aliases</div>
                )}
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <Input
                    placeholder="Add recipient email"
                    value={currentRecipient}
                    onChange={(e) => setCurrentRecipient(e.target.value)}
                    onKeyPress={handleRecipientKeyPress}
                    className="bg-background border-border text-foreground placeholder:text-muted-foreground flex-1"
                  />
                  <Button
                    type="button"
                    onClick={addRecipient}
                    size="sm"
                    className="bg-primary hover:bg-primary/90 text-primary-foreground px-3"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>

                {/* Recipients chips */}
                {recipients.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {recipients.map((email, index) => (
                      <div
                        key={index}
                        className="flex items-center space-x-1 bg-primary/20 text-primary px-2 py-1 rounded-md text-sm"
                      >
                        <span>{email}</span>
                        <button
                          onClick={() => removeRecipient(email)}
                          className="text-primary hover:text-red-400 ml-1"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <Input
                  placeholder="Subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="bg-background border-border text-foreground placeholder:text-muted-foreground"
                />
              </div>

              {/* AI Suggestions Section */}
              <div className="flex justify-between items-center">
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={generateAISuggestion}
                    disabled={isGeneratingAI}
                    className="border-border text-muted-foreground hover:bg-accent"
                  >
                    <Bot className="h-4 w-4 mr-2 text-emerald-400" />
                    {isGeneratingAI ? "Generating..." : "AI Suggestions"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowAIPromptAssistant(true)}
                    className="border-border text-muted-foreground hover:bg-accent"
                  >
                    <Sparkles className="h-4 w-4 mr-2 text-purple-500" />
                    AI Prompt Assistant
                  </Button>
                </div>
              </div>



              <div className="flex-grow">
                <RichTextEditor
                  content={message}
                  onChange={setMessage}
                  placeholder="Write your message here..."
                  className="min-h-[250px]"
                />
              </div>

              {/* Attachments Section */}
              {attachments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-medium text-foreground">Attachments ({attachments.length})</h4>
                  <div className="space-y-1 max-h-20 overflow-y-auto">
                    {attachments.map((attachment) => (
                      <div
                        key={attachment.id}
                        className="flex items-center justify-between p-2 bg-muted rounded border border-border"
                      >
                        <div className="flex items-center space-x-2 flex-1 min-w-0">
                          {getFileIcon(attachment.file.name)}
                          <span className="text-sm text-foreground truncate">
                            {attachment.file.name}
                          </span>
                          <span className="text-xs text-muted-foreground flex-shrink-0">
                            {formatFileSize(attachment.file.size)}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-red-400 hover:bg-red-500/20"
                          onClick={() => removeAttachment(attachment.id)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFileSelect}
                accept="*/*"
              />
            </CardContent>
            
            <CardFooter className="p-3 border-t border-border flex justify-between">
              <div className="flex items-center space-x-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-muted-foreground hover:text-foreground hover:bg-accent"
                >
                  <Paperclip className="h-4 w-4 mr-1" />
                  Attach
                </Button>
                {attachments.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {attachments.length} file{attachments.length !== 1 ? 's' : ''} attached
                  </span>
                )}
              </div>

              <Button
                onClick={handleSendEmail}
                disabled={isSending}
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                <Send className="mr-2 h-4 w-4" />
                {isSending ? "Sending..." : "Send"}
              </Button>
            </CardFooter>
          </>
        )}
      </Card>

      {/* AI Email Prompt Assistant Modal */}
      <AIEmailPromptAssistant
        isOpen={showAIPromptAssistant}
        onClose={() => setShowAIPromptAssistant(false)}
        onGenerate={(generated) => {
          if (generated.subject && !subject.trim()) {
            setSubject(generated.subject)
          }
          if (generated.body) {
            setMessage(generated.body)
          }
        }}
        context={{
          type: "compose",
          recipients: recipients,
        }}
      />
    </div>
  )
}

// Standalone compose component for the compose page
export function ComposeEmail() {
  const { data: session } = useSession()
  const { toast } = useToast()
  const [recipients, setRecipients] = useState<string[]>([])
  const [currentRecipient, setCurrentRecipient] = useState("")
  const [subject, setSubject] = useState("")
  const [message, setMessage] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [attachments, setAttachments] = useState<AttachmentFile[]>([])
  const [isGeneratingAI, setIsGeneratingAI] = useState(false)
  const [showAIPromptAssistant, setShowAIPromptAssistant] = useState(false)
  
  // Gmail aliases state
  const { aliases, primaryAlias, loading: aliasesLoading, error: aliasesError } = useGmailAliases()
  const [selectedAlias, setSelectedAlias] = useState<GmailAlias | null>(null)
  
  // Signature state
  const { signature, isLoading: isLoadingSignature } = useSignature()
  
  // Log when aliases change
  useEffect(() => {
    console.log("📬 Compose Page: Gmail aliases updated", {
      count: aliases.length,
      primary: primaryAlias?.sendAsEmail,
      loading: aliasesLoading,
      error: aliasesError
    })
  }, [aliases, primaryAlias, aliasesLoading, aliasesError])

  // Initialize message with signature when signature loads (standalone compose)
  useEffect(() => {
    if (signature && !message && !isLoadingSignature) {
      const signatureHtml = `<div style="margin-top: 20px; padding-top: 10px; border-top: 1px solid #ccc; color: #666;">${signature.replace(/\n/g, '<br>')}</div>`
      setMessage(signatureHtml)
    }
  }, [signature, isLoadingSignature])

  const fileInputRef = useRef<HTMLInputElement>(null)

  const addRecipient = () => {
    if (!currentRecipient.trim()) return

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(currentRecipient.trim())) {
      toast({
        title: "Invalid email format",
        description: `Please enter a valid email address.`,
        variant: "destructive",
      })
      return
    }

    if (recipients.includes(currentRecipient.trim())) {
      toast({
        title: "Duplicate recipient",
        description: `This email address is already added.`,
        variant: "destructive",
      })
      return
    }

    setRecipients(prev => [...prev, currentRecipient.trim()])
    setCurrentRecipient("")
  }

  const removeRecipient = (email: string) => {
    setRecipients(prev => prev.filter(recipient => recipient !== email))
  }

  const handleRecipientKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      addRecipient()
    }
  }

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files
    if (!files) return

    const newAttachments: AttachmentFile[] = []
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      // Check file size (limit to 25MB per file)
      if (file.size > 25 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: `${file.name} is larger than 25MB and cannot be attached.`,
          variant: "destructive",
        })
        continue
      }

      newAttachments.push({
        file,
        id: Math.random().toString(36).substr(2, 9),
      })
    }

    setAttachments(prev => [...prev, ...newAttachments])

    // Reset the file input
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const removeAttachment = (id: string) => {
    setAttachments(prev => prev.filter(attachment => attachment.id !== id))
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes"
    const k = 1024
    const sizes = ["Bytes", "KB", "MB", "GB"]
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i]
  }

  const getFileIcon = (filename: string) => {
    const extension = filename.split('.').pop()?.toLowerCase()
    if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg'].includes(extension || '')) {
      return <Image className="h-4 w-4 text-green-500" />
    } else if (['pdf', 'doc', 'docx', 'txt', 'rtf'].includes(extension || '')) {
      return <FileText className="h-4 w-4 text-primary" />
    } else {
      return <File className="h-4 w-4 text-muted-foreground" />
    }
  }

  // Generate AI suggestions for new email composition
  const generateAISuggestion = async () => {
    console.log("🤖 AI Suggestion button clicked (standalone)")
    console.log("📧 Current state:", {
      subject: subject.trim(),
      recipients: recipients,
      message: message.trim(),
      userEmail: session?.user?.email,
      isGeneratingAI
    })

    if (isGeneratingAI) {
      console.log("⚠️ Already generating, skipping...")
      return
    }

    // Need at least a subject or recipient to generate meaningful content
    if (!subject.trim() && recipients.length === 0) {
      console.log("❌ No subject or recipients provided")
      toast({
        title: "Need more context",
        description: "Please add a subject or recipient to generate AI suggestions.",
        variant: "destructive",
      })
      return
    }

    console.log("🚀 Starting AI generation...")
    setIsGeneratingAI(true)

    try {
      const requestBody = {
        subject: subject.trim(),
        recipients: recipients.join(', '),
        currentMessage: message.trim(),
        userEmail: session?.user?.email,
      }

      console.log("📤 Sending request to API:", requestBody)

      const response = await fetch("/api/ai-compose-suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      })

      console.log("📥 API Response status:", response.status)
      console.log("📥 API Response headers:", Object.fromEntries(response.headers.entries()))

      const data = await response.json()
      console.log("📥 API Response data:", data)

      if (!response.ok) {
        console.error("❌ API Error:", data)
        throw new Error(data.error || "Failed to generate AI suggestion")
      }

      console.log("✅ AI suggestion received:", {
        suggestedSubject: data.suggestedSubject,
        suggestedMessage: data.suggestedMessage ? data.suggestedMessage.substring(0, 100) + "..." : null,
        templatesUsed: data.templatesUsed
      })

      // Set the suggested content
      if (data.suggestedSubject && !subject.trim()) {
        console.log("📝 Setting suggested subject:", data.suggestedSubject)
        setSubject(data.suggestedSubject)
      }
      if (data.suggestedMessage) {
        console.log("📝 Setting suggested message (length):", data.suggestedMessage.length)
        console.log("📝 Current message before update:", message.substring(0, 50) + "...")
        setMessage(data.suggestedMessage)
        console.log("📝 Message state updated, new content preview:", data.suggestedMessage.substring(0, 100) + "...")
      }

      // Templates are used internally by AI, not exposed to users

      toast({
        title: "AI Content Generated",
        description: `Email content generated using ${data.templatesUsed || 0} admin template(s) as context.`,
      })

      console.log("✅ AI suggestion applied successfully")
    } catch (error) {
      console.error("❌ Error generating AI suggestion:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to generate AI suggestion",
        variant: "destructive",
      })
    } finally {
      console.log("🏁 AI generation finished")
      setIsGeneratingAI(false)
    }
  }

  const handleSendEmail = async () => {
    console.log("📤 Compose Page: Handling send email")
    
    if (recipients.length === 0 || !subject || !message) {
      console.error("❌ Compose Page: Missing required fields")
      toast({
        title: "Missing information",
        description: "Please fill in all fields before sending.",
        variant: "destructive",
      })
      return
    }

    setIsSending(true)
    try {
      console.log("📤 Compose Page: Sending email with formData:", {
        accessToken: !!session?.accessToken,
        to: recipients.join(','),
        subject,
        messageLength: message.length,
        attachmentsCount: attachments.length,
        fromAddress: selectedAlias?.sendAsEmail
      })

      // Prepare form data for attachments
      const formData = new FormData()
      formData.append('accessToken', session?.accessToken || '')
      formData.append('to', recipients.join(','))
      formData.append('subject', subject)
      formData.append('message', message)

      // Add the selected alias if available
      if (selectedAlias?.sendAsEmail) {
        console.log("📧 Compose Page: Adding fromAddress to form data", selectedAlias.sendAsEmail)
        formData.append('fromAddress', selectedAlias.sendAsEmail)
      }

      // Add attachments to form data
      attachments.forEach((attachment, index) => {
        console.log(`📎 Standalone: Adding attachment ${index}:`, {
          name: attachment.file.name,
          size: attachment.file.size,
          type: attachment.file.type
        })
        formData.append(`attachment_${index}`, attachment.file)
      })
      console.log(`📎 Standalone: Total attachments added to form data: ${attachments.length}`)

      const res = await fetch("/api/emails/send", {
        method: "POST",
        body: formData, // Use FormData instead of JSON for file uploads
      })

      console.log("📥 Compose Page: Email API response status:", res.status)
      const data = await res.json()
      console.log("📥 Compose Page: Email API response data:", data)

      if (!res.ok) {
        console.error("❌ Compose Page: Failed to send email", data)
        throw new Error(data.error || "Failed to send email")
      }

      console.log("✅ Compose Page: Email sent successfully")
      console.log("Showing success toast (standalone)")
      toast({
        title: "Email sent successfully!",
        description: "Your email has been sent successfully.",
        duration: 5000,
      })
      console.log("Success toast shown (standalone)")

      // Dispatch events to refresh the email lists
      window.dispatchEvent(new CustomEvent("email-sent", {
        detail: {
          messageId: data.messageId,
          to: recipients.join(','),
          subject,
          message,
          sender: session?.user?.email
        }
      }))

      // Clear the form
      setRecipients([])
      setCurrentRecipient("")
      setSubject("")
      setMessage("")
      setAttachments([])
    } catch (error) {
      console.error("🔥 Compose Page: Error sending email:", error)
      toast({
        title: "Failed to send email",
        description: error instanceof Error ? error.message : "An unexpected error occurred",
        variant: "destructive",
      })
    } finally {
      setIsSending(false)
    }
  }

  return (
    <>
    <Card className="w-full bg-card border-border">
      <CardContent className="p-6 space-y-4">
        {/* Gmail Aliases Selector */}
        <div className="flex items-center gap-2">
          {!aliasesLoading && aliases.length > 1 && (
            <>
              <label className="text-sm text-muted-foreground">From:</label>
              <select
                value={selectedAlias?.sendAsEmail || primaryAlias?.sendAsEmail || ""}
                onChange={(e) => {
                  const alias = aliases.find(a => a.sendAsEmail === e.target.value)
                  console.log("🔄 Compose Page: Alias selected", e.target.value)
                  setSelectedAlias(alias || null)
                }}
                className="bg-background border border-border rounded px-2 py-1 text-sm relative z-50"
              >
                {aliases.map((alias) => (
                  <option 
                    key={alias.sendAsEmail} 
                    value={alias.sendAsEmail}
                  >
                    {alias.displayName ? `${alias.displayName} <${alias.sendAsEmail}>` : alias.sendAsEmail}
                    {alias.verificationStatus !== "accepted" && " (Not verified)"}
                  </option>
                ))}
              </select>
            </>
          )}
          
          {aliasesLoading && (
            <div className="text-sm text-muted-foreground">Loading aliases...</div>
          )}
          
          {aliasesError && (
            <div className="text-sm text-destructive">Failed to load aliases</div>
          )}
        </div>
        
        <div className="space-y-2">
          <div className="flex items-center space-x-2">
            <Input
              placeholder="Add recipient email"
              value={currentRecipient}
              onChange={(e) => setCurrentRecipient(e.target.value)}
              onKeyPress={handleRecipientKeyPress}
              className="bg-background border-border text-foreground placeholder:text-muted-foreground flex-1"
            />
            <Button
              type="button"
              onClick={addRecipient}
              size="sm"
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-3"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          {/* Recipients chips */}
          {recipients.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {recipients.map((email, index) => (
                <div
                  key={index}
                  className="flex items-center space-x-1 bg-primary/20 text-primary px-2 py-1 rounded-md text-sm"
                >
                  <span>{email}</span>
                  <button
                    onClick={() => removeRecipient(email)}
                    className="text-primary hover:text-red-400 ml-1"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          <Input
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="bg-background border-border text-foreground placeholder:text-muted-foreground"
          />
        </div>

        {/* AI Suggestions Section */}
        <div className="flex justify-between items-center">
          <div className="text-sm text-muted-foreground">
            Generate professional email content using company templates
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={generateAISuggestion}
              disabled={isGeneratingAI}
              className="border-border text-muted-foreground hover:bg-accent"
            >
              <Bot className="h-4 w-4 mr-2 text-emerald-400" />
              {isGeneratingAI ? "Generating..." : "AI Suggestions"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAIPromptAssistant(true)}
              className="border-border text-muted-foreground hover:bg-accent"
            >
              <Sparkles className="h-4 w-4 mr-2 text-purple-500" />
              AI Prompt Assistant
            </Button>
          </div>
        </div>



        <div>
          <RichTextEditor
            content={message}
            onChange={setMessage}
            placeholder="Write your message here..."
            className="min-h-[250px]"
          />
        </div>

        {/* Attachments Section */}
        {attachments.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-foreground">Attachments ({attachments.length})</h4>
            <div className="space-y-2 max-h-32 overflow-y-auto">
              {attachments.map((attachment) => (
                <div
                  key={attachment.id}
                  className="flex items-center justify-between p-2 bg-muted rounded border border-border"
                >
                  <div className="flex items-center space-x-2 flex-1 min-w-0">
                    {getFileIcon(attachment.file.name)}
                    <span className="text-sm text-foreground truncate">
                      {attachment.file.name}
                    </span>
                    <span className="text-xs text-muted-foreground flex-shrink-0">
                      {formatFileSize(attachment.file.size)}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 text-muted-foreground hover:text-red-400 hover:bg-red-500/20"
                    onClick={() => removeAttachment(attachment.id)}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileSelect}
          accept="*/*"
        />
      </CardContent>

      <CardFooter className="p-6 pt-0 flex justify-between">
        <div className="flex items-center space-x-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="text-muted-foreground hover:text-foreground hover:bg-accent"
          >
            <Paperclip className="h-4 w-4 mr-1" />
            Attach
          </Button>
          {attachments.length > 0 && (
            <span className="text-xs text-muted-foreground">
              {attachments.length} file{attachments.length !== 1 ? 's' : ''} attached
            </span>
          )}
        </div>

        <Button
          onClick={handleSendEmail}
          disabled={isSending}
          className="bg-primary hover:bg-primary/90 text-primary-foreground"
        >
          <Send className="mr-2 h-4 w-4" />
          {isSending ? "Sending..." : "Send"}
        </Button>
      </CardFooter>
    </Card>

    {/* AI Email Prompt Assistant Modal */}
    <AIEmailPromptAssistant
      isOpen={showAIPromptAssistant}
      onClose={() => setShowAIPromptAssistant(false)}
      onGenerate={(generated) => {
        if (generated.subject && !subject.trim()) {
          setSubject(generated.subject)
        }
        if (generated.body) {
          setMessage(generated.body)
        }
      }}
      context={{
        type: "compose",
        recipients: recipients,
      }}
    />
    </>
  )
}
