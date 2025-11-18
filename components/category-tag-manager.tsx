"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Tag, Plus } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { getStoredCategories, type CategoryWithColor } from "@/lib/category-manager"
import TagEditor from "@/components/tag-editor"
import AddCategoryModal from "@/components/add-category-modal"
import { DEFAULT_CATEGORY_DESCRIPTIONS } from "@/lib/category-constants"
import { useAgentPermissions } from "@/hooks/use-agent-permissions"

interface CategoryTagManagerProps {
  userEmail?: string
  onCategoryAdded?: () => void
}

export default function CategoryTagManager({ userEmail = "", onCategoryAdded }: CategoryTagManagerProps) {
  const [categories, setCategories] = useState<CategoryWithColor[]>([])
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false)
  const { toast } = useToast()
  const agentPermissions = useAgentPermissions()

  // ✅ State for editable description & save button
  const [descriptionInput, setDescriptionInput] = useState("")
  const [isDirty, setIsDirty] = useState(false)

  // Load categories
  useEffect(() => {
    const loadCategories = async () => {
      const storedCategories = await getStoredCategories(userEmail)
      setCategories(storedCategories)

      if (!selectedCategory && storedCategories.length > 0) {
        setSelectedCategory(storedCategories[0].name)
      }
    }

    loadCategories()

    window.addEventListener("storage", loadCategories)
    window.addEventListener("categories-changed", loadCategories)

    return () => {
      window.removeEventListener("storage", loadCategories)
      window.removeEventListener("categories-changed", loadCategories)
    }
  }, [userEmail, selectedCategory])

  const handleTagsUpdated = () => {
    toast({
      title: "Mots-clés mis à jour",
      description: "L'IA utilisera ces mots-clés pour catégoriser vos emails.",
    })
  }

  const handleCategoryAdded = async () => {
    const updatedCategories = await getStoredCategories(userEmail)
    setCategories(updatedCategories)

    if (updatedCategories.length > 0) {
      setSelectedCategory(updatedCategories[updatedCategories.length - 1].name)
    }

    if (onCategoryAdded) onCategoryAdded()
  }

  // Get selected category object
  const selectedCategoryObject = categories.find((cat) => cat.name === selectedCategory)

  // ✅ Sync initial descriptionInput when switching categories
  useEffect(() => {
    setDescriptionInput(
      selectedCategoryObject?.description ||
      DEFAULT_CATEGORY_DESCRIPTIONS[selectedCategoryObject?.name || ""] ||
      ""
    )
    setIsDirty(false) // reset dirty flag on tab switch
  }, [selectedCategoryObject])

  // ✅ Only called on "Save Changes" button click
  const updateCategoryDescription = async (description: string) => {
    if (!selectedCategoryObject) return

    try {
      const res = await fetch("/api/categories/description", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          categoryId: selectedCategoryObject.id,
          description,
        }),
      })

      if (!res.ok) throw new Error("Échec de mise à jour")

      setCategories((prev) =>
        prev.map((cat) =>
          cat.id === selectedCategoryObject.id ? { ...cat, description } : cat
        )
      )

      toast({
        title: "Succès",
        description: "La description a été mise à jour.",
      })

      setIsDirty(false)
    } catch (error) {
      console.error("Erreur :", error)
      toast({
        title: "Erreur",
        description: "Échec de la mise à jour de la description.",
        variant: "destructive",
      })
    }
  }

  return (
    <Card className="shadow-md bg-card border-border">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-foreground flex items-center">
            <Tag className="h-5 w-5 mr-2" />
            Mots-clés des catégories
          </CardTitle>
          {agentPermissions.canAddCategories && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAddCategoryModalOpen(true)}
              className="border-border text-foreground hover:bg-accent"
            >
              <Plus className="h-4 w-4 mr-1" />
              Nouvelle Catégorie
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent>
        <div className="text-muted-foreground text-sm mb-4">
          Gérez les mots-clés de chaque catégorie. L'IA utilise ces mots pour classer vos emails automatiquement.
        </div>

        {/* ✅ Description field + Save button */}
        {selectedCategoryObject && (
          <div className="mb-4">
            <label htmlFor="description" className="text-foreground">
              Description :
            </label>
            <textarea
              id="description"
              value={descriptionInput}
              onChange={(e) => {
                setDescriptionInput(e.target.value)
                setIsDirty(true)
              }}
              placeholder="Ajoutez une description pour clarifier le rôle de cette catégorie..."
              className="w-full p-2 border rounded mt-1 bg-background text-foreground border-border"
              rows={3}
            />

            {/* ✅ Save Button */}
            <Button
              onClick={() => updateCategoryDescription(descriptionInput)}
              disabled={!isDirty}
              className="mt-2 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Save Changes
            </Button>
          </div>
        )}

        {/* Tabs */}
        <Tabs value={selectedCategory || ""} onValueChange={setSelectedCategory} className="w-full">
          <TabsList className="bg-muted mb-4 flex flex-wrap h-auto">
            {categories?.map((category) => (
              <TabsTrigger
                key={category.name}
                value={category.name}
                className={`data-[state=active]:${category.color.bg} data-[state=active]:${category.color.text} data-[state=active]:border-b-2 data-[state=active]:${category.color.border}`}
              >
                {category.name}
              </TabsTrigger>
            ))}
          </TabsList>

          {categories?.map((category) => (
            <TabsContent key={category.name} value={category.name} className="animate-fadeIn">
              <TagEditor category={category} userEmail={userEmail} onSave={handleTagsUpdated} />
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>

      <AddCategoryModal
        isOpen={isAddCategoryModalOpen}
        onClose={() => setIsAddCategoryModalOpen(false)}
        onSuccess={handleCategoryAdded}
         userEmail={userEmail}

      />
    </Card>
  )
}
