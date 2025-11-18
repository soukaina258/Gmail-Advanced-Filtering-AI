"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { addCategory } from "@/lib/category-manager"
import { X, Plus, Tag } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { saveCategoryTags } from "@/lib/category-tag-manager"
import { DEFAULT_AUTRE_DESCRIPTION } from "@/lib/category-constants"
import { useAgentPermissions } from "@/hooks/use-agent-permissions"

interface ColorOption {
  name: string
  text: string
  bg: string
  border: string
}

const colorOptions: ColorOption[] = [
  { name: "Red", text: "text-red-400", bg: "bg-red-900/20", border: "border-red-500" },
  { name: "Orange", text: "text-orange-400", bg: "bg-orange-900/20", border: "border-orange-500" },
  { name: "Amber", text: "text-amber-400", bg: "bg-amber-900/20", border: "border-amber-500" },
  { name: "Yellow", text: "text-yellow-400", bg: "bg-yellow-900/20", border: "border-yellow-500" },
  { name: "Lime", text: "text-lime-400", bg: "bg-lime-900/20", border: "border-lime-500" },
  { name: "Green", text: "text-emerald-400", bg: "bg-emerald-900/20", border: "border-emerald-500" },
  { name: "Teal", text: "text-cyan-400", bg: "bg-cyan-900/20", border: "border-cyan-500" },
  { name: "Blue", text: "text-blue-400", bg: "bg-blue-900/20", border: "border-blue-500" },
  { name: "Indigo", text: "text-indigo-400", bg: "bg-indigo-900/20", border: "border-indigo-500" },
  { name: "Purple", text: "text-purple-400", bg: "bg-purple-900/20", border: "border-purple-500" },
  { name: "Pink", text: "text-pink-400", bg: "bg-pink-900/20", border: "border-pink-500" },
  { name: "Rose", text: "text-rose-400", bg: "bg-rose-900/20", border: "border-rose-500" },
  { name: "Gray", text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" },
]

interface AddCategoryModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  userEmail?: string
}

export default function AddCategoryModal({ isOpen, onClose, onSuccess, userEmail = "" }: AddCategoryModalProps) {
  const [categoryName, setCategoryName] = useState("")
  const [categoryDescription, setCategoryDescription] = useState("")
  const [selectedColor, setSelectedColor] = useState<ColorOption>(colorOptions[0])
  const [tags, setTags] = useState<string[]>([])
  const [newTag, setNewTag] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [currentStep, setCurrentStep] = useState(1)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [enableAutoResponse, setEnableAutoResponse] = useState(false)
  const [enableDraftSuggestion, setEnableDraftSuggestion] = useState(false)

  const { toast } = useToast()
  const agentPermissions = useAgentPermissions()

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setCategoryName("")
      setCategoryDescription("")
      setSelectedColor(colorOptions[0])
      setTags([])
      setNewTag("")
      setError(null)
      setCurrentStep(1)
      setEnableAutoResponse(false)
      setEnableDraftSuggestion(false)
    }
  }, [isOpen])

  const handleAddTag = () => {
    if (!newTag.trim()) return

    // Check for duplicates
    if (tags.some((tag) => tag.toLowerCase() === newTag.trim().toLowerCase())) {
      toast({
        title: "Tag déjà existant",
        description: `"${newTag.trim()}" est déjà présent dans la liste.`,
        variant: "destructive",
      })
      return
    }

    setTags([...tags, newTag.trim()])
    setNewTag("")
  }

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((tag) => tag !== tagToRemove))
  }

  const handleNextStep = () => {
    if (!categoryName.trim()) {
      setError("Le nom de la catégorie est requis")
      return
    }
    setError(null)
    setCurrentStep(currentStep + 1)

    // Préremplir la description si possible
    // No default descriptions for user-created categories
    const defaultDesc = categoryName === 'Autre' ? DEFAULT_AUTRE_DESCRIPTION : ""
    if (defaultDesc) {
      setCategoryDescription(defaultDesc)
    }
  }

  const handleSubmit = async () => {
    // Check permissions first
    if (!agentPermissions.canAddCategories) {
      toast({
        title: "Permission refusée",
        description: "Vous n'avez pas l'autorisation d'ajouter de nouvelles catégories. Contactez votre administrateur.",
        variant: "destructive",
      })
      return
    }

    if (!categoryName.trim()) {
      setError("Le nom de la catégorie est requis")
      return
    }

    setError(null)
    setIsSubmitting(true)

    try {
      // Close modal immediately to improve UX
      setCategoryName("")
      setCategoryDescription("")
      setSelectedColor(colorOptions[0])
      setTags([])
      onSuccess()
      onClose()

      // Show immediate feedback
      toast({
        title: "Catégorie en cours de création",
        description: `"${categoryName}" est en cours de création...`,
        variant: "default",
      })

      // Process in background
      const result = await addCategory(
        categoryName.trim(),
        userEmail,
        {
          text: selectedColor.text,
          bg: selectedColor.bg,
          border: selectedColor.border,
        },
        categoryDescription.trim(),
        undefined, 
        tags,
        enableAutoResponse,
        enableDraftSuggestion
      )

      // Show success message after completion
      toast({
        title: "Catégorie créée",
        description: result.message || `"${categoryName}" a été créée avec succès.`,
        variant: "default",
      })

      // Show additional information about AI categorization
      if (result.reprocessing && result.reprocessing.queuedCount > 0) {
        setTimeout(() => {
          toast({
            title: "IA en cours de traitement",
            description: `L'IA catégorise maintenant ${result.reprocessing.queuedCount} emails "Autre". Cela peut prendre quelques minutes.`,
            variant: "default",
          })
        }, 1000)
      }
    } catch (err: any) {
      console.error("Error adding category:", err)

      // Check if it's a permission error
      if (err.message && err.message.includes("permission")) {
        toast({
          title: "Permission refusée",
          description: "Vous n'avez pas l'autorisation d'ajouter de nouvelles catégories. Contactez votre administrateur.",
          variant: "destructive",
        })
      } else {
        setError(err.message || "Échec lors de l'ajout de la catégorie")
        toast({
          title: "Erreur",
          description: err.message || "Impossible d'ajouter la catégorie",
          variant: "destructive",
        })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="bg-background border-border text-foreground sm:max-w-md"
        aria-describedby="add-category-description"
      >
        <DialogHeader>
          <DialogTitle className="text-foreground">
            {currentStep === 1 ? "Ajouter une nouvelle catégorie" : 
             currentStep === 2 ? "Ajouter des mots-clés" : 
             "Configuration automatique"}
          </DialogTitle>
          <DialogDescription id="add-category-description" className="text-muted-foreground">
            {currentStep === 1
              ? "Créez une nouvelle catégorie pour organiser vos emails."
              : currentStep === 2
              ? "Ajoutez des mots-clés pour aider l'IA à catégoriser vos emails."
              : "Configurez les fonctionnalités automatiques pour cette catégorie."}
          </DialogDescription>
        </DialogHeader>

        {currentStep === 1 ? (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-foreground">
                Nom de la catégorie
              </Label>
              <Input
                id="name"
                placeholder="Entrez un nom"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                className="bg-background border-input text-foreground"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description" className="text-foreground">
                Description (facultatif)
              </Label>
              <Input
                id="description"
                placeholder="Entrez une description"
                value={categoryDescription}
                onChange={(e) => setCategoryDescription(e.target.value)}
                className="bg-background border-input text-foreground"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-foreground">Couleur</Label>
              <div className="grid grid-cols-6 gap-2">
                {colorOptions.map((color) => (
                  <div
                    key={color.name}
                    className={`h-8 w-8 rounded-full cursor-pointer ${color.bg} ${color.border} border-2 flex items-center justify-center transition-all ${
                      selectedColor.name === color.name ? "ring-2 ring-primary scale-110" : ""
                    }`}
                    onClick={() => {
                      setSelectedColor(color)
                      // No default descriptions for user-created categories
                      const defaultDesc = `${color.name} emails`
                      if (defaultDesc && !categoryDescription) {
                        setCategoryDescription(defaultDesc)
                      }
                    }}
                    title={color.name}
                  >
                    {selectedColor.name === color.name && <div className="h-2 w-2 rounded-full bg-white"></div>}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2">
              <Label className="text-foreground">Aperçu</Label>
              <div
                className={`mt-1 p-2 rounded ${selectedColor.bg} ${selectedColor.text} border ${selectedColor.border}`}
              >
                {categoryName || "Nouvelle Catégorie"}
              </div>
            </div>

            {error && (
              <div className="text-destructive text-sm flex items-center">
                <X className="h-4 w-4 mr-1" />
                {error}
              </div>
            )}
          </div>
        ) : currentStep === 2 ? (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="text-foreground flex items-center">
                <Tag className="h-4 w-4 mr-2" />
                Mots-clés pour {categoryName}
              </Label>
              <div className="text-muted-foreground text-sm mb-2">
                Ajoutez des mots-clés qui aideront l'IA à identifier les emails liés à cette catégorie.
              </div>
              <div className="flex">
                <Input
                  placeholder="Ajouter un nouveau mot-clé..."
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  className="bg-background border-input text-foreground"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleAddTag()
                    }
                  }}
                />
                <Button
                  onClick={handleAddTag}
                  className="ml-2 bg-primary hover:bg-primary/90"
                  disabled={!newTag.trim()}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-1">
              {tags.length === 0 ? (
                <p className="text-muted-foreground text-sm italic">
                  Aucun mot-clé ajouté pour le moment. Ajoutez-en pour améliorer la catégorisation.
                </p>
              ) : (
                tags.map((tag) => (
                  <div
                    key={tag}
                    className={`px-2 py-1 rounded ${selectedColor.bg} ${selectedColor.text} border ${selectedColor.border} flex items-center gap-1 animate-fadeIn`}
                  >
                    {tag}
                    <button
                      onClick={() => handleRemoveTag(tag)}
                      className="ml-1 text-muted-foreground hover:text-destructive transition-colors"
                      aria-label={`Supprimer le mot-clé ${tag}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6 py-2">
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-card">
                <div className="space-y-1">
                  <Label className="text-foreground font-medium">Réponse automatique</Label>
                  <p className="text-muted-foreground text-sm">
                    Les emails de cette catégorie seront automatiquement répondus par l'IA
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="enableAutoResponse"
                    checked={enableAutoResponse}
                    onChange={(e) => setEnableAutoResponse(e.target.checked)}
                    className="w-4 h-4 text-primary bg-background border-input rounded focus:ring-primary focus:ring-2"
                  />
                  <Label htmlFor="enableAutoResponse" className="text-foreground">
                    Activer
                  </Label>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-card">
                <div className="space-y-1">
                  <Label className="text-foreground font-medium">Suggestion de brouillon</Label>
                  <p className="text-muted-foreground text-sm">
                    Une réponse brouillon sera générée automatiquement lors de l'ouverture des emails
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="enableDraftSuggestion"
                    checked={enableDraftSuggestion}
                    onChange={(e) => setEnableDraftSuggestion(e.target.checked)}
                    className="w-4 h-4 text-primary bg-background border-input rounded focus:ring-primary focus:ring-2"
                  />
                  <Label htmlFor="enableDraftSuggestion" className="text-foreground">
                    Activer
                  </Label>
                </div>
              </div>
            </div>

            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-start space-x-3">
                <div className="flex-shrink-0">
                  <div className="w-2 h-2 bg-blue-500 rounded-full mt-2"></div>
                </div>
                <div className="text-sm text-muted-foreground">
                  <p className="mb-2">
                    <strong className="text-foreground">Note importante :</strong> Ces fonctionnalités nécessitent que le système de réponse automatique soit activé dans les paramètres administrateur.
                  </p>
                  <ul className="space-y-1 list-disc list-inside">
                    <li>La réponse automatique enverra immédiatement une réponse générée par l'IA</li>
                    <li>La suggestion de brouillon prépare une réponse que vous pouvez modifier avant envoi</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="sm:justify-between">
          {currentStep === 1 ? (
            <>
              <Button
                variant="outline"
                onClick={onClose}
              >
                Annuler
              </Button>
              <Button
                onClick={handleNextStep}
                disabled={!categoryName.trim()}
              >
                Suivant : Mots-clés
              </Button>
            </>
          ) : currentStep === 2 ? (
            <>
              <Button
                variant="outline"
                onClick={() => setCurrentStep(1)}
              >
                Retour
              </Button>
              <Button
                onClick={handleNextStep}
              >
                Suivant : Configuration
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => setCurrentStep(2)}
              >
                Retour
              </Button>
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? "Création en cours..." : "Créer la catégorie"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}