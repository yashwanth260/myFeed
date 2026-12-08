const handler = require('../apps/api/dist/vercel-bundle.cjs');
module.exports = handler.default || handler;
