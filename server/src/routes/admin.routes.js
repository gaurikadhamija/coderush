const router=require('express').Router(); const db=require('../config/db');
const {authenticate,authorize}=require('../middleware/auth'); const asyncHandler=require('../utils/async-handler');
router.use(authenticate,authorize('admin'));
router.get('/overview',asyncHandler(async(req,res)=>{
 const queries=await Promise.all([
  db.query('SELECT COUNT(*)::int count FROM users WHERE is_active=TRUE'),
  db.query('SELECT COUNT(*)::int count FROM crop_listings'),
  db.query('SELECT COUNT(*)::int count FROM invoices'),
  db.query("SELECT COUNT(*)::int count FROM disputes WHERE status='open'"),
  db.query("SELECT COUNT(*)::int count FROM settlement_batches WHERE status IN ('proposed','awaiting_approval')")
 ]);
 res.json({participants:queries[0].rows[0].count,listings:queries[1].rows[0].count,invoices:queries[2].rows[0].count,openDisputes:queries[3].rows[0].count,pendingSettlementBatches:queries[4].rows[0].count});
}));
router.get('/audit-logs',asyncHandler(async(req,res)=>{
 const {rows}=await db.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200');
 res.json({items:rows});
}));
module.exports=router;
