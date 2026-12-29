const express = require('express');
const router = express.Router();
const controller = require('../controllers/motorcycleController');
const Motorcycle = require('../models/Motorcycle');
const authenticateFirebaseToken = require('../middleware/authMiddleware');
const requireAdmin = require('../middleware/requireAdmin');

// Dodajanje oglasov je dovoljeno samo prijavljenemu skrbniku.
router.post('/', authenticateFirebaseToken, requireAdmin, controller.createMotorcycle);
router.get('/', controller.getAllMotorcycles);
router.get('/count', controller.countMotorcycles);

const sortNames = (values) => values.filter(Boolean).sort((a, b) => String(a).localeCompare(String(b)));

router.get('/makes', async (req, res) => {
  try {
    const makes = await Motorcycle.distinct("make");
    res.json(sortNames(makes));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch motorcycle makes", error: error.message });
  }
});

router.get('/models', async (req, res) => {
  const { make } = req.query;
  if (!make) return res.status(400).json({ message: "Missing make query parameter" });

  try {
    const models = await Motorcycle.find({ make }).distinct("model");
    res.json(sortNames(models));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch motorcycle models", error: error.message });
  }
});

module.exports = router;
