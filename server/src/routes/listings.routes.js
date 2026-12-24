const router=require('express').Router();
const { z }=require('zod'); const db=require('../config/db');
const {authenticate,authorize}=require('../middleware/auth'); const validate=require('../middleware/validate'); const asyncHandler=require('../utils/async-handler'); const HttpError=require('../utils/http-error');
router.use(authenticate);
router.get('/',asyncHandler(async(req,res)=>{
 const search=(req.query.search||'').trim(); const status=req.query.status||null;
 const {rows}=await db.query(`SELECT l.*,u.name AS farmer_name FROM crop_listings l JOIN users u ON u.user_id=l.farmer_id WHERE (?='' OR l.crop_name LIKE ?) AND (? IS NULL OR l.status=?) ORDER BY l.created_at DESC LIMIT 100`,[search,`%${search}%`,status,status]);
 res.json({items:rows});
}));
router.post('/',authorize('farmer'),validate(z.object({body:z.object({cropName:z.string().min(2).max(100),quantity:z.number().positive(),expectedPrice:z.number().nonnegative(),location:z.string().max(255).optional()})})),asyncHandler(async(req,res)=>{
 const b=req.validated.body; const result=await db.query('INSERT INTO crop_listings(farmer_id,crop_name,quantity,expected_price,location,status) VALUES(?,?,?,?,?,?)',[req.user.sub,b.cropName,b.quantity,b.expectedPrice,b.location||null,'available']);
 const {rows}=await db.query('SELECT * FROM crop_listings WHERE listing_id=?',[result.insertId]); res.status(201).json({item:rows[0]});
}));
router.get('/:id',asyncHandler(async(req,res)=>{const {rows}=await db.query('SELECT * FROM crop_listings WHERE listing_id=?',[req.params.id]); if(!rows[0]) throw new HttpError(404,'Crop listing not found.'); res.json({item:rows[0]});}));
module.exports=router;
