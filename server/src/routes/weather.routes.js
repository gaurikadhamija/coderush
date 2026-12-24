const router=require('express').Router(); const asyncHandler=require('../utils/async-handler');
const {authenticate}=require('../middleware/auth'); const {getForecast}=require('../services/weather.service');
router.use(authenticate);
router.get('/forecast',asyncHandler(async(req,res)=>{
 const data=await getForecast(req.query.latitude,req.query.longitude);
 res.json({...data,disclaimer:'Weather indicators are informational. They do not automatically trigger insurance claims or credit decisions.'});
}));
module.exports=router;
