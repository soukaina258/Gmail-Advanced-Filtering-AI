import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { prisma } from "@/lib/prisma"
import { AutoResponseRuleType, AutoResponseFieldType, AutoResponseOperator } from "@/lib/generated/prisma"

export async function GET(req: NextRequest) {
  try {
    const adminUser = await verifyAdminToken(req)
    if (!adminUser.success) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const rules = await prisma.autoResponseRule.findMany({
      where: {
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
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    })

    return NextResponse.json({ rules })
  } catch (error) {
    console.error("Error fetching auto-response rules:", error)
    return NextResponse.json(
      { error: "Failed to fetch auto-response rules" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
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
      isActive = true,
      priority = 0,
      templateId,
      conditions = [],
      actions = [],
    } = body

    // Validate required fields
    if (!name || !ruleType) {
      return NextResponse.json(
        { error: "Name and rule type are required" },
        { status: 400 }
      )
    }

    // Validate ruleType
    if (!Object.values(AutoResponseRuleType).includes(ruleType)) {
      return NextResponse.json(
        { error: "Invalid rule type" },
        { status: 400 }
      )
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

    // Create the rule with conditions and actions
    const rule = await prisma.autoResponseRule.create({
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

    return NextResponse.json({ rule })
  } catch (error) {
    console.error("Error creating auto-response rule:", error)
    return NextResponse.json(
      { error: "Failed to create auto-response rule" },
      { status: 500 }
    )
  }
}