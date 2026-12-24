const router=require('express').Router(); const path=require('node:path'); const fs=require('node:fs');
const multer=require('multer'); const crypto=require('node:crypto'); const db=require('../config/db');
const {authenticate,authorize}=require('../middleware/auth'); const asyncHandler=require('../utils/async-handler');
const env=require('../config/env'); const HttpError=require('../utils/http-error');
const {sha256Buffer}=require('../services/hash.service');
fs.mkdirSync(env.uploadDir,{recursive:true});
const storage=multer.diskStorage({destination:(_req,_file,cb)=>cb(null,env.uploadDir),filename:(_req,file,cb)=>cb(null,crypto.randomUUID()+path.extname(file.originalname).toLowerCase())});
const upload=multer({storage,limits:{fileSize:env.maxUploadMb*1024*1024},fileFilter:(_req,file,cb)=>{
 const allowed=['application/pdf','image/jpeg','image/png'];
 cb(allowed.includes(file.mimetype)?null:new HttpError(400,'Only PDF, JPG and PNG invoice files are accepted.'),allowed.includes(file.mimetype));
}});
router.use(authenticate);
router.get('/',asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT i.id,i.invoice_number,i.seller_user_id,i.buyer_user_id,i.agreement_id,i.shipment_id,i.amount,i.currency,i.issue_date,i.due_date,i.sha256,i.status,i.accepted_at,i.blockchain_tx_hash,i.created_at,s.full_name seller_name,b.full_name buyer_name FROM invoices i
 JOIN users s ON s.id=i.seller_user_id JOIN users b ON b.id=i.buyer_user_id
 WHERE i.seller_user_id=$1 OR i.buyer_user_id=$1 OR EXISTS(SELECT 1 FROM invoice_financing_consents c WHERE c.invoice_id=i.id AND c.financier_user_id=$1 AND c.revoked_at IS NULL) ORDER BY i.created_at DESC LIMIT 100`,[req.user.sub]);
 res.json({items:rows});
}));
router.post('/',authorize('farmer'),upload.single('document'),asyncHandler(async(req,res)=>{
 if(!req.file) throw new HttpError(400,'Invoice document is required.');
 const b=req.body;
 if(!b.invoiceNumber||!b.buyerUserId||!b.agreementId||!b.amount||Number(b.amount)<=0) {
   fs.unlinkSync(req.file.path); throw new HttpError(400,'invoiceNumber, buyerUserId, agreementId and a positive amount are required.');
 }
 const agreement=await db.query(`SELECT id FROM purchase_agreements WHERE id=$1 AND farmer_user_id=$2 AND buyer_user_id=$3 AND status='approved'`,[b.agreementId,req.user.sub,b.buyerUserId]);
 if(!agreement.rows[0]) { fs.unlinkSync(req.file.path); throw new HttpError(400,'Invoice must reference an approved agreement between this farmer and buyer.'); }
 if(b.shipmentId) {
   const shipment=await db.query(`SELECT id FROM shipments WHERE id=$1 AND agreement_id=$2 AND status='completed'`,[b.shipmentId,b.agreementId]);
   if(!shipment.rows[0]) { fs.unlinkSync(req.file.path); throw new HttpError(400,'Shipment must belong to the agreement and have delivery confirmed.'); }
 }
 const hash=sha256Buffer(fs.readFileSync(req.file.path));
 const dup=await db.query('SELECT id,invoice_number,status FROM invoices WHERE sha256=$1 OR (seller_user_id=$2 AND invoice_number=$3)',[hash,req.user.sub,b.invoiceNumber]);
 if(dup.rows.length) {
   fs.unlinkSync(req.file.path);
   return res.status(409).json({error:'Possible duplicate invoice detected. This submission has been blocked for review.',duplicateOf:dup.rows[0]});
 }
 const {rows}=await db.query(`INSERT INTO invoices(invoice_number,seller_user_id,buyer_user_id,agreement_id,shipment_id,amount,currency,due_date,storage_key,original_file_name,sha256)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id,invoice_number,amount,currency,status,sha256,created_at`,
 [b.invoiceNumber,req.user.sub,b.buyerUserId,b.agreementId,b.shipmentId||null,Number(b.amount),b.currency||'INR',b.dueDate||null,path.basename(req.file.path),path.basename(req.file.originalname),hash]);
 res.status(201).json({item:rows[0],duplicateCheck:'clear',documentHash:hash});
}));
router.post('/:id/review',authorize('buyer'),asyncHandler(async(req,res)=>{
 const {decision,note}=req.body;
 if(!['accepted','rejected','disputed'].includes(decision)) throw new HttpError(400,'Decision must be accepted, rejected or disputed.');
 const client=await db.pool.connect();
 try {
  await client.query('BEGIN');
  const inv=await client.query('SELECT * FROM invoices WHERE id=$1 AND buyer_user_id=$2 FOR UPDATE',[req.params.id,req.user.sub]);
  if(!inv.rows[0]) throw new HttpError(404,'Invoice not found for this buyer.');
  if(inv.rows[0].status!=='submitted') throw new HttpError(409,'Only submitted invoices can be reviewed.');
  await client.query('INSERT INTO invoice_reviews(invoice_id,reviewer_user_id,decision,note) VALUES($1,$2,$3,$4)',[req.params.id,req.user.sub,decision,note||null]);
  const updated=await client.query(`UPDATE invoices SET status=$2,accepted_at=CASE WHEN $2='accepted' THEN NOW() ELSE accepted_at END,updated_at=NOW() WHERE id=$1 RETURNING *`,[req.params.id,decision]);
  await client.query('COMMIT'); res.json({item:updated.rows[0]});
 } catch(e){await client.query('ROLLBACK');throw e;} finally{client.release();}
}));
router.post('/:id/financing-review',authorize('financier'),asyncHandler(async(req,res)=>{
 const consent=await db.query('SELECT 1 FROM invoice_financing_consents WHERE invoice_id=$1 AND financier_user_id=$2 AND revoked_at IS NULL',[req.params.id,req.user.sub]);
 if(!consent.rows.length) throw new HttpError(403,'The farmer must share this invoice with your institution before financing review.');
 const amount=Number(req.body.requestedAmount);
 if(!Number.isFinite(amount)||amount<=0) throw new HttpError(400,'A positive requestedAmount is required.');
 const inv=await db.query(`SELECT * FROM invoices WHERE id=$1 AND status='accepted' AND NOT EXISTS (SELECT 1 FROM invoice_financing_reviews r WHERE r.invoice_id=invoices.id AND r.decision IN ('under_review','offer_sent','accepted'))`,[req.params.id]);
 if(!inv.rows[0]) throw new HttpError(409,'Only accepted, unpaid invoices can be considered.');
 const {rows}=await db.query(`INSERT INTO invoice_financing_reviews(invoice_id,financier_user_id,requested_amount,decision,conditions)
 VALUES($1,$2,$3,'under_review',$4) RETURNING *`,[req.params.id,req.user.sub,amount,req.body.conditions||{}]);
 res.status(201).json({item:rows[0],notice:'Prototype review record only; no credit decision or disbursement is made.'});
}));

router.post('/:id/share-financing',authorize('farmer'),asyncHandler(async(req,res)=>{
 const {financierUserId}=req.body;
 if(!financierUserId) throw new HttpError(400,'financierUserId is required.');
 const financier=await db.query("SELECT id FROM users WHERE id=$1 AND role='financier' AND is_active=TRUE",[financierUserId]);
 if(!financier.rows[0]) throw new HttpError(400,'Selected account is not an active financier.');
 const invoice=await db.query(`SELECT id FROM invoices WHERE id=$1 AND seller_user_id=$2 AND status='accepted'`,[req.params.id,req.user.sub]);
 if(!invoice.rows[0]) throw new HttpError(404,'Accepted invoice not found for this farmer.');
 const {rows}=await db.query(`INSERT INTO invoice_financing_consents(invoice_id,farmer_user_id,financier_user_id)
 VALUES($1,$2,$3) ON CONFLICT(invoice_id,financier_user_id) DO UPDATE SET granted_at=NOW(),revoked_at=NULL RETURNING *`,[req.params.id,req.user.sub,financierUserId]);
 res.status(201).json({consent:rows[0]});
}));
router.delete('/:id/share-financing/:financierUserId',authorize('farmer'),asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`UPDATE invoice_financing_consents SET revoked_at=NOW() WHERE invoice_id=$1 AND farmer_user_id=$2 AND financier_user_id=$3 RETURNING invoice_id,revoked_at`,[req.params.id,req.user.sub,req.params.financierUserId]);
 if(!rows[0]) throw new HttpError(404,'Financing consent not found.');
 res.json({consent:rows[0]});
}));
router.get('/:id/document',asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT i.storage_key,i.original_file_name FROM invoices i WHERE i.id=$1 AND
 (i.seller_user_id=$2 OR i.buyer_user_id=$2 OR EXISTS(SELECT 1 FROM invoice_financing_consents c WHERE c.invoice_id=i.id AND c.financier_user_id=$2 AND c.revoked_at IS NULL))`,[req.params.id,req.user.sub]);
 if(!rows[0]) throw new HttpError(404,'Invoice document not found or access denied.');
 const filePath=path.join(env.uploadDir,path.basename(rows[0].storage_key||''));
 if(!fs.existsSync(filePath)) throw new HttpError(404,'Stored invoice file is unavailable.');
 res.download(filePath,rows[0].original_file_name||'invoice-document');
}));
module.exports=router;
