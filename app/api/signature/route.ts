import { type NextRequest, NextResponse } from "next/server"
import { PrismaClient } from "@/lib/generated/prisma"
import { checkSignaturePermission } from "@/lib/agent-feature-permissions"

const prisma = new PrismaClient()

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const email = searchParams.get("email")

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 })
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { signature: true },
    })

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    return NextResponse.json({ signature: user.signature || "" })
  } catch (error) {
    console.error("Error fetching signature:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    // Check if user has permission to add/edit signatures
    const permissionCheck = await checkSignaturePermission(request)
    if (!permissionCheck.success) {
      return NextResponse.json({ error: permissionCheck.error }, { status: 403 })
    }

    const body = await request.json()
    const { email, signature } = body

    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 })
    }

    if (typeof signature !== "string") {
      return NextResponse.json({ error: "Signature must be a string" }, { status: 400 })
    }

    // Update or create user with signature
    const user = await prisma.user.upsert({
      where: { email },
      update: { signature },
      create: {
        email,
        signature,
        name: email.split("@")[0], // Default name from email
      },
      select: { signature: true },
    })

    return NextResponse.json({
      success: true,
      signature: user.signature,
    })
  } catch (error) {
    console.error("Error saving signature:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
