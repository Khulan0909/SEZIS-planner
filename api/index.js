// Vercel Serverless Function: /api/* хүсэлт бүрийг энд хүлээн авна (vercel.json-ийн rewrite).
const { handle } = require('../server/app');

module.exports = (req, res) => handle(req, res);
