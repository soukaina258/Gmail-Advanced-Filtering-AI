// Template data structure
export interface EmailTemplate {
  id: string
  title: string
  body: string
  tags: string[]
  createdAt: number
  updatedAt: number
}

// Get templates from localStorage
export function getUserTemplates(userEmail: string): EmailTemplate[] {
  try {
    const templates = localStorage.getItem(`email_templates_${userEmail}`)
    return templates ? JSON.parse(templates) : []
  } catch (error) {
    console.error("Failed to get templates:", error)
    return []
  }
}

// Save a new template
export function saveTemplate(
  userEmail: string,
  template: Omit<EmailTemplate, "id" | "createdAt" | "updatedAt">,
): EmailTemplate {
  const templates = getUserTemplates(userEmail)

  const newTemplate: EmailTemplate = {
    id: crypto.randomUUID(),
    title: template.title,
    body: template.body,
    tags: template.tags,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }

  templates.push(newTemplate)
  localStorage.setItem(`email_templates_${userEmail}`, JSON.stringify(templates))

  return newTemplate
}

// Update an existing template
export function updateTemplate(userEmail: string, template: EmailTemplate): EmailTemplate {
  const templates = getUserTemplates(userEmail)
  const index = templates.findIndex((t) => t.id === template.id)

  if (index === -1) {
    throw new Error("Template not found")
  }

  const updatedTemplate = {
    ...template,
    updatedAt: Date.now(),
  }

  templates[index] = updatedTemplate
  localStorage.setItem(`email_templates_${userEmail}`, JSON.stringify(templates))

  return updatedTemplate
}

// Delete a template
export function deleteTemplate(userEmail: string, templateId: string): void {
  const templates = getUserTemplates(userEmail)
  const filteredTemplates = templates.filter((t) => t.id !== templateId)

  localStorage.setItem(`email_templates_${userEmail}`, JSON.stringify(filteredTemplates))
}

// Get a template by ID
export function getTemplateById(userEmail: string, templateId: string): EmailTemplate | undefined {
  const templates = getUserTemplates(userEmail)
  return templates.find((t) => t.id === templateId)
}

// Get templates by tag
export function getTemplatesByTag(userEmail: string, tag: string): EmailTemplate[] {
  const templates = getUserTemplates(userEmail)
  return templates.filter((t) => t.tags.includes(tag))
}

// Search templates by title or content
export function searchTemplates(userEmail: string, query: string): EmailTemplate[] {
  if (!query) return []

  const templates = getUserTemplates(userEmail)
  const lowerQuery = query.toLowerCase()

  return templates.filter(
    (t) =>
      t.title.toLowerCase().includes(lowerQuery) ||
      t.body.toLowerCase().includes(lowerQuery) ||
      t.tags.some((tag) => tag.toLowerCase().includes(lowerQuery)),
  )
}
