import { type NextRequest, NextResponse } from "next/server"
import { checkTemplateCreationPermission } from "@/lib/agent-feature-permissions"

// GET /api/templates - Get user templates (permission check for future use)
export async function GET(req: NextRequest) {
  try {
    // For now, templates are stored client-side, so this is just a permission check
    const permissionCheck = await checkTemplateCreationPermission(req)
    if (!permissionCheck.success) {
      return NextResponse.json({ error: permissionCheck.error }, { status: 403 })
    }

    // Return success - actual templates are managed client-side
    return NextResponse.json({ 
      success: true, 
      message: "Template access granted",
      canCreateTemplates: true
    })
    
  } catch (error) {
    console.error("Error checking template permissions:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// POST /api/templates - Create template (with permission check)
export async function POST(req: NextRequest) {
  try {
    // Check if user has permission to create templates
    const permissionCheck = await checkTemplateCreationPermission(req)
    if (!permissionCheck.success) {
      return NextResponse.json({ error: permissionCheck.error }, { status: 403 })
    }

    const { title, body, tags } = await req.json()

    if (!title || !body) {
      return NextResponse.json(
        { error: "Title and body are required" },
        { status: 400 }
      )
    }

    // For now, we just validate the permission and return success
    // The actual template creation is still handled client-side
    return NextResponse.json({ 
      success: true, 
      message: "Template creation permission granted",
      template: { title, body, tags }
    })
    
  } catch (error) {
    console.error("Error creating template:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
