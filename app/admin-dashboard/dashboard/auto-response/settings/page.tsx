"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Slider } from "@/components/ui/slider"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Separator } from "@/components/ui/separator"
import { 
  Zap, 
  Brain, 
  Settings, 
  Clock, 
  Globe, 
  Shield, 
  MessageCircle,
  AlertCircle,
  CheckCircle,
  Save,
  RotateCcw,
  Info,
  Loader2,
  Calendar,
  Mail,
  Forward,
  Bot,
  Timer,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface AIConfig {
  id: string
  adminId: string
  // AI Configuration
  aiConfidenceThreshold: number
  aiTonePreference: string
  aiMaxWordCount: number
  aiLanguageDetection: boolean
  // Processing Options
  enableAutoResponse: boolean
  // Business Hours
  businessHoursOnly: boolean
  businessStartHour: number
  businessEndHour: number
  businessDays: string[]
  timeZone: string
}

const TONE_OPTIONS = [
  { value: "FORMAL", label: "Formal", description: "Professional and structured communication" },
  { value: "PROFESSIONAL", label: "Professional", description: "Business-appropriate tone" },
  { value: "CASUAL", label: "Casual", description: "Relaxed and friendly approach" },
  { value: "FRIENDLY", label: "Friendly", description: "Warm and approachable tone" },
  { value: "EMPATHETIC", label: "Empathetic", description: "Understanding and supportive" },
  { value: "NEUTRAL", label: "Neutral", description: "Balanced and objective" },
]


const TIMEZONE_OPTIONS = [
  { value: "UTC", label: "UTC" },
  { value: "America/New_York", label: "Eastern Time" },
  { value: "America/Chicago", label: "Central Time" },
  { value: "America/Denver", label: "Mountain Time" },
  { value: "America/Los_Angeles", label: "Pacific Time" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Paris", label: "Paris" },
  { value: "Europe/Berlin", label: "Berlin" },
  { value: "Asia/Tokyo", label: "Tokyo" },
  { value: "Asia/Shanghai", label: "Shanghai" },
]

const BUSINESS_DAYS = [
  { value: "monday", label: "Monday" },
  { value: "tuesday", label: "Tuesday" },
  { value: "wednesday", label: "Wednesday" },
  { value: "thursday", label: "Thursday" },
  { value: "friday", label: "Friday" },
  { value: "saturday", label: "Saturday" },
  { value: "sunday", label: "Sunday" },
]

export default function AISettings() {
  const [config, setConfig] = useState<AIConfig | null>(null)
  const [templates, setTemplates] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [hasChanges, setHasChanges] = useState(false)
  const [originalConfig, setOriginalConfig] = useState<AIConfig | null>(null)
  const { toast } = useToast()

  useEffect(() => {
    fetchConfig()
    fetchTemplates()
  }, [])

  const fetchConfig = async () => {
    try {
      const response = await fetch("/api/admin/auto-response/config")
      if (response.ok) {
        const data = await response.json()
        setConfig(data.config)
        setOriginalConfig(data.config)
      } else {
        toast({
          title: "Error",
          description: "Failed to fetch AI configuration",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Fetch config error:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const fetchTemplates = async () => {
    try {
      const response = await fetch("/api/admin/auto-response/templates")
      if (response.ok) {
        const data = await response.json()
        setTemplates(data.templates)
      }
    } catch (error) {
      console.error("Fetch templates error:", error)
    }
  }

  const handleConfigChange = (field: string, value: any) => {
    if (!config) return
    
    const newConfig = { ...config, [field]: value }
    setConfig(newConfig)
    setHasChanges(true)
  }

  const handleSaveConfig = async () => {
    if (!config) return

    setIsSaving(true)
    try {
      const response = await fetch("/api/admin/auto-response/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      })

      if (response.ok) {
        const data = await response.json()
        setConfig(data.config)
        setOriginalConfig(data.config)
        setHasChanges(false)
        toast({
          title: "Success",
          description: "AI configuration saved successfully",
        })
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "Failed to save configuration",
          variant: "destructive",
        })
      }
    } catch (error) {
      console.error("Save config error:", error)
      toast({
        title: "Error",
        description: "Failed to save configuration",
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleResetConfig = () => {
    if (originalConfig) {
      setConfig(originalConfig)
      setHasChanges(false)
    }
  }

  const getConfidenceLabel = (value: number) => {
    if (value < 0.3) return "Very Low"
    if (value < 0.5) return "Low"
    if (value < 0.7) return "Medium"
    if (value < 0.9) return "High"
    return "Very High"
  }

  const getWordCountLabel = (value: number) => {
    if (value < 50) return "Very Brief"
    if (value < 100) return "Brief"
    if (value < 200) return "Standard"
    if (value < 400) return "Detailed"
    return "Very Detailed"
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin" />
        <span className="ml-2">Loading AI settings...</span>
      </div>
    )
  }

  if (!config) {
    return (
      <div className="flex items-center justify-center h-64">
        <AlertCircle className="h-8 w-8 text-red-500" />
        <span className="ml-2">Failed to load AI configuration</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">AI Settings</h1>
          <p className="text-muted-foreground">
            Configure AI behavior, confidence thresholds, and fallback options
          </p>
        </div>
        <div className="flex gap-2">
          <Button 
            variant="outline" 
            onClick={handleResetConfig}
            disabled={!hasChanges}
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            Reset
          </Button>
          <Button 
            onClick={handleSaveConfig}
            disabled={!hasChanges || isSaving}
          >
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            <Save className="mr-2 h-4 w-4" />
            Save Changes
          </Button>
        </div>
      </div>

      {/* Settings Tabs */}
      <Tabs defaultValue="ai-config" className="space-y-6">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="ai-config">AI Configuration</TabsTrigger>
          <TabsTrigger value="business-hours">Business Hours</TabsTrigger>
        </TabsList>

        {/* AI Configuration Tab */}
        <TabsContent value="ai-config" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Brain className="h-5 w-5" />
                AI Behavior Configuration
              </CardTitle>
              <CardDescription>
                Control how the AI generates responses and makes decisions
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Enable Auto Response - Moved to top */}
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label className="text-base font-medium">Enable Auto Response</Label>
                  <p className="text-sm text-muted-foreground">
                    Master switch for automatic email responses
                  </p>
                </div>
                <Switch
                  checked={config.enableAutoResponse}
                  onCheckedChange={(checked) => handleConfigChange("enableAutoResponse", checked)}
                />
              </div>

              <Separator />

              {/* Confidence Threshold */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-medium">AI Confidence Threshold</Label>
                  <Badge variant="outline">
                    {Math.round(config.aiConfidenceThreshold * 100)}% - {getConfidenceLabel(config.aiConfidenceThreshold)}
                  </Badge>
                </div>
                <div className="space-y-2">
                  <Slider
                    value={[config.aiConfidenceThreshold]}
                    onValueChange={([value]) => handleConfigChange("aiConfidenceThreshold", value)}
                    max={1}
                    min={0}
                    step={0.05}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>0% - Always respond</span>
                    <span>100% - Only when very confident</span>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">
                  Higher values mean AI will only respond when very confident about the appropriate response
                </p>
              </div>

              <Separator />

              {/* Tone Preference */}
              <div className="space-y-4">
                <Label className="text-base font-medium">Default AI Tone</Label>
                <Select
                  value={config.aiTonePreference}
                  onValueChange={(value) => handleConfigChange("aiTonePreference", value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TONE_OPTIONS.map((tone) => (
                      <SelectItem key={tone.value} value={tone.value}>
                        <div>
                          <div className="font-medium">{tone.label}</div>
                          <div className="text-xs text-muted-foreground">{tone.description}</div>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Separator />

              {/* Max Word Count */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-medium">Maximum Response Length</Label>
                  <Badge variant="outline">
                    {config.aiMaxWordCount} words - {getWordCountLabel(config.aiMaxWordCount)}
                  </Badge>
                </div>
                <div className="space-y-2">
                  <Slider
                    value={[config.aiMaxWordCount]}
                    onValueChange={([value]) => handleConfigChange("aiMaxWordCount", value)}
                    max={500}
                    min={25}
                    step={25}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>25 words - Very brief</span>
                    <span>500 words - Very detailed</span>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Language Detection */}
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label className="text-base font-medium">Automatic Language Detection</Label>
                  <p className="text-sm text-muted-foreground">
                    Automatically detect and respond in the same language as the incoming email
                  </p>
                </div>
                <Switch
                  checked={config.aiLanguageDetection}
                  onCheckedChange={(checked) => handleConfigChange("aiLanguageDetection", checked)}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Business Hours Tab */}
        <TabsContent value="business-hours" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Business Hours Configuration
              </CardTitle>
              <CardDescription>
                Define when automatic responses should be active
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Business Hours Only */}
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label className="text-base font-medium">Business Hours Only</Label>
                  <p className="text-sm text-muted-foreground">
                    Only send automatic responses during business hours
                  </p>
                </div>
                <Switch
                  checked={config.businessHoursOnly}
                  onCheckedChange={(checked) => handleConfigChange("businessHoursOnly", checked)}
                />
              </div>

              {config.businessHoursOnly && (
                <>
                  <Separator />

                  {/* Business Hours */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Start Hour</Label>
                      <Select
                        value={config.businessStartHour.toString()}
                        onValueChange={(value) => handleConfigChange("businessStartHour", parseInt(value))}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 24 }, (_, i) => (
                            <SelectItem key={i} value={i.toString()}>
                              {i.toString().padStart(2, '0')}:00
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>End Hour</Label>
                      <Select
                        value={config.businessEndHour.toString()}
                        onValueChange={(value) => handleConfigChange("businessEndHour", parseInt(value))}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 24 }, (_, i) => (
                            <SelectItem key={i} value={i.toString()}>
                              {i.toString().padStart(2, '0')}:00
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Business Days */}
                  <div className="space-y-4">
                    <Label className="text-base font-medium">Business Days</Label>
                    <div className="grid gap-2 md:grid-cols-4">
                      {BUSINESS_DAYS.map((day) => (
                        <div key={day.value} className="flex items-center space-x-2">
                          <Switch
                            checked={config.businessDays.includes(day.value)}
                            onCheckedChange={(checked) => {
                              const newDays = checked
                                ? [...config.businessDays, day.value]
                                : config.businessDays.filter(d => d !== day.value)
                              handleConfigChange("businessDays", newDays)
                            }}
                          />
                          <Label>{day.label}</Label>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Timezone */}
                  <div className="space-y-2">
                    <Label className="text-base font-medium">Timezone</Label>
                    <Select
                      value={config.timeZone}
                      onValueChange={(value) => handleConfigChange("timeZone", value)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIMEZONE_OPTIONS.map((tz) => (
                          <SelectItem key={tz.value} value={tz.value}>
                            {tz.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Status Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              {config.enableAutoResponse ? (
                <CheckCircle className="h-5 w-5 text-green-500" />
              ) : (
                <AlertCircle className="h-5 w-5 text-gray-400" />
              )}
              <div>
                <div className="font-medium">Auto Response</div>
                <div className="text-sm text-muted-foreground">
                  {config.enableAutoResponse ? "Active" : "Disabled"}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-blue-500" />
              <div>
                <div className="font-medium">AI Confidence</div>
                <div className="text-sm text-muted-foreground">
                  {Math.round(config.aiConfidenceThreshold * 100)}% threshold
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}