import { settingsRouter } from './routers/settings'
import { deletionRouter } from './routers/deletion'
import { dataExportRouter } from './routers/data-export'
import { usersRouter } from './routers/users'
import { commentsRouter } from './routers/comments'
import { auditLogsRouter } from './routers/audit-logs'
import { rolesRouter } from './routers/roles'
import { teamsRouter } from './routers/teams'

const router = {
  settings: settingsRouter,
  deletion: deletionRouter,
  dataExport: dataExportRouter,
  users: usersRouter,
  comments: commentsRouter,
  auditLogs: auditLogsRouter,
  roles: rolesRouter,
  teams: teamsRouter,
}

export default router
