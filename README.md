# The App Gmail

A modern email management application with AI-powered categorization and automated responses.

## Features

- AI-powered email categorization
- Automated email responses
- Real-time email presence indicators
- Team collaboration tools
- Email analytics and statistics
- Template management
- Signature management
- Mobile-responsive interface
- **Deleted email detection** - Automatically sync deleted emails from Gmail

## Architecture

### Async Email Processing

To prevent server overload and improve performance, we've implemented an async processing system:

- **Web Service**: Handles HTTP requests and queues async tasks
- **Worker Service**: Processes background tasks (email categorization, sending emails)
- **Database**: PostgreSQL for data storage and task queue

See [ASYNC_PROCESSING.md](ASYNC_PROCESSING.md) for detailed implementation.

## Prerequisites

- Node.js 18+
- PostgreSQL database
- Google OAuth credentials
- Qwen API endpoint and key (for AI features)

## Setup

1. Clone the repository
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Set up environment variables (see [.env.example](.env.example))
4. Generate Prisma client:
   ```bash
   pnpm run db:generate
   ```
5. Run database migrations:
   ```bash
   pnpm run db:migrate
   ```
6. Start the development server:
   ```bash
   pnpm run dev
   ```

## Deployment

### Docker

Build and run with Docker:
```bash
docker-compose up --build
```

### Cloud Run

1. Build and deploy the web service:
   ```bash
   gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/the-app-gmail-web
   gcloud run deploy the-app-gmail-web --image gcr.io/YOUR_PROJECT_ID/the-app-gmail-web
   ```

2. Build and deploy the worker service:
   ```bash
   gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/the-app-gmail-worker
   gcloud run deploy the-app-gmail-worker --image gcr.io/YOUR_PROJECT_ID/the-app-gmail-worker
   ```

## Environment Variables

See [.env.example](.env.example) for required environment variables.

## Scripts

- `pnpm run dev` - Start development server
- `pnpm run build` - Build for production
- `pnpm run start` - Start production server
- `pnpm run worker` - Start background task processor
- `pnpm run test-async` - Test async processing
- `pnpm run create-admin` - Create admin user
- `pnpm run db:migrate` - Run database migrations
- `pnpm run db:generate` - Generate Prisma client
- `pnpm run db:studio` - Open Prisma Studio

## API Endpoints

- `/api/health` - Health check
- `/api/process-async-tasks` - Process async tasks
- `/api/poll-gmail` - Poll Gmail for updates (includes deleted email detection)

## Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a pull request

## License

MIT