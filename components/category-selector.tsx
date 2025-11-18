"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tag, ChevronDown, MoveRight } from "lucide-react"
import type { EmailCategory } from "@/lib/types"
import { getStoredCategories, type CategoryWithColor, getCategoryColor } from "@/lib/category-manager"
import { TooltipProvider, TooltipTrigger, Tooltip, TooltipContent } from "@/components/ui/tooltip"

interface CategorySelectorProps {
  currentCategory: EmailCategory
  onCategoryChange: (category: EmailCategory) => void
  categories?: CategoryWithColor[]
  variant?: "default" | "minimal"
  disabled?: boolean
}

export default function CategorySelector({
  currentCategory,
  onCategoryChange,
  categories: propCategories,
  variant = "default",
  disabled = false,
}: CategorySelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [categories, setCategories] = useState<CategoryWithColor[]>(propCategories || [])

  // If categories are not passed as props, fetch them from localStorage
  useEffect(() => {
    const loadCategories = async () => {
      // Handle the case where getStoredCategories returns a Promise
      if (propCategories) {
        setCategories(propCategories)
      } else {
        const storedCategories = await getStoredCategories("user@example.com") // Provide a default email
        setCategories(storedCategories)
      }
    }

    loadCategories()

    // Listen for storage events to update categories when they change
    const handleCategoriesChanged = async (event?: Event) => {
      if (propCategories) {
        setCategories(propCategories)
      } else {
        const storedCategories = await getStoredCategories("user@example.com") // Provide a default email
        setCategories(storedCategories)
      }
    }

    window.addEventListener("storage", handleCategoriesChanged)
    window.addEventListener("categories-changed", handleCategoriesChanged)
    return () => {
      window.removeEventListener("storage", handleCategoriesChanged)
      window.removeEventListener("categories-changed", handleCategoriesChanged)
    }
  }, [propCategories])

  // Update categories when propCategories change
  useEffect(() => {
    if (propCategories) {
      setCategories(propCategories)
    }
  }, [propCategories])

  // Get the current category color
  const [currentCategoryColor, setCurrentCategoryColor] = useState<{ text: string; bg: string; border: string }>(
    { text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" } // Default color
  )

  // Fetch category color when currentCategory changes
  useEffect(() => {
    const fetchCategoryColor = async () => {
      if (currentCategory) {
        try {
          const color = await getCategoryColor(currentCategory, "user@example.com")
          setCurrentCategoryColor(color)
        } catch (error) {
          console.error("Error fetching category color:", error)
        }
      }
    }
    
    fetchCategoryColor()
  }, [currentCategory])

  if (variant === "minimal") {
    return (
      <TooltipProvider>
        <DropdownMenu open={isOpen && !disabled} onOpenChange={setIsOpen}>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className={`h-5 px-1.5 text-xs ${disabled ? 'text-muted-foreground cursor-not-allowed' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (disabled) return
                  }}
                  disabled={disabled}
                >
                  <MoveRight className="h-3 w-3 mr-1" />
                  {disabled ? 'Processing...' : 'Move'}
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>
              <p>{disabled ? 'Email is being processed' : 'Move to category'}</p>
            </TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-48 bg-popover border-border">
            {categories.map((category) => {
              // Use the color from the category object directly instead of fetching it
              return (
                <DropdownMenuItem
                  key={category.name}
                  className={`${category.color.bg} ${category.color.text} cursor-pointer hover:bg-opacity-70 transition-colors duration-150`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onCategoryChange(category.name as EmailCategory)
                    setIsOpen(false)
                  }}
                >
                  <Tag className="h-3.5 w-3.5 mr-2" />
                  {category.name}
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </TooltipProvider>
    )
  }

  return (
    <TooltipProvider>
      <DropdownMenu open={isOpen && !disabled} onOpenChange={setIsOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={`${disabled ? 'bg-gray-800 text-gray-500 border-gray-600 cursor-not-allowed' : `${currentCategoryColor.bg} ${currentCategoryColor.text} border ${currentCategoryColor.border} hover:${currentCategoryColor.bg} hover:${currentCategoryColor.text}`} transition-all duration-200`}
                onClick={(e) => {
                  e.stopPropagation()
                  if (disabled) return
                }}
                disabled={disabled}
              >
                <Tag className="h-3.5 w-3.5 mr-1" />
                {disabled ? 'Processing...' : currentCategory}
                <ChevronDown className="h-3.5 w-3.5 ml-1" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>
            <p>{disabled ? 'Email is being processed' : 'Change category'}</p>
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-48 bg-popover border-border">
          {categories.map((category) => {
            const categoryColor = getCategoryColor(category.name)
            return (
              <DropdownMenuItem
                key={category.name}
                className={`${categoryColor.bg} ${categoryColor.text} cursor-pointer hover:bg-opacity-70 transition-colors duration-150`}
                onClick={(e) => {
                  e.stopPropagation()
                  onCategoryChange(category.name as EmailCategory)
                  setIsOpen(false)
                }}
              >
                <Tag className="h-3.5 w-3.5 mr-2" />
                {category.name}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </TooltipProvider>
  )
}
