const { mockingoose } = require('mockingoose');
const Car = require('../../models/Car');
const express = require('express');
const request = require('supertest');
const aiRoutes = require('../../routes/aiRoutes');

// The route uses the built-in fetch (Node 18+), which is replaced with a mock here
const fetch = jest.fn();
global.fetch = fetch;

// The route requires an API key; the real Gemini API is never called (fetch is mocked)
process.env.GOOGLE_GEMINI_API_KEY = 'test-key';

describe('AI Routes', () => {
    let app;

    const fakePrompt = 'Find me a cheap Audi diesel';

    // Gemini response with clean JSON string
    const geminiResponse = {
        candidates: [
            {
                content: {
                    parts: [
                        {
                            text: JSON.stringify({
                                make: 'Audi',
                                price_max: 5000,
                                fuel_type: 'diesel'
                            })
                        }
                    ]
                }
            }
        ]
    };

    beforeEach(() => {
        app = express();
        app.use(express.json());
        app.use('/ai', aiRoutes);
    });

    afterEach(() => {
        jest.clearAllMocks();
        mockingoose.resetAll();
    });

    afterAll(() => {
        jest.restoreAllMocks();
    });

    // it('should return cars based on AI filters', async () => {
    //     // Mock fetch to return the geminiResponse
    //     fetch.mockResolvedValue({
    //         json: () => Promise.resolve(geminiResponse)
    //     });

    //     // Mock Car.find to return a matching car
    //     mockingoose(Car).toReturn(
    //         [
    //             {
    //                 make: 'Audi',
    //                 price_eur: 4500,
    //                 fuel_type: 'diesel' // Matches /diesel/i regex
    //             }
    //         ],
    //         'find'
    //     );

    //     const res = await request(app)
    //         .post('/ai/search')
    //         .send({ prompt: fakePrompt });

    //     expect(res.status).toBe(200);
    //     expect(res.body.length).toBe(1);
    //     expect(res.body[0].make).toBe('Audi');
    // });

    it('should return 400 if no prompt provided', async () => {
        const res = await request(app).post('/ai/search').send({});
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('Missing prompt.');
    });

    it('should handle Gemini response parsing failure', async () => {
        fetch.mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockResolvedValue({ candidates: [] })
        });

        const res = await request(app).post('/ai/search').send({ prompt: fakePrompt });

        expect(res.status).toBe(500);
        expect(res.body.message).toBe('AI search failed.');
        expect(res.body.error).toBe('Gemini returned no text');
    });

    it('should handle MongoDB error', async () => {
        fetch.mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockResolvedValue(geminiResponse)
        });

        mockingoose(Car).toReturn(new Error('Mongo failure'), 'find');

        const res = await request(app)
            .post('/ai/search')
            .send({ prompt: fakePrompt });

        expect(res.status).toBe(500);
        expect(res.body.message).toBe('AI search failed.');
        expect(res.body.error).toBe('Mongo failure');
    });

    it('should return no results for a prompt that is not a vehicle search', async () => {
        fetch.mockResolvedValue({
            ok: true,
            status: 200,
            json: jest.fn().mockResolvedValue({
                candidates: [{ content: { parts: [{ text: '{"not_vehicle_search": true}' }] } }],
            }),
        });

        const res = await request(app).post('/ai/search').send({ prompt: 'xyzxyz' });

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ vehicleType: 'car', results: [] });
    });

    it('should reject a too long prompt', async () => {
        const res = await request(app).post('/ai/search').send({ prompt: 'a'.repeat(301) });

        expect(res.status).toBe(400);
        expect(fetch).not.toHaveBeenCalled();
    });
});