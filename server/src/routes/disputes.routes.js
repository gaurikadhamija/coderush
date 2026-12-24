const router=require('express').Router(); const db=require('../config/db');
const {authenticate}=require('../middleware/auth'); const asyncHandler=require('../utils/async-handler');
const HttpError=require('../utils/http-error'); router.use(authenticate);
router.get('/',asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT * FROM disputes WHERE raised_by=$1 OR against_user_id=$1 OR $2='admin' ORDER BY created_at DESC`,[req.user.sub,req.user.role]);
 res.json({items:rows});
}));
router.post('/',asyncHandler(async(req,res)=>{
 const {category,description,againstUserId,agreementId,shipmentId,invoiceId}=req.body;
 if(!category||!description) throw new HttpError(400,'category and description are required.');
 const code='DSP-'+Date.now().toString(36).toUpperCase();
 const {rows}=await db.query(`INSERT INTO disputes(dispute_code,raised_by,against_user_id,agreement_id,shipment_id,invoice_id,category,description)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,[code,req.user.sub,againstUserId||null,agreementId||null,shipmentId||null,invoiceId||null,category,description]);
 res.status(201).json({item:rows[0]});
}));
router.post('/:id/evidence',asyncHandler(async(req,res)=>{
 const {evidenceType,description,storageKey,sha256}=req.body;
 if(!evidenceType) throw new HttpError(400,'evidenceType is required.');
 const access=await db.query(`SELECT id FROM disputes WHERE id=$1 AND (raised_by=$2 OR against_user_id=$2 OR $3='admin')`,[req.params.id,req.user.sub,req.user.role]);
 if(!access.rows[0]) throw new HttpError(404,'Dispute not found or access denied.');
 const {rows}=await db.query(`INSERT INTO dispute_evidence(dispute_id,submitted_by,evidence_type,description,storage_key,sha256)
 VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,[req.params.id,req.user.sub,evidenceType,description||null,storageKey||null,sha256||null]);
 res.status(201).json({item:rows[0]});
}));
router.post('/:id/resolve',asyncHandler(async(req,res)=>{
 if(req.user.role!=='admin') throw new HttpError(403,'Only an administrator can close a dispute.');
 const {rows}=await db.query(`UPDATE disputes SET status='resolved',resolution=$2,resolved_by=$3,resolved_at=NOW()
 WHERE id=$1 AND status='open' RETURNING *`,[req.params.id,req.body.resolution||'',req.user.sub]);
 if(!rows[0]) throw new HttpError(409,'Dispute not found or already closed.');
 res.json({item:rows[0]});
}));
module.exports=router;
