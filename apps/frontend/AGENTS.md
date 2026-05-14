# Agent Instructions: Vera AI Frontend

## Application Overview

This is the **main tenant dashboard** for Vera AI, a call analytics platform. Built with TanStack Start (SSR framework) and deployed as a Docker container on AWS EC2.

## Tech Stack

- **Framework**: TanStack Start 1.132 (SSR, file-based routing)
- **Router**: `@tanstack/react-router` (type-safe routing)
- **State**: `@tanstack/react-query` 5.96 (server state management)
- **API Layer**: oRPC 1.14 (type-safe RPC framework)
- **UI**: HeroUI 2.8 + TailwindCSS 4.1
- **Auth**: Better Auth 1.5 (magic links via AWS SES)
- **Database**: PostgreSQL via Prisma 7.4 (`@repo/database` package)
- **Forms**: React Hook Form + Zod
- **Analytics**: Mixpanel (server + browser SDKs)
- **AWS SDKs**: S3, DynamoDB, SES, Bedrock
- **Runtime**: React 19, TypeScript 5.7, Node 18+

## Project Structure

```
apps/frontend/
├── src/
│   ├── routes/              # TanStack Router file-based routes
│   │   ├── _protected/      # Auth-protected routes
│   │   └── api/             # REST API routes (minimize usage)
│   ├── orpc/                # 🔥 oRPC API layer (USE THIS FOR NEW APIs)
│   │   ├── router.ts        # Main router registry
│   │   ├── middleware.ts    # Auth middleware (authedProcedure, adminProcedure)
│   │   ├── client.ts        # Client-side oRPC client
│   │   ├── helpers.ts       # Shared helpers (hasAdminAccess, etc.)
│   │   └── routers/         # Feature-specific routers
│   │       ├── deletion.ts  # Data deletion workflow
│   │       └── settings.ts  # Tenant settings
│   ├── lib/                 # Utilities, config, schemas
│   │   ├── auth-client.ts   # Better Auth client
│   │   ├── auth-server.ts   # Server-side auth (getSession)
│   │   ├── mixpanel.ts      # Client-side analytics
│   │   ├── mixpanel-server.ts # Server-side analytics
│   │   ├── audit.ts         # Audit logging helper
│   │   ├── env.ts           # Environment variables
│   │   └── middlewares/     # Custom middleware
│   ├── components/          # React components
│   └── hooks/               # Custom React hooks
├── public/                  # Static assets
└── package.json
```

## Developer Commands

Run from **monorepo root** or **apps/frontend/**:

```bash
# Development
bun run dev              # Start dev server (localhost:5173)
bun run dev -w frontend  # Same, from root

# Type Safety & Linting (CRITICAL BEFORE COMMIT)
bun run typecheck        # TypeScript check - MUST pass
bun run lint             # ESLint check
bun run lint:fix         # Auto-fix lint issues

# Testing
bun run test             # Run Vitest suites

# Database (via @repo/database workspace)
bun run db:generate      # Regenerate Prisma client after schema changes
bun run db:push          # Push schema to DB (dev only, no migration)
bun run db:migrate       # Create and run migrations (prod-safe)
bun run db:studio        # Open Prisma Studio GUI

# Build & Deploy
bun run build            # Build for production
bun run validate-env     # Validate environment variables
```

## 🚨 CRITICAL: API Development Rules

### **ALWAYS Use oRPC for New API Endpoints**

**DO NOT create new REST API routes in `src/routes/api/` unless there's a specific reason (webhooks, file uploads, third-party integrations).**

### Why oRPC?

1. **End-to-end type safety** - no manual type definitions
2. **Automatic React Query integration** - no manual hooks
3. **Centralized middleware** - auth, logging, error handling
4. **Better DX** - single source of truth for API contracts

### How to Add a New API Endpoint

#### Step 1: Create a Router File

```typescript
// src/orpc/routers/myfeature.ts
import { z } from 'zod'
import { prisma } from '@repo/database/client'
import { authedProcedure, adminProcedure } from '../middleware'
import { ORPCError } from '@orpc/server'
import { hasAdminAccess } from '../helpers'

export const myFeatureRouter = {
  // Query endpoint (read data)
  getData: authedProcedure
    .input(z.object({
      id: z.number(),
      tenantId: z.number()
    }))
    .handler(async ({ input, context }) => {
      // context.auth.user is available here (from authedProcedure)
      const { user } = context.auth
      
      // Check tenant access
      if (!hasAdminAccess(user, input.tenantId)) {
        throw new ORPCError('FORBIDDEN', {
          message: 'You do not have access to this tenant'
        })
      }
      
      const data = await prisma.myTable.findUnique({
        where: { id: input.id }
      })
      
      if (!data) {
        throw new ORPCError('NOT_FOUND', {
          message: 'Resource not found'
        })
      }
      
      return data
    }),
  
  // Mutation endpoint (write data)
  updateData: adminProcedure // Only admins can call this
    .input(z.object({
      id: z.number(),
      tenantId: z.number(),
      name: z.string().min(1)
    }))
    .handler(async ({ input, context }) => {
      const updated = await prisma.myTable.update({
        where: { id: input.id },
        data: { name: input.name }
      })
      
      // Audit log
      await logTenantAudit({
        tenantId: input.tenantId,
        actorId: String(context.auth.user.id),
        actorName: context.auth.user.name,
        actorRole: context.auth.user.role,
        action: 'my_feature_updated',
        targetType: 'my_table',
        targetId: input.id,
        details: { name: input.name }
      })
      
      // Analytics
      mixpanelServer.track('my_feature_updated', String(context.auth.user.id), {
        tenant_id: input.tenantId,
        resource_id: input.id
      })
      
      return updated
    })
}
```

#### Step 2: Register in Main Router

```typescript
// src/orpc/router.ts
import { settingsRouter } from './routers/settings'
import { deletionRouter } from './routers/deletion'
import { myFeatureRouter } from './routers/myfeature' // Add import

const router = {
  settings: settingsRouter,
  deletion: deletionRouter,
  myFeature: myFeatureRouter, // Register here
}

export default router
```

#### Step 3: Use in React Components

```typescript
// In your component
import { orpc } from '@/orpc/client'

function MyComponent() {
  const tenantId = 123
  
  // Query (read data)
  const { data, isLoading, error } = orpc.myFeature.getData.useQuery({
    input: { id: 456, tenantId },
    // Optional React Query config
    refetchOnWindowFocus: false
  })
  
  // Mutation (write data)
  const updateMutation = orpc.myFeature.updateData.useMutation({
    onSuccess: (data) => {
      toast.success('Updated successfully')
      // Invalidate queries to refetch
      queryClient.invalidateQueries(['myFeature'])
    },
    onError: (error) => {
      toast.error(error.message)
    }
  })
  
  const handleUpdate = () => {
    updateMutation.mutate({
      id: 456,
      tenantId,
      name: 'New Name'
    })
  }
  
  if (isLoading) return <div>Loading...</div>
  if (error) return <div>Error: {error.message}</div>
  
  return (
    <div>
      <p>{data.name}</p>
      <button onClick={handleUpdate}>Update</button>
    </div>
  )
}
```

### oRPC Middleware Reference

- **`base`**: Error handling wrapper (wraps unknown errors in `INTERNAL_SERVER_ERROR`)
- **`authedProcedure`**: Requires logged-in user, adds `context.auth.user`
- **`adminProcedure`**: Requires user with `role: 'admin'`

### Error Handling in oRPC

Use `ORPCError` for typed errors:

```typescript
import { ORPCError } from '@orpc/server'

throw new ORPCError('BAD_REQUEST', {
  message: 'Invalid input'
})

throw new ORPCError('FORBIDDEN', {
  message: 'Admin access required'
})

throw new ORPCError('NOT_FOUND', {
  message: 'Resource not found'
})
```

**Common error codes**:
- `BAD_REQUEST` - Invalid input
- `UNAUTHORIZED` - Not logged in
- `FORBIDDEN` - Logged in but insufficient permissions
- `NOT_FOUND` - Resource doesn't exist
- `CONFLICT` - Duplicate resource / state conflict
- `INTERNAL_SERVER_ERROR` - Unexpected errors

### When to Use REST API Routes Instead

Only create routes in `src/routes/api/` for:

1. **External webhooks** (e.g., `/api/auth/$` for Better Auth)
2. **File uploads** requiring multipart/form-data
3. **Third-party integrations** that require specific REST endpoints
4. **The oRPC handler itself** (`/api/rpc/$`)

For everything else, **use oRPC**.

## Authentication & Authorization

### Client-Side

```typescript
import { authClient } from '@/lib/auth-client'

function MyComponent() {
  const { data: session, isPending } = authClient.useSession()
  
  if (isPending) return <div>Loading...</div>
  if (!session) return <div>Not logged in</div>
  
  return <div>Hello, {session.user.name}</div>
}
```

### Server-Side (in API routes)

```typescript
import { getSession } from '@/lib/auth-server'

export async function handler() {
  const session = await getSession()
  
  if (!session?.user) {
    throw new Error('Unauthorized')
  }
  
  // Use session.user
}
```

### Authorization Helpers

```typescript
import { hasAdminAccess } from '@/orpc/helpers'

// Check if user is admin of a tenant
if (!hasAdminAccess(user, tenantId)) {
  throw new ORPCError('FORBIDDEN')
}
```

## Database (Prisma)

### Schema Location

`packages/database/prisma/schema.prisma` (shared across frontend & superadmin)

### Import Prisma Client

```typescript
import { prisma } from '@repo/database/client'

const users = await prisma.user.findMany({
  where: { tenantId: 123 }
})
```

### After Schema Changes

1. Edit `packages/database/prisma/schema.prisma`
2. Run `bun run db:migrate` (creates migration + updates client)
3. Or `bun run db:generate` (just regenerates client)
4. Restart dev server

### Common Queries

```typescript
// Find unique
const user = await prisma.user.findUnique({
  where: { id: userId }
})

// Find many with relations
const tenants = await prisma.tenant.findMany({
  where: { plan: 'enterprise' },
  include: { users: true }
})

// Create
const newCall = await prisma.call.create({
  data: {
    tenant_id: tenantId,
    duration: 3600,
    status: 'completed'
  }
})

// Update
await prisma.tenant.update({
  where: { id: tenantId },
  data: { pii_masking: true }
})

// Delete
await prisma.user.delete({
  where: { id: userId }
})

// Transactions
await prisma.$transaction([
  prisma.user.delete({ where: { id: 1 } }),
  prisma.call.deleteMany({ where: { user_id: 1 } })
])
```

## Analytics (Mixpanel)

### Server-Side Tracking

```typescript
import { mixpanelServer } from '@/lib/mixpanel-server'

mixpanelServer.track('event_name', userId, {
  property1: 'value1',
  tenant_id: tenantId
})
```

### Client-Side Tracking

```typescript
import { mixpanel } from '@/lib/mixpanel'

mixpanel.track('button_clicked', {
  button_name: 'export',
  tenant_id: tenantId
})
```

### Tracking Policy (STRICT)

- **NO tracking on every keystroke** - use debouncing
- **Track `input_changed` only on successful DB submission** - diff old vs new state
- **Debounce search inputs** - track after user stops typing (500ms)
- **Track user actions, not system events** - focus on intentional interactions

## Audit Logging

For compliance-critical actions:

```typescript
import { logTenantAudit } from '@/lib/audit'

await logTenantAudit({
  tenantId: 123,
  actorId: String(userId),
  actorName: userName,
  actorRole: 'admin',
  action: 'user_deleted',
  targetType: 'user',
  targetId: deletedUserId,
  details: { reason: 'GDPR request' }
})
```

**When to log**:
- User management (create, update, delete)
- Settings changes (PII masking, integrations)
- Data deletion requests
- Export operations
- Permission changes

## Validation (Zod)

### In oRPC

```typescript
import { z } from 'zod'

export const myRouter = {
  endpoint: authedProcedure
    .input(z.object({
      email: z.string().email(),
      age: z.number().min(18),
      role: z.enum(['admin', 'user'])
    }))
    .handler(async ({ input }) => {
      // input is fully typed and validated
    })
}
```

### In Forms

```typescript
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email')
})

function MyForm() {
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema)
  })
  
  const onSubmit = (data) => {
    // data is typed and validated
  }
  
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register('name')} />
      {errors.name && <span>{errors.name.message}</span>}
    </form>
  )
}
```

## Environment Variables

Located in `src/lib/env.ts` with Zod validation.

**Required variables**:
- `DATABASE_URL` - PostgreSQL connection string
- `BETTER_AUTH_SECRET` - Auth secret key
- `BETTER_AUTH_URL` - App URL
- `AWS_REGION` - AWS region
- Various AWS credentials (S3, SES, Bedrock)

Run `bun run validate-env` to check before build.

## Routing (TanStack Router)

### File-based Routes

```
src/routes/
├── index.tsx              → /
├── _protected/            → Requires auth
│   └── dashboard/
│       ├── index.tsx      → /dashboard
│       └── settings.tsx   → /dashboard/settings
└── api/
    └── rpc.$.ts           → /api/rpc/* (oRPC handler)
```

### Creating a Route

```typescript
// src/routes/_protected/dashboard/my-page.tsx
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_protected/dashboard/my-page')({
  component: MyPage
})

function MyPage() {
  return <div>My Page</div>
}
```

### Route Params & Search Params

```typescript
export const Route = createFileRoute('/users/$userId')({
  component: UserPage
})

function UserPage() {
  const { userId } = Route.useParams() // Path params
  const { search } = Route.useSearch() // Query params
  
  return <div>User: {userId}</div>
}
```

## Verification Flow (Before Commit)

**ALWAYS run in this order**:

1. `bun run lint:fix` - Auto-fix linting issues
2. `bun run typecheck` - **CRITICAL** - catches type errors
3. `bun run test` - Run test suites (if tests exist)

**Never commit without passing typecheck** - it's the first line of defense against runtime errors.

## Common Patterns

### Loading States

```typescript
const { data, isLoading, error } = orpc.myRouter.getData.useQuery({
  input: { id: 123 }
})

if (isLoading) return <Spinner />
if (error) return <ErrorMessage error={error} />
return <div>{data.name}</div>
```

### Mutations with Optimistic Updates

```typescript
const queryClient = useQueryClient()

const mutation = orpc.myRouter.updateData.useMutation({
  onMutate: async (newData) => {
    await queryClient.cancelQueries(['data', id])
    const previous = queryClient.getQueryData(['data', id])
    queryClient.setQueryData(['data', id], newData)
    return { previous }
  },
  onError: (err, variables, context) => {
    queryClient.setQueryData(['data', id], context.previous)
  },
  onSettled: () => {
    queryClient.invalidateQueries(['data', id])
  }
})
```

### Protected Components

```typescript
function AdminOnlyComponent() {
  const { data: session } = authClient.useSession()
  
  if (session?.user.role !== 'admin') {
    return <div>Access Denied</div>
  }
  
  return <div>Admin Content</div>
}
```

## Key Files Reference

| File | Purpose |
|------|---------|
| `src/orpc/router.ts` | Main oRPC router registry |
| `src/orpc/middleware.ts` | Auth middleware (authedProcedure, adminProcedure) |
| `src/orpc/client.ts` | Client-side oRPC client |
| `src/lib/auth-client.ts` | Better Auth client (useSession) |
| `src/lib/auth-server.ts` | Server-side auth (getSession) |
| `src/lib/mixpanel.ts` | Client-side analytics |
| `src/lib/mixpanel-server.ts` | Server-side analytics |
| `src/lib/audit.ts` | Audit logging helper |
| `src/lib/env.ts` | Environment variables |

## Deployment

This app is built as a Docker image and deployed to AWS EC2.

```bash
# From monorepo root
./scripts/push-frontend.sh dev   # Deploy to dev
./scripts/push-frontend.sh prod  # Deploy to prod (requires confirmation)
```

## Notes

- **Always prefer oRPC over REST** - keeps API layer type-safe
- **Run typecheck before every commit** - prevents production errors
- **Use workspace commands** - `bun run <cmd> -w frontend` from root
- **Regenerate Prisma client after schema changes** - `bun run db:generate`
- **Check oRPC examples** - see `src/orpc/routers/deletion.ts` and `settings.ts`
