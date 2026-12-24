const router=require('express').Router(); const db=require('../config/db');
const {authenticate,authorize}=require('../middleware/auth'); const asyncHandler=require('../utils/async-handler');
const HttpError=require('../utils/http-error'); router.use(authenticate);
router.get('/:farmerId',asyncHandler(async(req,res)=>{
 const farmerId=req.params.farmerId;
 const self=req.user.sub===farmerId;
 const consent=await db.query(`SELECT scopes FROM passport_consents WHERE farmer_user_id=$1 AND recipient_user_id=$2
 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>NOW()) ORDER BY created_at DESC LIMIT 1`,[farmerId,req.user.sub]);
 if(!self&&!consent.rows.length&&req.user.role!=='admin') throw new HttpError(403,'Farmer consent is required to view this financial passport.');
 const allowedScopes=self||req.user.role==='admin'?null:consent.rows[0].scopes;
 const {rows}=await db.query(`SELECT credential_type,source_record_type,source_record_id,credential_payload,verified_at,created_at
 FROM farmer_credentials WHERE farmer_user_id=$1 AND ($2::text[] IS NULL OR credential_type=ANY($2::text[])) ORDER BY created_at DESC`,[farmerId,allowedScopes]);
 res.json({farmerId,credentials:rows,privacy:'Only selected credentials are returned; identity and bank details are not exposed.'});
}));
router.post('/consents',authorize('farmer'),asyncHandler(async(req,res)=>{
 const {recipientUserId,scopes,expiresAt}=req.body;
 if(!recipientUserId||!Array.isArray(scopes)||!scopes.length) throw new HttpError(400,'recipientUserId and at least one scope are required.');
 const {rows}=await db.query(`INSERT INTO passport_consents(farmer_user_id,recipient_user_id,scopes,expires_at)
 VALUES($1,$2,$3,$4) RETURNING *`,[req.user.sub,recipientUserId,scopes,expiresAt||null]);
 res.status(201).json({consent:rows[0]});
}));
router.delete('/consents/:id',authorize('farmer'),asyncHandler(async(req,res)=>{
 const {rows}=await db.query('UPDATE passport_consents SET revoked_at=NOW() WHERE id=$1 AND farmer_user_id=$2 RETURNING id,revoked_at',[req.params.id,req.user.sub]);
 if(!rows[0]) throw new HttpError(404,'Consent not found.');
 res.json({consent:rows[0]});
}));

router.post('/credentials',authorize('admin'),asyncHandler(async(req,res)=>{
 const {farmerUserId,credentialType,sourceRecordType,sourceRecordId,credentialPayload={}}=req.body;
 if(!farmerUserId||!credentialType||!sourceRecordType||!sourceRecordId) throw new HttpError(400,'farmerUserId, credentialType, sourceRecordType and sourceRecordId are required.');
 const {rows}=await db.query(`INSERT INTO farmer_credentials(farmer_user_id,credential_type,source_record_type,source_record_id,credential_payload,verified_by,verified_at)
 VALUES($1,$2,$3,$4,$5,$6,NOW()) RETURNING *`,[farmerUserId,credentialType,sourceRecordType,sourceRecordId,credentialPayload,req.user.sub]);
 res.status(201).json({credential:rows[0]});
}));
module.exports=router;
