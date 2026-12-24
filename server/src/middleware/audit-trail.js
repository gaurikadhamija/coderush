const db=require('../config/db');
module.exports=function auditTrail(req,res,next){
  if(!['POST','PUT','PATCH','DELETE'].includes(req.method)) return next();
  if(req.originalUrl && (req.originalUrl.includes('/blockchain/anchor') || req.originalUrl.includes('/blockchain/events'))) return next();
  res.on('finish',()=>{
    if(!req.user || res.statusCode>=500) return;
    const entityType=String((req.baseUrl||req.originalUrl).split('/')[3]||'platform').slice(0,50);
    const entityId=Number(req.params?.id)||0;
    db.query(`INSERT INTO blockchain_events(initiated_by,entity_type,entity_id,event_type,network_name,event_status) VALUES(?,?,?,?,?,?)`,
      [req.user.sub,entityType,entityId,`${req.method} ${req.route?.path||req.path}`.slice(0,100),'OFF_CHAIN_AUDIT',res.statusCode<400?'recorded':'rejected'])
      .catch(err=>console.error('[audit] unable to write audit entry:',err.message));
  }); next();
};
