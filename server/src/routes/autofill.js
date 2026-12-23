const express = require("express");
const router = express.Router();
const verifyToken = require("../middleware/verifyToken");
const { validate, autofillProfileSchema } = require("../middleware/validate");
const {
  getAutofillProfile,
  updateAutofillProfile,
} = require("../controllers/autofill.controller");

router.get("/profile", verifyToken, getAutofillProfile);
router.put("/profile", verifyToken, validate(autofillProfileSchema), updateAutofillProfile);

module.exports = router;
