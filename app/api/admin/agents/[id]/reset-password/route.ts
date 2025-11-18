import { NextRequest, NextResponse } from "next/server"
import { hash } from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { verifyAdminToken } from "@/lib/admin-auth"
import { sendPasswordResetEmail } from "@/lib/email-service"

// POST /api/admin/agents/[id]/reset-password - Reset agent password
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const adminAuth = await verifyAdminToken(req)
    if (!adminAuth.success) {
      return NextResponse.json({ error: adminAuth.error }, { status: 401 })
    }

    const agentId = id

    // Check if agent exists
    const agent = await prisma.agent.findUnique({
      where: { id: agentId },
      select: { id: true, name: true, username: true, email: true }
    })

    if (!agent) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 })
    }

    // Generate a new temporary password
    const newPassword = generateTemporaryPassword()
    const hashedPassword = await hash(newPassword, 12)

    // Update agent password and set mustChangePassword flag
    await prisma.agent.update({
      where: { id: agentId },
      data: {
        password: hashedPassword,
        mustChangePassword: true
      }
    })

    console.log(`🔑 Password reset for agent: ${agent.name} (${agent.username})`)

    // Send password reset email if agent has email address
    let emailSent = false
    let emailError = null

    if (agent.email) {
      try {
        const emailResult = await sendPasswordResetEmail(
          agent.email,
          agent.name,
          agent.username,
          newPassword // Use the new password before hashing
        )

        if (emailResult.success) {
          emailSent = true
          console.log(`✅ Password reset email sent to ${agent.email}`)
        } else {
          emailError = emailResult.error
          console.error(`❌ Failed to send password reset email: ${emailResult.error}`)
        }
      } catch (error) {
        emailError = error instanceof Error ? error.message : 'Unknown error'
        console.error("❌ Password reset email error:", error)
      }
    }

    return NextResponse.json({
      success: true,
      message: "Password reset successfully",
      newPassword,
      emailSent,
      emailError: emailError || undefined,
      agent: {
        id: agent.id,
        name: agent.name,
        username: agent.username
      }
    })

  } catch (error) {
    console.error("Reset password error:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}

// Generate a secure temporary password
function generateTemporaryPassword(): string {
  const length = 12
  const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*"
  let password = ""
  
  // Ensure at least one of each type
  password += "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[Math.floor(Math.random() * 26)] // Uppercase
  password += "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)] // Lowercase
  password += "0123456789"[Math.floor(Math.random() * 10)] // Number
  password += "!@#$%^&*"[Math.floor(Math.random() * 8)] // Special char
  
  // Fill the rest randomly
  for (let i = password.length; i < length; i++) {
    password += charset[Math.floor(Math.random() * charset.length)]
  }
  
  // Shuffle the password
  return password.split('').sort(() => Math.random() - 0.5).join('')
}
