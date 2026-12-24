const router=require('express').Router(); const db=require('../config/db');
const {authenticate,authorize}=require('../middleware/auth'); const asyncHandler=require('../utils/async-handler');
const HttpError=require('../utils/http-error'); router.use(authenticate);
router.post('/shipments/:shipmentId/assessments',authorize('warehouse','buyer','admin'),asyncHandler(async(req,res)=>{
 const {grade,moisturePercent,acceptedQuantity,deductions=[],notes}=req.body;
 if(acceptedQuantity===undefined||Number(acceptedQuantity)<0) throw new HttpError(400,'acceptedQuantity must be zero or greater.');
 const {rows}=await db.query(`INSERT INTO quality_assessments(shipment_id,assessor_user_id,grade,moisture_percent,accepted_quantity,deductions,notes,status)
 SELECT s.id,$2,$3,$4,$5,$6,$7,'approved' FROM shipments s WHERE s.id=$1 AND ($8='admin' OR s.warehouse_user_id=$2 OR EXISTS(SELECT 1 FROM purchase_agreements a WHERE a.id=s.agreement_id AND a.buyer_user_id=$2)) RETURNING *`,
 [req.params.shipmentId,req.user.sub,grade||null,moisturePercent??null,acceptedQuantity,deductions,notes||null,req.user.role]);
 if(!rows[0]) throw new HttpError(404,'Shipment not found or you are not authorised to assess it.');
 res.status(201).json({item:rows[0]});
}));
router.get('/shipments/:shipmentId/assessments',asyncHandler(async(req,res)=>{
 const {rows}=await db.query('SELECT * FROM quality_assessments WHERE shipment_id=$1 ORDER BY assessed_at DESC',[req.params.shipmentId]);
 res.json({items:rows});
}));
module.exports=router;
