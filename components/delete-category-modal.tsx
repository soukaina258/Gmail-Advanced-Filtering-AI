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
import { Trash2, AlertTriangle } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { deleteCategory } from "@/lib/category-manager"
import { useAgentPermissions } from "@/hooks/use-agent-permissions"

interface DeleteCategoryModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  categoryName: string
  userEmail: string
}

export default function DeleteCategoryModal({ isOpen, onClose, onSuccess, categoryName, userEmail }: DeleteCategoryModalProps) {
  const [isDeleting, setIsDeleting] = useState(false)
  const { toast } = useToast()
  const agentPermissions = useAgentPermissions()

  const handleDelete = async () => {
    // Check permissions before allowing deletion
    if (!agentPermissions.canAddCategories) {
      toast({
        title: "Permission refusée",
        description: "Vous n'avez pas l'autorisation de supprimer des catégories. Contactez votre administrateur.",
        variant: "destructive",
      })
      onClose()
      return
    }

    setIsDeleting(true)
    try {
      // Delete the category and reassign emails
      await deleteCategory(categoryName, userEmail)

      // Show success toast
      toast({
        title: "Category Deleted",
        description: `"${categoryName}" has been deleted. Emails have been moved to 'Autre'.`,
        variant: "default",
      })

      onSuccess()
      onClose()
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.message || "Failed to delete category",
        variant: "destructive",
      })
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="bg-[#252b43] border-[#2d3452] text-[#e6e8f0] sm:max-w-md"
        aria-describedby="delete-category-description"
      >
        <DialogHeader>
          <DialogTitle className="text-[#e6e8f0] flex items-center">
            <AlertTriangle className="h-5 w-5 text-red-400 mr-2" />
            Delete Category
          </DialogTitle>
          <DialogDescription id="delete-category-description" className="text-[#a5adcb]">
            Are you sure you want to delete "{categoryName}"? Emails assigned to this category will be moved to 'Autre'.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="sm:justify-between mt-4">
          <Button variant="outline" onClick={onClose} className="border-[#2d3452] text-[#a5adcb] hover:bg-[#1a1f36]">
            Cancel
          </Button>
          <Button onClick={handleDelete} disabled={isDeleting} className="bg-red-500 hover:bg-red-600 text-white">
            <Trash2 className="h-4 w-4 mr-2" />
            {isDeleting ? "Deleting..." : "Delete Category"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
