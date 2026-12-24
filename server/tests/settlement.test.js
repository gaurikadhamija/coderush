const test=require('node:test'); const assert=require('node:assert/strict');
const {calculateNetting}=require('../src/services/settlement.service');
test('nets circular obligations into the expected transfers',()=>{
 const ids={A:'A',B:'B',C:'C'};
 const result=calculateNetting([
  {debtor_user_id:ids.A,creditor_user_id:ids.B,amount:'10000',verified:true,is_settled:false},
  {debtor_user_id:ids.B,creditor_user_id:ids.C,amount:'8000',verified:true,is_settled:false},
  {debtor_user_id:ids.C,creditor_user_id:ids.A,amount:'5000',verified:true,is_settled:false}
 ]);
 assert.deepEqual(result.transfers,[
  {from:'A',to:'B',amount:'5000.00'},
  {from:'B',to:'C',amount:'3000.00'}
 ]);
 assert.equal(result.grossAmount,'23000.00');
});
test('excludes unverified and settled obligations',()=>{
 const result=calculateNetting([
  {debtor_user_id:'A',creditor_user_id:'B',amount:'100',verified:false,is_settled:false},
  {debtor_user_id:'A',creditor_user_id:'B',amount:'50',verified:true,is_settled:true}
 ]);
 assert.equal(result.grossAmount,'0.00'); assert.equal(result.transfers.length,0);
});
