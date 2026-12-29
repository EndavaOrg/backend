const UserModel = require('../models/User');
const admin = require('firebase-admin');

const ALLOWED_TYPES = ['car', 'motorcycle', 'truck'];

// Prijavljeni uporabnik (iz Firebase žetona) sme brati in spreminjati samo svoje podatke.
const isOwner = (req, firebaseUid) => Boolean(req.user?.uid) && req.user.uid === firebaseUid;
const forbidden = (res) => res.status(403).json({ message: 'Access denied' });

// Preveri Firebase žeton. Vrne dekodiran žeton ali null (neveljaven ali potekel žeton).
const verifyToken = async (token) => {
    try {
        return await admin.auth().verifyIdToken(token);
    } catch (error) {
        console.error('Firebase token verification failed:', error.message);
        return null;
    }
};

module.exports = {
    show: async (req, res) => {
        try {
            const user = await UserModel.findById(req.params.id);
            if (!user) {
                return res.status(404).json({ message: 'User not found' });
            }
            if (!isOwner(req, user.firebaseUid)) return forbidden(res);
            res.status(200).json(user);
        } catch (error) {
            res.status(500).json({ message: 'Error fetching user' });
        }
    },

    registerWithFirebase: async (req, res) => {
        const { token, ime, priimek, telefon, preferences } = req.body;

        if (!token) return res.status(400).json({ message: 'Firebase ID token required' });

        const decodedToken = await verifyToken(token);
        if (!decodedToken) return res.status(401).json({ message: 'Invalid or expired token' });
        const { uid, email } = decodedToken;

        try {
            const existingUser = await UserModel.findOne({ firebaseUid: uid });
            if (existingUser) {
                return res.status(400).json({ message: 'User already exists' });
            }

            const user = new UserModel({
                email,
                firebaseUid: uid,
                ime,
                priimek,
                telefon,
                preferences,
            });

            await user.save();

            res.status(201).json({ id: user._id, email: user.email });
        } catch (error) {
            console.error('Register error:', error);
            // E11000 = e-pošta že obstaja (npr. račun, ustvarjen z Google prijavo)
            if (error?.code === 11000) {
                return res.status(409).json({ message: 'Uporabnik s tem e-poštnim naslovom že obstaja.' });
            }
            res.status(500).json({ message: 'Registracija ni uspela.' });
        }
    },

    loginWithFirebase: async (req, res) => {
        const { token } = req.body;

        if (!token) return res.status(400).json({ message: 'Firebase ID token required' });

        const decodedToken = await verifyToken(token);
        if (!decodedToken) return res.status(401).json({ message: 'Invalid or expired token' });

        try {
            const user = await UserModel.findOne({ firebaseUid: decodedToken.uid });

            if (!user) {
                return res.status(404).json({ message: 'User not found' });
            }

            res.status(200).json({ id: user._id, email: user.email });
        } catch (error) {
            console.error('Login error:', error);
            res.status(500).json({ message: 'Prijava ni uspela.' });
        }
    },

    loginWithGoogle: async (req, res) => {
        const { token } = req.body;

        if (!token) return res.status(400).json({ message: 'Firebase ID token required' });

        const decodedToken = await verifyToken(token);
        if (!decodedToken) return res.status(401).json({ message: 'Invalid or expired token' });
        const { uid, email } = decodedToken;

        try {
            let user = await UserModel.findOne({ firebaseUid: uid });

            if (!user) {
                user = new UserModel({ email, firebaseUid: uid });
                await user.save();
            }

            res.status(200).json({ id: user._id, email: user.email });
        } catch (error) {
            console.error('Google login error:', error);
            if (error?.code === 11000) {
                return res.status(409).json({ message: 'Uporabnik s tem e-poštnim naslovom že obstaja.' });
            }
            res.status(500).json({ message: 'Prijava ni uspela.' });
        }
    },

    update: async (req, res) => {
        try {
            const user = await UserModel.findById(req.params.id);
            if (!user) {
                return res.status(404).json({ message: 'User not found' });
            }
            if (!isOwner(req, user.firebaseUid)) return forbidden(res);

            // E-pošte se tu ne spreminja: pripada Firebase računu in bi se sicer razlikovala od njega.
            const { ime, priimek, telefon, preferences } = req.body;

            if (ime !== undefined) user.ime = ime;
            if (priimek !== undefined) user.priimek = priimek;
            if (telefon !== undefined) user.telefon = telefon;
            if (preferences !== undefined) user.preferences = preferences;

            const updatedUser = await user.save();
            res.status(200).json(updatedUser);
        } catch (error) {
            res.status(500).json({ message: 'Error updating user' });
        }
    },

    remove: async (req, res) => {
        try {
            const user = await UserModel.findById(req.params.id);
            if (!user) {
                return res.status(404).json({ message: 'User not found' });
            }
            if (!isOwner(req, user.firebaseUid)) return forbidden(res);

            await UserModel.deleteOne({ _id: user._id });
            res.status(204).send();
        } catch (error) {
            res.status(500).json({ message: 'Error deleting user' });
        }
    },

    updatePreferences: async (req, res) => {
        try {
            const userId = req.params.userId;
            if (!isOwner(req, userId)) return forbidden(res);

            const user = await UserModel.findOne({ firebaseUid: userId });

            if (!user) {
                return res.status(404).json({ message: 'User not found' });
            }

            const { vehicleType, preferences } = req.body;

            if (!vehicleType || !ALLOWED_TYPES.includes(vehicleType)) {
                return res.status(400).json({ message: 'Invalid or missing vehicleType' });
            }

            if (!preferences || !Array.isArray(preferences)) {
                return res.status(400).json({ message: 'Preferences must be an array.' });
            }

            // Ensure preferences object structure exists
            if (!user.preferences || typeof user.preferences !== 'object') {
                user.preferences = {
                    car: [],
                    motorcycle: [],
                    truck: [],
                    selectedVehicleType: vehicleType,
                };
            }

            // Initialize array if needed
            if (!Array.isArray(user.preferences[vehicleType])) {
                user.preferences[vehicleType] = [];
            }

            for (const pref of preferences) {
                // typeof null === 'object', zato je treba null izločiti posebej
                if (pref && typeof pref === 'object' && !Array.isArray(pref)) {
                    user.preferences[vehicleType].push(pref);
                }
            }

            user.preferences.selectedVehicleType = vehicleType;

            await user.save();

            res.status(200).json({
                message: 'Preferences updated',
                selectedVehicleType: vehicleType,
                preferences: user.preferences[vehicleType],
            });
        } catch (error) {
            console.error('Error in updatePreferences:', error);
            res.status(500).json({ message: 'Error updating preferences' });
        }
    },

    findByFirebaseUid: async (req, res) => {
        try {
            if (!isOwner(req, req.params.firebaseUid)) return forbidden(res);

            const user = await UserModel.findOne({ firebaseUid: req.params.firebaseUid });
            if (!user) {
                return res.status(404).json({ message: 'User not found' });
            }
            res.status(200).json(user);
        } catch (error) {
            res.status(500).json({ message: 'Error fetching user by firebaseUid' });
        }
    },

    getPreferencesByType: async (req, res) => {
        try {
            const userId = req.params.userId;
            const vehicleType = req.params.vehicleType;

            if (!ALLOWED_TYPES.includes(vehicleType)) {
                return res.status(400).json({ message: 'Invalid vehicle type' });
            }
            if (!isOwner(req, userId)) return forbidden(res);

            const user = await UserModel.findOne({ firebaseUid: userId });

            if (!user) {
                return res.status(404).json({ message: 'User not found' });
            }

            const prefs = user.preferences?.[vehicleType] ?? [];

            return res.status(200).json({ preferences: Array.isArray(prefs) ? prefs : [] });
        } catch (error) {
            console.error('Error fetching preferences:', error);
            res.status(500).json({ message: 'Error fetching preferences' });
        }
    },

    deletePreference: async (req, res) => {
        try {
            const { userId, vehicleType, index } = req.params;

            if (!ALLOWED_TYPES.includes(vehicleType)) {
                return res.status(400).json({ message: 'Invalid vehicle type' });
            }
            if (!isOwner(req, userId)) return forbidden(res);

            const user = await UserModel.findOne({ firebaseUid: userId });
            if (!user) return res.status(404).json({ message: 'User not found' });

            const prefs = user.preferences?.[vehicleType];
            if (!Array.isArray(prefs)) {
                return res.status(400).json({ message: 'No preferences found for this type' });
            }

            const idx = Number(index);
            if (!Number.isInteger(idx) || idx < 0 || idx >= prefs.length) {
                return res.status(400).json({ message: 'Invalid preference index' });
            }

            user.preferences[vehicleType].splice(idx, 1);
            await user.save();

            res.status(200).json({
                message: 'Preference deleted',
                preferences: user.preferences[vehicleType],
            });
        } catch (error) {
            console.error('Error deleting preference:', error);
            res.status(500).json({ message: 'Error deleting preference' });
        }
    }
};
