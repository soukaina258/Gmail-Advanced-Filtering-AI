import nodemailer from 'nodemailer'

// Email service configuration
interface EmailConfig {
  host: string
  port: number
  secure: boolean
  auth: {
    user: string
    pass: string
  }
}

// Email template data interfaces
interface WelcomeEmailData {
  agentName: string
  username: string
  password: string
  loginUrl: string
}

interface PasswordResetEmailData {
  agentName: string
  username: string
  newPassword: string
  loginUrl: string
}

// Create transporter with SMTP configuration
function createTransporter() {
  const config: EmailConfig = {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || ''
    }
  }

  if (!config.auth.user || !config.auth.pass) {
    throw new Error('SMTP credentials not configured. Please set SMTP_USER and SMTP_PASS environment variables.')
  }

  return nodemailer.createTransport(config)
}

// Welcome email template
function generateWelcomeEmailTemplate(data: WelcomeEmailData): { subject: string; html: string; text: string } {
  const subject = 'Welcome to Email Management System - Your Account Details'
  
  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      <title>Welcome to E-Call Services</title>
      <style>
        body {
          font-family: 'Segoe UI', Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
          background-color: #f4f6f8;
        }
        .header {
          background: linear-gradient(135deg, #004aad 0%, #0074d9 100%);
          color: white;
          padding: 30px;
          text-align: center;
          border-radius: 8px 8px 0 0;
        }
        .header h1 {
          margin: 0;
          font-size: 26px;
        }
        .header p {
          margin: 8px 0 0;
          font-size: 15px;
          opacity: 0.9;
        }
        .content {
          background: white;
          padding: 30px;
          border-radius: 0 0 8px 8px;
          box-shadow: 0 2px 6px rgba(0,0,0,0.05);
        }
        .credentials {
          background: #f8fafc;
          padding: 20px;
          border-radius: 6px;
          border-left: 4px solid #004aad;
          margin: 20px 0;
          font-size: 15px;
        }
        .credentials p {
          margin: 5px 0;
        }
        .button {
          display: inline-block;
          background: #004aad;
          color: white;
          padding: 12px 30px;
          text-decoration: none;
          border-radius: 5px;
          font-weight: bold;
          margin: 20px 0;
        }
        .button:hover {
          background: #003380;
        }
        .warning {
          background: #fff8e6;
          border: 1px solid #ffe08a;
          color: #8a6d3b;
          padding: 15px;
          border-radius: 5px;
          margin: 20px 0;
          font-size: 14px;
        }
        .footer {
          text-align: center;
          margin-top: 30px;
          color: #999;
          font-size: 12px;
        }
      </style>
    </head>
    <body>

      <div class="header">
        <h1>Welcome Aboard, ${data.agentName}!</h1>
        <p>We’re thrilled to have you join E-Call Services</p>
      </div>
      
      <div class="content">
        <p>Dear ${data.agentName},</p>
        <p>It’s a pleasure to welcome you to the E-Call Services family. Your administrator has set up your agent account, and you can now access our Email Management System to start collaborating and managing communications effectively.</p>
        
        <div class="credentials">
          <h3 style="margin-top:0;">Your Login Credentials</h3>
          <p><strong>Username:</strong> ${data.username}</p>
          <p><strong>Temporary Password:</strong> ${data.password}</p>
          <p><strong>Login URL:</strong> <a href="${data.loginUrl}">${data.loginUrl}</a></p>
        </div>
        
        <div class="warning">
          <strong>Security Notice:</strong>
          <ul>
            <li>You will be prompted to change your password upon first login.</li>
            <li>Keep your credentials secure and never share them.</li>
            <li>If you encounter any issues, please contact your administrator immediately.</li>
          </ul>
        </div>
        
        <a href="${data.loginUrl}" class="button">Access Your Account</a>
        
        <p>We look forward to working together and achieving great results.<br>
        <strong>E-Call Services Team</strong></p>
      </div>
      
      <div class="footer">
        <p>This is an automated message. Please do not reply to this email.</p>
      </div>

    </body>
    </html>
  `
  
  const text = `
    Welcome to E-Call Services!
    
    Hello ${data.agentName},
    
    Your administrator has created an agent account for you in our Email Management System.
    
    Your Login Credentials:
    Username: ${data.username}
    Temporary Password: ${data.password}
    Login URL: ${data.loginUrl}
    
    IMPORTANT SECURITY NOTICE:
    - You will be required to change your password on first login
    - Please keep your credentials secure and do not share them
    - If you have any issues accessing your account, contact your administrator
    
    Login to your account: ${data.loginUrl}
    
    If you have any questions or need assistance, please contact your administrator.
    
    Best regards,
    E-Call Services Team
    
    This is an automated message. Please do not reply to this email.
  `
  
  return { subject, html, text }
}

// Password reset email template
function generatePasswordResetEmailTemplate(data: PasswordResetEmailData): { subject: string; html: string; text: string } {
  const subject = 'Password Reset - E-Call Services'
  
  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8"/>
      <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      <title>Password Reset - E-Call Services</title>
      <style>
        body {
          font-family: 'Segoe UI', Arial, sans-serif;
          line-height: 1.6;
          color: #333;
          max-width: 600px;
          margin: 0 auto;
          padding: 20px;
          background-color: #f4f6f8;
        }
        .header {
          background: linear-gradient(135deg, #004aad 0%, #0074d9 100%);
          color: white;
          padding: 30px;
          text-align: center;
          border-radius: 8px 8px 0 0;
        }
        .header h1 {
          margin: 0;
          font-size: 26px;
        }
        .header p {
          margin: 8px 0 0;
          font-size: 15px;
          opacity: 0.9;
        }
        .content {
          background: white;
          padding: 30px;
          border-radius: 0 0 8px 8px;
          box-shadow: 0 2px 6px rgba(0,0,0,0.05);
        }
        .credentials {
          background: #f8fafc;
          padding: 20px;
          border-radius: 6px;
          border-left: 4px solid #004aad;
          margin: 20px 0;
          font-size: 15px;
        }
        .credentials p {
          margin: 5px 0;
        }
        .button {
          display: inline-block;
          background: #004aad;
          color: white;
          padding: 12px 30px;
          text-decoration: none;
          border-radius: 5px;
          font-weight: bold;
          margin: 20px 0;
        }
        .button:hover {
          background: #003380;
        }
        .warning {
          background: #fff8e6;
          border: 1px solid #ffe08a;
          color: #8a6d3b;
          padding: 15px;
          border-radius: 5px;
          margin: 20px 0;
          font-size: 14px;
        }
        .footer {
          text-align: center;
          margin-top: 30px;
          color: #999;
          font-size: 12px;
        }
      </style>
    </head>
    <body>

      <div class="header">
        <h1>Password Reset Notification</h1>
        <p>Your account password has been updated</p>
      </div>
      
      <div class="content">
        <p>Dear ${data.agentName},</p>
        <p>Your administrator has reset your password for the <strong>Email Management System</strong>. Please use the details below to log in with your new temporary credentials:</p>
        
        <div class="credentials">
          <h3 style="margin-top:0;">Updated Login Credentials</h3>
          <p><strong>Username:</strong> ${data.username}</p>
          <p><strong>New Temporary Password:</strong> ${data.newPassword}</p>
          <p><strong>Login URL:</strong> <a href="${data.loginUrl}">${data.loginUrl}</a></p>
        </div>
        
        <div class="warning">
          <strong>Security Notice:</strong>
          <ul>
            <li>You will be prompted to set a new password upon your next login.</li>
            <li>Keep your credentials confidential and do not share them.</li>
            <li>If you did not request or authorize this change, contact your administrator immediately.</li>
          </ul>
        </div>
        
        <a href="${data.loginUrl}" class="button">Login with New Password</a>
        
        <p>For any questions or assistance regarding your account, please reach out to your administrator.</p>
        
        <p>Best regards,<br><strong>E-Call Services Team</strong></p>
      </div>
      
      <div class="footer">
        <p>This is an automated message. Please do not reply to this email.</p>
      </div>

    </body>
    </html>

  `
  
  const text = `
    Password Reset - E-Call Services
    
    Hello ${data.agentName},
    
    Your administrator has reset your password for the E-Call Services.
    
    Your Updated Login Credentials:
    Username: ${data.username}
    New Temporary Password: ${data.newPassword}
    Login URL: ${data.loginUrl}
    
    IMPORTANT SECURITY NOTICE:
    - You will be required to change this password on your next login
    - Please keep your credentials secure and do not share them
    - If you did not request this password reset, contact your administrator immediately
    
    Login with your new password: ${data.loginUrl}
    
    If you have any questions or concerns about this password reset, please contact your administrator immediately.
    
    Best regards,
    E-Call Services Team
    
    This is an automated message. Please do not reply to this email.
  `
  
  return { subject, html, text }
}

// Send welcome email to new agent
export async function sendWelcomeEmail(
  agentEmail: string,
  agentName: string,
  username: string,
  password: string
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!agentEmail) {
      return { success: false, error: 'Agent email is required' }
    }

    const transporter = createTransporter()
    const loginUrl ='https://the-app-gmail.vercel.app/'

    const emailData: WelcomeEmailData = {
      agentName,
      username,
      password,
      loginUrl: `${loginUrl}`
    }

    const { subject, html, text } = generateWelcomeEmailTemplate(emailData)

    const mailOptions = {
      from: `"E-Call Services" <${process.env.SMTP_USER}>`,
      to: agentEmail,
      subject,
      html,
      text
    }

    await transporter.sendMail(mailOptions)

    return { success: true }

  } catch (error) {
    console.error('❌ Failed to send welcome email:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }
  }
}

// Send password reset email to agent
export async function sendPasswordResetEmail(
  agentEmail: string,
  agentName: string,
  username: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!agentEmail) {
      return { success: false, error: 'Agent email is required' }
    }

    const transporter = createTransporter()
    const loginUrl ='https://the-app-gmail.vercel.app/'

    const emailData: PasswordResetEmailData = {
      agentName,
      username,
      newPassword,
      loginUrl: `${loginUrl}`
    }

    const { subject, html, text } = generatePasswordResetEmailTemplate(emailData)

    const mailOptions = {
      from: `"E-Call Services" <${process.env.SMTP_USER}>`,
      to: agentEmail,
      subject,
      html,
      text
    }

    await transporter.sendMail(mailOptions)

    console.log(`✅ Password reset email sent successfully to ${agentEmail}`)
    return { success: true }

  } catch (error) {
    console.error('❌ Failed to send password reset email:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }
  }
}

// Test email configuration
export async function testEmailConfiguration(): Promise<{ success: boolean; error?: string }> {
  try {
    const transporter = createTransporter()
    await transporter.verify()

    console.log('✅ Email configuration is valid')
    return { success: true }

  } catch (error) {
    console.error('❌ Email configuration test failed:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }
  }
}
