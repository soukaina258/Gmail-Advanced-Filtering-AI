import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"
import { AutoResponseFieldType, AutoResponseOperator } from "@/lib/generated/prisma"

interface Context {
  params: {
    id: string
  }
}

export async function GET(req: NextRequest, { params }: Context) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const rule = await prisma.autoResponseRule.findFirst({
      where: {
        id: params.id,
        adminId: adminUser.admin!.id,
      },
      include: {
        conditions: true,
        template: {
          select: {
            id: true,
            title: true,
            content: true,
            tone: true,
          },
        },
        actions: true,
        _count: {
          select: {
            logs: true,
          },
        },
      },
    })

    if (!rule) {
      return NextResponse.json({ error: "Rule not found" }, { status: 404 })
    }

    return NextResponse.json({ rule })
  } catch (error) {
    console.error("Error fetching auto-response rule:", error)
    return NextResponse.json(
      { error: "Failed to fetch auto-response rule" },
      { status: 500 }
    )
  }
}

export async function PUT(req: NextRequest, { params }: Context) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json()
    const {
      name,
      description,
      ruleType,
      isActive,
      priority,
      templateId,
      conditions = [],
      actions = [],
    } = body

    // Check if rule exists and belongs to admin
    const existingRule = await prisma.autoResponseRule.findFirst({
      where: {
        id: params.id,
        adminId: adminUser.admin!.id,
      },
    })

    if (!existingRule) {
      return NextResponse.json({ error: "Rule not found" }, { status: 404 })
    }

    // Validate conditions
    for (const condition of conditions) {
      if (!condition.fieldType || !condition.operator || condition.value === undefined) {
        return NextResponse.json(
          { error: "All condition fields are required (fieldType, operator, value)" },
          { status: 400 }
        )
      }

      if (!Object.values(AutoResponseFieldType).includes(condition.fieldType)) {
        return NextResponse.json(
          { error: `Invalid field type: ${condition.fieldType}` },
          { status: 400 }
        )
      }

      if (!Object.values(AutoResponseOperator).includes(condition.operator)) {
        return NextResponse.json(
          { error: `Invalid operator: ${condition.operator}` },
          { status: 400 }
        )
      }
    }

    // Update the rule using a transaction
    const rule = await prisma.$transaction(async (tx) => {
      // Delete existing conditions and actions
      await tx.autoResponseCondition.deleteMany({
        where: { ruleId: params.id },
      })
      await tx.autoResponseAction.deleteMany({
        where: { ruleId: params.id },
      })

      // Update rule and create new conditions/actions
      return await tx.autoResponseRule.update({
        where: { id: params.id },
        data: {
          name,
          description,
          ruleType,
          isActive,
          priority,
          admin: {
            connect: {
              id: adminUser.admin!.id
            }
          },
          template: templateId ? {
            connect: {
              id: templateId
            }
          } : undefined,
          conditions: {
            create: conditions.map((condition: any) => ({
              fieldType: condition.fieldType,
              operator: condition.operator,
              value: String(condition.value),
              isNegated: condition.isNegated || false,
            })),
          },
          actions: {
            create: actions.map((action: any, index: number) => ({
              actionType: action.actionType,
              parameters: action.parameters || {},
              order: action.order || index,
            })),
          },
        },
        include: {
          conditions: true,
          template: {
            select: {
              id: true,
              title: true,
              content: true,
              tone: true,
            },
          },
          actions: true,
        },
      })
    })

    return NextResponse.json({ rule })
  } catch (error) {
    console.error("Error updating auto-response rule:", error)
    return NextResponse.json(
      { error: "Failed to update auto-response rule" },
      { status: 500 }
    )
  }
}

export async function DELETE(req: NextRequest, { params }: Context) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Check if rule exists and belongs to admin
    const existingRule = await prisma.autoResponseRule.findFirst({
      where: {
        id: params.id,
        adminId: adminUser.admin!.id,
      },
    })

    if (!existingRule) {
      return NextResponse.json({ error: "Rule not found" }, { status: 404 })
    }

    // Delete the rule (cascade will handle conditions and actions)
    await prisma.autoResponseRule.delete({
      where: { id: params.id },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting auto-response rule:", error)
    return NextResponse.json(
      { error: "Failed to delete auto-response rule" },
      { status: 500 }
    )
  }
}