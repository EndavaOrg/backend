const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const authenticateFirebaseToken = require('../middleware/authMiddleware');

router.post('/register', userController.registerWithFirebase);
router.post('/login', userController.loginWithFirebase);
router.post('/loginWithGoogle', userController.loginWithGoogle);

// GET /api/users (seznam vseh uporabnikov z e-pošto in telefonom) je odstranjen:
// frontend ga ne uporablja, vsakemu prijavljenemu uporabniku pa je razkril podatke vseh uporabnikov.
// Vse spodnje poti v kontrolerju preverijo, da prijavljeni uporabnik (req.user.uid) dostopa do svojih podatkov.
router.get('/byFirebaseUid/:firebaseUid', authenticateFirebaseToken, userController.findByFirebaseUid);
router.get('/:id', authenticateFirebaseToken, userController.show);
router.put('/:id', authenticateFirebaseToken, userController.update);
router.delete('/:id', authenticateFirebaseToken, userController.remove);
router.put('/:userId/preferences', authenticateFirebaseToken, userController.updatePreferences);
router.get('/:userId/preferences/:vehicleType', authenticateFirebaseToken, userController.getPreferencesByType);
router.delete('/:userId/preferences/:vehicleType/:index', authenticateFirebaseToken, userController.deletePreference);

module.exports = router;
