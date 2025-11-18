import { NextRequest, NextResponse } from "next/server"
import { compare, hash } from "bcryptjs"
import { cookies } from "next/headers"
import { verify } from "jsonwebtoken"
import { prisma } from "@/lib/prisma"

export async function POST(req: NextRequest) {
  try {
    const { currentPassword, newPassword } = await req.json()

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: "Current password and new password are required" },
        { status: 400 }
      )
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters long" },
        { status: 400 }
      )
    }

    // Get agent token from cookies
    const cookieStore = await cookies()
    const token = cookieStore.get("agent-token")?.value

    if (!token) {
      return NextResponse.json(
        { error: "No agent token provided" },
        { status: 401 }
      )
    }

    // Verify JWT token
    let decoded: any
    try {
      decoded = verify(token, process.env.NEXTAUTH_SECRET!) as {
        agentId: string
        username: string
        role: string
      }
    } catch (error) {
      return NextResponse.json(
        { error: "Invalid or expired token" },
        { status: 401 }
      )
    }

    if (decoded.role !== "agent") {
      return NextResponse.json(
        { error: "Invalid token role" },
        { status: 401 }
      )
    }

    // Find agent
    const agent = await prisma.agent.findUnique({
      where: { id: decoded.agentId }
    })

    if (!agent) {
      return NextResponse.json(
        { error: "Agent not found" },
        { status: 404 }
      )
    }

    if (!agent.isActive) {
      return NextResponse.json(
        { error: "Agent account is deactivated" },
        { status: 401 }
      )
    }

    // Verify current password
    const isValidCurrentPassword = await compare(currentPassword, agent.password)
    if (!isValidCurrentPassword) {
      return NextResponse.json(
        { error: "Current password is incorrect" },
        { status: 401 }
      )
    }

    // Check if new password is different from current
    const isSamePassword = await compare(newPassword, agent.password)
    if (isSamePassword) {
      return NextResponse.json(
        { error: "New password must be different from current password" },
        { status: 400 }
      )
    }

    // Hash new password
    const hashedNewPassword = await hash(newPassword, 12)

    // Update agent password and clear mustChangePassword flag
    await prisma.agent.update({
      where: { id: agent.id },
      data: { 
        password: hashedNewPassword,
        mustChangePassword: false,
        updatedAt: new Date()
      }
    })

    console.log("Password changed successfully for agent:", agent.username)

    return NextResponse.json({
      success: true,
      message: "Password changed successfully"
    })

  } catch (error) {
    console.error("Change password error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
