"use strict";
const { proxyWall } = require("../../lib/wall-proxy");
module.exports = async function handler(req, res) { return proxyWall(req, res, "boost"); };
