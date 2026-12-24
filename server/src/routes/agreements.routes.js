const router=require('express').Router(); const db=require('../config/db');
const {authenticate,authorize}=require('../middleware/auth'); const asyncHandler=require('../utils/async-handler');
const {z}=require('zod'); const validate=require('../middleware/validate'); const HttpError=require('../utils/http-error');
router.use(authenticate);
router.get('/',asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT a.*,f.full_name farmer_name,b.full_name buyer_name FROM purchase_agreements a
 JOIN users f ON f.id=a.farmer_user_id JOIN users b ON b.id=a.buyer_user_id
 WHERE a.farmer_user_id=$1 OR a.buyer_user_id=$1 ORDER BY a.created_at DESC`,[req.user.sub]);
 res.json({items:rows});
}));
router.post('/',authorize('buyer'),validate(z.object({body:z.object({
 listingId:z.string().uuid(),farmerUserId:z.string().uuid(),quantity:z.number().positive(),unit:z.string().max(12),
 unitPrice:z.number().nonnegative(),currency:z.string().length(3).default('INR'),
 qualityTerms:z.record(z.any()).default({}),deliveryTerms:z.record(z.any()).default({}),paymentDueDate:z.string().optional()
})})),asyncHandler(async(req,res)=>{
 const b=req.validated.body;
 const listing=await db.query("SELECT id,farmer_user_id,quantity,unit FROM crop_listings WHERE id=$1 AND status IN ('active','approved')",[b.listingId]);
 if(!listing.rows[0]||listing.rows[0].farmer_user_id!==b.farmerUserId) return res.status(400).json({error:'Listing and farmer do not match.'});
 if(Number(b.quantity)>Number(listing.rows[0].quantity)) return res.status(400).json({error:'Agreement quantity exceeds the listed crop quantity.'});
 const code='AGR-'+Date.now().toString(36).toUpperCase();
 const total=(b.quantity*b.unitPrice).toFixed(2);
 const {rows}=await db.query(`INSERT INTO purchase_agreements(agreement_code,listing_id,farmer_user_id,buyer_user_id,quantity,unit,unit_price,total_amount,currency,quality_terms,delivery_terms,payment_due_date)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
 [code,b.listingId,b.farmerUserId,req.user.sub,b.quantity,b.unit,b.unitPrice,total,b.currency,b.qualityTerms,b.deliveryTerms,b.paymentDueDate||null]);
 res.status(201).json({item:rows[0]});
}));
router.post('/:id/accept',authorize('farmer','buyer'),asyncHandler(async(req,res)=>{
 const client=await db.pool.connect();
 try {
  await client.query('BEGIN');
  const agreement=await client.query('SELECT * FROM purchase_agreements WHERE id=$1 FOR UPDATE',[req.params.id]);
  const row=agreement.rows[0];
  if(!row || (row.farmer_user_id!==req.user.sub && row.buyer_user_id!==req.user.sub)) throw new HttpError(404,'Agreement not found for this participant.');
  if(row.status!=='pending' && row.status!=='approved') throw new HttpError(409,'Agreement cannot be accepted in its current state.');
  await client.query('INSERT INTO agreement_acceptances(agreement_id,participant_user_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[req.params.id,req.user.sub]);
  const accepted=await client.query('SELECT COUNT(*)::int AS count FROM agreement_acceptances WHERE agreement_id=$1 AND participant_user_id=ANY($2::uuid[])',[req.params.id,[row.farmer_user_id,row.buyer_user_id]]);
  const nextStatus=accepted.rows[0].count===2?'approved':'pending';
  const updated=await client.query(`UPDATE purchase_agreements SET status=$2,accepted_at=CASE WHEN $2='approved' THEN NOW() ELSE accepted_at END,updated_at=NOW() WHERE id=$1 RETURNING *`,[req.params.id,nextStatus]);
  await client.query('COMMIT');
  res.json({item:updated.rows[0],acceptedByBothParties:nextStatus==='approved'});
 } catch(e){await client.query('ROLLBACK');throw e;} finally{client.release();}
}));
module.exports=router;
