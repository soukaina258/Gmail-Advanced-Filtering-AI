// Default color for 'Autre' category
const DEFAULT_AUTRE_COLOR = { text: "text-gray-400", bg: "bg-gray-900/20", border: "border-gray-500" }
  
  // Available colors for new categories
  const AVAILABLE_COLORS = [
    { text: "text-pink-400", bg: "bg-pink-900/20", border: "border-pink-500" },
    { text: "text-rose-400", bg: "bg-rose-900/20", border: "border-rose-500" },
    { text: "text-fuchsia-400", bg: "bg-fuchsia-900/20", border: "border-fuchsia-500" },
    { text: "text-violet-400", bg: "bg-violet-900/20", border: "border-violet-500" },
    { text: "text-sky-400", bg: "bg-sky-900/20", border: "border-sky-500" },
    { text: "text-teal-400", bg: "bg-teal-900/20", border: "border-teal-500" },
    { text: "text-lime-400", bg: "bg-lime-900/20", border: "border-lime-500" },
    { text: "text-yellow-400", bg: "bg-yellow-900/20", border: "border-yellow-500" },
  ]
  
  // List of protected categories that cannot be deleted
  export const PROTECTED_CATEGORIES = ["Autre"]
  
  /**
   * Get a default color for a category
   */
  export function getDefaultColorForCategory(name: string): { text: string; bg: string; border: string } {
    // Return the default 'Autre' color for 'Autre' category
    if (name === 'Autre') {
      return DEFAULT_AUTRE_COLOR
    }
  
    // Otherwise, assign a color from the available colors based on the name's hash
    const hash = name.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0)
    const colorIndex = hash % AVAILABLE_COLORS.length
    return AVAILABLE_COLORS[colorIndex]
  }
  
  // Generate a color scheme for a new category
  export function generateCategoryColors(baseColor: string): { text: string; bg: string; border: string } {
    return {
      text: `text-${baseColor}-400`,
      bg: `bg-${baseColor}-900/20`,
      border: `border-${baseColor}-500`,
    }
  }
  
  // Get all available colors for the color picker
  export function getAvailableColors(): string[] {
    // Default colors
    return [
      "red",
      "orange",
      "amber",
      "yellow",
      "lime",
      "green",
      "emerald",
      "teal",
      "cyan",
      "sky",
      "blue",
      "indigo",
      "violet",
      "purple",
      "fuchsia",
      "pink",
      "rose",
    ]
  }
  export const DEFAULT_AUTRE_DESCRIPTION = "Emails sans catégorie claire"

// Default descriptions for known categories
export const DEFAULT_CATEGORY_DESCRIPTIONS: Record<string, string> = {
  "Autre": DEFAULT_AUTRE_DESCRIPTION,
  "Personnel": "Emails personnels et communications privées",
  "Professionnel": "Emails liés au travail et communications professionnelles",
  "Finances": "Emails concernant les finances, factures et paiements",
  "Marketing": "Emails promotionnels et campagnes marketing",
  "Social": "Emails liés aux réseaux sociaux et événements",
  "Voyage": "Emails concernant les voyages et réservations",
  "Santé": "Emails liés à la santé et au bien-être"
}