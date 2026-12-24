const router=require('express').Router(); const db=require('../config/db');
const {authenticate,authorize}=require('../middleware/auth'); const asyncHandler=require('../utils/async-handler');
const HttpError=require('../utils/http-error'); router.use(authenticate);
router.get('/policies',asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT * FROM insurance_policies WHERE farmer_user_id=$1 OR insurer_user_id=$1 OR $2='admin' ORDER BY created_at DESC`,[req.user.sub,req.user.role]);
 res.json({items:rows});
}));
router.post('/policies',authorize('insurer'),asyncHandler(async(req,res)=>{
 const {farmerUserId,cropListingId,policyTerms={},thresholdRules={},coverageAmount,currency='INR',startDate,endDate}=req.body;
 if(!farmerUserId||!(Number(coverageAmount)>=0)) throw new HttpError(400,'farmerUserId and a non-negative coverageAmount are required.');
 const ref='POL-'+Date.now().toString(36).toUpperCase();
 const {rows}=await db.query(`INSERT INTO insurance_policies(insurer_user_id,farmer_user_id,crop_listing_id,policy_reference,policy_terms,threshold_rules,coverage_amount,currency,start_date,end_date)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
 [req.user.sub,farmerUserId,cropListingId||null,ref,policyTerms,thresholdRules,coverageAmount,currency,startDate||null,endDate||null]);
 res.status(201).json({item:rows[0],notice:'Prototype policy record only. It is not an insurance contract or coverage confirmation.'});
}));

router.post('/policies/:id/activate',authorize('insurer'),asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`UPDATE insurance_policies SET status='active' WHERE id=$1 AND insurer_user_id=$2 AND status='proposed' RETURNING *`,[req.params.id,req.user.sub]);
 if(!rows[0]) throw new HttpError(404,'Proposed policy not found for this insurer.');
 res.json({item:rows[0],notice:'Prototype policy marked active for workflow demonstration only.'});
}));
router.post('/policies/:id/claims',authorize('farmer'),asyncHandler(async(req,res)=>{
 const {eventType,eventObservedAt,evidence={}}=req.body;
 if(!eventType) throw new HttpError(400,'eventType is required.');
 const policy=await db.query(`SELECT id FROM insurance_policies WHERE id=$1 AND farmer_user_id=$2 AND status='active'`,[req.params.id,req.user.sub]);
 if(!policy.rows[0]) throw new HttpError(404,'Active policy not found for this farmer.');
 const {rows}=await db.query(`INSERT INTO insurance_claims(policy_id,raised_by,event_type,event_observed_at,evidence)
 VALUES($1,$2,$3,$4,$5) RETURNING *`,[req.params.id,req.user.sub,eventType,eventObservedAt||null,evidence]);
 res.status(201).json({item:rows[0],notice:'Claim evidence submitted for review; no automatic claim approval is performed.'});
}));
router.get('/claims',authorize('farmer','insurer','admin'),asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT c.*,p.policy_reference FROM insurance_claims c JOIN insurance_policies p ON p.id=c.policy_id
 WHERE c.raised_by=$1 OR p.insurer_user_id=$1 OR $2='admin' ORDER BY c.created_at DESC`,[req.user.sub,req.user.role]);
 res.json({items:rows});
}));
router.post('/claims/:id/review',authorize('insurer'),asyncHandler(async(req,res)=>{
 const {status,reviewNote}=req.body;
 if(!['under_review','accepted','rejected','needs_information'].includes(status)) throw new HttpError(400,'Unsupported claim review status.');
 const {rows}=await db.query(`UPDATE insurance_claims c SET status=$2,review_note=$3,reviewed_by=$4,reviewed_at=NOW()
 FROM insurance_policies p WHERE c.id=$1 AND c.policy_id=p.id AND p.insurer_user_id=$4 RETURNING c.*`,
 [req.params.id,status,reviewNote||null,req.user.sub]);
 if(!rows[0]) throw new HttpError(404,'Claim not found for this insurer.');
 res.json({item:rows[0],notice:'Recorded review decision only; final claim processing remains with the authorised insurer.'});
}));
module.exports=router;
