const router=require('express').Router(); const db=require('../config/db');
const {authenticate,authorize}=require('../middleware/auth'); const asyncHandler=require('../utils/async-handler');
const {z}=require('zod'); const validate=require('../middleware/validate');
router.use(authenticate);
router.get('/',asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT s.*,a.agreement_code,a.farmer_user_id,a.buyer_user_id FROM shipments s
 JOIN purchase_agreements a ON a.id=s.agreement_id WHERE a.farmer_user_id=$1 OR a.buyer_user_id=$1 OR s.transporter_user_id=$1 OR s.warehouse_user_id=$1 ORDER BY s.created_at DESC`,[req.user.sub]);
 res.json({items:rows});
}));
router.post('/',authorize('buyer'),validate(z.object({body:z.object({
 agreementId:z.string().uuid(),transporterUserId:z.string().uuid().optional(),warehouseUserId:z.string().uuid().optional(),dispatchedQuantity:z.number().positive(),
 dispatchLocation:z.record(z.any()).default({}),destination:z.record(z.any()).default({}),vehicleReference:z.string().max(80).optional()
})})),asyncHandler(async(req,res)=>{
 const b=req.validated.body;
 const code='SHP-'+Date.now().toString(36).toUpperCase();
 const {rows}=await db.query(`INSERT INTO shipments(shipment_code,agreement_id,transporter_user_id,warehouse_user_id,dispatched_quantity,dispatch_location,destination,vehicle_reference)
 SELECT $1,a.id,$3,$4,$5,$6,$7,$8 FROM purchase_agreements a WHERE a.id=$2 AND a.buyer_user_id=$9 AND a.status='approved' RETURNING *`,[code,b.agreementId,b.transporterUserId||null,b.warehouseUserId||null,b.dispatchedQuantity,b.dispatchLocation,b.destination,b.vehicleReference||null,req.user.sub]);
 if(!rows[0]) return res.status(404).json({error:'Approved agreement not found for this buyer.'});
 res.status(201).json({item:rows[0]});
}));
router.post('/:id/events',authorize('transporter','warehouse','buyer','admin'),asyncHandler(async(req,res)=>{
 const {eventType,notes,location}=req.body;
 if(!eventType) return res.status(400).json({error:'eventType is required.'});
 const {rows}=await db.query(`INSERT INTO shipment_events(shipment_id,actor_user_id,event_type,notes,location)
 SELECT s.id,$2,$3,$4,$5 FROM shipments s WHERE s.id=$1
 AND ($6='admin' OR s.transporter_user_id=$2 OR s.warehouse_user_id=$2 OR EXISTS(SELECT 1 FROM purchase_agreements a WHERE a.id=s.agreement_id AND a.buyer_user_id=$2))
 RETURNING *`,[req.params.id,req.user.sub,eventType,notes||null,location||null,req.user.role]);
 if(!rows[0]) return res.status(404).json({error:'Shipment not found or you are not assigned to it.'});
 res.status(201).json({item:rows[0]});
}));
router.get('/qr/:token',asyncHandler(async(req,res)=>{
 const {rows}=await db.query(`SELECT s.shipment_code,s.status,s.dispatched_quantity,s.received_quantity,s.dispatched_at,s.delivered_at,a.agreement_code,a.farmer_user_id,a.buyer_user_id,s.transporter_user_id,s.warehouse_user_id FROM shipments s JOIN purchase_agreements a ON a.id=s.agreement_id WHERE s.qr_token=$1`,[req.params.token]);
 const shipment=rows[0];
 if(!shipment) return res.status(404).json({error:'QR reference not found.'});
 const allowed=[shipment.farmer_user_id,shipment.buyer_user_id,shipment.transporter_user_id,shipment.warehouse_user_id].includes(req.user.sub)||req.user.role==='admin';
 if(!allowed) return res.status(403).json({error:'You do not have permission to view this shipment.'});
 res.json({shipment:{shipmentCode:shipment.shipment_code,agreementCode:shipment.agreement_code,status:shipment.status,dispatchedQuantity:shipment.dispatched_quantity,receivedQuantity:shipment.received_quantity,dispatchedAt:shipment.dispatched_at,deliveredAt:shipment.delivered_at}});
}));
router.post('/:id/confirm-delivery',authorize('buyer','warehouse'),asyncHandler(async(req,res)=>{
 const qty=Number(req.body.receivedQuantity);
 if(!Number.isFinite(qty)||qty<0) return res.status(400).json({error:'receivedQuantity must be zero or greater.'});
 const {rows}=await db.query(`UPDATE shipments SET received_quantity=$2,status='completed',delivered_at=NOW()
 WHERE id=$1 AND status<>'completed' AND $2<=dispatched_quantity AND (warehouse_user_id=$3 OR EXISTS(SELECT 1 FROM purchase_agreements a WHERE a.id=agreement_id AND a.buyer_user_id=$3)) RETURNING *`,
 [req.params.id,qty,req.user.sub]);
 if(!rows[0]) return res.status(404).json({error:'Shipment not found, already completed, quantity invalid or access denied.'});
 res.json({item:rows[0]});
}));
module.exports=router;
