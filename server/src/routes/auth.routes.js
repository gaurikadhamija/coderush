const router = require('express').Router();
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/async-handler');
const auth = require('../services/auth.service');
const { authenticate } = require('../middleware/auth');
const db = require('../config/db');
const roles = ['farmer', 'buyer', 'transporter', 'warehouse', 'financier', 'insurer'];

router.post(
  '/register',
  validate(
    z.object({
      body: z.object({
        fullName: z.string().min(2).max(100),
        email: z.string().email().max(150),
        password: z.string().min(10).max(100),
        role: z.enum(roles),
      }),
    })
  ),
  asyncHandler(async (req, res) => res.status(201).json(await auth.register(req.validated.body)))
);

router.post(
  '/login',
  validate(z.object({ body: z.object({ email: z.string().email(), password: z.string().min(1) }) })),
  asyncHandler(async (req, res) => res.json(await auth.login(req.validated.body)))
);

router.post(
  '/firebase',
  validate(z.object({ body: z.object({ idToken: z.string().min(10) }) })),
  asyncHandler(async (req, res) => res.json(await auth.firebaseLogin(req.validated.body)))
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      'SELECT user_id,name,email,role,phone,address,created_at FROM users WHERE user_id=?',
      [req.user.sub]
    );
    const u = rows[0];
    res.json({
      user: u
        ? {
            id: u.user_id,
            fullName: u.name,
            email: u.email,
            role: u.role,
            phone: u.phone,
            address: u.address,
            createdAt: u.created_at,
          }
        : null,
    });
  })
);

module.exports = router;
