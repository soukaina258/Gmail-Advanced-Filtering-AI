# Gmail Aliases ("Send mail as") Integration

This document explains how to use the Gmail aliases functionality in the application.

## Overview

The Gmail aliases feature allows users to send emails from different email addresses (aliases) associated with their Gmail account. This is useful for:
- Sending emails from different departments (e.g., support@, sales@)
- Using different identities for different types of communication
- Maintaining separate email addresses without creating separate accounts

## Implementation Details

### 1. Backend Implementation

The backend implementation is located in:
- `lib/gmail-aliases.ts` - Core functions for managing Gmail aliases
- `app/api/gmail-aliases/route.ts` - API endpoints for alias management

#### Available Functions

1. **listGmailAliases(accessToken: string)**
   - Lists all "Send mail as" aliases for the authenticated user
   - Returns an array of GmailSendAs objects

2. **addGmailAlias(accessToken: string, alias: object)**
   - Adds a new alias to the user's account
   - Requires displayName, sendAsEmail, and optional replyToAddress

3. **updateGmailAlias(accessToken: string, sendAsEmail: string, updates: object)**
   - Updates an existing alias
   - Can update displayName and replyToAddress

4. **sendEmailWithAlias(accessToken: string, emailOptions: object)**
   - Sends an email using a specific alias as the sender
   - Validates that the alias is verified before sending

### 2. Frontend Implementation

The frontend implementation includes:
- `hooks/use-gmail-aliases.ts` - React hook for fetching Gmail aliases
- `components/email-details.tsx` - Email reply form with alias selector
- `components/compose-email.tsx` - New email form with alias selector

#### Hook Usage

```typescript
import { useGmailAliases } from "@/hooks/use-gmail-aliases"

function MyComponent() {
  const { aliases, primaryAlias, loading, error } = useGmailAliases()
  
  if (loading) return <div>Loading aliases...</div>
  if (error) return <div>Error: {error}</div>
  
  return (
    <select>
      {aliases.map(alias => (
        <option key={alias.sendAsEmail} value={alias.sendAsEmail}>
          {alias.displayName ? `${alias.displayName} <${alias.sendAsEmail}>` : alias.sendAsEmail}
        </option>
      ))}
    </select>
  )
}
```

### 3. API Endpoints

#### GET /api/gmail-aliases
Lists all Gmail aliases for the authenticated user.

#### POST /api/gmail-aliases
Adds a new Gmail alias.

Request body:
```json
{
  "displayName": "Support Team",
  "sendAsEmail": "support@mycompany.com",
  "replyToAddress": "support@mycompany.com"
}
```

#### PATCH /api/gmail-aliases
Updates an existing Gmail alias.

Request body:
```json
{
  "sendAsEmail": "support@mycompany.com",
  "updates": {
    "displayName": "Customer Support Team"
  }
}
```

#### POST /api/gmail-aliases/send
Sends an email using a specific alias.

Request body:
```json
{
  "to": "customer@example.com",
  "subject": "Hello",
  "message": "<p>Hello from our support team!</p>",
  "fromAddress": "support@mycompany.com"
}
```

## Best Practices

1. **Verification**: Only use verified aliases for sending emails. The system automatically validates this.

2. **Caching**: The useGmailAliases hook caches alias data to avoid repeated API calls.

3. **Error Handling**: Always handle potential errors when fetching or using aliases.

4. **Permissions**: Ensure users have appropriate permissions to send from specific aliases.

5. **Reply-To Addresses**: Respect the reply-to addresses configured for each alias.

## Gmail API Endpoints Used

1. **GET /gmail/v1/users/me/settings/sendAs**
   - Lists all "Send mail as" aliases

2. **POST /gmail/v1/users/me/settings/sendAs**
   - Creates a new alias

3. **PATCH /gmail/v1/users/me/settings/sendAs/{sendAsEmail}**
   - Updates an existing alias

4. **POST /gmail/v1/users/me/messages/send**
   - Sends an email with a specific From address

## Important Notes

1. **External Email Verification**: External emails (not part of the Gmail domain) must be verified before they can be used as aliases.

2. **Internal Aliases**: Gmail internal aliases (using dots or +tags) can be used immediately without verification.

3. **Rate Limiting**: Be aware of Gmail API rate limits when making frequent calls.

4. **Security**: Access tokens are handled securely and never exposed to the client.

## Troubleshooting

1. **Alias Not Showing**: Ensure the user has the alias configured in their Gmail settings.

2. **Sending Failures**: Check that the alias is verified and the access token is valid.

3. **Permission Errors**: Verify that the user has permission to send from the selected alias.