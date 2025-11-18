import { hash } from "bcryptjs"
import { prisma } from "../lib/prisma"

async function createAdmin() {
  try {
    const email = process.env.ADMIN_EMAIL || "admin@ecs.com"
    const password = process.env.ADMIN_PASSWORD || "admin123"
    const name = process.env.ADMIN_NAME || "ECS Administrator"

    // Check if admin already exists
    const existingAdmin = await prisma.admin.findUnique({
      where: { email }
    })

    if (existingAdmin) {
      console.log(`Admin with email ${email} already exists`)
      return
    }

    // Hash the password
    const hashedPassword = await hash(password, 12)

    // Create the admin
    const admin = await prisma.admin.create({
      data: {
        email,
        name,
        password: hashedPassword
      }
    })

    console.log("✅ Admin created successfully!")
    console.log(`Email: ${admin.email}`)
    console.log(`Name: ${admin.name}`)
    console.log(`Password: ${password}`)
    console.log("\n⚠️  Please change the default password after first login!")

  } catch (error) {
    console.error("❌ Error creating admin:", error)
  } finally {
    await prisma.$disconnect()
  }
}

createAdmin()
