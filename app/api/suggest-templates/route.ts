import { NextResponse } from "next/server"
import type { EmailTemplate } from "@/lib/template-manager"

export async function POST(request: Request) {
  try {
    const { emailContent, templates } = await request.json()

    if (!emailContent || !templates || !Array.isArray(templates) || templates.length === 0) {
      return NextResponse.json({ error: "Missing required parameters" }, { status: 400 })
    }

    try {
      // Simple matching algorithm - in a real app, you'd use AI here
      const suggestedTemplates = findMatchingTemplates(emailContent, templates)
      return NextResponse.json({ suggestedTemplates })
    } catch (error) {
      console.error("Error in template matching algorithm:", error)
      // Fallback to returning a subset of templates if the algorithm fails
      const randomTemplates = templates.sort(() => 0.5 - Math.random()).slice(0, Math.min(3, templates.length))

      return NextResponse.json({
        suggestedTemplates: randomTemplates,
        fallback: true,
      })
    }
  } catch (error) {
    console.error("Error suggesting templates:", error)
    return NextResponse.json({ error: "Failed to suggest templates" }, { status: 500 })
  }
}

// Simple matching algorithm based on keyword overlap
function findMatchingTemplates(emailContent: string, templates: EmailTemplate[]) {
  const emailWords = new Set(
    emailContent
      .toLowerCase()
      .replace(/[^\w\s]/g, "")
      .split(/\s+/)
      .filter((word) => word.length > 3), // Only consider words longer than 3 chars
  )

  // Score each template based on word overlap
  const scoredTemplates = templates.map((template) => {
    const titleWords = new Set(
      template.title
        .toLowerCase()
        .replace(/[^\w\s]/g, "")
        .split(/\s+/)
        .filter((word) => word.length > 3),
    )

    const bodyWords = new Set(
      template.body
        .toLowerCase()
        .replace(/[^\w\s]/g, "")
        .split(/\s+/)
        .filter((word) => word.length > 3),
    )

    const tagWords = new Set(
      template.tags
        .join(" ")
        .toLowerCase()
        .replace(/[^\w\s]/g, "")
        .split(/\s+/)
        .filter((word) => word.length > 3),
    )

    // Count overlapping words
    let titleOverlap = 0
    let bodyOverlap = 0
    let tagOverlap = 0

    emailWords.forEach((word) => {
      if (titleWords.has(word)) titleOverlap++
      if (bodyWords.has(word)) bodyOverlap++
      if (tagWords.has(word)) tagOverlap++
    })

    // Calculate score with weights
    const score = titleOverlap * 3 + bodyOverlap + tagOverlap * 2

    return {
      template,
      score,
    }
  })

  // Sort by score and return top 3
  return scoredTemplates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.template)
}
