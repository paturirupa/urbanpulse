// async.js - Express async handler middleware
// Usage: wrap async route handlers to catch errors and pass to next()

module.exports = fn => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
