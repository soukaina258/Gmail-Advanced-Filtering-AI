"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getTemplatesForCategory } from "@/lib/constants"
import { Sparkles } from "lucide-react"

interface AIReplyTemplatesProps {
  category: string
  onSelectTemplate: (template: string) => void
}

export default function AIReplyTemplates({ category, onSelectTemplate }: AIReplyTemplatesProps) {
  const [selectedTab, setSelectedTab] = useState("category")

  const categoryTemplates = getTemplatesForCategory(category)
  const generalTemplates = getTemplatesForCategory("General")

  return (
    <Card className="shadow-md bg-gmelius-card-bg border-gmelius-border">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center text-gmelius-text-primary">
          <Sparkles className="h-4 w-4 mr-2 text-gmelius-accent-blue" />
          Réponses suggérées
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
          <TabsList className="w-full mb-2 bg-gmelius-dark-bg">
            <TabsTrigger
              value="category"
              className="flex-1 data-[state=active]:bg-gmelius-accent-blue data-[state=active]:text-white"
            >
              Spécifiques
            </TabsTrigger>
            <TabsTrigger
              value="general"
              className="flex-1 data-[state=active]:bg-gmelius-accent-blue data-[state=active]:text-white"
            >
              Générales
            </TabsTrigger>
          </TabsList>

          <TabsContent value="category" className="mt-0">
            <div className="space-y-2">
              {categoryTemplates.map((template, index) => (
                <div
                  key={index}
                  className="p-2 border rounded-md hover:bg-gmelius-dark-bg cursor-pointer text-sm border-gmelius-border text-gmelius-text-primary transition-colors duration-150"
                  onClick={() => onSelectTemplate(template)}
                >
                  {template.length > 100 ? `${template.substring(0, 100)}...` : template}
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="general" className="mt-0">
            <div className="space-y-2">
              {generalTemplates.map((template, index) => (
                <div
                  key={index}
                  className="p-2 border rounded-md hover:bg-gmelius-dark-bg cursor-pointer text-sm border-gmelius-border text-gmelius-text-primary transition-colors duration-150"
                  onClick={() => onSelectTemplate(template)}
                >
                  {template.length > 100 ? `${template.substring(0, 100)}...` : template}
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
