const Motorcycle = require('../models/Motorcycle');
const {
  containsRegex, toNumber, addRange, applyPreferenceRanges, applyListOptions,
} = require('../utils/queryHelpers');

/**
 * Builds a MongoDB filter for motorcycles from request query parameters.
 * Shared by the list and the count endpoint, so both always return the same matches.
 */
const buildMotorcycleFilter = (q) => {
  const filter = {};

  if (q.make) filter.make = containsRegex(q.make);
  if (q.model) filter.model = containsRegex(q.model);

  const yearFrom = toNumber(q.first_registration) ?? toNumber(q.yearFrom);
  if (yearFrom !== undefined) filter.first_registration = { $gte: yearFrom };

  addRange(filter, 'mileage_km', toNumber(q.mileageFrom), toNumber(q.mileageTo));
  addRange(filter, 'price_eur', toNumber(q.priceFrom), toNumber(q.priceTo));
  addRange(filter, 'engine_kw', toNumber(q.engineKwFrom), toNumber(q.engineKwTo));

  // Recommendation filters: first_registration_gte, mileage_km_lte, price_eur_lte
  applyPreferenceRanges(filter, q, ['first_registration', 'mileage_km', 'price_eur', 'engine_kw']);

  return filter;
};

exports.buildMotorcycleFilter = buildMotorcycleFilter;

exports.createMotorcycle = async (req, res) => {
  try {
    const motorcycle = new Motorcycle(req.body);
    const saved = await motorcycle.save();
    res.status(201).json(saved);
  } catch (err) {
    res.status(500).json({ message: "Napaka pri shranjevanju motorja.", error: err.message });
  }
};

exports.getAllMotorcycles = async (req, res) => {
  try {
    const motorcycles = await applyListOptions(Motorcycle.find(buildMotorcycleFilter(req.query)), req.query);
    res.json(motorcycles);
  } catch (error) {
    console.error('Error fetching motorcycles:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Samo število zadetkov (za gumb »N rezultatov«), brez prenosa vseh oglasov.
exports.countMotorcycles = async (req, res) => {
  try {
    const count = await Motorcycle.countDocuments(buildMotorcycleFilter(req.query));
    res.json({ count });
  } catch (error) {
    console.error('Error counting motorcycles:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};
