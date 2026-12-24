const router=require('express').Router(); const db=require('../config/db');
const {authenticate,authorize}=require('../middleware/auth'); const asyncHandler=require('../utils/async-handler');
const {calculateNetting}=require('../services/settlement.service'); const HttpError=require('../utils/http-error');
router.use(authenticate);
router.get('/obligations',asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT o.*,d.full_name debtor_name,c.full_name creditor_name FROM financial_obligations o
 JOIN users d ON d.id=o.debtor_user_id JOIN users c ON c.id=o.creditor_user_id
 WHERE o.debtor_user_id=$1 OR o.creditor_user_id=$1 ORDER BY o.created_at DESC`,[req.user.sub]);
 res.json({items:rows});
}));
router.post('/obligations',authorize('farmer','buyer','transporter','warehouse','admin'),asyncHandler(async(req,res)=>{
 const {debtorUserId,creditorUserId,sourceType,sourceId,amount,currency='INR',dueDate}=req.body;
 if(!debtorUserId||!creditorUserId||debtorUserId===creditorUserId||!sourceType||!(Number(amount)>0)) throw new HttpError(400,'Valid debtor, creditor, sourceType and positive amount are required.');
 if(req.user.role!=='admin'&&req.user.sub!==debtorUserId&&req.user.sub!==creditorUserId) throw new HttpError(403,'You must be one of the obligation participants.');
 const code='OBL-'+Date.now().toString(36).toUpperCase();
 const {rows}=await db.query(`INSERT INTO financial_obligations(obligation_code,debtor_user_id,creditor_user_id,source_type,source_id,amount,currency,due_date,verified)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,[code,debtorUserId,creditorUserId,sourceType,sourceId||null,amount,currency,dueDate||null,req.user.role==='admin']);
 res.status(201).json({item:rows[0]});
}));
router.post('/obligations/:id/verify',authorize('admin'),asyncHandler(async(req,res)=>{
 const {rows}=await db.query('UPDATE financial_obligations SET verified=TRUE WHERE id=$1 AND is_settled=FALSE RETURNING *',[req.params.id]);
 if(!rows[0]) throw new HttpError(404,'Open obligation not found.');
 res.json({item:rows[0]});
}));
router.post('/calculate',authorize('admin'),asyncHandler(async(req,res)=>{
 const currency=req.body.currency||'INR';
 const {rows}=await db.query(`SELECT * FROM financial_obligations WHERE currency=$1 AND verified=TRUE AND is_settled=FALSE`,[currency]);
 res.json({currency,...calculateNetting(rows),includedObligations:rows.length,notice:'Calculation is a proposal. Verify obligations and obtain participant approval before settlement.'});
}));
router.post('/batches',authorize('admin'),asyncHandler(async(req,res)=>{
 const currency=req.body.currency||'INR'; const client=await db.pool.connect();
 try{
  await client.query('BEGIN');
  const obligations=await client.query(`SELECT * FROM financial_obligations WHERE currency=$1 AND verified=TRUE AND is_settled=FALSE AND reserved_batch_id IS NULL FOR UPDATE`,[currency]);
  const result=calculateNetting(obligations.rows);
  if(!result.transfers.length) throw new HttpError(409,'No verified open obligations are available to net.');
  const code='SET-'+Date.now().toString(36).toUpperCase();
  const batch=await client.query(`INSERT INTO settlement_batches(batch_code,created_by,currency,gross_amount,net_transfer_count,calculation,status)
  VALUES($1,$2,$3,$4,$5,$6,'awaiting_approval') RETURNING *`,
  [code,req.user.sub,currency,result.grossAmount,result.netTransferCount,result]);
  for(const t of result.transfers) await client.query(`INSERT INTO settlement_items(batch_id,debtor_user_id,creditor_user_id,amount) VALUES($1,$2,$3,$4)`,[batch.rows[0].id,t.from,t.to,t.amount]);
  for(const obligation of obligations.rows) await client.query('INSERT INTO settlement_batch_obligations(batch_id,obligation_id) VALUES($1,$2)',[batch.rows[0].id,obligation.id]);
  await client.query('UPDATE financial_obligations SET reserved_batch_id=$1 WHERE id=ANY($2::uuid[])',[batch.rows[0].id,obligations.rows.map(o=>o.id)]);
  await client.query('COMMIT'); res.status(201).json({batch:batch.rows[0],...result});
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));
router.get('/batches',asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT DISTINCT b.* FROM settlement_batches b LEFT JOIN settlement_items i ON i.batch_id=b.id
 WHERE b.created_by=$1 OR i.debtor_user_id=$1 OR i.creditor_user_id=$1 ORDER BY b.created_at DESC`,[req.user.sub]);
 res.json({items:rows});
}));
router.post('/batches/:id/approve',asyncHandler(async(req,res)=>{
 const decision=req.body.decision;
 if(!['approved','rejected'].includes(decision)) throw new HttpError(400,'decision must be approved or rejected.');
 const client=await db.pool.connect();
 try{
  await client.query('BEGIN');
  const b=await client.query('SELECT * FROM settlement_batches WHERE id=$1 FOR UPDATE',[req.params.id]);
  if(!b.rows[0]) throw new HttpError(404,'Settlement batch not found.');
  if(!['awaiting_approval','proposed'].includes(b.rows[0].status)) throw new HttpError(409,'This batch is no longer awaiting approval.');
  const participant=await client.query(`SELECT 1 FROM settlement_items WHERE batch_id=$1 AND (debtor_user_id=$2 OR creditor_user_id=$2)`,
  [req.params.id,req.user.sub]);
  if(req.user.role!=='admin'&&!participant.rows.length) throw new HttpError(403,'Only a settlement participant or administrator can approve.');
  await client.query(`INSERT INTO settlement_approvals(batch_id,approver_user_id,decision,note) VALUES($1,$2,$3,$4)
  ON CONFLICT(batch_id,approver_user_id) DO UPDATE SET decision=EXCLUDED.decision,note=EXCLUDED.note,created_at=NOW()`,
  [req.params.id,req.user.sub,decision,req.body.note||null]);
  if(decision==='rejected') {
   await client.query(`UPDATE settlement_batches SET status='rejected' WHERE id=$1`,[req.params.id]);
   await client.query('UPDATE financial_obligations SET reserved_batch_id=NULL WHERE reserved_batch_id=$1',[req.params.id]);
   await client.query("UPDATE settlement_items SET status='rejected' WHERE batch_id=$1",[req.params.id]);
  }
  const updated=await client.query('SELECT * FROM settlement_batches WHERE id=$1',[req.params.id]);
  await client.query('COMMIT'); res.json({batch:updated.rows[0]});
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));
router.post('/batches/:id/complete',authorize('admin'),asyncHandler(async(req,res)=>{
 const client=await db.pool.connect();
 try{
  await client.query('BEGIN');
  const b=await client.query(`SELECT * FROM settlement_batches WHERE id=$1 AND status='awaiting_approval' FOR UPDATE`,[req.params.id]);
  if(!b.rows[0]) throw new HttpError(409,'Batch is not awaiting approval.');
  const participants=await client.query(`SELECT DISTINCT participant FROM (
   SELECT debtor_user_id participant FROM settlement_items WHERE batch_id=$1 UNION
   SELECT creditor_user_id FROM settlement_items WHERE batch_id=$1) p`,[req.params.id]);
  const approvals=await client.query(`SELECT approver_user_id FROM settlement_approvals WHERE batch_id=$1 AND decision='approved'`,[req.params.id]);
  const approved=new Set(approvals.rows.map(x=>x.approver_user_id));
  if(participants.rows.some(x=>!approved.has(x.participant))) throw new HttpError(409,'Every participant must approve before completion.');
  await client.query(`UPDATE financial_obligations SET is_settled=TRUE,reserved_batch_id=NULL WHERE id IN
   (SELECT obligation_id FROM settlement_batch_obligations WHERE batch_id=$1)`,[req.params.id]);
  await client.query(`UPDATE settlement_batches SET status='completed',completed_at=NOW() WHERE id=$1`,[req.params.id]);
  await client.query("UPDATE settlement_items SET status='completed' WHERE batch_id=$1",[req.params.id]);
  const updated=await client.query('SELECT * FROM settlement_batches WHERE id=$1',[req.params.id]);
  await client.query('COMMIT'); res.json({batch:updated.rows[0],notice:'Prototype settlement marked complete. No funds were transferred.'});
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));
module.exports=router;
