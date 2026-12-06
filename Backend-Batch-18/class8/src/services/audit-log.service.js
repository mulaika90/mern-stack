import auditLogModel from "../models/audit-log.model.js";

async function recordAuditLog({ actor, action, targetType, targetId = null, details = {} }) {
  return auditLogModel.create({ actor, action, targetType, targetId, details });
}

export { recordAuditLog };
