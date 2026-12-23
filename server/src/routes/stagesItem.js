// src/routes/stagesItem.js
const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/verifyToken");
const { updateStage, deleteStage, setCurrentStage } = require("../controllers/stages.controller");

router.patch("/:id", verifyToken, updateStage);
router.put("/:id/current", verifyToken, setCurrentStage);
router.delete("/:id", verifyToken, deleteStage);

module.exports = router;
