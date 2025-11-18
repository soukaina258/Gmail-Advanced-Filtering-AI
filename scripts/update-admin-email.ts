import { hash } from "bcryptjs"
import { prisma } from "../lib/prisma"

async function updateAdminEmail() {
  try {
    const newEmail = "admin@ecs.com"
    const defaultPassword = "admin123" // You can change this if needed
    const adminName = "ECS Administrator"

    console.log("🔍 Checking for existing admin accounts...")

    // Check if there are any existing admins
    const existingAdmins = await prisma.admin.findMany()
    
    if (existingAdmins.length === 0) {
      console.log("📝 No existing admin accounts found. Creating new admin...")
      
      // Hash the password
      const hashedPassword = await hash(defaultPassword, 12)

      // Create new admin with the desired email
      const admin = await prisma.admin.create({
        data: {
          email: newEmail,
          name: adminName,
          password: hashedPassword
        }
      })

      console.log("✅ New admin created successfully!")
      console.log(`Email: ${admin.email}`)
      console.log(`Name: ${admin.name}`)
      console.log(`Password: ${defaultPassword}`)
      console.log("\n⚠️  Please change the default password after first login!")
      
    } else {
      console.log(`📋 Found ${existingAdmins.length} existing admin account(s):`)
      existingAdmins.forEach((admin, index) => {
        console.log(`  ${index + 1}. ${admin.email} (${admin.name})`)
      })

      // Check if the desired email already exists
      const adminWithNewEmail = existingAdmins.find(admin => admin.email === newEmail)
      
      if (adminWithNewEmail) {
        console.log(`✅ Admin with email ${newEmail} already exists!`)
        console.log(`Name: ${adminWithNewEmail.name}`)
        console.log(`Created: ${adminWithNewEmail.createdAt}`)
        return
      }

      // Update the first admin's email to the new one
      const firstAdmin = existingAdmins[0]
      console.log(`🔄 Updating admin email from ${firstAdmin.email} to ${newEmail}...`)

      const updatedAdmin = await prisma.admin.update({
        where: { id: firstAdmin.id },
        data: {
          email: newEmail,
          name: adminName
        }
      })

      console.log("✅ Admin email updated successfully!")
      console.log(`Old email: ${firstAdmin.email}`)
      console.log(`New email: ${updatedAdmin.email}`)
      console.log(`Name: ${updatedAdmin.name}`)
      console.log("\n💡 The password remains unchanged.")
    }

  } catch (error) {
    console.error("❌ Error updating admin email:", error)
  } finally {
    await prisma.$disconnect()
  }
}

updateAdminEmail()
