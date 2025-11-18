import { type NextRequest, NextResponse } from "next/server"
import { verifyAgentToken } from "@/lib/agent-auth"
import { getAgentPermissions } from "@/lib/agent-feature-permissions"

// GET /api/agent/permissions - Get current agent's permissions
export async function GET(req: NextRequest) {
  try {
    // Verify agent authentication
    const agentAuth = await verifyAgentToken(req)
    if (!agentAuth.success) {
      return NextResponse.json({ error: agentAuth.error }, { status: 401 })
    }

    // Get agent permissions
    const permissions = await getAgentPermissions(agentAuth.agent!.id)

    return NextResponse.json({
      canCreateTemplates: permissions.canCreateTemplates,
      canAddCategories: permissions.canAddCategories,
      canAddSignature: permissions.canAddSignature,
      agentId: agentAuth.agent!.id
    })
    
  } catch (error) {
    console.error("Error getting agent permissions:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
