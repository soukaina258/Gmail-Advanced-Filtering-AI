import { prisma } from "@/lib/prisma"
/**
 * Find the best matching category for a text based on tags and description
 * This function contains direct database logic for backend use
 */
export async function findBestMatchingCategory(text: string, userEmail: string): Promise<string | null> {
    if (!text || !userEmail) return null
  
    
    const lowerText = text.toLowerCase()
  
    // Get all categories with their tags and descriptions
    const categories = await prisma.category.findMany({
      where: { userEmail },
      select: {
        id: true,
        name: true,
        tags: true,
        description: true,
      },
    })
  
    let bestCategory: string | null = null
    let maxMatches = 0
  
    // Find the category with the most matching tags and description
    categories.forEach((category) => {
      let matches = 0
  
      // Check tags
      category.tags.forEach((tag) => {
        if (lowerText.includes(tag.toLowerCase())) {
          matches++
        }
      })
      
      // Check description if available
      if (category.description) {
        const descriptionKeywords = category.description
          .toLowerCase()
          .split(/\s+/)
          .filter(word => word.length > 3); // Only consider words with more than 3 characters
        
        descriptionKeywords.forEach(keyword => {
          if (lowerText.includes(keyword)) {
            matches += 0.5; // Give less weight to description matches compared to tag matches
          }
        });
      }
  
      if (matches > maxMatches) {
        maxMatches = matches
        bestCategory = category.name
      }
      console.log(`Category: ${category.name}, Matches: ${matches}`)
      
    })
  
    return maxMatches > 0 ? bestCategory : null
  }