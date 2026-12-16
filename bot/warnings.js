const { num } = require('./util');

const DEFAULT_WARN_LIMIT = 3;
const MAX_WARN_LIMIT = 10;

function addWarning(group, jid) {
  const key = num(jid);
  const current = Number(group.warns[key]);
  const count = (Number.isFinite(current) && current > 0 ? current : 0) + 1;
  const configuredLimit = Number(group.warnLimit);
  const limit = Number.isInteger(configuredLimit) && configuredLimit >= 1 && configuredLimit <= MAX_WARN_LIMIT
    ? configuredLimit
    : DEFAULT_WARN_LIMIT;
  group.warns[key] = count;
  return { key, count, limit, reached: count >= limit };
}

module.exports = { addWarning, DEFAULT_WARN_LIMIT, MAX_WARN_LIMIT };
