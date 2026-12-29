const express = require('express');
const router = express.Router();
const controller = require('../controllers/truckController');
const Truck = require('../models/Truck');
const authenticateFirebaseToken = require('../middleware/authMiddleware');
const requireAdmin = require('../middleware/requireAdmin');

// Dodajanje oglasov je dovoljeno samo prijavljenemu skrbniku.
router.post('/', authenticateFirebaseToken, requireAdmin, controller.createTruck);
router.get('/', controller.getAllTrucks);
router.get('/count', controller.countTrucks);

const sortNames = (values) => values.filter(Boolean).sort((a, b) => String(a).localeCompare(String(b)));

router.get('/makes', async (req, res) => {
  try {
    const makes = await Truck.distinct("make");
    res.json(sortNames(makes));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch truck makes", error: error.message });
  }
});

router.get('/models', async (req, res) => {
  const { make } = req.query;
  if (!make) return res.status(400).json({ message: "Missing make query parameter" });

  try {
    const models = await Truck.find({ make }).distinct("model");
    res.json(sortNames(models));
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch truck models", error: error.message });
  }
});

module.exports = router;
