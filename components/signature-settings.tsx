"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Settings, Save, Eye, FileText } from "lucide-react"
import { useSignature } from "@/hooks/use-signature"
import { useAgentPermissions } from "@/hooks/use-agent-permissions"

export default function SignatureSettings() {
  const { signature, isSaving, saveSignature, refreshSignature } = useSignature()
  const [tempSignature, setTempSignature] = useState("")
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit")
  const agentPermissions = useAgentPermissions()

  useEffect(() => {
    setTempSignature(signature)
  }, [signature])

  const handleSave = () => {
    // Check permissions before saving
    if (!agentPermissions.canAddSignature) {
      // This should not happen since the component is only shown with permissions,
      // but adding as a safety check
      return
    }
    saveSignature(tempSignature)
  }

  const handleCancel = () => {
    setTempSignature(signature)
    setActiveTab("preview")
  }

  const renderPreview = () => {
    return <div className="whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: tempSignature }} />
  }

  return (
    <div className="bg-card border-border text-foreground">
      <div className="flex items-center gap-2 mb-4">
        <Settings className="h-5 w-5" />
        <h2 className="text-lg font-medium">Email Signature Settings</h2>
      </div>
      <p className="text-muted-foreground mb-4">
        Create and manage your professional email signature that will be automatically added to all your replies.
      </p>

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as "edit" | "preview")} className="w-full">
        <TabsList className="grid w-full grid-cols-2 bg-muted">
          <TabsTrigger value="edit" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <FileText className="h-4 w-4 mr-2" />
            Edit
          </TabsTrigger>
          <TabsTrigger value="preview" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <Eye className="h-4 w-4 mr-2" />
            Preview
          </TabsTrigger>
        </TabsList>

        <TabsContent value="edit" className="mt-4">
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-foreground">Signature Content</CardTitle>
              <CardDescription className="text-muted-foreground">
                Enter your professional signature. This will be automatically appended to all your email replies.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="signature" className="text-foreground">
                  Signature Text
                </Label>
                <Textarea
                  id="signature"
                  placeholder={`John Doe
                      Customer Success Lead
                      Gmail AI Filtering App
                      john.doe@company.com
                      +1 (555) 123-4567`}
                  value={tempSignature}
                  onChange={(e) => setTempSignature(e.target.value)}
                  disabled={!agentPermissions.canAddSignature}
                  className="min-h-[120px] bg-background border-border text-foreground placeholder:text-muted-foreground"
                />
                <div className="text-xs text-muted-foreground">
                  Tip: Keep it professional and concise. Include your name, title, company, and contact information.
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preview" className="mt-4">
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-foreground">Signature Preview</CardTitle>
              <CardDescription className="text-muted-foreground">
                See how your signature will appear in email replies.
              </CardDescription>
            </CardHeader>
            <CardContent>{renderPreview()}</CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="flex justify-end gap-3 pt-4 mt-4 border-t border-border">
        <Button variant="outline" onClick={handleCancel} className="border-border text-foreground hover:bg-accent">
          Cancel
        </Button>
        <Button
          onClick={handleSave}
          disabled={isSaving || !agentPermissions.canAddSignature}
          className="bg-primary hover:bg-primary/90 text-primary-foreground"
        >
          <Save className="h-4 w-4 mr-2" />
          {isSaving ? "Saving..." : "Save Signature"}
        </Button>
      </div>
    </div>
  )
}
