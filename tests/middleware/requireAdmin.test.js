const requireAdmin = require('../../middleware/requireAdmin');

const run = (user) => {
    const req = { user };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
    const next = jest.fn();
    requireAdmin(req, res, next);
    return { res, next };
};

describe('requireAdmin', () => {
    afterEach(() => { delete process.env.ADMIN_UIDS; });

    it('returns 401 without a logged-in user', () => {
        const { res, next } = run(undefined);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('returns 403 for a regular user', () => {
        const { res, next } = run({ uid: 'user-1' });
        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });

    it('allows a user with the admin claim', () => {
        const { next } = run({ uid: 'user-1', admin: true });
        expect(next).toHaveBeenCalled();
    });

    it('allows a user listed in ADMIN_UIDS', () => {
        process.env.ADMIN_UIDS = 'abc, user-2';
        const { next } = run({ uid: 'user-2' });
        expect(next).toHaveBeenCalled();
    });
});
