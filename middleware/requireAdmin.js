// Dovoli dostop samo skrbnikom. Uporablja se za končne točke, ki dodajajo, spreminjajo ali
// brišejo oglase (/api/cars, /api/motorcycles, /api/trucks). Navadni uporabniki jih ne potrebujejo:
// oglasi pridejo v bazo z uvozom, frontend jih samo bere.
//
// Skrbnik je uporabnik, ki ima v Firebase custom claim "admin: true",
// ali uporabnik, čigar Firebase UID je naveden v okoljski spremenljivki ADMIN_UIDS (ločeni z vejico).
// Mora biti uporabljen ZA authenticateFirebaseToken, ki nastavi req.user.

const adminUids = () =>
  (process.env.ADMIN_UIDS || '')
    .split(',')
    .map((uid) => uid.trim())
    .filter(Boolean);

const requireAdmin = (req, res, next) => {
  const user = req.user;
  if (!user) return res.status(401).json({ message: 'No token provided' });
  if (user.admin === true || adminUids().includes(user.uid)) return next();
  return res.status(403).json({ message: 'Admin access required' });
};

module.exports = requireAdmin;
