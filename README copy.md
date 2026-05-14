# Vera AI

A **call analytics platform** for sales and compliance teams. Vera AI records meetings via bot integration (Recall.ai), transcribes them (Sarvam AI), analyzes them with LLM (AWS Bedrock / Claude Sonnet 4), and displays insights in a web dashboard.

## Repository Structure

```
apps/frontend/       # TypeScript/React web app (Tenant Dashboard)
apps/superadmin/    # Dedicated Superadmin Panel
apps/backend/       # Python AWS Lambda microservices
packages/database/  # Prisma schema and migrations
terraform/          # Infrastructure as Code (multi-environment)
scripts/            # Deployment and utility scripts
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19, TanStack Start, TypeScript 5.7, TailwindCSS 4.1, HeroUI 2.8 |
| Frontend Auth | Better Auth (magic links via AWS SES) |
| Frontend ORM | Prisma 7.4 (PostgreSQL) |
| Backend | Python 3.12, AWS Lambda |
| Infrastructure | Terraform |
| Database | PostgreSQL (AWS RDS) |
| Unstructured Data | AWS DynamoDB |
| File Storage | AWS S3 |
| Message Queue | AWS SQS |
| Transcription | Sarvam AI |
| LLM Analysis | AWS Bedrock (Claude Sonnet 4) |
| Meeting Bots | Recall.ai |
| Email | AWS SES |
| Secrets | AWS Secrets Manager |

## Architecture

### Automated Recording Flow
```
Meeting ends
  -> Recall.ai webhook -> API Gateway -> handler.py
  -> webhook.py: creates call record, sends to SQS download queue
  -> download_processor Lambda: fetches MP3, uploads to S3, sends to processing queue
  -> analytics Lambda: transcribes, analyzes, writes results to DynamoDB
```

### Manual Upload Flow
```
User uploads file
  -> Frontend gets presigned URL from backend
  -> Browser uploads directly to S3
  -> S3 event -> SQS processing queue -> analytics Lambda
```

## Development

### Frontend (Tenant Dashboard)
```bash
bun run dev          # Start dev server at localhost:5173
```

### Superadmin Panel
```bash
bun run dev:s  # Start superadmin at localhost:5174
```

### Database Schema Changes
Schema is located in `packages/database/prisma/schema.prisma`. After making changes:
```bash
bun run db:migrate   # Run pending migrations
bun run db:generate  # Regenerate Prisma client
```

### Backend (Python Lambda)
```bash
cd apps/backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

## Scripts

All scripts support multi-environment deployments (`dev` and `prod`).

### scripts/tf.sh

**Terraform wrapper with environment safety checks.**

Executes Terraform commands in the correct environment directory with built-in safeguards:
- Requires `TF_ENV` environment variable to be set to `dev` or `prod`
- Validates the environment directory exists
- Prompts for confirmation before `apply` or `destroy` on production
- Automatically changes to the correct terraform directory

Usage:
```bash
TF_ENV=dev ./scripts/tf.sh plan
TF_ENV=dev ./scripts/tf.sh apply
TF_ENV=prod ./scripts/tf.sh plan    # Will prompt for confirmation on apply/destroy
```

---

### scripts/start-tunnel.sh

**Creates an SSM tunnel to the RDS database for local development.**

Establishes a secure port-forwarding session through the EC2 bastion host to access the PostgreSQL database locally:
- Reads EC2 instance ID and RDS endpoint from Terraform outputs
- Maps local port (default 5433) to RDS port 5432
- Uses AWS SSM Session Manager (no SSH keys required)

Usage:
```bash
./scripts/start-tunnel.sh dev       # Tunnel to dev RDS (ap-south-2)
./scripts/start-tunnel.sh prod      # Tunnel to prod RDS (ap-south-1)
./scripts/start-tunnel.sh dev 5434  # Use custom local port
```

Connect with:
```bash
psql -h localhost -p 5433 -U <username> -d <database>
```

---

### scripts/push-frontend.sh

**Builds and deploys the frontend Docker image to the specified environment.**

Complete deployment pipeline:
1. Authenticates to AWS ECR
2. Builds Docker image from `vera-ai-frontend/`
3. Pushes image to environment-specific ECR repository
4. Triggers deployment on EC2 via SSM Run Command
5. Waits for deployment completion and reports status

**Production deployments require confirmation** - you must either type "yes" at the prompt or pass `--confirm` to skip the prompt.

Usage:
```bash
./scripts/push-frontend.sh dev           # Deploy to dev (no confirmation needed)
./scripts/push-frontend.sh prod          # Deploy to prod (prompts for confirmation)
./scripts/push-frontend.sh prod --confirm  # Deploy to prod (skip prompt)
```

Environment mapping:
- `dev`: Region `ap-south-2`, ECR repo `vera-ai-dev-frontend`
- `prod`: Region `ap-south-1`, ECR repo `vera-ai-frontend`

---

### scripts/push-superadmin.sh

**Builds and deploys the superadmin panel Docker image to the specified environment.**

Functions exactly like `push-frontend.sh` but targets the dedicated superadmin infrastructure:
1. Builds image from `vera-ai-superadmin/`
2. Pushes to `vera-ai-[dev]-superadmin` ECR repo
3. Triggers deployment on the superadmin-specific EC2 instance

Usage:
```bash
./scripts/push-superadmin.sh dev
./scripts/push-superadmin.sh prod
```

---

### scripts/setup-secrets.sh

**Interactive script to create or update AWS Secrets Manager secrets.**

Prompts for all required secrets and creates/updates them in AWS Secrets Manager:
- Database password
- Recall API key and webhook secret
- Sarvam API key
- Bot API key
- Better Auth secret
- Frontend AWS credentials
- Lambda API key

Usage:
```bash
ENV=dev ./scripts/setup-secrets.sh
ENV=prod ./scripts/setup-secrets.sh
```

Secrets are stored with environment-specific prefixes:
- `dev`: `vera-ai-dev/<secret-name>`
- `prod`: `vera-ai/<secret-name>`

---

## Root-Level Scripts (Legacy)

These scripts in the repository root are for **production only** and predate the multi-environment setup. Prefer using the scripts in `scripts/` instead.

### push_frontend_image.sh

**Production-only frontend deployment script.**

Deploys the frontend to the production environment (`ap-south-1`). This is a simpler version of `scripts/push-frontend.sh` without environment selection.

### start_tunnel.sh

**Production-only RDS tunnel script.**

Creates an SSM tunnel to the production RDS instance. This is a simpler version of `scripts/start-tunnel.sh` without environment selection.

---

## Environments

| Environment | AWS Region | Purpose |
|-------------|------------|---------|
| dev | ap-south-2 | Development and testing |
| prod | ap-south-1 | Production |

## Infrastructure

Terraform configurations are in `terraform/environments/<env>/`. Each environment has its own remote state stored in S3.

### Initializing Terraform

Each environment must be initialized separately to pull its state from the correct S3 backend:

```bash
# Initialize dev environment (state in ap-south-2)
cd terraform/environments/dev
terraform init

# Initialize prod environment (state in ap-south-1)
cd terraform/environments/prod
terraform init
```

Or use the wrapper script after initialization:
```bash
TF_ENV=dev ./scripts/tf.sh init
TF_ENV=prod ./scripts/tf.sh init
```

**State backends:**
| Environment | S3 Bucket | Region |
|-------------|-----------|--------|
| dev | `vera-ai-dev-tf-state-936835732731` | ap-south-2 |
| prod | `vera-ai-tf-state-936835732731` | ap-south-1 |

### Key Resources
- VPC with private subnets for Lambda and RDS
- RDS PostgreSQL instance
- S3 buckets for recordings and SOP documents
- SQS queues with DLQs
- Lambda functions with appropriate IAM roles
- API Gateway endpoints
- Secrets Manager for credentials

## Error Monitoring (Sentry)

Lambda functions support Sentry for error monitoring. To enable:

1. Create a Sentry project at https://sentry.io
2. Get your DSN from Project Settings > Client Keys (DSN)
3. Add the DSN to your terraform.tfvars:
   ```hcl
   sentry_dsn = "https://xxx@xxx.ingest.sentry.io/xxx"
   ```
4. Run `terraform apply` to update the Lambda environment variables

Sentry is optional - if `sentry_dsn` is empty or not set, error reporting is disabled.
