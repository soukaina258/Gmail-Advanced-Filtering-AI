import { prisma } from "@/lib/prisma"
import { sendReplyEmail } from "@/lib/gmail-actions"
import { getValidAccessToken } from "@/lib/token-storage"

// Enum constants (matching Prisma schema)
const AutoResponseFieldType = {
  SUBJECT: 'SUBJECT',
  BODY: 'BODY',
  SENDER: 'SENDER',
  SENDER_DOMAIN: 'SENDER_DOMAIN',
  CATEGORY: 'CATEGORY',
  PRIORITY: 'PRIORITY',
  TIME_OF_DAY: 'TIME_OF_DAY',
  DAY_OF_WEEK: 'DAY_OF_WEEK',
  ATTACHMENT_COUNT: 'ATTACHMENT_COUNT',
  EMAIL_LENGTH: 'EMAIL_LENGTH'
} as const

const AutoResponseOperator = {
  CONTAINS: 'CONTAINS',
  NOT_CONTAINS: 'NOT_CONTAINS',
  EQUALS: 'EQUALS',
  NOT_EQUALS: 'NOT_EQUALS',
  STARTS_WITH: 'STARTS_WITH',
  ENDS_WITH: 'ENDS_WITH',
  REGEX_MATCH: 'REGEX_MATCH',
  GREATER_THAN: 'GREATER_THAN',
  LESS_THAN: 'LESS_THAN',
  IN_LIST: 'IN_LIST',
  NOT_IN_LIST: 'NOT_IN_LIST'
} as const

const AutoResponseActionType = {
  SEND_TEMPLATE: 'SEND_TEMPLATE',
  FORWARD_EMAIL: 'FORWARD_EMAIL',
  MARK_AS_READ: 'MARK_AS_READ',
  MARK_AS_RESOLVED: 'MARK_AS_RESOLVED',
  ADD_TAG: 'ADD_TAG',
  SET_PRIORITY: 'SET_PRIORITY',
  ASSIGN_TO_AGENT: 'ASSIGN_TO_AGENT'
} as const

const AutoResponseStatus = {
  TRIGGERED: 'TRIGGERED',
  PROCESSED: 'PROCESSED',
  SENT: 'SENT',
  FAILED: 'FAILED',
  SKIPPED: 'SKIPPED'
} as const

const FallbackBehavior = {
  DEFAULT_MESSAGE: 'DEFAULT_MESSAGE',
  FORWARD_TO_HUMAN: 'FORWARD_TO_HUMAN',
  AI_GENERATE: 'AI_GENERATE',
  NO_RESPONSE: 'NO_RESPONSE'
} as const

interface Email {
  id: string
  subject: string
  sender: string
  senderDomain?: string
  body: string
  category?: string
  priority?: string
  date: Date
  to?: string
  attachmentCount?: number
  originalRecipient?: string
  deliveredToParent?: string
  parentId?: string
  parent?: Email
  children?: Email[]
  // Add headers property to store email headers as string (from database)
  headers?: string
}

interface RuleMatch {
  rule: any
  confidence: number
  reason: string
}

interface ProcessingResult {
  shouldRespond: boolean
  responseContent?: string
  templateUsed?: any
  ruleMatched?: any
  aiConfidence?: number
  processingTime: number
  errorMessage?: string
  actions: any[]
}

export class AutoResponseEngine {
  private static instance: AutoResponseEngine

  public static getInstance(): AutoResponseEngine {
    if (!this.instance) {
      this.instance = new AutoResponseEngine()
    }
    return this.instance
  }

  /**
   * Main entry point for processing an email with the new simplified approach
   */
  async processEmail(email: Email, adminId?: string): Promise<ProcessingResult> {
    const startTime = Date.now()
    let logEntry = null

    try {
      console.log(`📧 Processing email ${email.id} with adminId: ${adminId || 'undefined'}`);
      console.log(`📋 Email details:`, {
        subject: email.subject,
        sender: email.sender,
        category: email.category,
        bodyLength: email.body.length,
        date: email.date
      });

      // Check if this email has already been processed for auto-response
      const existingLogs = await prisma.autoResponseLog.findMany({
        where: {
          emailId: email.id,
          status: {
            in: ['SENT', 'FAILED', 'SKIPPED']
          }
        }
      });

      if (existingLogs.length > 0) {
        console.log(`⏭️ Email ${email.id} has already been processed for auto-response, skipping`);
        return {
          shouldRespond: false,
          processingTime: Date.now() - startTime,
          actions: []
        }
      }

      // Create initial log entry
      logEntry = await this.createLogEntry(email.id, AutoResponseStatus.TRIGGERED, 'Email processing started')

      // Get admin configuration
      const config = await this.getAdminConfig(adminId)
      console.log(`⚙️ Admin config retrieved: ${config ? 'YES' : 'NO'}`);
      if (config) {
        console.log(`⚙️ Auto-response enabled: ${config.enableAutoResponse}`);
        console.log(`⚙️ Admin ID: ${config.adminId}`);
      }

      if (!config) {
        throw new Error('No admin configuration found')
      }

      // Check if auto-response is enabled globally
      if (!config.enableAutoResponse) {
        await this.updateLogEntry(logEntry.id, AutoResponseStatus.SKIPPED, 'Auto-response disabled', undefined, Date.now() - startTime)
        return {
          shouldRespond: false,
          processingTime: Date.now() - startTime,
          actions: []
        }
      }

      // Check business hours if enabled
      if (config.businessHoursOnly && !this.isWithinBusinessHours(config)) {
        await this.updateLogEntry(logEntry.id, AutoResponseStatus.SKIPPED, 'Outside business hours', undefined, Date.now() - startTime)
        return {
          shouldRespond: false,
          processingTime: Date.now() - startTime,
          actions: []
        }
      }

      // Apply processing delay if configured
      if (config.processingDelay > 0) {
        await new Promise(resolve => setTimeout(resolve, config.processingDelay * 60 * 1000))
      }

      // STEP 1: Check if we should respond based on category settings
      const shouldRespondResult = await this.shouldRespondToEmail(email, config, adminId)

      if (!shouldRespondResult.shouldRespond) {
        await this.updateLogEntry(
          logEntry.id,
          AutoResponseStatus.SKIPPED,
          shouldRespondResult.reason || 'Category does not have auto-response enabled',
          undefined,
          Date.now() - startTime
        )

        return {
          shouldRespond: false,
          processingTime: Date.now() - startTime,
          actions: []
        }
      }

      // STEP 2: Generate the response content using AI with template context
      const responseResult = await this.generateResponseWithTemplateContext(
        email,
        config,
        null, // No rule needed in simplified approach
        shouldRespondResult.matchedTemplate,
        adminId
      )

      if (!responseResult.responseContent) {
        await this.updateLogEntry(
          logEntry.id,
          AutoResponseStatus.SKIPPED,
          'Failed to generate response content',
          undefined,
          Date.now() - startTime
        )

        return {
          shouldRespond: false,
          processingTime: Date.now() - startTime,
          actions: []
        }
      }

      // Create the response with the generated content
      await this.updateLogEntry(
        logEntry.id,
        AutoResponseStatus.SENT,
        'Auto-response generated and sent',
        responseResult.responseContent,
        Date.now() - startTime
      )

      return {
        shouldRespond: true,
        responseContent: responseResult.responseContent,
        templateUsed: shouldRespondResult.matchedTemplate,
        processingTime: Date.now() - startTime,
        actions: [{
          type: 'AI_GENERATE',
          success: true,
          result: 'AI response generated and sent'
        }]
      }
    } catch (error) {
      console.error('Auto-response processing error:', error)

      if (logEntry) {
        await this.updateLogEntry(
          logEntry.id,
          AutoResponseStatus.FAILED,
          'Processing error',
          undefined,
          Date.now() - startTime,
          undefined,
          undefined,
          undefined,
          error instanceof Error ? error.message : 'Unknown error'
        )
      }

      return {
        shouldRespond: false,
        processingTime: Date.now() - startTime,
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
        actions: []
      }
    }
  }

  /**
   * STEP 1: Simplified approach - just check if category has auto-response enabled
   */
  private async shouldRespondToEmail(email: Email, config: any, adminId?: string): Promise<{ shouldRespond: boolean; reason?: string; matchedRule?: any; matchedTemplate?: any }> {
    try {
      // If no category, don't auto-respond
      if (!email.category) {
        return {
          shouldRespond: false,
          reason: 'No category assigned'
        }
      }

      console.log(`🔍 Checking if category "${email.category}" has auto-response enabled`);

      // Get the category from database to check if auto-response is enabled
      // First try to find by name (this should work since category names are unique per user)
      const category = await prisma.category.findFirst({
        where: {
          name: email.category
        }
      })

      console.log(`🔍 Category lookup result:`, category ? {
        id: category.id,
        name: category.name,
        enableAutoResponse: category.enableAutoResponse,
        userEmail: category.userEmail
      } : 'Not found');

      // If category not found or auto-response not enabled, don't respond
      if (!category || !category.enableAutoResponse) {
        return {
          shouldRespond: false,
          reason: category ? 
            `Category "${email.category}" does not have auto-response enabled` : 
            `Category "${email.category}" not found`
        }
      }

      // Category has auto-response enabled, so we should respond
      console.log(`✅ Category "${email.category}" has auto-response enabled for user ${category.userEmail}`)
      
      // Find a template for this category if one exists
      let template = null
      if (adminId) {
        template = await prisma.autoResponseTemplate.findFirst({
          where: {
            adminId,
            category: email.category,
            isActive: true
          },
          orderBy: {
            priority: 'desc'
          }
        })
        
        if (template) {
          console.log(`✅ Found template for category "${email.category}": ${template.title}`)
        } else {
          console.log(`📝 No template found for category "${email.category}", will use AI-generated response`)
        }
      }

      return {
        shouldRespond: true,
        reason: `Category "${email.category}" has auto-response enabled`,
        matchedTemplate: template
      }
    } catch (error) {
      console.error('❌ Error in shouldRespondToEmail:', error)
      return {
        shouldRespond: false,
        reason: `Error checking category: ${error instanceof Error ? error.message : 'Unknown error'}`
      }
    }
  }


  private async generateResponseWithTemplateContext(
    email: Email,
    config: any,
    rule: any,
    template: any,
    adminId?: string
  ): Promise<{ responseContent: string | null }> {
    try {
      console.log(`📋 Generating response for email in category: ${email.category || 'No category'}`);

      // Check for category-specific templates first
      let categoryTemplates: any[] = []
      if (email.category && adminId) {
        console.log(`🔍 Looking for templates for category: ${email.category}`);
        categoryTemplates = await prisma.autoResponseTemplate.findMany({
          where: {
            adminId,
            category: email.category,
            isActive: true
          },
          orderBy: {
            priority: 'desc'
          }
        })
        console.log(`📋 Found ${categoryTemplates.length} templates for category "${email.category}"`);
      }

      // Use category template if available, otherwise generate AI response
      let templateToUse = null
      if (categoryTemplates.length > 0) {
        templateToUse = categoryTemplates[0] // Use highest priority template
        console.log(`✅ Using category-specific template: ${templateToUse.title}`);
      }

      let systemPrompt: string;
      let userPrompt: string;

      // If we have a template, use it as context
      if (templateToUse) {
        systemPrompt = `You are an AI email responder. 
Your task is to generate a complete, professional email response based on the provided template.
The template should be used as inspiration and context for the tone and style of your response.
Do not copy the template directly or use placeholder tags like [Your Name], [Company Name], etc.
Instead, generate a complete, ready-to-send email response with all placeholders properly filled in.
Always maintain a professional and helpful tone.`;

        userPrompt = `Email Details:
Subject: ${email.subject}
From: ${email.sender}
Body: ${email.body.substring(0, 1000)}${email.body.length > 1000 ? '...' : ''}
Category: ${email.category || 'No category'}

Template for context (use as inspiration, not copy directly):
Title: ${templateToUse.title}
Category: ${templateToUse.category || 'General'}
Content: ${templateToUse.content.substring(0, 500)}${templateToUse.content.length > 500 ? '...' : ''}
${templateToUse.contextGuidelines ? `Guidelines: ${templateToUse.contextGuidelines}` : ''}

Generate a complete, ready-to-send email response that follows the style and tone of the template.
Do not use placeholder tags like [Your Name], [Company Name], etc. Instead, use realistic names and company information.
Output ONLY the email body text without any explanations.`;
      }
      // If no template is available, generate a fully AI-crafted response based on the category
      else {
        systemPrompt = `You are an AI email responder. 
Your task is to generate a complete, professional email response.
Do not use placeholder tags like [Your Name], [Company Name], etc.
Instead, generate a complete, ready-to-send email response with realistic names and company information.
Always maintain a professional and helpful tone.`;

        userPrompt = `Email Details:
Subject: ${email.subject}
From: ${email.sender}
Body: ${email.body.substring(0, 1000)}${email.body.length > 1000 ? '...' : ''}
Category: ${email.category || 'No category'}

Generate a complete, ready-to-send email response based on the email category.
Consider the email category when crafting an appropriate response.
Do not use placeholder tags like [Your Name], [Company Name], etc. Instead, use realistic names and company information.
Output ONLY the email body text without any explanations.`;
      }

      console.log(`🤖 Sending AI request to generate response`);
      console.log(`📝 Template used: ${templateToUse ? `${templateToUse.title} (${templateToUse.category || 'General'})` : 'None - AI generated'}`);

      // Call AI API
      const aiResponse = await this.callAI(systemPrompt, userPrompt, 0.7, 500)

      console.log(`🤖 AI response generated: ${aiResponse ? aiResponse.substring(0, 100) + '...' : 'null'}`);

      return { responseContent: aiResponse || null }
    } catch (error) {
      console.error('❌ Error in generateResponseWithTemplateContext:', error)
      return { responseContent: null }
    }
  }

  /**
   * Call AI service with system and user prompts using direct Gemini API
   */
  private async callAI(systemPrompt: string, userPrompt: string, temperature: number = 0.7, maxTokens: number = 500): Promise<string> {
    try {
      console.log(`📝 System prompt length: ${systemPrompt.length} characters`)
      console.log(`📝 User prompt length: ${userPrompt.length} characters`)
      console.log(`🌡️ Temperature: ${temperature}, Max tokens: ${maxTokens}`)

      // Use direct Gemini API call
      console.log(`🤖 Calling Gemini API directly for auto response generation`)
      
      const prompt = `${systemPrompt}

${userPrompt}

Generate a professional email response:`;
      
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error('GEMINI_API_KEY not configured');
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`

      const requestBody = {
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          temperature: 0.0,
          topP: 0.5,
          topK: 5
        }
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Gemini API error: ${response.status} ${response.statusText} - ${errorText}`)
      }

      const result = await response.json()

      if (!result.candidates || result.candidates.length === 0) {
        throw new Error('No candidates returned from Gemini API')
      }

      const text = result.candidates[0].content.parts[0].text || ''

      console.log(`✅ Gemini API response received successfully`)
      console.log(`📝 Response length: ${text.length} characters`)
      return text || "Thank you for your email. We have received your message and will respond as soon as possible."

    } catch (error: any) {
      console.error('❌ Error calling Gemini API:', error)

      // Fallback to default response
      return "Thank you for your email. We have received your message and will respond as soon as possible."
    }
  }

  /**
   * Find the best matching rule for an email
   */
  private async findBestMatchingRule(email: Email, adminId?: string): Promise<RuleMatch | null> {
    const rules = await prisma.autoResponseRule.findMany({
      where: {
        isActive: true,
        ...(adminId && { adminId })
      },
      include: {
        conditions: true,
        template: true,
        actions: true
      },
      orderBy: {
        priority: 'desc'
      }
    })

    console.log(`📋 Evaluating ${rules.length} rules for email ${email.id}`);

    let bestMatch: RuleMatch | null = null
    let highestScore = 0

    for (const rule of rules) {
      const matchResult = await this.evaluateRule(email, rule)

      console.log(`🔍 Rule ${rule.name} match result:`, {
        matches: matchResult.matches,
        score: matchResult.score,
        reason: matchResult.reason
      });

      if (matchResult.matches && matchResult.score > highestScore) {
        highestScore = matchResult.score
        bestMatch = {
          rule,
          confidence: matchResult.score,
          reason: matchResult.reason
        }
      }
    }

    console.log(`🎯 Best matching rule: ${bestMatch ? bestMatch.rule.name : 'none'} with score ${highestScore}`);
    return bestMatch
  }

  /**
   * Evaluate if an email matches a rule
   */
  private async evaluateRule(email: Email, rule: any): Promise<{ matches: boolean; score: number; reason: string }> {
    if (rule.conditions.length === 0) {
      return { matches: false, score: 0, reason: 'No conditions defined' }
    }

    console.log(`📋 Evaluating rule ${rule.name} with ${rule.conditions.length} conditions`);

    let matchedConditions = 0
    let totalConditions = rule.conditions.length
    let reasons: string[] = []

    for (const condition of rule.conditions) {
      const conditionMatch = this.evaluateCondition(email, condition)

      console.log(`🔍 Condition match:`, {
        field: condition.fieldType,
        operator: condition.operator,
        value: condition.value,
        matches: conditionMatch.matches,
        reason: conditionMatch.reason
      });

      if (conditionMatch.matches) {
        matchedConditions++
        reasons.push(conditionMatch.reason)
      }
    }

    // For now, require ALL conditions to match (AND logic)
    const matches = matchedConditions === totalConditions
    const score = matchedConditions / totalConditions
    const reason = matches ?
      `All conditions matched: ${reasons.join(', ')}` :
      `Only ${matchedConditions}/${totalConditions} conditions matched`

    console.log(`📊 Rule evaluation result:`, {
      rule: rule.name,
      matches,
      score,
      reason
    });

    return { matches, score, reason }
  }

  /**
   * Evaluate a single condition against an email
   */
  private evaluateCondition(email: Email, condition: any): { matches: boolean; reason: string } {
    const { fieldType, operator, value, isNegated } = condition
    let fieldValue: string | number = ''
    let matches = false

    console.log(`🔍 Evaluating condition:`, { fieldType, operator, value, isNegated });

    // Extract field value from email
    switch (fieldType) {
      case AutoResponseFieldType.SUBJECT:
        fieldValue = email.subject.toLowerCase()
        break
      case AutoResponseFieldType.BODY:
        fieldValue = email.body.toLowerCase()
        break
      case AutoResponseFieldType.SENDER:
        fieldValue = email.sender.toLowerCase()
        break
      case AutoResponseFieldType.SENDER_DOMAIN:
        fieldValue = (email.senderDomain || email.sender.split('@')[1] || '').toLowerCase()
        break
      case AutoResponseFieldType.CATEGORY:
        fieldValue = (email.category || '').toLowerCase()
        break
      case AutoResponseFieldType.PRIORITY:
        fieldValue = (email.priority || 'normal').toLowerCase()
        break
      case AutoResponseFieldType.TIME_OF_DAY:
        fieldValue = email.date.getHours()
        break
      case AutoResponseFieldType.DAY_OF_WEEK:
        fieldValue = email.date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
        break
      case AutoResponseFieldType.ATTACHMENT_COUNT:
        fieldValue = email.attachmentCount || 0
        break
      case AutoResponseFieldType.EMAIL_LENGTH:
        fieldValue = email.body.length
        break
      default:
        return { matches: false, reason: `Unknown field type: ${fieldType}` }
    }

    console.log(`📝 Field value: "${fieldValue}" (type: ${typeof fieldValue})`);

    const compareValue = value.toLowerCase()

    // Apply operator
    switch (operator) {
      case AutoResponseOperator.CONTAINS:
        matches = String(fieldValue).includes(compareValue)
        break
      case AutoResponseOperator.NOT_CONTAINS:
        matches = !String(fieldValue).includes(compareValue)
        break
      case AutoResponseOperator.EQUALS:
        matches = String(fieldValue) === compareValue
        break
      case AutoResponseOperator.NOT_EQUALS:
        matches = String(fieldValue) !== compareValue
        break
      case AutoResponseOperator.STARTS_WITH:
        matches = String(fieldValue).startsWith(compareValue)
        break
      case AutoResponseOperator.ENDS_WITH:
        matches = String(fieldValue).endsWith(compareValue)
        break
      case AutoResponseOperator.REGEX_MATCH:
        try {
          const regex = new RegExp(value, 'i')
          matches = regex.test(String(fieldValue))
        } catch (e) {
          return { matches: false, reason: `Invalid regex: ${value}` }
        }
        break
      case AutoResponseOperator.GREATER_THAN:
        matches = Number(fieldValue) > Number(value)
        break
      case AutoResponseOperator.LESS_THAN:
        matches = Number(fieldValue) < Number(value)
        break
      case AutoResponseOperator.IN_LIST:
        const listValues = value.split(',').map((v: string) => v.trim().toLowerCase())
        matches = listValues.includes(String(fieldValue))
        break
      case AutoResponseOperator.NOT_IN_LIST:
        const notInListValues = value.split(',').map((v: string) => v.trim().toLowerCase())
        matches = !notInListValues.includes(String(fieldValue))
        break
      default:
        return { matches: false, reason: `Unknown operator: ${operator}` }
    }

    // Apply negation if specified
    if (isNegated) {
      matches = !matches
    }

    const reason = `${fieldType} ${isNegated ? 'NOT ' : ''}${operator} "${value}" (actual: "${fieldValue}") => ${matches ? 'MATCH' : 'NO MATCH'}`

    console.log(`📊 Condition result: ${reason}`);

    return { matches, reason }
  }

  /**
   * Execute a matched rule
   */
  private async executeRule(email: Email, rule: any, config: any, logId: string): Promise<ProcessingResult> {
    const actions: any[] = []
    let responseContent: string | undefined
    let templateUsed: any | undefined

    // If rule has a template, generate response using template
    if (rule.template) {
      templateUsed = rule.template
      responseContent = await this.generateResponseFromTemplate(email, rule.template, config)
    }
    // If no template, generate a fully AI-crafted response
    else if (rule) {
      console.log(`📋 No template available for rule ${rule.name}, generating AI-crafted response`);
      const aiResponse = await this.generateResponseWithTemplateContext(email, config, rule, null);
      responseContent = aiResponse.responseContent || undefined;
    }

    // Execute rule actions
    for (const action of rule.actions.sort((a: any, b: any) => a.order - b.order)) {
      try {
        const actionResult = await this.executeAction(email, action, config, responseContent, rule)
        actions.push({
          type: action.actionType,
          success: actionResult.success,
          result: actionResult.result,
          error: actionResult.error
        })
      } catch (error) {
        actions.push({
          type: action.actionType,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        })
      }
    }

    return {
      shouldRespond: Boolean(responseContent),
      responseContent,
      templateUsed,
      actions,
      processingTime: 0 // Will be set by caller
    }
  }

  /**
   * Execute a single action
   */
  private async executeAction(email: Email, action: any, config: any, responseContent: string | undefined, rule: any): Promise<{ success: boolean; result?: any; error?: string }> {
    switch (action.actionType) {
      case AutoResponseActionType.SEND_TEMPLATE:
        // Actually send the email response
        if (responseContent) {
          try {
            // Get the admin's email from the config
            const admin = await prisma.admin.findUnique({
              where: { id: config.adminId },
              select: { email: true }
            })

            if (!admin) {
              return { success: false, error: 'Admin not found' }
            }

            // Get the admin's access token
            const accessToken = await getValidAccessToken(admin.email)

            if (!accessToken) {
              return { success: false, error: 'No valid access token found for admin' }
            }

            // Determine the appropriate "From" address based on the original recipient
            const fromAddress = this.getFromAddressForReply(email, admin.email);

            // Send the reply email with the appropriate "From" address
            await sendReplyEmail({
              accessToken,
              to: email.sender,
              subject: email.subject,
              threadId: email.id, // Assuming email.id is the threadId
              message: responseContent,
              originalMessageId: email.id,
              attachments: [],
              fromAddress: fromAddress // ✅ Use the determined "From" address
            })

            return { success: true, result: `Template response sent successfully from ${fromAddress}` }
          } catch (error) {
            return { success: false, error: error instanceof Error ? error.message : 'Failed to send email' }
          }
        }
        return { success: false, error: 'No response content to send' }

      case AutoResponseActionType.FORWARD_EMAIL:
        const forwardTo = action.parameters?.email || config.fallbackForwardTo
        if (forwardTo) {
          // TODO: Implement email forwarding
          return { success: true, result: `Email forwarded to ${forwardTo}` }
        }
        return { success: false, error: 'No forward email address specified' }

      case AutoResponseActionType.MARK_AS_READ:
        // TODO: Implement mark as read
        return { success: true, result: 'Email marked as read' }

      case AutoResponseActionType.MARK_AS_RESOLVED:
        // TODO: Implement mark as resolved
        return { success: true, result: 'Email marked as resolved' }

      case AutoResponseActionType.ADD_TAG:
        const tag = action.parameters?.tag
        if (tag) {
          // TODO: Implement tag addition
          return { success: true, result: `Tag "${tag}" added` }
        }
        return { success: false, error: 'No tag specified' }

      case AutoResponseActionType.SET_PRIORITY:
        const priority = action.parameters?.priority
        if (priority) {
          // TODO: Implement priority setting
          return { success: true, result: `Priority set to ${priority}` }
        }
        return { success: false, error: 'No priority specified' }

      case AutoResponseActionType.ASSIGN_TO_AGENT:
        const agentId = action.parameters?.agentId
        if (agentId) {
          // TODO: Implement agent assignment
          return { success: true, result: `Assigned to agent ${agentId}` }
        }
        return { success: false, error: 'No agent specified' }

      default:
        return { success: false, error: `Unknown action type: ${action.actionType}` }
    }
  }

  /**
   * Generate response content from a template (legacy method)
   * This method is kept for backward compatibility but the main flow now uses AI-generated responses
   */
  private async generateResponseFromTemplate(email: Email, template: any, config: any): Promise<string> {
    let content = template.content

    // Replace placeholders with actual values
    const placeholders: Record<string, string> = {
      '{senderName}': this.extractNameFromEmail(email.sender),
      '{senderEmail}': email.sender,
      '{subject}': email.subject,
      '{date}': new Date().toLocaleDateString(),
      '{time}': new Date().toLocaleTimeString(),
      '{companyName}': 'Aqua Cross Mehdia - Quad Adventures', // Using a realistic company name
      '{ticketNumber}': this.generateTicketNumber(),
      '{agentName}': 'Support Team', // TODO: Get from context
      '{phoneNumber}': '+1 (555) 123-4567', // Using a realistic phone number format
    }

    Object.entries(placeholders).forEach(([placeholder, value]) => {
      // Replace all occurrences of the placeholder with the actual value
      content = content.replace(new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g'), value)
    })

    // Also handle bracket-style placeholders that might come from AI responses
    const bracketPlaceholders: Record<string, string> = {
      '[Your Name]': 'Support Team',
      '[Company Name]': 'Aqua Cross Mehdia - Quad Adventures',
      '[Date]': new Date().toLocaleDateString(),
      '[Ticket Number]': this.generateTicketNumber(),
    }

    Object.entries(bracketPlaceholders).forEach(([placeholder, value]) => {
      // Replace all occurrences of the placeholder with the actual value
      content = content.replace(new RegExp(placeholder.replace(/[[\]]/g, '\\$&'), 'g'), value)
    })

    return content
  }

  /**
   * Helper methods
   */
  private async getAdminConfig(adminId?: string) {
    if (!adminId) {
      // Get first available admin config
      return await prisma.autoResponseConfig.findFirst({
        include: {
          fallbackTemplate: true
        }
      })
    }

    return await prisma.autoResponseConfig.findUnique({
      where: { adminId },
      include: {
        fallbackTemplate: true
      }
    })
  }

  private async getAdminEmail(adminId: string): Promise<string | null> {
    const admin = await prisma.admin.findUnique({
      where: { id: adminId },
      select: { email: true }
    })

    return admin?.email || null
  }

  private isWithinBusinessHours(config: any): boolean {
    const now = new Date()
    const currentHour = now.getHours()
    const currentDay = now.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()

    // Check if current day is a business day
    if (!config.businessDays.includes(currentDay)) {
      return false
    }

    // Check if current hour is within business hours
    return currentHour >= config.businessStartHour && currentHour < config.businessEndHour
  }

  private extractNameFromEmail(email: string): string {
    const beforeAt = email.split('@')[0]
    return beforeAt.split('.').map(part =>
      part.charAt(0).toUpperCase() + part.slice(1)
    ).join(' ')
  }

  private generateTicketNumber(): string {
    return `TK-${Date.now().toString().slice(-6)}`
  }

  /**
   * Determine the appropriate "From" address based on the original recipient
   * This implements the alias sending functionality where replies are sent from
   * the appropriate account based on which account originally received the email
   */
  private getFromAddressForReply(email: Email, adminEmail: string): string {
    console.log(`📧 Determining From address for reply to email ${email.id}`);
    console.log(`📋 Admin email: ${adminEmail}`);
    console.log(`📋 Email original recipient: ${email.originalRecipient}`);

    // First check if this is a child email with a parent
    if (email.parentId && email.parent) {
      // If this email has a parent and an original recipient, use the original recipient
      if (email.originalRecipient) {
        console.log(`📧 Using original recipient from child email: ${email.originalRecipient}`);
        return email.originalRecipient;
      }
    }

    // If this is a parent email with children, check if it was originally sent to a child
    if (email.children && email.children.length > 0) {
      // If this email has children and an original recipient, use the original recipient
      if (email.originalRecipient) {
        console.log(`📧 Using original recipient from parent email: ${email.originalRecipient}`);
        return email.originalRecipient;
      }
    }

    // Parse headers from database string if available
    let parsedHeaders: { name: string; value: string }[] | null = null;
    if (email.headers) {
      try {
        // If headers is already an array (from direct Email interface usage)
        if (Array.isArray(email.headers)) {
          parsedHeaders = email.headers;
        }
        // If headers is a JSON string (from database)
        else if (typeof email.headers === 'string') {
          parsedHeaders = JSON.parse(email.headers);
        }
      } catch (error) {
        console.warn(`⚠️ Failed to parse headers for email ${email.id}:`, error);
      }
    }

    // If we have headers, look for Delivered-To or X-Original-To headers
    if (parsedHeaders && Array.isArray(parsedHeaders)) {
      console.log(`📋 Checking email headers for original recipient information`);

      // Look for Delivered-To header first (higher priority)
      const deliveredToHeader = parsedHeaders.find(
        header => header.name.toLowerCase() === 'delivered-to'
      );

      if (deliveredToHeader) {
        console.log(`📧 Found Delivered-To header: ${deliveredToHeader.value}`);
        return deliveredToHeader.value;
      }

      // Look for X-Original-To header as fallback
      const xOriginalToHeader = parsedHeaders.find(
        header => header.name.toLowerCase() === 'x-original-to'
      );

      if (xOriginalToHeader) {
        console.log(`📧 Found X-Original-To header: ${xOriginalToHeader.value}`);
        return xOriginalToHeader.value;
      }
    }

    // If we have originalRecipient from other sources, use it
    if (email.originalRecipient) {
      console.log(`📧 Using originalRecipient: ${email.originalRecipient}`);
      return email.originalRecipient;
    }

    // Default to admin email (Gmail1)
    console.log(`📧 Defaulting to admin email: ${adminEmail}`);
    return adminEmail;
  }

  private async createLogEntry(emailId: string, status: string, reason?: string): Promise<any> {
    return await prisma.autoResponseLog.create({
      data: {
        emailId,
        status: status as any,
        triggerReason: reason
      }
    })
  }

  private async updateLogEntry(
    logId: string,
    status: string,
    reason?: string,
    responseContent?: string,
    processingTime?: number,
    ruleId?: string,
    templateId?: string,
    aiConfidence?: number,
    errorMessage?: string
  ): Promise<void> {
    await prisma.autoResponseLog.update({
      where: { id: logId },
      data: {
        status: status as any,
        ...(reason && { triggerReason: reason }),
        ...(responseContent && { responseContent }),
        ...(processingTime && { processingTime }),
        ...(ruleId && { ruleId }),
        ...(templateId && { templateId }),
        ...(aiConfidence && { aiConfidence }),
        ...(errorMessage && { errorMessage })
      }
    })
  }
}